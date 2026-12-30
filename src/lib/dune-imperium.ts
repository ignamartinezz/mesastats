/**
 * Lógica pura de Dune: Imperium (slug 'dune-imperium') para MesaStats:
 * catálogo de líderes, validación cruzada de la mesa, desempate oficial
 * (PV → Especia → Solari → Agua → Tropas) y estadísticas nulas-tolerantes.
 *
 * CLIENT-SAFE: solo zod (vía los schemas del contrato), constantes y
 * funciones puras. PROHIBIDO importar node:* — match-form.tsx y los
 * paneles de navegador importan este archivo directo.
 *
 * El contrato de tipos y payloads Zod vive en ../types/dune-imperium.ts;
 * las firmas de acá son las que cablea el orquestador.
 */
import {
  duneMatchMetadataSchema,
  duneResultMetadataSchema,
  type DuneColor,
  type DuneColorStat,
  type DuneEdition,
  type DuneEditionStat,
  type DuneExpansion,
  type DuneExpansionStat,
  type DuneFaction,
  type DuneFactionStat,
  type DuneGameStats,
  type DuneLeaderCatalogEntry,
  type DuneLeaderStat,
  type DuneMatchMetadata,
  type DuneResultMetadata,
  type DuneTiebreakers,
} from '../types/dune-imperium.ts';
import { StatsValidationError, type HistoryMatch, type RankedPlayer } from './stats.ts';
import { metaNumber, metaString } from './utils.ts';
import type { Player } from '../types/database.ts';

/* ── constantes del juego ────────────────────────────────────────────── */

export const DUNE_COLORS: DuneColor[] = ['Rojo', 'Azul', 'Verde', 'Amarillo'];

export const DUNE_FACTIONS: DuneFaction[] = ['Emperador', 'Gremio Espacial', 'Bene Gesserit', 'Fremen'];

const DUNE_EDITIONS: readonly DuneEdition[] = ['Base', 'Uprising'];
const DUNE_EXPANSIONS: readonly DuneExpansion[] = ['Rise of Ix', 'Immortality', 'Bloodlines'];

/** Recursos de desempate oficial, en orden de prioridad. */
const TIEBREAKER_KEYS = ['spice', 'solari', 'water', 'troops'] as const;
type TiebreakerKey = (typeof TIEBREAKER_KEYS)[number];

function catalogEntries(
  edition: DuneEdition,
  expansion: DuneExpansion | null,
  names: string[],
): DuneLeaderCatalogEntry[] {
  return names.map((name) => ({ name, edition, expansion }));
}

/** Catálogo completo: 8 de Base, 6 de Rise of Ix y 9 de Uprising. */
export const DUNE_LEADERS: DuneLeaderCatalogEntry[] = [
  ...catalogEntries('Base', null, [
    'Paul Atreides',
    'Duque Leto Atreides',
    'Barón Vladimir Harkonnen',
    'Glossu "La Bestia" Rabban',
    'Condesa Ariana Thorvald',
    'Conde Memnon Thorvald',
    'Helena Richese',
    'Ilban Richese',
  ]),
  ...catalogEntries('Base', 'Rise of Ix', [
    'Archiduque Armand Ecaz',
    'Ilesa Ecaz',
    'Príncipe Rhombur Vernius',
    'Tessia Vernius',
    'Yuna Moritani',
    'Vizconde Hundro Moritani',
  ]),
  ...catalogEntries('Uprising', null, [
    "Muad'Dib",
    'Lady Jessica',
    'Gurney Halleck',
    'Feyd-Rautha Harkonnen',
    'Shaddam Corrino IV',
    'Princesa Irulan',
    'Staban Tuek',
    'Lady Amber Metulli',
    'Lady Margot Fenring',
  ]),
];

/**
 * Líderes elegibles según edición y expansiones activas: Base (o sin dato)
 * suma los de Rise of Ix cuando está activa; Uprising va sola (Immortality
 * y Bloodlines son texto libre, no catálogo).
 */
export function leaderCatalogFor(
  edition: DuneEdition | undefined,
  expansions: readonly DuneExpansion[] | undefined,
): DuneLeaderCatalogEntry[] {
  if (edition === 'Uprising') {
    return DUNE_LEADERS.filter((leader) => leader.edition === 'Uprising');
  }
  const withIx = (expansions ?? []).includes('Rise of Ix');
  return DUNE_LEADERS.filter(
    (leader) => leader.edition === 'Base' && (leader.expansion === null || withIx),
  );
}

