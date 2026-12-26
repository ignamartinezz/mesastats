import 'server-only';

import type { Game, MatchResultRow, MatchRow, Player } from '../types/database.ts';
import type { HistoryMatch } from './stats.ts';
import { getSupabaseAdmin } from './supabase.ts';
import { MissingSetupError, metaString } from './utils.ts';

/**
 * Capa de acceso a datos (solo servidor). Devuelve vistas planas y
 * verificadas; los errores de Supabase se traducen a mensajes útiles.
 */

export interface MatchResultView {
  id: string;
  playerId: string;
  score: number | null;
  rank: number | null;
  isWinner: boolean;
  metadata: Record<string, unknown> | null;
  player: Player;
}

export interface MatchView {
  id: string;
  gameId: string;
  game: Game;
  playedAt: string;
  notes: string | null;
  metadata: Record<string, unknown> | null;
  boardImageUrl: string | null;
  recordedByPlayerId: string | null;
  createdAt: string;
  results: MatchResultView[];
}

type MatchesJoinRow = MatchRow & {
  games: Game | null;
  match_results: Array<MatchResultRow & { players: Player | null }>;
};

/** True si el error es «la tabla/relación no existe» (proyecto sin migrar). */
export function isMissingTableError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  const code = typeof (error as { code?: unknown })?.code === 'string' ? (error as { code: string }).code : '';
  return /PGRST205|does not exist|schema cache|Could not find a relationship/i.test(`${code} ${message}`);
}

function wrapDbError(error: unknown): never {
  if (isMissingTableError(error)) {
    const detail = error instanceof Error ? error.message.slice(0, 60) : 'esquema incompleto';
    throw new MissingSetupError(detail);
  }
  throw new Error('No pudimos conectar con la base de datos. Probá de nuevo en un momento.');
}

export async function getPlayers(options: { includeInactive?: boolean } = {}): Promise<Player[]> {
  const db = getSupabaseAdmin();
  let query = db.from('players').select('*').order('name', { ascending: true });
  if (!options.includeInactive) query = query.eq('is_active', true);
  const { data, error } = await query;
  if (error) wrapDbError(error);
  return (data ?? []) as Player[];
}

export async function getGames(): Promise<Game[]> {
  const db = getSupabaseAdmin();
  const { data, error } = await db.from('games').select('*').order('name', { ascending: true });
  if (error) wrapDbError(error);
  return (data ?? []) as Game[];
}

export async function getMatches(options: { limit?: number } = {}): Promise<MatchView[]> {
  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from('matches')
    .select('*, games (*), match_results (*, players (*))')
    .order('played_at', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(options.limit ?? 500);
  if (error) wrapDbError(error);
  return ((data ?? []) as unknown as MatchesJoinRow[])
    .map((row) => toMatchView(row))
    .filter((view): view is MatchView => view !== null);
}

export async function getMatchById(id: string): Promise<MatchView | null> {
  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from('matches')
    .select('*, games (*), match_results (*, players (*))')
    .eq('id', id)
    .maybeSingle();
  if (error) wrapDbError(error);
  if (!data) return null;
  return toMatchView(data as unknown as MatchesJoinRow);
}

function toMatchView(row: MatchesJoinRow): MatchView | null {
  const game = row.games;
  if (!game) return null;
  const results: MatchResultView[] = (row.match_results ?? [])
    .map((r) => {
      const player = r.players;
      if (!player) return null;
      return {
        id: r.id,
        playerId: r.player_id,
        score: r.score === null ? null : Number(r.score),
        rank: r.rank ?? null,
        isWinner: r.is_winner,
        metadata: (r.metadata ?? null) as Record<string, unknown> | null,
        player,
      };
    })
    .filter((r): r is MatchResultView => r !== null)
    .sort(
      (a, b) =>
        (a.rank ?? 99) - (b.rank ?? 99) ||
        (b.score ?? -Infinity) - (a.score ?? -Infinity) ||
        a.player.name.localeCompare(b.player.name),
    );
  return {
    id: row.id,
    gameId: row.game_id,
    game,
    playedAt: row.played_at,
    notes: row.notes ?? null,
    metadata: (row.metadata ?? null) as Record<string, unknown> | null,
    boardImageUrl: row.board_image_url ?? null,
    recordedByPlayerId: row.recorded_by_player_id ?? null,
    createdAt: row.created_at,
    results,
  };
}

/** Pasa de vistas (con joins) al formato plano de stats.ts. */
export function toHistoryMatches(matches: MatchView[]): HistoryMatch[] {
  return matches.map((m) => ({
    id: m.id,
    gameId: m.gameId,
    playedAt: m.playedAt,
    scoringMode: m.game.scoring_mode,
    metadata: m.metadata,
    results: m.results.map((r) => ({
      playerId: r.playerId,
      score: r.score,
      rank: r.rank,
      isWinner: r.isWinner,
      metadata: r.metadata,
    })),
  }));
}

/** Corporaciones ya cargadas por juego (para el autocompletado de TM). */
export function collectCorporations(matches: MatchView[]): Record<string, string[]> {
  const perGame = new Map<string, Set<string>>();
  for (const m of matches) {
    if (m.game.slug !== 'terraforming-mars') continue;
    const set = perGame.get(m.gameId) ?? new Set<string>();
    for (const r of m.results) {
      const corporation = metaString(r.metadata, 'corporation');
      if (corporation !== null) set.add(corporation);
    }
    perGame.set(m.gameId, set);
  }
  const out: Record<string, string[]> = {};
  for (const [gameId, set] of perGame) out[gameId] = [...set].sort((a, b) => a.localeCompare(b));
  return out;
}
