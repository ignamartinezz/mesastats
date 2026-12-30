/**
 * Detalle de una partida de Dune: Imperium (server component, sin estado).
 * Tolerante a partidas mínimas: solo con PV se ve perfecto; cada dato extra
 * (color, líder, alianzas, extras, desempate) aparece solo si está.
 */
import { Crown, Landmark, Swords } from 'lucide-react';

import { cn, displayScore } from '../../../lib/utils.ts';
import type { DuneMatchDetailProps, DuneMatchDetailResult } from '../../../types/dune-imperium.ts';
import { Badge, Card } from '../../ui.tsx';
import { DUNE_COLOR_HEX, DUNE_FACTION_SHORT, DUNE_TIEBREAK_LABELS } from './constants.ts';

/** Orden por rank (nulls al final), desempatado por PV; estable entre iguales. */
function byRank(a: DuneMatchDetailResult, b: DuneMatchDetailResult): number {
  const rankA = a.rank ?? Number.POSITIVE_INFINITY;
  const rankB = b.rank ?? Number.POSITIVE_INFINITY;
  if (rankA !== rankB) return rankA - rankB;
  const scoreA = a.score ?? Number.NEGATIVE_INFINITY;
  const scoreB = b.score ?? Number.NEGATIVE_INFINITY;
  return scoreB - scoreA;
}

export function DuneMatchDetail({ matchMetadata, results, decidedByTiebreak }: DuneMatchDetailProps) {
  const ordered = [...results].sort(byRank);
  const edition = matchMetadata?.edition;
  const expansions = matchMetadata?.expansions ?? [];
  const rounds = matchMetadata?.rounds;
  const hasBadges = edition !== undefined || expansions.length > 0 || rounds !== undefined;

  return (
    <Card>
      {hasBadges ? (
        <div className="flex flex-wrap gap-1.5">
          {edition !== undefined ? <Badge tone="accent">{edition}</Badge> : null}
          {expansions.map((expansion) => (
            <Badge key={expansion} tone="neutral">
              {expansion}
            </Badge>
          ))}
          {rounds !== undefined ? (
            <Badge tone="neutral">{rounds === 1 ? '1 ronda' : `${rounds} rondas`}</Badge>
          ) : null}
        </div>
      ) : null}

      <ol className={cn('divide-y divide-border', hasBadges && 'mt-3')}>
        {ordered.map((result) => {
          const meta = result.metadata;
          const leader = meta?.leader?.trim() ?? '';
          const color = meta?.color;
          const alliances = meta?.alliances ?? [];
          const hasExtras = alliances.length > 0 || meta?.swordmaster === true || meta?.high_council === true;
          // Recursos de desempate: solo si la partida se definió así.
          const tbParts = decidedByTiebreak
            ? DUNE_TIEBREAK_LABELS.flatMap(({ key, label }) => {
                const amount = meta?.tiebreakers?.[key];
                return amount === undefined ? [] : [`${label} ${amount}`];
              })
            : [];
          return (
            <li
              key={result.playerId}
              className={cn(
                'flex items-center gap-3 py-2.5 first:pt-0 last:pb-0',
                result.isWinner && 'bg-accent/8',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold',
                  result.isWinner ? 'bg-accent/20 text-accent' : 'bg-muted text-muted-foreground',
                )}
              >
                {result.isWinner ? (
                  <Crown size={14} strokeWidth={2.5} />
                ) : result.rank === null ? (
                  '·'
                ) : (
                  `${result.rank}°`
                )}
              </span>

              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    'flex items-center gap-1.5 truncate font-semibold leading-tight',
                    result.isWinner && 'text-accent',
                  )}
                >
                  {color !== undefined ? (
                    <span
                      aria-hidden="true"
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: DUNE_COLOR_HEX[color] }}
                    />
                  ) : null}
                  <span className="truncate">{result.playerName}</span>
                </p>
                {leader !== '' ? (
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">Líder: {leader}</p>
                ) : null}
                {hasExtras ? (
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    {alliances.map((faction) => (
                      <Badge key={faction} tone="neutral" title={faction}>
                        {DUNE_FACTION_SHORT[faction]}
                      </Badge>
                    ))}
                    {meta?.swordmaster === true ? (
                      <Badge tone="warning" title="Maestro de Espadas">
                        <Swords size={11} strokeWidth={2.5} />
                        Maestro de Espadas
                      </Badge>
                    ) : null}
                    {meta?.high_council === true ? (
                      <Badge tone="warning" title="Alto Consejo">
                        <Landmark size={11} strokeWidth={2.5} />
                        Alto Consejo
                      </Badge>
                    ) : null}
                  </div>
                ) : null}
                {tbParts.length > 0 ? (
                  <p className="mt-1 text-[11px] tabular-nums text-muted-foreground">{tbParts.join(' · ')}</p>
                ) : null}
              </div>

              <span
                className={cn('shrink-0 text-2xl font-extrabold tabular-nums', result.isWinner && 'text-accent')}
              >
                {displayScore(result.score)}
              </span>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
