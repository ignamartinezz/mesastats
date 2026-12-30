/**
 * Contrato compartido del soporte dedicado de Dune: Imperium (slug
 * 'dune-imperium'). Puro: tipos + payloads Zod. Lo consumen
 * src/lib/dune-imperium.ts, src/components/games/dune-imperium/*,
 * src/lib/games.ts (builders/validación por slug), src/actions/matches.ts,
 * match-form.tsx, /matches/[id], /stats y /groups/[slug].
 *
 * Regla de tolerancia: TODO componente y cálculo debe sobrevivir a partidas
 * cargadas solo con PV (líder, color, desempates y extras todos ausentes).
 */
import { z } from 'zod';

export type DuneEdition = 'Base' | 'Uprising';
export type DuneExpansion = 'Rise of Ix' | 'Immortality' | 'Bloodlines';
export type DuneFaction = 'Emperador' | 'Gremio Espacial' | 'Bene Gesserit' | 'Fremen';
export type DuneColor = 'Rojo' | 'Azul' | 'Verde' | 'Amarillo';

/** Criterios de desempate oficial, en orden: Especia, Solari, Agua, Tropas. */
export interface DuneTiebreakers {
  spice?: number;
  solari?: number;
  water?: number;
  troops?: number;
}

export interface DuneMatchMetadata {
  edition?: DuneEdition;
  expansions?: DuneExpansion[];
  rounds?: number;
}

export interface DuneResultMetadata {
  leader?: string;
  color?: DuneColor;
  tiebreakers?: DuneTiebreakers;
  alliances?: DuneFaction[];
  swordmaster?: boolean;
  high_council?: boolean;
}

/* ── estadísticas específicas ──────────────────────────────────────────── */

export interface DuneLeaderStat {
  leader: string;
  played: number;
  wins: number;
  winrate: number;
  avgScore: number | null;
}

export interface DuneEditionStat {
  edition: DuneEdition;
  played: number;
}

export interface DuneExpansionStat {
  expansion: DuneExpansion;
  played: number;
}

/** Victorias con alianza final con cada facción (solo partidas con el dato). */
export interface DuneFactionStat {
  faction: DuneFaction;
  playedWithAlliance: number;
  winsWithAlliance: number;
  winrateWithAlliance: number | null;
}

/** % de ganadores con Maestro de Espadas / Alto Consejo sobre partidas con dato. */
export interface DuneFlagStat {
  matchesWithData: number;
  winsWith: number;
  winrateWith: number | null;
}

export interface DuneColorStat {
  color: DuneColor;
  played: number;
  wins: number;
  winrate: number;
}

export interface DuneGameStats {
  totalMatches: number;
  avgWinnerScore: number | null;
  avgRounds: number | null;
  recordScore: { score: number; playerId: string | null; playedAt: string } | null;
  leaders: DuneLeaderStat[];
  editions: DuneEditionStat[];
  expansions: DuneExpansionStat[];
  alliances: DuneFactionStat[];
  swordmaster: DuneFlagStat;
  highCouncil: DuneFlagStat;
  colors: DuneColorStat[];
}

/* ── payloads Zod (validación server-side; A define los schemas exactos) ── */

export const duneTiebreakersSchema = z.object({
  spice: z.number().int('La especia es un número entero.').min(0).optional(),
  solari: z.number().int('Los solari son un número entero.').min(0).optional(),
  water: z.number().int('El agua es un número entero.').min(0).optional(),
  troops: z.number().int('Las tropas son un número entero.').min(0).optional(),
});

export const duneMatchMetadataSchema = z.object({
  edition: z.enum(['Base', 'Uprising']).optional(),
  expansions: z.array(z.enum(['Rise of Ix', 'Immortality', 'Bloodlines'])).max(3).optional(),
  rounds: z.number().int('Las rondas son un número entero.').min(0).max(30).optional(),
});

export const duneResultMetadataSchema = z.object({
  leader: z.string().trim().min(1).max(60).optional(),
  color: z.enum(['Rojo', 'Azul', 'Verde', 'Amarillo']).optional(),
  tiebreakers: duneTiebreakersSchema.optional(),
  alliances: z.array(z.enum(['Emperador', 'Gremio Espacial', 'Bene Gesserit', 'Fremen'])).max(4).optional(),
  swordmaster: z.boolean().optional(),
  high_council: z.boolean().optional(),
});

/* ── catálogo de líderes ───────────────────────────────────────────────── */

export interface DuneLeaderCatalogEntry {
  name: string;
  edition: DuneEdition;
  /** Expansión a la que pertenece (null = edición base). */
  expansion: DuneExpansion | null;
}

/* ── props de los componentes (src/components/games/dune-imperium) ─────── */

export interface DuneMatchFieldsProps {
  value: Partial<DuneMatchMetadata>;
  onChange: (patch: Partial<DuneMatchMetadata>) => void;
}

