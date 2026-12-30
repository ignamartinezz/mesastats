/**
 * Cálculos estadísticos de MesaStats: funciones PURAS y testables
 * (src/lib/stats.test.ts con node --test). Ningún acceso a base de datos ni
 * a APIs del servidor: entran HistoryMatch planos, salen números.
 */
import type { ScoringMode } from '../types/database.ts';
import { metaBool, metaNumber, metaString } from './utils.ts';

/** Error de datos de entrada (se muestra tal cual al usuario). */
export class StatsValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StatsValidationError';
  }
}

/* ── tipos de entrada ────────────────────────────────────────────────── */

export interface HistoryResult {
  playerId: string;
  score: number | null;
  rank: number | null;
  isWinner: boolean;
  metadata: Record<string, unknown> | null;
}

export interface HistoryMatch {
  id: string;
  gameId: string;
  playedAt: string;
  scoringMode: ScoringMode;
  /** Grupo de juego de la partida (null o ausente = partida suelta). */
  groupId?: string | null;
  metadata: Record<string, unknown> | null;
  results: HistoryResult[];
}

/* ── alcance de estadísticas (grupos de juego) ───────────────────────── */

/**
 * Filtra las partidas según el alcance elegido:
 * - 'all': tal cual;
 * - 'standalone': solo partidas sueltas (groupId null o ausente);
 * - { groupId }: solo las partidas de ese grupo.
 *
 * El filtro es por matches.group_id, NUNCA por membresía vigente: las
 * partidas que registró un ex-miembro antes de irse SIGUEN contando en
 * las estadísticas del grupo.
 */
export function applyStatsScope(
  matches: HistoryMatch[],
  scope: 'all' | 'standalone' | { groupId: string },
): HistoryMatch[] {
  if (scope === 'all') return matches;
  if (scope === 'standalone') return matches.filter((m) => m.groupId == null);
  return matches.filter((m) => m.groupId === scope.groupId);
}

/* ── ranking de una partida ──────────────────────────────────────────── */

export interface RankingInput {
  playerId: string;
  score: number | null;
  /** Empates: marcar manualmente al ganador real anula el empate automático. */
  isWinnerOverride?: boolean | null;
}

export interface RankedPlayer {
  playerId: string;
  rank: number;
  isWinner: boolean;
}

/**
 * Ordena una partida según su scoring_mode:
 * - highest_wins / lowest_wins: por puntaje (empates comparten posición y,
 *   si es la cima, la victoria — salvo override manual).
 * - winner_only: gana quien esté marcado; el resto ocupa 2°, 3°, …
 */
export function computeRanking(inputs: RankingInput[], mode: ScoringMode): RankedPlayer[] {
  if (inputs.length < 2) throw new StatsValidationError('Se necesitan al menos 2 jugadores por partida.');
  const ids = new Set(inputs.map((input) => input.playerId));
  if (ids.size !== inputs.length) throw new StatsValidationError('Hay jugadores repetidos en la partida.');

  if (mode === 'winner_only') {
    const anyWinner = inputs.some((input) => input.isWinnerOverride === true);
    if (!anyWinner) throw new StatsValidationError('Marcá al menos un ganador.');
    let nextRank = 2;
    return inputs.map((input) =>
      input.isWinnerOverride === true
        ? { playerId: input.playerId, rank: 1, isWinner: true }
        : { playerId: input.playerId, rank: nextRank++, isWinner: false },
    );
  }

  if (inputs.some((input) => input.score === null || !Number.isFinite(input.score))) {
    throw new StatsValidationError('Faltan puntajes: completá el puntaje de todos los jugadores.');
  }

  const sorted = [...inputs].sort((a, b) => {
    const av = a.score ?? 0;
    const bv = b.score ?? 0;
    return mode === 'highest_wins' ? bv - av : av - bv;
  });

  const ranked: RankedPlayer[] = [];
  let lastRank = 0;
  let lastScore: number | null = null;
  sorted.forEach((item, index) => {
    const score = item.score ?? 0;
    if (lastScore !== null && score === lastScore) {
      ranked.push({ playerId: item.playerId, rank: lastRank, isWinner: lastRank === 1 });
    } else {
      lastRank = index + 1;
      lastScore = score;
      ranked.push({ playerId: item.playerId, rank: lastRank, isWinner: lastRank === 1 });
    }
  });

  return ranked.map((r) => {
    const input = inputs.find((i) => i.playerId === r.playerId);
    if (input && typeof input.isWinnerOverride === 'boolean') {
      return { ...r, isWinner: input.isWinnerOverride };
    }
    return r;
  });
}

