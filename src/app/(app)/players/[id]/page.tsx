import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Dices, Trophy } from 'lucide-react';

import { MatchCard } from '@/components/match-card.tsx';
import { PlayerActions } from '@/components/player-actions.tsx';
import { PlayerAvatar } from '@/components/player-avatar.tsx';
import { PlayerGroupsBadges } from '@/components/groups/PlayerGroupsBadges.tsx';
import { requireAuthorizedPlayer } from '@/lib/auth.ts';
import { WinsEvolutionChart } from '@/components/wins-evolution-chart.tsx';
import { Badge, Card, PageHeader, StatCard } from '@/components/ui.tsx';
import {
  getActiveGroupsForPlayer,
  getGames,
  getGroupMembershipsOfPlayer,
  getMatches,
  getPlayers,
  toHistoryMatches,
} from '@/lib/data.ts';
import { classifyPlayerGroups, resolveStatsScope } from '@/lib/groups.ts';
import { filterMatchesForScope } from '@/lib/scope.ts';
import { buildCumulativeWins, computeGameSummary, computeLeaderboard } from '@/lib/stats.ts';
import { formatDate, formatNumber, formatPercent } from '@/lib/utils.ts';
import type { Player } from '@/types/database.ts';

export const metadata: Metadata = { title: 'Perfil' };

