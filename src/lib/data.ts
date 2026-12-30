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
  /** Grupo de juego (null = partida suelta). */
  groupId: string | null;
  createdAt: string;
  results: MatchResultView[];
}

type MatchesJoinRow = MatchRow & {
  games: Game | null;
  match_results: Array<MatchResultRow & { players: Player | null }>;
};

/** True si el error es «la tabla/columna no existe» (proyecto sin migrar). */
export function isMissingTableError(error: unknown): boolean {
  // supabase-js devuelve los errores de PostgREST como OBJETOS PLANOS
  // ({ code, message, ... }), no como Error: leer ambos formatos.
  const candidate = error as { code?: unknown; message?: unknown };
  const message = error instanceof Error ? error.message : typeof candidate.message === 'string' ? candidate.message : '';
  const code = typeof candidate.code === 'string' ? candidate.code : '';
  return /PGRST205|PGRST200|does not exist|schema cache|Could not find a relationship/i.test(
    `${code} ${message}`,
  );
}

function wrapDbError(error: unknown): never {
  // El error original SIEMPRE al log del servidor: el mensaje amable no
  // alcanza para diagnosticar en producción.
  console.error(
    '[data] error de Supabase:',
    error instanceof Error ? error.message : error,
    typeof (error as { code?: unknown })?.code === 'string' ? `code=${(error as { code: string }).code}` : '',
  );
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
    groupId: row.group_id ?? null,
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
    groupId: m.groupId,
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

/** Líderes de Dune: Imperium usados antes (para sugerir en el autocompletado). */
export function collectDuneLeaders(matches: MatchView[]): string[] {
  const set = new Set<string>();
  for (const m of matches) {
    if (m.game.slug !== 'dune-imperium') continue;
    for (const r of m.results) {
      const leader = metaString(r.metadata, 'leader');
      if (leader !== null) set.add(leader);
    }
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}

/* ── Grupos de juego (v2) ──────────────────────────────────────────────────
 * Todas degradan amablemente si el dueño todavía no corrió
 * supabase/migrate-groups.sql: listas vacías en vez de romper la app.
 */

export interface GroupMembershipView {
  groupId: string;
  slug: string;
  name: string;
  icon: string | null;
  accentColor: string | null;
  description: string | null;
  myRole: 'owner' | 'admin' | 'member';
}

/** Grupos con membresía ACTIVA del jugador (left_at null). */
export async function getActiveGroupsForPlayer(playerId: string): Promise<GroupMembershipView[]> {
  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from('group_members')
    .select('role, left_at, groups ( id, slug, name, icon, accent_color, description )')
    .eq('player_id', playerId)
    .is('left_at', null)
    .order('created_at', { ascending: true });
  if (error) {
    if (isMissingTableError(error)) return [];
    wrapDbError(error);
  }
  const out: GroupMembershipView[] = [];
  for (const row of (data ?? []) as unknown as Array<{
    role: string;
    groups: { id: string; slug: string; name: string; icon: string | null; accent_color: string | null; description: string | null } | null;
  }>) {
    const g = row.groups;
    if (!g) continue;
    out.push({
      groupId: g.id,
      slug: g.slug,
      name: g.name,
      icon: g.icon ?? null,
      accentColor: g.accent_color ?? null,
      description: g.description ?? null,
      myRole: row.role === 'owner' || row.role === 'admin' ? row.role : 'member',
    });
  }
  return out;
}

/** Grupo por slug (o null si no existe). Incluye invite_code: solo servidor. */
export async function getGroupBySlug(slug: string): Promise<{ id: string; slug: string; name: string; icon: string | null; accent_color: string | null; description: string | null; invite_code: string } | null> {
  const db = getSupabaseAdmin();
  const { data, error } = await db.from('groups').select('*').eq('slug', slug).maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    wrapDbError(error);
  }
  return (data as { id: string; slug: string; name: string; icon: string | null; accent_color: string | null; description: string | null; invite_code: string } | null) ?? null;
}

/** Grupo por id (para badges de partida, sin datos sensibles extra). */
export async function getGroupById(id: string): Promise<{ id: string; slug: string; name: string; icon: string | null; accent_color: string | null } | null> {
  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from('groups')
    .select('id, slug, name, icon, accent_color')
    .eq('id', id)
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    wrapDbError(error);
  }
  return (data as { id: string; slug: string; name: string; icon: string | null; accent_color: string | null } | null) ?? null;
}

/** Grupo por código de invitación (landing /groups/join/[code]). */
export async function getGroupByInviteCode(code: string): Promise<{ id: string; slug: string; name: string; icon: string | null; accent_color: string | null; description: string | null } | null> {
  const db = getSupabaseAdmin();
  const { data, error } = await db.from('groups').select('*').eq('invite_code', code).maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    wrapDbError(error);
  }
  return (data as { id: string; slug: string; name: string; icon: string | null; accent_color: string | null; description: string | null } | null) ?? null;
}

/** Cantidad de miembros activos por grupo (para las cards). */
export async function countActiveMembers(groupIds: string[]): Promise<Record<string, number>> {
  if (groupIds.length === 0) return {};
  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from('group_members')
    .select('group_id')
    .in('group_id', groupIds)
    .is('left_at', null);
  if (error) {
    if (isMissingTableError(error)) return {};
    wrapDbError(error);
  }
  const out: Record<string, number> = {};
  for (const row of (data ?? []) as unknown as Array<{ group_id: string }>) {
    out[row.group_id] = (out[row.group_id] ?? 0) + 1;
  }
  return out;
}

/** Miembros ACTIVOS de un grupo (left_at null), con su perfil. */
export async function getActiveGroupMembers(groupId: string): Promise<Array<{ playerId: string; role: string; joinedAt: string; player: Player }>> {
  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from('group_members')
    .select('player_id, role, created_at, players ( * )')
    .eq('group_id', groupId)
    .is('left_at', null)
    .order('created_at', { ascending: true });
  if (error) {
    if (isMissingTableError(error)) return [];
    wrapDbError(error);
  }
  const out: Array<{ playerId: string; role: string; joinedAt: string; player: Player }> = [];
  for (const row of (data ?? []) as unknown as Array<{ player_id: string; role: string; created_at: string; players: Player | null }>) {
    if (!row.players) continue;
    out.push({ playerId: row.player_id, role: row.role, joinedAt: row.created_at, player: row.players });
  }
  return out;
}

/**
 * Membresías (activas o pasadas) del jugador, para «Juega en:» y para saber
 * qué grupos comparte un visitante con el perfil que está mirando.
 */
export async function getGroupMembershipsOfPlayer(playerId: string): Promise<Array<{ groupId: string; slug: string; name: string; icon: string | null; accentColor: string | null; leftAt: string | null }>> {
  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from('group_members')
    .select('left_at, groups ( id, slug, name, icon, accent_color )')
    .eq('player_id', playerId)
    .order('created_at', { ascending: true });
  if (error) {
    if (isMissingTableError(error)) return [];
    wrapDbError(error);
  }
  const out: Array<{ groupId: string; slug: string; name: string; icon: string | null; accentColor: string | null; leftAt: string | null }> = [];
  for (const row of (data ?? []) as unknown as Array<{ left_at: string | null; groups: { id: string; slug: string; name: string; icon: string | null; accent_color: string | null } | null }>) {
    const g = row.groups;
    if (!g) continue;
    out.push({ groupId: g.id, slug: g.slug, name: g.name, icon: g.icon ?? null, accentColor: g.accent_color ?? null, leftAt: row.left_at ?? null });
  }
  return out;
}