export interface DunePlayerFieldsProps {
  playerId: string;
  playerName: string;
  value: Partial<DuneResultMetadata>;
  /** Patch parcial: el formulario lo mezcla en su estado plano. */
  onChange: (patch: Partial<DuneResultMetadata>) => void;
  /** Colores ya tomados por OTROS jugadores de la mesa (van deshabilitados). */
  takenColors: DuneColor[];
  /** Líderes ya elegidos en esta partida por otros (se marcan, no se bloquean). */
  takenLeaders: string[];
  /** Catálogo filtrado por edición/expansiones (lo arma el formulario). */
  leaderCatalog: DuneLeaderCatalogEntry[];
  /** Líderes usados en partidas anteriores: aparecen primero en el listado. */
  knownLeaders: string[];
  /** true cuando ≥2 jugadores empatan en PV: el bloque de desempate se expande solo. */
  tiebreakNeeded: boolean;
}

export interface DuneMatchDetailResult {
  playerId: string;
  playerName: string;
  score: number | null;
  isWinner: boolean;
  rank: number | null;
  metadata: DuneResultMetadata | null;
}

export interface DuneMatchDetailProps {
  matchMetadata: DuneMatchMetadata | null;
  results: DuneMatchDetailResult[];
  /** true si alguna posición se definió por los recursos de desempate. */
  decidedByTiebreak: boolean;
}

export interface DuneStatsPanelProps {
  stats: DuneGameStats;
}

/*
 * Contrato de src/lib/dune-imperium.ts — firmas exactas.
 * ARCHIVO CLIENT-SAFE: zod + constantes + funciones puras, PROHIBIDO
 * node:crypto/builtins de Node (lo importan componentes de navegador).
 *
 * Constantes:
 *   DUNE_COLORS: DuneColor[] = ['Rojo', 'Azul', 'Verde', 'Amarillo']
 *   DUNE_FACTIONS: DuneFaction[]
 *   DUNE_LEADERS: DuneLeaderCatalogEntry[] — Base: Paul Atreides, Duque Leto
 *     Atreides, Barón Vladimir Harkonnen, Glossu "La Bestia" Rabban, Condesa
 *     Ariana Thorvald, Conde Memnon Thorvald, Helena Richese, Ilban Richese;
 *     Rise of Ix: Archiduque Armand Ecaz, Ilesa Ecaz, Príncipe Rhombur
 *     Vernius, Tessia Vernius, Yuna Moritani, Vizconde Hundro Moritani;
 *     Uprising: Muad'Dib, Lady Jessica, Gurney Halleck, Feyd-Rautha
 *     Harkonnen, Shaddam Corrino IV, Princesa Irulan, Staban Tuek, Lady Amber
 *     Metulli, Lady Margot Fenring. (Bloodlines y promos: texto libre.)
 *   leaderCatalogFor(edition: DuneEdition | undefined, expansions:
 *     DuneExpansion[]): DuneLeaderCatalogEntry[] — Base (o sin dato) →
 *     líderes Base + Ix si 'Rise of Ix' está activa; Uprising → líderes
 *     Uprising (+ nada extra: Immortality/Bloodlines son texto libre).
 *
 * Validación cruzada (para validateGameMetadata de games.ts):
 *   validateDuneMatch(
 *     matchMeta: Record<string, unknown> | null,
 *     results: Array<{ playerId: string; metadata: Record<string, unknown> | null }>,
 *   ): string[] — [] si todo bien; incluye: color repetido en la mesa
 *     (error), líder repetido en la mesa (error, salvo ambos vacíos),
 *     valores que no parsean con duneMatchMetadataSchema /
 *     duneResultMetadataSchema (aunque NO es error que falten datos).
 *
 * Desempate oficial (misma forma que computeRanking de stats.ts):
 *   rankDuneResults(
 *     results: Array<{ playerId: string; score: number | null; isWinnerOverride?: boolean | null }>,
 *   ): Array<{ playerId: string; rank: number; isWinner: boolean }>
 *   — lanza StatsValidationError (importada de './stats.ts') si hay <2
 *     jugadores, ids repetidos o scores faltantes. Orden: PV ↓, luego
 *     tiebreakers.spice ↓, solari ↓, water ↓, troops ↓ (ausente = no suma);
 *     empate total en todo lo informado → comparten rank (ranking de
 *     competición: 1,1,3…) y is_winner según isWinnerOverride si vino,
 *     si no todos los del primer rank ganan.
 *
 * Estadísticas (nulas-tolerantes, cero NaN/división por cero):
 *   computeDuneStats(history: HistoryMatch[], players: Player[]): DuneGameStats
 *   — HistoryMatch de './stats.ts' (metadata en results y en el match);
 *     partidas mínimas (solo PV) cuentan para total/avg/record y se
 *     excluyen solas de líderes/alianzas/rondas cuando no tienen el dato.
 *
 * Builders (games.ts delega acá por slug 'dune-imperium'):
 *   buildDuneMatchMetadata(raw: Record<string, unknown> | null): DuneMatchMetadata
 *     — claves planas: edition ('Base'|'Uprising'), expansions (array de
 *       DuneExpansion), rounds (entero ≥ 0); junk fuera.
 *   buildDuneResultMetadata(raw: Record<string, unknown> | null): DuneResultMetadata
 *     — claves planas: leader (trim), color, tb_spice/tb_solari/tb_water/
 *       tb_troops (→ tiebreakers anidado, enteros ≥ 0), alliances (array
 *       DuneFaction), swordmaster, high_council (booleans); junk fuera.
 */
