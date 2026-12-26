import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { MatchForm, type MatchFormInitial } from '@/components/match-form.tsx';
import { PageHeader } from '@/components/ui.tsx';
import { collectCorporations, getGames, getMatchById, getMatches, getPlayers } from '@/lib/data.ts';
import { formatDateTime, isoToDatetimeLocal } from '@/lib/utils.ts';

export const metadata: Metadata = { title: 'Editar partida' };

export default async function EditMatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const match = await getMatchById(id);
  if (!match) notFound();

  const [games, players, matches] = await Promise.all([
    getGames(),
    getPlayers({ includeInactive: true }),
    getMatches(),
  ]);
  const corporations = collectCorporations(matches);

  const initial: MatchFormInitial = {
    matchId: match.id,
    gameId: match.gameId,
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
      <MatchForm games={games} players={players} corporations={corporations} initial={initial} />
    </div>
  );
}
