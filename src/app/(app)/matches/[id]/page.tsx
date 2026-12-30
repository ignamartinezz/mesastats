import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Crown, Pencil } from 'lucide-react';

import { DeleteMatchButton } from '@/components/delete-match-button.tsx';
import { MatchGroupAssign } from '@/components/groups/MatchGroupAssign.tsx';
import { DuneMatchDetail } from '@/components/games/dune-imperium/DuneMatchDetail.tsx';
import { Badge } from '@/components/ui.tsx';
import { PlayerAvatar } from '@/components/player-avatar.tsx';
import { requireAuthorizedPlayer } from '@/lib/auth.ts';
import { getActiveGroupsForPlayer, getGroupById } from '@/lib/data.ts';
import { getGameFormConfig, CATAN_COLORS } from '@/lib/games.ts';
import { duneMatchMetadataSchema, duneResultMetadataSchema, type DuneMatchDetailResult } from '@/types/dune-imperium.ts';
import { canEditMatch } from '@/lib/security.ts';
import { getMatchById } from '@/lib/data.ts';
import { displayScore, formatDateTime, metaBool, metaNumber, metaString } from '@/lib/utils.ts';
import type { MatchResultView } from '@/lib/data.ts';

export const metadata: Metadata = { title: 'Partida' };

function colorLabel(hex: string): string {
  return CATAN_COLORS.find((c) => c.value === hex)?.label ?? hex;
}

function ResultChips({ result }: { result: MatchResultView }) {
  const chips: Array<{ key: string; node: React.ReactNode }> = [];
  const color = metaString(result.metadata, 'color');
  if (color) {
    chips.push({
      key: 'color',
      node: (
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-full ring-1 ring-white/30" style={{ backgroundColor: color }} />
          {colorLabel(color)}
        </span>
      ),
    });
  }
  const corporation = metaString(result.metadata, 'corporation');
  if (corporation) chips.push({ key: 'corp', node: <span>🏷️ {corporation}</span> });
  if (metaBool(result.metadata, 'longest_road')) {
    chips.push({ key: 'road', node: <span>🛣️ Ruta más larga</span> });
  }
  if (metaBool(result.metadata, 'largest_army')) {
    chips.push({ key: 'army', node: <span>⚔️ Ejército más grande</span> });
  }
  const strategy = metaString(result.metadata, 'strategy');
  if (strategy) chips.push({ key: 'strategy', node: <span className="italic">«{strategy}»</span> });
  const cards = metaNumber(result.metadata, 'cards_count');
  if (cards !== null) chips.push({ key: 'cards', node: <span>🃏 {cards} cartas</span> });
  const nobles = metaNumber(result.metadata, 'nobles_count');
  if (nobles !== null) chips.push({ key: 'nobles', node: <span>👑 {nobles} nobles</span> });

  if (chips.length === 0) return null;
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {chips.map((chip) => (
        <Badge key={chip.key} tone={chip.key === 'road' || chip.key === 'army' ? 'accent' : 'neutral'}>
          {chip.node}
        </Badge>
      ))}
    </div>
  );
}

