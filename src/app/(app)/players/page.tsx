import type { Metadata } from 'next';
import Link from 'next/link';
import { Gamepad2 } from 'lucide-react';

import { PlayersList } from '@/components/players-list.tsx';
import { PageHeader } from '@/components/ui.tsx';
import { getMatches, getPlayers, toHistoryMatches } from '@/lib/data.ts';
import { computeLeaderboard } from '@/lib/stats.ts';

export const metadata: Metadata = { title: 'Jugadores' };

export default async function PlayersPage() {
  const [players, matches] = await Promise.all([
    getPlayers({ includeInactive: true }),
    getMatches(),
  ]);
  const leaderboard = computeLeaderboard(toHistoryMatches(matches));

  return (
    <div>
      <PageHeader
        title="Jugadores"
        subtitle="Quiénes son y cómo les va en las mesas."
        action={
          <Link href="/games" className="btn btn-ghost btn-sm">
            <Gamepad2 size={14} strokeWidth={2.5} /> Juegos
          </Link>
        }
      />
      <PlayersList players={players} leaderboard={leaderboard} />
    </div>
  );
}