export default async function PlayerProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ scope?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const session = await requireAuthorizedPlayer();
  const [players, matches, games, memberships, viewerGroups] = await Promise.all([
    getPlayers({ includeInactive: true }),
    getMatches(),
    getGames(),
    getGroupMembershipsOfPlayer(id),
    getActiveGroupsForPlayer(session.player.id),
  ]);
  const player: Player | undefined = players.find((p) => p.id === id);
  if (!player) notFound();

  // «Juega en:» — solo grupos activos; los compartidos con el visitante
  // son clickeables; ajenos: badge informativo sin datos extra.
  const viewerActiveIds = new Set(viewerGroups.map((g) => g.groupId));
  const groupBadges = classifyPlayerGroups(memberships, viewerActiveIds);
  const sharedGroups = viewerGroups.filter((g) =>
    memberships.some((m) => m.groupId === g.groupId && m.leftAt === null),
  );

  // Alcance de stats: Global / sueltas / grupos COMPARTIDOS con el visitante.
  const scope = resolveStatsScope(sp.scope, sharedGroups.map((g) => g.groupId));
  const scopedMatches = filterMatchesForScope(matches, scope);
  const playerMatches = scopedMatches.filter((m) => m.results.some((r) => r.playerId === player.id));
  const history = toHistoryMatches(playerMatches);
  const row = computeLeaderboard(history).find((r) => r.playerId === player.id);
  const displayName = player.nickname || player.name;
  const activeScopeGroup = scope !== 'all' && scope !== 'standalone' ? sharedGroups.find((g) => g.groupId === scope.groupId) : undefined;

  const gameStats = games
    .map((game) => {
      const summary = computeGameSummary(history.filter((h) => h.gameId === game.id));
      const mine = summary.players.find((p) => p.playerId === player.id);
      return {
        game,
        played: mine?.played ?? 0,
        wins: mine?.wins ?? 0,
        winrate: mine?.winrate ?? 0,
      };
    })
    .filter((s) => s.played > 0)
    .sort((a, b) => b.winrate - a.winrate || b.wins - a.wins);
  const bestGame = gameStats[0];
  const worstGame = gameStats.length >= 2 ? gameStats[gameStats.length - 1] : undefined;

  const series = buildCumulativeWins(history);
  const mine = series.players.find((p) => p.playerId === player.id);
  const chartData = mine
    ? series.labels.map((iso, index) => ({ fecha: formatDate(iso), [player.id]: mine.wins[index] ?? 0 }))
    : [];

  return (
    <div className="space-y-5">
      <PageHeader title="Perfil" />

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3.5">
            {player.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={player.avatar_url}
                alt={player.name}
                className="size-14 rounded-full object-cover ring-1 ring-border"
              />
            ) : (
              <PlayerAvatar name={player.name} color={player.avatar_color} size="lg" />
            )}
            <div>
              <h2 className="text-lg font-extrabold leading-tight">{player.name}</h2>
              {player.nickname ? <p className="text-sm text-muted-foreground">«{player.nickname}»</p> : null}
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {player.auth_user_id ? (
                  <Badge tone="success">Cuenta vinculada</Badge>
                ) : (
                  <Badge>Perfil local · sin cuenta</Badge>
                )}
                {!player.is_active ? <Badge tone="warning">archivado</Badge> : null}
              </div>
            </div>
          </div>
          <PlayerActions
            player={player}
            hasMatches={playerMatches.length > 0}
            viewerIsAdmin={session.isAdmin}
            isOwn={session.player.id === player.id}
          />
        </div>

        {/* «Juega en:» */}
        {groupBadges.length > 0 ? (
          <div className="mt-3 border-t border-border pt-3">
            <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">Juega en:</p>
            <PlayerGroupsBadges groups={groupBadges} />
          </div>
        ) : null}
      </Card>

      {/* Pills de alcance rápido */}
      {sharedGroups.length > 0 || scope === 'standalone' ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <Link
            href={`/players/${player.id}`}
            className={scope === 'all' ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
          >
            Global
          </Link>
          <Link
            href={`/players/${player.id}?scope=standalone`}
            className={scope === 'standalone' ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
          >
            Sueltas
          </Link>
          {sharedGroups.map((g) => (
            <Link
              key={g.groupId}
              href={`/players/${player.id}?scope=${g.groupId}`}
              className={activeScopeGroup?.groupId === g.groupId ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
            >
              {g.icon ? `${g.icon} ` : ''}
              {g.name}
            </Link>
          ))}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Partidas" value={row?.played ?? 0} icon={Dices} />
        <StatCard
          label="Victorias"
          value={row?.wins ?? 0}
          hint={row ? formatPercent(row.winrate) : undefined}
          icon={Trophy}
        />
        <StatCard
          label="Pts ponderados"
          value={row ? formatNumber(row.weightedPoints) : '—'}
          hint={row ? `prom. ${formatNumber(row.weightedAvg)} por mesa` : undefined}
        />
        <StatCard
          label="Mejor racha"
          value={row && row.bestStreak > 0 ? `${row.bestStreak}V` : '—'}
          hint={
            row && row.currentStreak.type !== 'none'
              ? `racha actual: ${row.currentStreak.count}${row.currentStreak.type === 'win' ? 'V' : 'D'}`
              : undefined
          }
        />
      </div>

      {gameStats.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <StatCard
            label="Mejor juego"
            value={`${bestGame?.game.icon ?? '🎲'} ${bestGame?.game.name ?? '—'}`}
            hint={bestGame ? `${bestGame.wins}V de ${bestGame.played} · ${formatPercent(bestGame.winrate)}` : undefined}
          />
          {worstGame ? (
            <StatCard
              label="Peor juego"
              value={`${worstGame.game.icon ?? '🎲'} ${worstGame.game.name}`}
              hint={`${worstGame.wins}V de ${worstGame.played} · ${formatPercent(worstGame.winrate)}`}
            />
          ) : (
            <StatCard label="Peor juego" value="—" hint="Con un solo juego no hay peor: ¡todo es lo mejor!" />
          )}
        </div>
      ) : null}

      <Card>
        <h2 className="mb-1 text-base font-bold">Evolución</h2>
        {mine ? (
          <>
            <p className="mb-3 text-xs text-muted-foreground">Victorias acumuladas de {displayName}.</p>
            <WinsEvolutionChart
              data={chartData}
              players={[{ id: player.id, name: displayName, color: player.avatar_color }]}
              height={200}
            />
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Todavía sin victorias: la primera está a una mesa de distancia.</p>
        )}
      </Card>

      {gameStats.length > 0 ? (
        <Card>
          <h2 className="mb-3 text-base font-bold">Por juego</h2>
          <div className="space-y-1.5">
            {gameStats.map((s) => (
              <p key={s.game.id} className="flex items-center justify-between text-sm">
                <span>
                  {s.game.icon ?? '🎲'} {s.game.name}
                </span>
                <span className="text-muted-foreground">
                  {s.played} PJ · {s.wins}V · {formatPercent(s.winrate)}
                </span>
              </p>
            ))}
          </div>
        </Card>
      ) : null}

      {playerMatches.length > 0 ? (
        <section>
          <h2 className="mb-3 text-base font-bold">Partidas recientes</h2>
          <div className="space-y-3">
            {playerMatches.slice(0, 5).map((m) => (
              <MatchCard key={m.id} match={m} />
            ))}
          </div>
        </section>
      ) : (
        <Card>
          <p className="text-sm text-muted-foreground">
            {displayName} todavía no jugó ninguna partida registrada.
          </p>
        </Card>
      )}
    </div>
  );
}
