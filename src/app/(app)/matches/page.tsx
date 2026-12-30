import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { Dices } from 'lucide-react';

import { MatchCard } from '@/components/match-card.tsx';
import { MatchFilters } from '@/components/match-filters.tsx';
import { EmptyState, PageHeader } from '@/components/ui.tsx';
import { getGames, getPlayers } from '@/lib/data.ts';
import { loadScopedView } from '@/lib/scope.ts';

export const metadata: Metadata = { title: 'Historial' };
export const dynamic = 'force-dynamic';

export default async function MatchesPage({
  searchParams,
}: {
  searchParams: Promise<{ game?: string; player?: string; scope?: string }>;
}) {
  const sp = await searchParams;
  const view = await loadScopedView(sp.scope);
  const { allMatches, scopedMatches, activeGroups, scope } = view;
  const [games, players] = await Promise.all([getGames(), getPlayers({ includeInactive: true })]);

  const activeGroup =
    scope !== 'all' && scope !== 'standalone' ? activeGroups.find((g) => g.groupId === scope.groupId) : undefined;

  const filtered = scopedMatches.filter((m) => {
    const byGame = !sp.game || m.game.slug === sp.game;
    const byPlayer = !sp.player || m.results.some((r) => r.playerId === sp.player);
    return byGame && byPlayer;
  });

  const groupsById = new Map(activeGroups.map((g) => [g.groupId, g]));

  const subtitle = activeGroup
    ? `Historial de «${activeGroup.name}» (${scopedMatches.length} ${scopedMatches.length === 1 ? 'partida' : 'partidas'})`
    : scope === 'standalone'
      ? `Partidas sueltas, sin grupo (${scopedMatches.length})`
      : allMatches.length === 0
        ? 'Todavía no hay partidas registradas.'
        : `${allMatches.length} ${allMatches.length === 1 ? 'partida registrada' : 'partidas registradas'}${scopedMatches.length !== allMatches.length ? ` · mostrando ${scopedMatches.length}` : ''}`;

  return (
    <div>
      <PageHeader
        title="Historial"
        subtitle={subtitle}
        action={
          <Link
            href={`/matches/new${activeGroup ? `?scope=${activeGroup.groupId}` : ''}`}
            className="btn btn-primary btn-sm"
          >
            + Registrar
          </Link>
        }
      />

      {allMatches.length > 0 ? (
        <Suspense fallback={null}>
          <MatchFilters games={games} players={players} />
        </Suspense>
      ) : null}

      {filtered.length > 0 ? (
        <div className="space-y-3">
          {filtered.map((m) => {
            const g = m.groupId ? groupsById.get(m.groupId) : undefined;
            return (
              <MatchCard
                key={m.id}
                match={m}
                group={g ? { name: g.name, icon: g.icon, accentColor: g.accentColor } : undefined}
              />
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon={Dices}
          title={scopedMatches.length === 0 ? 'Nada en este alcance' : 'Nada con esos filtros'}
          description={
            allMatches.length === 0
              ? 'Cargá la primera partida del grupo: después de eso, acá queda todo el historial.'
              : scopedMatches.length === 0
                ? activeGroup
                  ? `Todavía no hay partidas en «${activeGroup.name}».`
                  : 'Todavía no hay partidas sueltas: las que registres sin grupo quedan acá.'
                : 'Probá con otro juego o jugador, o mirá el historial completo.'
          }
          action={
            allMatches.length === 0 ? (
              <Link href="/matches/new" className="btn btn-primary">
                Cargar la primera partida
              </Link>
            ) : (
              <Link href="/matches" className="btn btn-primary">
                Ver todas
              </Link>
            )
          }
        />
      )}
    </div>
  );
}
