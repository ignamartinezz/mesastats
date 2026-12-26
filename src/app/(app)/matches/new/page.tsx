import type { Metadata } from 'next';
import Link from 'next/link';
import { Gamepad2 } from 'lucide-react';

import { MatchForm } from '@/components/match-form.tsx';
import { EmptyState, PageHeader } from '@/components/ui.tsx';
import { collectCorporations, getGames, getMatches, getPlayers } from '@/lib/data.ts';

export const metadata: Metadata = { title: 'Registrar partida' };

export default async function NewMatchPage() {
  const [games, players, matches] = await Promise.all([getGames(), getPlayers(), getMatches()]);
  const corporations = collectCorporations(matches);

  return (
    <div>
      <PageHeader title="Registrar partida" subtitle="Cuatro pasos rápidos y la mesa queda en el historial." />
      {games.length === 0 ? (
        <EmptyState
          icon={Gamepad2}
          title="Todavía no hay juegos cargados"
          description="Creá el primer juego (nombre, ícono y cómo se gana) para poder registrar partidas."
          action={
            <Link href="/games" className="btn btn-primary">
              Ir a Juegos
            </Link>
          }
        />
      ) : (
        <MatchForm games={games} players={players} corporations={corporations} />
      )}
    </div>
  );
}
