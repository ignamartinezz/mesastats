import 'server-only';

import { requireAuthorizedPlayer } from './auth.ts';
import {
  getActiveGroupsForPlayer,
  getMatches,
  toHistoryMatches,
  type MatchView,
} from './data.ts';
import { resolveStatsScope } from './groups.ts';
import { applyStatsScope, type HistoryMatch } from './stats.ts';

/**
 * Resolución del alcance activo (selector de grupos) compartido por Inicio,
 * Historial y Estadísticas: lee ?scope=, valida que el groupId pertenezca a
 * un grupo ACTIVO del usuario (si no, cae a 'all') y devuelve tanto las
 * vistas completas como el formato plano de stats ya filtradas.
 */
export interface ScopedView {
  session: Awaited<ReturnType<typeof requireAuthorizedPlayer>>;
  /** Todas las partidas (sin filtrar). */
  allMatches: MatchView[];
  /** Partidas dentro del alcance activo. */
  scopedMatches: MatchView[];
  /** HistoryMatch dentro del alcance (para leaderboard/insights). */
  scopedHistory: HistoryMatch[];
  /** Grupos activos del usuario (para el switcher y las validaciones). */
  activeGroups: Awaited<ReturnType<typeof getActiveGroupsForPlayer>>;
  scope: 'all' | 'standalone' | { groupId: string };
}

/** Filtro de vistas espejo de applyStatsScope (HistoryMatch). */
export function filterMatchesForScope(
  matches: MatchView[],
  scope: 'all' | 'standalone' | { groupId: string },
): MatchView[] {
  if (scope === 'standalone') return matches.filter((m) => m.groupId == null);
  if (scope === 'all') return matches;
  return matches.filter((m) => m.groupId === scope.groupId);
}

export async function loadScopedView(scopeParam: string | undefined): Promise<ScopedView> {
  const session = await requireAuthorizedPlayer();
  const [allMatches, activeGroups] = await Promise.all([
    getMatches(),
    getActiveGroupsForPlayer(session.player.id),
  ]);
  const scope = resolveStatsScope(
    scopeParam,
    activeGroups.map((g) => g.groupId),
  );
  const scopedMatches = filterMatchesForScope(allMatches, scope);
  const scopedHistory = applyStatsScope(toHistoryMatches(allMatches), scope);
  return { session, allMatches, scopedMatches, scopedHistory, activeGroups, scope };
}

/** Ítem del switcher: 'all', 'standalone' o el id de un grupo activo. */
export interface ScopeOption {
  scope: string;
  label: string;
  icon: string | null;
  accentColor: string | null;
}
