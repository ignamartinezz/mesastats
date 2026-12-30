import type { Metadata } from 'next';
import Link from 'next/link';
import { Gamepad2 } from 'lucide-react';

import { PlayersList } from '@/components/players-list.tsx';
import { PageHeader } from '@/components/ui.tsx';
import { requireAuthorizedPlayer } from '@/lib/auth.ts';
import { getMatches, getPlayers, toHistoryMatches } from '@/lib/data.ts';
import { computeLeaderboard } from '@/lib/stats.ts';

export const metadata: Metadata = { title: 'Jugadores' };

export default async function PlayersPage() {
  const session = await requireAuthorizedPlayer();
  const [players, matches] = await Promise.all([
    getPlayers({ includeInactive: true }),
    getMatches(),
  ]);
  const leaderboard = computeLeaderboard(toHistoryMatches(matches));
  const activeAdminCount = players.filter((p) => p.role === 'admin' && p.is_active).length;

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
      <PlayersList
        players={players}
        leaderboard={leaderboard}
        viewerPlayerId={session.player.id}
        viewerIsAdmin={session.isAdmin}
        activeAdminCount={activeAdminCount}
      />
    </div>
  );
}