/* ── puntos de ranking ponderado ─────────────────────────────────────── */

/**
 * Puntaje ponderado por tamaño de mesa: en una partida de N jugadores, la
 * posición p suma 100 × (N − p) / (N − 1). El 1° siempre suma 100 y el último
 * 0; el resto se interpola según el tamaño de la mesa (ganar una mesa de 6
 * pesa más que dominar un uno contra uno). Empates comparten posición.
 */
export function weightedPointsForMatch(size: number, rank: number): number {
  if (size < 2 || rank < 1 || rank > size) return 0;
  return (100 * (size - rank)) / (size - 1);
}

/* ── rachas ──────────────────────────────────────────────────────────── */

export interface StreakInfo {
  type: 'win' | 'loss' | 'none';
  count: number;
}

export function streaksFromTimeline(timeline: Array<'win' | 'loss'>): { current: StreakInfo; best: number } {
  let best = 0;
  let run = 0;
  for (const t of timeline) {
    run = t === 'win' ? run + 1 : 0;
    if (run > best) best = run;
  }
  let current: StreakInfo = { type: 'none', count: 0 };
  if (timeline.length > 0) {
    const last = timeline[timeline.length - 1];
    let count = 0;
    for (let i = timeline.length - 1; i >= 0 && timeline[i] === last; i -= 1) count += 1;
    current = { type: last, count };
  }
  return { current, best };
}

/* ── leaderboard global ──────────────────────────────────────────────── */