/* ── helpers de lectura tolerante (metadata jsonb nunca confiable) ───── */

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

/** '5' → 5: los strings numéricos del formulario no se rechazan por gusto. */
function loosenNumber(value: unknown): unknown {
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return value;
}

/** Entero ≥ 0 (tolerante a strings numéricos) o undefined. */
function nonNegativeInt(value: unknown): number | undefined {
  const num = loosenNumber(value);
  return typeof num === 'number' && Number.isInteger(num) && num >= 0 ? num : undefined;
}

function isOneOf<T extends string>(value: unknown, options: readonly T[]): value is T {
  return typeof value === 'string' && (options as readonly string[]).includes(value);
}

/**
 * Claves de desempate de un resultado: anidadas (tiebreakers.spice, la
 * forma guardada) o planas (tb_spice, el estado del formulario). Un
 * recurso ausente no aporta: vale 0 en la comparación.
 */
function readTiebreakers(metadata: unknown): Record<TiebreakerKey, number> {
  const record = asRecord(metadata);
  const nested = asRecord(record?.tiebreakers);
  const out: Record<TiebreakerKey, number> = { spice: 0, solari: 0, water: 0, troops: 0 };
  for (const key of TIEBREAKER_KEYS) {
    const flat = record?.[`tb_${key}`];
    const raw = flat !== undefined && flat !== null ? flat : nested?.[key];
    const value = nonNegativeInt(raw);
    if (value !== undefined) out[key] = value;
  }
  return out;
}

/* ── desempate oficial ───────────────────────────────────────────────── */

/**
 * Entrada de rankDuneResults: RankingInput de stats.ts + la metadata del
 * resultado (tiebreakers anidados o claves planas tb_* del formulario).
 */
export interface DuneRankingInput {
  playerId: string;
  score: number | null;
  /** Empates: marcar manualmente al ganador real anula el empate automático. */
  isWinnerOverride?: boolean | null;
  /** Metadata de Dune del resultado; opcional (partidas solo con PV). */
  metadata?: DuneResultMetadata | Record<string, unknown> | null;
}

interface DuneSortable {
  playerId: string;
  score: number;
  spice: number;
  solari: number;
  water: number;
  troops: number;
}

/** PV ↓, luego Especia ↓, Solari ↓, Agua ↓ y Tropas ↓. */
function compareDunePlayers(a: DuneSortable, b: DuneSortable): number {
  if (a.score !== b.score) return b.score - a.score;
  if (a.spice !== b.spice) return b.spice - a.spice;
  if (a.solari !== b.solari) return b.solari - a.solari;
  if (a.water !== b.water) return b.water - a.water;
  if (a.troops !== b.troops) return b.troops - a.troops;
  return 0;
}

/**
 * Ordena una partida de Dune: PV descendente y, ante empate, la cascada
 * oficial Especia → Solari → Agua → Tropas (ausente = no aporta). Empate
 * total en todo lo informado comparte posición (ranking de competición:
 * 1,1,3…) y la cima gana — salvo isWinnerOverride explícito.
 *
 * Lanza los mismos StatsValidationError que computeRanking ante <2
 * jugadores, ids repetidos o puntajes faltantes.
 */
export function rankDuneResults(results: DuneRankingInput[]): RankedPlayer[] {
  if (results.length < 2) throw new StatsValidationError('Se necesitan al menos 2 jugadores por partida.');
  const ids = new Set(results.map((result) => result.playerId));
  if (ids.size !== results.length) throw new StatsValidationError('Hay jugadores repetidos en la partida.');
  if (results.some((result) => result.score === null || !Number.isFinite(result.score))) {
    throw new StatsValidationError('Faltan puntajes: completá el puntaje de todos los jugadores.');
  }

  const sortable: DuneSortable[] = results.map((result) => {
    const tiebreakers = readTiebreakers(result.metadata);
    return {
      playerId: result.playerId,
      score: result.score ?? 0,
      spice: tiebreakers.spice,
      solari: tiebreakers.solari,
      water: tiebreakers.water,
      troops: tiebreakers.troops,
    };
  });

  const sorted = [...sortable].sort(compareDunePlayers);

  const ranked: RankedPlayer[] = [];
  let lastRank = 0;
  sorted.forEach((item, index) => {
    const previous = index > 0 ? sorted[index - 1] : null;
    const tiedToPrevious = previous !== null && compareDunePlayers(item, previous) === 0;
    if (!tiedToPrevious) lastRank = index + 1;
    ranked.push({ playerId: item.playerId, rank: lastRank, isWinner: lastRank === 1 });
  });

  return ranked.map((row) => {
    const input = results.find((result) => result.playerId === row.playerId);
    if (input && typeof input.isWinnerOverride === 'boolean') {
      return { ...row, isWinner: input.isWinnerOverride };
    }
    return row;
  });
}