export default async function MatchDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const match = await getMatchById(id);
  if (!match) notFound();

  const config = getGameFormConfig(match.game.slug);
  const withScores = match.game.scoring_mode !== 'winner_only';
  const accent = match.game.accent_color ?? '#f5b642';

  // Edita quien la registró (o un admin); elimina solo un admin.
  const session = await requireAuthorizedPlayer();
  const canEdit = canEditMatch(
    { playerId: session.player.id, role: session.isAdmin ? 'admin' : 'member' },
    { recordedByPlayerId: match.recordedByPlayerId ?? null },
  );
  const matchGroup = match.groupId ? await getGroupById(match.groupId) : null;
  const activeGroups = await getActiveGroupsForPlayer(session.player.id);

  const matchBadges: React.ReactNode[] = [];
  for (const field of config.matchFields) {
    if (field.kind === 'boolean') {
      if (metaBool(match.metadata, field.key)) {
        matchBadges.push(<Badge key={field.key} tone="accent">{field.label}</Badge>);
      }
    } else if (field.kind === 'select' || field.kind === 'text' || field.kind === 'autocomplete') {
      const value = metaString(match.metadata, field.key);
      if (value) {
        matchBadges.push(
          <Badge key={field.key}>
            {field.label}: {field.kind === 'select' ? (field.options?.find((o) => o.value === value)?.label ?? value) : value}
          </Badge>,
        );
      }
    } else {
      const value = metaNumber(match.metadata, field.key);
      if (value !== null) matchBadges.push(<Badge key={field.key}>{field.label}: {formatNumberSafe(value)}</Badge>);
    }
  }

  // Dune: Imperium → visualización dedicada en vez de los chips genéricos.
  const isDune = match.game.slug === 'dune-imperium';
  const duneMatchMeta = duneMatchMetadataSchema.safeParse(match.metadata ?? {});
  const duneResults: DuneMatchDetailResult[] = match.results.map((result) => {
    const parsed = duneResultMetadataSchema.safeParse(result.metadata ?? {});
    return {
      playerId: result.playerId,
      playerName: result.player?.nickname || result.player?.name || 'Jugador',
      score: result.score,
      isWinner: result.isWinner,
      rank: result.rank,
      metadata: parsed.success ? parsed.data : null,
    };
  });
  // ¿La partida se definió por desempate? Empate en el PV top + recursos cargados.
  const duneScores = match.results.map((r) => r.score).filter((score): score is number => score !== null);
  const duneTopScore = duneScores.length > 0 ? Math.max(...duneScores) : null;
  const duneTiedAtTop =
    duneTopScore !== null && match.results.filter((r) => r.score === duneTopScore).length >= 2;
  const duneDecidedByTiebreak =
    duneTiedAtTop &&
    duneResults.some(
      (r) => r.score === duneTopScore && Object.values(r.metadata?.tiebreakers ?? {}).some((v) => v !== undefined),
    );

  return (
    <div className="space-y-4">
      <div className="card overflow-hidden p-0">
        <div className="flex items-center gap-3 p-4" style={{ backgroundColor: `${accent}17` }}>
          <span
            className="grid size-12 shrink-0 place-items-center rounded-2xl text-2xl"
            style={{ backgroundColor: `${accent}33` }}
          >
            {match.game.icon ?? '🎲'}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-extrabold leading-tight">{match.game.name}</h1>
            <p className="truncate text-xs text-muted-foreground">
              {formatDateTime(match.playedAt)} · {match.results.length} jugadores
              {matchGroup ? (
                <>
                  {' · '}
                  <span className="font-semibold" style={{ color: matchGroup.accent_color ?? undefined }}>
                    {matchGroup.icon ? `${matchGroup.icon} ` : ''}
                    {matchGroup.name}
                  </span>
                </>
              ) : null}
            </p>
          </div>
        </div>

        {isDune ? (
          <DuneMatchDetail
            matchMetadata={duneMatchMeta.success ? duneMatchMeta.data : null}
            results={duneResults}
            decidedByTiebreak={duneDecidedByTiebreak}
          />
        ) : (
          <>
            {matchBadges.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 border-t border-border p-3">{matchBadges}</div>
            ) : null}

            <ol>
          {match.results.map((result) => (
            <li
              key={result.id}
              className={`flex items-start gap-3 border-t border-border p-4 ${result.isWinner ? 'bg-accent/8' : ''}`}
            >
              <span
                className={`grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold ${
                  result.isWinner ? 'bg-accent/20 text-accent' : 'bg-muted text-muted-foreground'
                }`}
              >
                {result.isWinner ? <Crown size={14} strokeWidth={2.5} /> : `${result.rank ?? '·'}°`}
              </span>
              <PlayerAvatar name={result.player.name} color={result.player.avatar_color} />
              <div className="min-w-0 flex-1">
                <p className={`truncate font-semibold leading-tight ${result.isWinner ? 'text-accent' : ''}`}>
                  {result.player.nickname || result.player.name}
                </p>
                <ResultChips result={result} />
              </div>
              {withScores && result.score !== null ? (
                <span className={`shrink-0 text-base font-bold ${result.isWinner ? 'text-accent' : ''}`}>
                  {displayScore(result.score)}
                </span>
              ) : null}
            </li>
          ))}
            </ol>
          </>
        )}
      </div>

      {match.notes ? (
        <div className="card p-4">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Notas</p>
          <p className="whitespace-pre-wrap text-sm leading-relaxed">{match.notes}</p>
        </div>
      ) : null}

      {match.boardImageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={match.boardImageUrl}
          alt="Foto del tablero"
          className="card w-full object-contain p-2"
        />
      ) : null}

      <div className="flex justify-end gap-2">
        {canEdit ? (
          <Link href={`/matches/${match.id}/edit`} className="btn btn-ghost btn-sm">
            <Pencil size={16} strokeWidth={2.5} /> Editar
          </Link>
        ) : null}
        {canEdit ? (
          <MatchGroupAssign
            matchId={match.id}
            currentGroupId={match.groupId}
            groups={activeGroups.map((g) => ({ id: g.groupId, name: g.name, icon: g.icon }))}
          />
        ) : null}
        {session.isAdmin ? <DeleteMatchButton matchId={match.id} gameName={match.game.name} /> : null}
      </div>
    </div>
  );
}

function formatNumberSafe(value: number): string {
  return new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 }).format(value);
}