export interface LeaderboardRow {
  playerId: string;
  played: number;
  wins: number;
  winrate: number;
  podiums: number;
  currentStreak: StreakInfo;
  bestStreak: number;
  weightedPoints: number;
  weightedAvg: number;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function computeLeaderboard(matches: HistoryMatch[]): LeaderboardRow[] {
  const chrono = [...matches].sort((a, b) => a.playedAt.localeCompare(b.playedAt));
  const rows = new Map<string, { played: number; wins: number; podiums: number; points: number; timeline: Array<'win' | 'loss'> }>();

  for (const m of chrono) {
    const size = m.results.length;
    if (size < 2) continue;
    for (const r of m.results) {
      const row = rows.get(r.playerId) ?? { played: 0, wins: 0, podiums: 0, points: 0, timeline: [] };
      row.played += 1;
      if (r.isWinner) row.wins += 1;
      // Podio: top 3 en mesas de 3 o más; en un 1v1 solo cuenta la victoria.
      const onPodium = size >= 3 ? r.rank !== null && r.rank <= 3 : r.rank === 1;
      if (onPodium) row.podiums += 1;
      if (r.rank !== null) row.points += weightedPointsForMatch(size, r.rank);
      row.timeline.push(r.isWinner ? 'win' : 'loss');
      rows.set(r.playerId, row);
    }
  }

  const out: LeaderboardRow[] = [];
  for (const [playerId, row] of rows) {
    const { current, best } = streaksFromTimeline(row.timeline);
    out.push({
      playerId,
      played: row.played,
      wins: row.wins,
      winrate: row.played > 0 ? row.wins / row.played : 0,
      podiums: row.podiums,
      currentStreak: current,
      bestStreak: best,
      weightedPoints: round1(row.points),
      weightedAvg: row.played > 0 ? round1(row.points / row.played) : 0,
    });
  }
  return out.sort(
    (a, b) => b.weightedPoints - a.weightedPoints || b.wins - a.wins || a.playerId.localeCompare(b.playerId),
  );
}

/* ── némesis y rivales (head-to-head) ────────────────────────────────── */

export interface HeadToHead {
  opponentId: string;
  shared: number;
  wins: number;
  losses: number;
  draws: number;
}

/** Mínimo de partidas compartidas antes de declarar némesis/rival. */
export const MIN_SHARED_FOR_NEMESIS = 3;

export function computeHeadToHeads(matches: HistoryMatch[]): Map<string, Map<string, HeadToHead>> {
  const perPlayer = new Map<string, Map<string, HeadToHead>>();
  for (const m of matches) {
    for (const a of m.results) {
      for (const b of m.results) {
        if (a.playerId === b.playerId) continue;
        let opponents = perPlayer.get(a.playerId);
        if (!opponents) {
          opponents = new Map();
          perPlayer.set(a.playerId, opponents);
        }
        const h = opponents.get(b.playerId) ?? { opponentId: b.playerId, shared: 0, wins: 0, losses: 0, draws: 0 };
        h.shared += 1;
        if (a.isWinner && b.isWinner) h.draws += 1;
        else if (a.isWinner) h.wins += 1;
        else if (b.isWinner) h.losses += 1;
        else h.draws += 1; // ganó un tercero: para el par no es ni victoria ni derrota
        opponents.set(b.playerId, h);
      }
    }
  }
  return perPlayer;
}

export interface NemesisReport {
  playerId: string;
  /** Contra quién pierde más seguido (mayoría de derrotas en el head-to-head). */
  nemesis: HeadToHead | null;
  /** A quién le gana más seguido (mayoría de victorias). */
  rival: HeadToHead | null;
  headToHeads: HeadToHead[];
}

export function computeNemesisReports(matches: HistoryMatch[]): NemesisReport[] {
  const perPlayer = computeHeadToHeads(matches);
  const reports: NemesisReport[] = [];
  for (const [playerId, opponents] of perPlayer) {
    const list = [...opponents.values()].sort(
      (a, b) => b.shared - a.shared || a.opponentId.localeCompare(b.opponentId),
    );
    let nemesis: HeadToHead | null = null;
    let rival: HeadToHead | null = null;
    for (const h of list) {
      if (h.shared < MIN_SHARED_FOR_NEMESIS) continue;
      if (h.losses > h.wins) {
        const rate = h.losses / h.shared;
        if (nemesis === null || rate > nemesis.losses / nemesis.shared || (rate === nemesis.losses / nemesis.shared && h.shared > nemesis.shared)) {
          nemesis = h;
        }
      }
      if (h.wins > h.losses) {
        const rate = h.wins / h.shared;
        if (rival === null || rate > rival.wins / rival.shared || (rate === rival.wins / rival.shared && h.shared > rival.shared)) {
          rival = h;
        }
      }
    }
    reports.push({ playerId, nemesis, rival, headToHeads: list });
  }
  return reports.sort((a, b) => a.playerId.localeCompare(b.playerId));
}

/* ── resumen por juego ───────────────────────────────────────────────── */

export interface GamePlayerRow {
  playerId: string;
  played: number;
  wins: number;
  winrate: number;
  avgScore: number | null;
  /** Mejor puntaje histórico del jugador (máximo, o mínimo si gana el más bajo). */
  bestScore: number | null;
}

export interface GameRecord {
  score: number;
  playerId: string;
  matchId: string;
  playedAt: string;
}

export interface GameSummary {
  totalMatches: number;
  players: GamePlayerRow[];
  record: GameRecord | null;
  avgScore: number | null;
}

export function computeGameSummary(matches: HistoryMatch[]): GameSummary {
  const mode: ScoringMode = matches[0]?.scoringMode ?? 'highest_wins';
  const totalScores: number[] = [];
  let record: GameRecord | null = null;
  const rows = new Map<string, { played: number; wins: number; scores: number[] }>();

  for (const m of matches) {
    for (const r of m.results) {
      const row = rows.get(r.playerId) ?? { played: 0, wins: 0, scores: [] };
      row.played += 1;
      if (r.isWinner) row.wins += 1;
      if (r.score !== null) {
        row.scores.push(r.score);
        totalScores.push(r.score);
        const candidate: GameRecord = { score: r.score, playerId: r.playerId, matchId: m.id, playedAt: m.playedAt };
        if (record === null) record = candidate;
        else if (mode === 'highest_wins' && r.score > record.score) record = candidate;
        else if (mode === 'lowest_wins' && r.score < record.score) record = candidate;
      }
      rows.set(r.playerId, row);
    }
  }

  const players: GamePlayerRow[] = [...rows.entries()]
    .map(([playerId, row]) => ({
      playerId,
      played: row.played,
      wins: row.wins,
      winrate: row.played > 0 ? row.wins / row.played : 0,
      avgScore: row.scores.length > 0 ? row.scores.reduce((sum, s) => sum + s, 0) / row.scores.length : null,
      bestScore:
        row.scores.length > 0
          ? mode === 'lowest_wins'
            ? Math.min(...row.scores)
            : Math.max(...row.scores)
          : null,
    }))
    .sort((a, b) => b.wins - a.wins || b.winrate - a.winrate || a.playerId.localeCompare(b.playerId));

  return {
    totalMatches: matches.length,
    players,
    record,
    avgScore: totalScores.length > 0 ? totalScores.reduce((sum, s) => sum + s, 0) / totalScores.length : null,
  };
}

/* ── insights específicos por juego ──────────────────────────────────── */

export interface ColorStat {
  color: string;
  played: number;
  wins: number;
  winrate: number;
}

export interface CatanInsights {
  colors: ColorStat[];
  longestRoad: { hadIt: number; wonWithIt: number };
  largestArmy: { hadIt: number; wonWithIt: number };
}

export function catanInsights(matches: HistoryMatch[]): CatanInsights {
  const colors = new Map<string, { played: number; wins: number }>();
  let hadRoad = 0;
  let wonRoad = 0;
  let hadArmy = 0;
  let wonArmy = 0;
  for (const m of matches) {
    for (const r of m.results) {
      const color = metaString(r.metadata, 'color');
      if (color !== null) {
        const row = colors.get(color) ?? { played: 0, wins: 0 };
        row.played += 1;
        if (r.isWinner) row.wins += 1;
        colors.set(color, row);
      }
      if (metaBool(r.metadata, 'longest_road')) {
        hadRoad += 1;
        if (r.isWinner) wonRoad += 1;
      }
      if (metaBool(r.metadata, 'largest_army')) {
        hadArmy += 1;
        if (r.isWinner) wonArmy += 1;
      }
    }
  }
  return {
    colors: [...colors.entries()]
      .map(([color, row]) => ({
        color,
        played: row.played,
        wins: row.wins,
        winrate: row.played > 0 ? row.wins / row.played : 0,
      }))
      .sort((a, b) => b.played - a.played || b.wins - a.wins || a.color.localeCompare(b.color)),
    longestRoad: { hadIt: hadRoad, wonWithIt: wonRoad },
    largestArmy: { hadIt: hadArmy, wonWithIt: wonArmy },
  };
}

export interface MapStat {
  map: string;
  played: number;
  topPlayerId: string | null;
  topWins: number;
  topWinrate: number;
}

export interface CorporationStat {
  corporation: string;
  wins: number;
  played: number;
}

export interface TerraformingMarsInsights {
  avgGenerations: number | null;
  maps: MapStat[];
  corporations: CorporationStat[];
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function terraformingMarsInsights(matches: HistoryMatch[]): TerraformingMarsInsights {
  const generations: number[] = [];
  const maps = new Map<string, { matchCount: number; players: Map<string, { played: number; wins: number }> }>();
  const corporations = new Map<string, { played: number; wins: number }>();

  for (const m of matches) {
    const gen = metaNumber(m.metadata, 'generations');
    if (gen !== null) generations.push(gen);
    const map = metaString(m.metadata, 'map');
    if (map !== null) {
      const acc = maps.get(map) ?? { matchCount: 0, players: new Map() };
      acc.matchCount += 1;
      for (const r of m.results) {
        const row = acc.players.get(r.playerId) ?? { played: 0, wins: 0 };
        row.played += 1;
        if (r.isWinner) row.wins += 1;
        acc.players.set(r.playerId, row);
      }
      maps.set(map, acc);
    }
    for (const r of m.results) {
      const corporation = metaString(r.metadata, 'corporation');
      if (corporation !== null) {
        const row = corporations.get(corporation) ?? { played: 0, wins: 0 };
        row.played += 1;
        if (r.isWinner) row.wins += 1;
        corporations.set(corporation, row);
      }
    }
  }

  const mapStats: MapStat[] = [...maps.entries()]
    .map(([map, acc]) => {
      let topPlayerId: string | null = null;
      let topWins = 0;
      let topWinrate = 0;
      for (const [playerId, row] of acc.players) {
        const winrate = row.played > 0 ? row.wins / row.played : 0;
        const better =
          row.wins > topWins ||
          (row.wins === topWins && winrate > topWinrate) ||
          (row.wins === topWins && winrate === topWinrate && (topPlayerId === null || playerId.localeCompare(topPlayerId) < 0));
        if (better) {
          topPlayerId = playerId;
          topWins = row.wins;
          topWinrate = winrate;
        }
      }
      return { map, played: acc.matchCount, topPlayerId, topWins, topWinrate };
    })
    .sort((a, b) => b.played - a.played || a.map.localeCompare(b.map));

  const corporationStats: CorporationStat[] = [...corporations.entries()]
    .map(([corporation, row]) => ({ corporation, wins: row.wins, played: row.played }))
    .sort((a, b) => b.wins - a.wins || b.played - a.played || a.corporation.localeCompare(b.corporation));

  return { avgGenerations: mean(generations), maps: mapStats, corporations: corporationStats };
}

export interface SplendorInsights {
  avgWinnerScore: number | null;
  avgWinnerNobles: number | null;
  avgWinnerCards: number | null;
}

export function splendorInsights(matches: HistoryMatch[]): SplendorInsights {
  const winnerScores: number[] = [];
  const nobles: number[] = [];
  const cards: number[] = [];
  for (const m of matches) {
    for (const r of m.results) {
      if (!r.isWinner) continue;
      if (r.score !== null) winnerScores.push(r.score);
      const n = metaNumber(r.metadata, 'nobles_count');
      if (n !== null) nobles.push(n);
      const c = metaNumber(r.metadata, 'cards_count');
      if (c !== null) cards.push(c);
    }
  }
  return {
    avgWinnerScore: mean(winnerScores),
    avgWinnerNobles: mean(nobles),
    avgWinnerCards: mean(cards),
  };
}

/* ── series para gráficos ────────────────────────────────────────────── */

export interface CumulativeWinsSeries {
  /** playedAt de cada partida, en orden cronológico. */
  labels: string[];
  /** Serie por jugador (solo quienes ganaron al menos una vez). */
  players: Array<{ playerId: string; wins: number[] }>;
}

export function buildCumulativeWins(matches: HistoryMatch[]): CumulativeWinsSeries {
  const chrono = [...matches].sort((a, b) => a.playedAt.localeCompare(b.playedAt));
  const totals = new Map<string, number>();
  const series = new Map<string, number[]>();
  const labels: string[] = [];

  for (const m of chrono) {
    labels.push(m.playedAt);
    for (const r of m.results) {
      if (!series.has(r.playerId)) series.set(r.playerId, []);
      totals.set(r.playerId, (totals.get(r.playerId) ?? 0) + (r.isWinner ? 1 : 0));
    }
    for (const [playerId] of series) {
      const arr = series.get(playerId);
      if (arr) arr.push(totals.get(playerId) ?? 0);
    }
  }

  const players = [...series.entries()]
    .filter(([, wins]) => (wins[wins.length - 1] ?? 0) > 0)
    .map(([playerId, wins]) => ({ playerId, wins }))
    .sort(
      (a, b) =>
        (b.wins[b.wins.length - 1] ?? 0) - (a.wins[a.wins.length - 1] ?? 0) || a.playerId.localeCompare(b.playerId),
    );

  return { labels, players };
}

export interface ScoreBin {
  start: number;
  end: number;
  count: number;
}

/** Histograma de puntajes en `binCount` baldes (mínimo 1). */
export function scoreHistogram(scores: number[], binCount = 8): ScoreBin[] {
  if (scores.length === 0) return [];
  const min = Math.min(...scores);
  const max = Math.max(...scores);
  if (min === max) return [{ start: min - 0.5, end: min + 0.5, count: scores.length }];
  const bins = Math.max(1, Math.min(binCount, scores.length));
  const width = (max - min) / bins;
  const out: ScoreBin[] = [];
  for (let i = 0; i < bins; i += 1) {
    const start = min + i * width;
    const end = i === bins - 1 ? max : start + width;
    const count = scores.filter((s) => (i === bins - 1 ? s >= start && s <= end : s >= start && s < end)).length;
    out.push({ start, end, count });
  }
  return out;
}