/* ── estadísticas (nulas-tolerantes, cero NaN) ───────────────────────── */

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Lecturas tolerantes de la metadata guardada (forma de los builders). */
function readEdition(metadata: Record<string, unknown> | null | undefined): DuneEdition | null {
  const edition = metadata?.edition;
  return isOneOf(edition, DUNE_EDITIONS) ? edition : null;
}

function readExpansions(metadata: Record<string, unknown> | null | undefined): DuneExpansion[] {
  const raw = metadata?.expansions;
  if (!Array.isArray(raw)) return [];
  const valid = new Set<DuneExpansion>();
  for (const item of raw) {
    if (isOneOf(item, DUNE_EXPANSIONS)) valid.add(item);
  }
  return [...valid];
}

function readRounds(metadata: Record<string, unknown> | null | undefined): number | null {
  const rounds = metaNumber(metadata, 'rounds');
  return rounds !== null && Number.isInteger(rounds) && rounds >= 0 ? rounds : null;
}

function readColor(metadata: Record<string, unknown> | null | undefined): DuneColor | null {
  const color = metaString(metadata, 'color');
  return color !== null && isOneOf(color, DUNE_COLORS) ? color : null;
}

function readAlliances(metadata: Record<string, unknown> | null | undefined): DuneFaction[] {
  const raw = metadata?.alliances;
  if (!Array.isArray(raw)) return [];
  const valid = new Set<DuneFaction>();
  for (const item of raw) {
    if (isOneOf(item, DUNE_FACTIONS)) valid.add(item);
  }
  return [...valid];
}

/** true/false explícito = dato cargado; ausente o basura no cuenta. */
function flagPresence(
  metadata: Record<string, unknown> | null | undefined,
  key: 'swordmaster' | 'high_council',
): boolean {
  const value = metadata?.[key];
  return value === true || value === false;
}

/**
 * Estadísticas de Dune sobre el historial (ya filtrado por alcance con
 * applyStatsScope si hace falta). Nulas-tolerante a tope: las partidas
 * mínimas cargadas solo con PV cuentan para totalMatches, avgWinnerScore
 * y recordScore, y se excluyen solas de líderes/colores/alianzas/rondas
 * cuando no tienen el dato. Nunca NaN ni división por cero: sin datos va
 * null, nunca 0/0.
 *
 * `players` queda reservado (el panel muestra líderes por nombre de
 * líder, no por jugador).
 */
