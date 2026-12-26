import type { Metadata } from 'next';
import Link from 'next/link';
import { Users } from 'lucide-react';

import { GamesList } from '@/components/games-list.tsx';
import { PageHeader } from '@/components/ui.tsx';
import { getGames, getMatches } from '@/lib/data.ts';

export const metadata: Metadata = { title: 'Juegos' };

export default async function GamesPage() {
  const [games, matches] = await Promise.all([getGames(), getMatches()]);
  const matchCounts: Record<string, number> = {};
  for (const m of matches) matchCounts[m.gameId] = (matchCounts[m.gameId] ?? 0) + 1;

  return (
    <div>
      <PageHeader
        title="Juegos"
        subtitle="La biblioteca del grupo: qué se juega y cómo se gana."
        action={
          <Link href="/players" className="btn btn-ghost btn-sm">
            <Users size={14} strokeWidth={2.5} /> Jugadores
          </Link>
        }
      />
      <GamesList games={games} matchCounts={matchCounts} />
    </div>
  );
}
