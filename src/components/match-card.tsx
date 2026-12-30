/** Card resumen de una partida (lista/historial): ganador resaltado. */
import Link from 'next/link';
import { ChevronRight, Crown } from 'lucide-react';

import type { MatchView } from '../lib/data.ts';
import { displayScore, formatRelative, metaString } from '../lib/utils.ts';
import { PlayerAvatar } from './player-avatar.tsx';

export function MatchCard({
  match,
  group,
}: {
  match: MatchView;
  /** Grupo de la partida, si se quiere mostrar el chip (solo datos públicos). */
  group?: { name: string; icon: string | null; accentColor: string | null };
}) {
  // Dune: resumen compacto — edición y líder con el que ganó la mesa.
  const duneEdition = match.game.slug === 'dune-imperium' ? metaString(match.metadata, 'edition') : null;
  const duneWinnerLeader = (() => {
    if (match.game.slug !== 'dune-imperium') return null;
    const winner = match.results.find((r) => r.isWinner);
    return winner ? metaString(winner.metadata, 'leader') : null;
  })();
  const winners = match.results.filter((r) => r.isWinner);
  const others = match.results.filter((r) => !r.isWinner);
  const withScores = match.game.scoring_mode !== 'winner_only';
  const accent = match.game.accent_color ?? '#f5b642';

  return (
    <Link href={`/matches/${match.id}`} className="card block p-4 transition-colors hover:border-accent/50">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="grid size-10 shrink-0 place-items-center rounded-xl text-xl"
            style={{ backgroundColor: `${accent}2e` }}
          >
            {match.game.icon ?? '🎲'}
          </span>
          <div className="min-w-0">
            <p className="truncate font-semibold leading-tight">{match.game.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {formatRelative(match.playedAt)} · {match.results.length} jugadores
              {duneEdition || duneWinnerLeader ? (
                <>
                  {' · '}
                  <span className="font-semibold text-amber-600 dark:text-amber-400">
                    🏜️ {duneEdition ?? 'Dune'}
                    {duneWinnerLeader ? ` · ganó ${duneWinnerLeader}` : ''}
                  </span>
                </>
              ) : null}
              {group ? (
                <>
                  {' · '}
                  <span
                    className="font-semibold"
                    style={{ color: group.accentColor ?? undefined }}
                  >
                    {group.icon ? `${group.icon} ` : ''}
                    {group.name}
                  </span>
                </>
              ) : null}
            </p>
          </div>
        </div>
        <ChevronRight size={18} strokeWidth={2.5} className="shrink-0 text-muted-foreground" />
      </div>

      <div className="mt-3 space-y-1.5">
        {winners.map((winner) => (
          <div key={winner.id} className="flex items-center gap-2">
            <PlayerAvatar name={winner.player.name} color={winner.player.avatar_color} size="sm" />
            <span className="truncate text-sm font-bold text-accent">
              {winner.player.nickname || winner.player.name}
            </span>
            <Crown size={14} strokeWidth={2.5} className="shrink-0 text-accent" />
            {withScores && winner.score !== null ? (
              <span className="ml-auto shrink-0 text-sm font-bold text-accent">{displayScore(winner.score)}</span>
            ) : null}
          </div>
        ))}
        {others.map((r) => (
          <div key={r.id} className="flex items-center gap-2">
            <span className="grid size-7 shrink-0 place-items-center text-[11px] font-semibold text-muted-foreground">
              {r.rank ?? '·'}°
            </span>
            <span className="truncate text-sm text-muted-foreground">{r.player.nickname || r.player.name}</span>
            {withScores && r.score !== null ? (
              <span className="ml-auto shrink-0 text-sm text-muted-foreground">{displayScore(r.score)}</span>
            ) : null}
          </div>
        ))}
      </div>

      {match.notes ? (
        <p className="mt-2.5 line-clamp-1 text-xs italic text-muted-foreground">{match.notes}</p>
      ) : null}
    </Link>
  );
}