export function computeDuneStats(history: HistoryMatch[], players: Player[]): DuneGameStats {
  void players;
  const winnerScores: number[] = [];
  const roundsList: number[] = [];
  let recordScore: DuneGameStats['recordScore'] = null;

  const leaders = new Map<string, { played: number; wins: number; scores: number[] }>();
  const editions = new Map<DuneEdition, number>();
  const expansions = new Map<DuneExpansion, number>();
  const alliances = new Map<DuneFaction, { played: number; wins: number }>();
  const colors = new Map<DuneColor, { played: number; wins: number }>();
  let swordmasterData = 0;
  let swordmasterWins = 0;
  let highCouncilData = 0;
  let highCouncilWins = 0;

  for (const match of history) {
    const edition = readEdition(match.metadata);
    if (edition !== null) editions.set(edition, (editions.get(edition) ?? 0) + 1);
    for (const expansion of readExpansions(match.metadata)) {
      expansions.set(expansion, (expansions.get(expansion) ?? 0) + 1);
    }
    const rounds = readRounds(match.metadata);
    if (rounds !== null) roundsList.push(rounds);

    for (const result of match.results) {
      const score = result.score;
      const validScore = score !== null && Number.isFinite(score) ? score : null;

      if (validScore !== null) {
        if (result.isWinner) winnerScores.push(validScore);
        const candidate = { score: validScore, playerId: result.playerId, playedAt: match.playedAt };
        if (
          recordScore === null ||
          validScore > recordScore.score ||
          (validScore === recordScore.score && match.playedAt > recordScore.playedAt)
        ) {
          recordScore = candidate;
        }
      }

      const leader = metaString(result.metadata, 'leader');
      if (leader !== null) {
        const row = leaders.get(leader) ?? { played: 0, wins: 0, scores: [] };
        row.played += 1;
        if (result.isWinner) row.wins += 1;
        if (validScore !== null) row.scores.push(validScore);
        leaders.set(leader, row);
      }

      const color = readColor(result.metadata);
      if (color !== null) {
        const row = colors.get(color) ?? { played: 0, wins: 0 };
        row.played += 1;
        if (result.isWinner) row.wins += 1;
        colors.set(color, row);
      }

      for (const faction of readAlliances(result.metadata)) {
        const row = alliances.get(faction) ?? { played: 0, wins: 0 };
        row.played += 1;
        if (result.isWinner) row.wins += 1;
        alliances.set(faction, row);
      }

      if (flagPresence(result.metadata, 'swordmaster')) {
        swordmasterData += 1;
        if (result.metadata?.swordmaster === true && result.isWinner) swordmasterWins += 1;
      }
      if (flagPresence(result.metadata, 'high_council')) {
        highCouncilData += 1;
        if (result.metadata?.high_council === true && result.isWinner) highCouncilWins += 1;
      }
    }
  }

  const leaderStats: DuneLeaderStat[] = [...leaders.entries()]
    .map(([leader, row]) => ({
      leader,
      played: row.played,
      wins: row.wins,
      winrate: row.played > 0 ? row.wins / row.played : 0,
      avgScore: mean(row.scores),
    }))
    .sort((a, b) => b.played - a.played || b.wins - a.wins || a.leader.localeCompare(b.leader));

  const editionStats: DuneEditionStat[] = [...editions.entries()]
    .map(([edition, played]) => ({ edition, played }))
    .sort((a, b) => b.played - a.played || DUNE_EDITIONS.indexOf(a.edition) - DUNE_EDITIONS.indexOf(b.edition));

  const expansionStats: DuneExpansionStat[] = [...expansions.entries()]
    .map(([expansion, played]) => ({ expansion, played }))
    .sort(
      (a, b) => b.played - a.played || DUNE_EXPANSIONS.indexOf(a.expansion) - DUNE_EXPANSIONS.indexOf(b.expansion),
    );

  const allianceStats: DuneFactionStat[] = [...alliances.entries()]
    .map(([faction, row]) => ({
      faction,
      playedWithAlliance: row.played,
      winsWithAlliance: row.wins,
      winrateWithAlliance: row.played > 0 ? row.wins / row.played : null,
    }))
    .sort(
      (a, b) =>
        b.playedWithAlliance - a.playedWithAlliance ||
        b.winsWithAlliance - a.winsWithAlliance ||
        DUNE_FACTIONS.indexOf(a.faction) - DUNE_FACTIONS.indexOf(b.faction),
    );

  const colorStats: DuneColorStat[] = [...colors.entries()]
    .map(([color, row]) => ({
      color,
      played: row.played,
      wins: row.wins,
      winrate: row.played > 0 ? row.wins / row.played : 0,
    }))
    .sort((a, b) => b.played - a.played || b.wins - a.wins || DUNE_COLORS.indexOf(a.color) - DUNE_COLORS.indexOf(b.color));

  return {
    totalMatches: history.length,
    avgWinnerScore: mean(winnerScores),
    avgRounds: mean(roundsList),
    recordScore,
    leaders: leaderStats,
    editions: editionStats,
    expansions: expansionStats,
    alliances: allianceStats,
    swordmaster: {
      matchesWithData: swordmasterData,
      winsWith: swordmasterWins,
      winrateWith: swordmasterData > 0 ? swordmasterWins / swordmasterData : null,
    },
    highCouncil: {
      matchesWithData: highCouncilData,
      winsWith: highCouncilWins,
      winrateWith: highCouncilData > 0 ? highCouncilWins / highCouncilData : null,
    },
    colors: colorStats,
  };
}

