import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { Dices } from 'lucide-react';

import { MatchCard } from '@/components/match-card.tsx';
import { MatchFilters } from '@/components/match-filters.tsx';
import { EmptyState, PageHeader } from '@/components/ui.tsx';
import { getGames, getMatches, getPlayers } from '@/lib/data.ts';

export const metadata: Metadata = { title: 'Historial' };

export default async function MatchesPage({
  searchParams,
}: {
  searchParams: Promise<{ game?: string; player?: string }>;
}) {
  const sp = await searchParams;
  const [matches, games, players] = await Promise.all([
    getMatches(),
    getGames(),
    getPlayers({ includeInactive: true }),
  ]);

  const filtered = matches.filter((m) => {
    const byGame = !sp.game || m.game.slug === sp.game;
    const byPlayer = !sp.player || m.results.some((r) => r.playerId === sp.player);
    return byGame && byPlayer;
  });

  return (
    <div>
      <PageHeader
        title="Historial"
        subtitle={
          matches.length === 0
            ? 'Todavía no hay partidas registradas.'
            : `${matches.length} ${matches.length === 1 ? 'partida registrada' : 'partidas registradas'}`
        }
        action={
          <Link href="/matches/new" className="btn btn-primary btn-sm">
            + Registrar
          </Link>
        }
      />

      {matches.length > 0 ? (
        <Suspense fallback={null}>
          <MatchFilters games={games} players={players} />
        </Suspense>
      ) : null}

      {filtered.length > 0 ? (
        <div className="space-y-3">
          {filtered.map((m) => (
            <MatchCard key={m.id} match={m} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={Dices}
          title={matches.length === 0 ? 'Todavía no hay partidas' : 'Nada con esos filtros'}
          description={
            matches.length === 0
              ? 'Cargá la primera partida del grupo: después de eso, acá queda todo el historial.'
              : 'Probá con otro juego o jugador, o mirá el historial completo.'
          }
          action={
            matches.length === 0 ? (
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
