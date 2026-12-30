import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { MatchForm, type MatchFormInitial } from '@/components/match-form.tsx';
import { PageHeader } from '@/components/ui.tsx';
import { requireAuthorizedPlayer } from '@/lib/auth.ts';
import {
  collectCorporations,
  collectDuneLeaders,
  getActiveGroupMembers,
  getActiveGroupsForPlayer,
  getGames,
  getMatchById,
  getMatches,
  getPlayers,
} from '@/lib/data.ts';
import { formatDateTime, isoToDatetimeLocal } from '@/lib/utils.ts';

export const metadata: Metadata = { title: 'Editar partida' };

export default async function EditMatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const match = await getMatchById(id);
  if (!match) notFound();

  const session = await requireAuthorizedPlayer();
  const [games, players, matches, activeGroups] = await Promise.all([
    getGames(),
    getPlayers({ includeInactive: true }),
    getMatches(),
    getActiveGroupsForPlayer(session.player.id),
  ]);
  const corporations = collectCorporations(matches);
  const duneKnownLeaders = collectDuneLeaders(matches);

  const groupMembers: Record<string, string[]> = {};
  for (const group of activeGroups) {
    const members = await getActiveGroupMembers(group.groupId);
    groupMembers[group.groupId] = members.map((m) => m.playerId);
  }

  const initial: MatchFormInitial = {
    matchId: match.id,
    gameId: match.gameId,
    groupId: match.groupId,
    playedAt: isoToDatetimeLocal(match.playedAt),
    notes: match.notes ?? '',
    matchMetadata: match.metadata,
    results: match.results.map((r) => ({
      playerId: r.playerId,
      score: r.score,
      isWinner: r.isWinner,
      metadata: r.metadata,
    })),
  };

  return (
    <div>
      <PageHeader
        title="Editar partida"
        subtitle={`${match.game.icon ?? '🎲'} ${match.game.name} · ${formatDateTime(match.playedAt)}`}
      />
      <MatchForm
        games={games}
        players={players}
        corporations={corporations}
        groups={activeGroups.map((g) => ({ id: g.groupId, name: g.name, icon: g.icon, accentColor: g.accentColor }))}
        groupMembers={groupMembers}
        duneKnownLeaders={duneKnownLeaders}
        initial={initial}
      />
    </div>
  );
}