/* ── validación cruzada de la mesa (para games.ts) ───────────────────── */

const MATCH_FIELD_ISSUES: Record<string, string> = {
  edition: 'La edición de Dune tiene que ser Base o Uprising.',
  expansions: 'Las expansiones de Dune tienen que ser Rise of Ix, Immortality o Bloodlines.',
  rounds: 'Las rondas de Dune tienen que ser un número entero entre 0 y 30.',
};

const RESULT_FIELD_ISSUES: Record<string, string> = {
  leader: 'El líder de Dune: texto de 1 a 60 caracteres.',
  color: 'El color de Dune tiene que ser Rojo, Azul, Verde o Amarillo.',
  alliances: 'Las alianzas de Dune tienen que ser Emperador, Gremio Espacial, Bene Gesserit o Fremen.',
  swordmaster: 'El Maestro de Espadas tiene que ser sí o no.',
  high_council: 'El Alto Consejo tiene que ser sí o no.',
};

const TIEBREAKER_FIELD_ISSUES: Record<string, string> = {
  spice: 'La especia de desempate tiene que ser un número entero mayor o igual a 0.',
  solari: 'Los solari de desempate tienen que ser un número entero mayor o igual a 0.',
  water: 'El agua de desempate tiene que ser un número entero mayor o igual a 0.',
  troops: 'Las tropas de desempate tienen que ser un número entero mayor o igual a 0.',
};

const TIEBREAKERS_ISSUE = 'Los recursos de desempate de Dune no son válidos.';
const GENERIC_ISSUE = 'Hay datos de Dune que no son válidos.';

/** Mensaje en español para un issue de Zod según su ruta. */
function messageForIssue(path: readonly PropertyKey[], matchLevel: boolean): string {
  const field = path.length > 0 ? String(path[0]) : '';
  if (matchLevel) return MATCH_FIELD_ISSUES[field] ?? GENERIC_ISSUE;
  if (field === 'tiebreakers') {
    return path.length > 1 ? (TIEBREAKER_FIELD_ISSUES[String(path[1])] ?? TIEBREAKERS_ISSUE) : TIEBREAKERS_ISSUE;
  }
  return RESULT_FIELD_ISSUES[field] ?? GENERIC_ISSUE;
}

/** null y '' del formulario = campo sin cargar: se tratan como ausentes. */
function dropUnloaded(raw: Record<string, unknown>, keys: readonly string[]): void {
  for (const key of keys) {
    const value = raw[key];
    if (value === null || (typeof value === 'string' && value.trim() === '')) delete raw[key];
  }
}

/**
 * Normaliza un resultado crudo al formato del schema: levanta las claves
 * tb_* a tiebreakers anidado (conviviendo con el anidado que ya pueda
 * haber) y afloja strings numéricos. Solo para validación; no muta el
 * original.
 */
function resultCandidateForSchema(raw: Record<string, unknown>): Record<string, unknown> {
  const candidate: Record<string, unknown> = { ...raw };
  dropUnloaded(candidate, ['leader', 'color', 'alliances', 'swordmaster', 'high_council', 'tiebreakers']);
  const lifted: Record<string, unknown> = {};
  for (const key of TIEBREAKER_KEYS) {
    const flatKey = `tb_${key}`;
    const value = candidate[flatKey];
    if (value !== undefined && value !== null && !(typeof value === 'string' && value.trim() === '')) {
      lifted[key] = loosenNumber(value);
      delete candidate[flatKey];
    }
  }
  const nested = asRecord(candidate.tiebreakers);
  if (nested !== null || Object.keys(lifted).length > 0) {
    const merged: Record<string, unknown> = {};
    if (nested !== null) {
      for (const key of TIEBREAKER_KEYS) {
        const value = nested[key];
        if (value !== undefined && value !== null && !(typeof value === 'string' && value.trim() === '')) {
          merged[key] = loosenNumber(value);
        }
      }
    }
    Object.assign(merged, lifted);
    candidate.tiebreakers = merged;
  }
  return candidate;
}

/**
 * Validación cruzada de una mesa de Dune (la usa validateGameMetadata de
 * games.ts): [] si todo bien. NO es error que falten datos — solo que los
 * cargados no parseen con los schemas del contrato o se piten entre sí
 * (color o líder repetidos en la mesa).
 */
export function validateDuneMatch(
  matchMeta: Record<string, unknown> | null | undefined,
  results: Array<{ playerId: string; metadata: Record<string, unknown> | null | undefined }>,
): string[] {
  const issues: string[] = [];

  if (matchMeta != null) {
    const candidate: Record<string, unknown> = { ...matchMeta };
    dropUnloaded(candidate, ['edition', 'expansions', 'rounds']);
    if (candidate.rounds !== undefined) candidate.rounds = loosenNumber(candidate.rounds);
    const parsed = duneMatchMetadataSchema.safeParse(candidate);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) issues.push(messageForIssue(issue.path, true));
    }
  }

  const colorValues = results
    .map((result) => metaString(result.metadata, 'color'))
    .filter((color): color is string => color !== null);
  if (new Set(colorValues).size !== colorValues.length) {
    issues.push('Hay colores de Dune repetidos en la misma partida.');
  }

  const leaderValues = results
    .map((result) => metaString(result.metadata, 'leader'))
    .filter((leader): leader is string => leader !== null);
  if (new Set(leaderValues).size !== leaderValues.length) {
    issues.push('Hay líderes repetidos en la misma partida.');
  }

  for (const result of results) {
    if (result.metadata == null) continue;
    const parsed = duneResultMetadataSchema.safeParse(resultCandidateForSchema(result.metadata));
    if (!parsed.success) {
      for (const issue of parsed.error.issues) issues.push(messageForIssue(issue.path, false));
    }
  }

  return [...new Set(issues)];
}

/* ── builders de metadata (games.ts delega por slug 'dune-imperium') ─── */

/**
 * Metadata de partida limpia desde las claves planas del formulario:
 * edition, expansions (solo válidas, orden del catálogo) y rounds (entero
 * ≥ 0, tolera strings numéricos). Junk afuera; lo inválido se descarta.
 */
export function buildDuneMatchMetadata(raw: Record<string, unknown> | null | undefined): DuneMatchMetadata {
  const out: DuneMatchMetadata = {};
  if (raw == null) return out;
  if (isOneOf(raw.edition, DUNE_EDITIONS)) out.edition = raw.edition;
  const rawExpansions = raw.expansions;
  if (Array.isArray(rawExpansions)) {
    const valid = DUNE_EXPANSIONS.filter((expansion) => rawExpansions.includes(expansion));
    if (valid.length > 0) out.expansions = [...valid];
  }
  const rounds = nonNegativeInt(raw.rounds);
  if (rounds !== undefined) out.rounds = rounds;
  return out;
}

/**
 * Metadata por jugador desde claves planas: leader (recortado, 1 a 60
 * caracteres), color, tb_spice/tb_solari/tb_water/tb_troops (→
 * tiebreakers anidado, enteros ≥ 0), alliances (solo válidas) y
 * swordmaster/high_council (booleanos explícitos). Junk afuera; lo
 * inválido se descarta, nunca se rompe.
 */
export function buildDuneResultMetadata(raw: Record<string, unknown> | null | undefined): DuneResultMetadata {
  const out: DuneResultMetadata = {};
  if (raw == null) return out;

  if (typeof raw.leader === 'string') {
    const leader = raw.leader.trim();
    if (leader.length >= 1 && leader.length <= 60) out.leader = leader;
  }
  if (isOneOf(raw.color, DUNE_COLORS)) out.color = raw.color;
  const rawAlliances = raw.alliances;
  if (Array.isArray(rawAlliances)) {
    const valid = DUNE_FACTIONS.filter((faction) => rawAlliances.includes(faction));
    if (valid.length > 0) out.alliances = [...valid];
  }
  if (typeof raw.swordmaster === 'boolean') out.swordmaster = raw.swordmaster;
  if (typeof raw.high_council === 'boolean') out.high_council = raw.high_council;

  const nested = asRecord(raw.tiebreakers);
  const tiebreakers: DuneTiebreakers = {};
  let hasTiebreakers = false;
  for (const key of TIEBREAKER_KEYS) {
    const flat = raw[`tb_${key}`];
    const value = flat !== undefined && flat !== null ? flat : nested?.[key];
    const parsed = nonNegativeInt(value);
    if (parsed !== undefined) {
      tiebreakers[key] = parsed;
      hasTiebreakers = true;
    }
  }
  if (hasTiebreakers) out.tiebreakers = tiebreakers;

  return out;
}
