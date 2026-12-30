import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Crown, Plus } from 'lucide-react';

import { GroupHeaderActions } from '@/components/groups/GroupHeaderActions.tsx';
import { GroupMembersPanel } from '@/components/groups/GroupMembersPanel.tsx';
import { MatchCard } from '@/components/match-card.tsx';
import { Badge, Card, StatCard } from '@/components/ui.tsx';
import { DuneStatsPanel } from '@/components/games/dune-imperium/DuneStatsPanel.tsx';
import { WinsEvolutionChart, type ChartPlayer } from '@/components/wins-evolution-chart.tsx';
import { requireAuthorizedPlayer } from '@/lib/auth.ts';
import { canManageGroup } from '@/lib/groups.ts';
import { computeDuneStats } from '@/lib/dune-imperium.ts';
import { getActiveGroupMembers, getActiveGroupsForPlayer, getGroupBySlug, getMatches, getPlayers, toHistoryMatches } from '@/lib/data.ts';
import { buildCumulativeWins, computeLeaderboard } from '@/lib/stats.ts';
import { formatDate, formatPercent } from '@/lib/utils.ts';
import type { GroupMemberDetail, GroupSummary } from '@/types/groups.ts';

export const metadata: Metadata = { title: 'Grupo' };
export const dynamic = 'force-dynamic';

const TABS = [
  { key: 'resumen', label: 'Resumen y stats' },
  { key: 'historial', label: 'Historial' },
  { key: 'miembros', label: 'Miembros' },
] as const;

export default async function GroupDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const session = await requireAuthorizedPlayer();

  const group = await getGroupBySlug(slug);
  if (!group) notFound();

  // Privacidad: los que no son miembros activos no ven nada (404).
  const myGroups = await getActiveGroupsForPlayer(session.player.id);
  const mine = myGroups.find((g) => g.groupId === group.id);
  if (!mine) notFound();

  const [membersRaw, matches, players] = await Promise.all([
    getActiveGroupMembers(group.id),
    getMatches(),
    getPlayers({ includeInactive: true }),
  ]);
  const groupMatches = matches.filter((m) => m.groupId === group.id);
  const history = toHistoryMatches(groupMatches);
  const playersById = new Map(players.map((p) => [p.id, p]));
  const myRole = mine.myRole;
  const canManage = canManageGroup(myRole);

  const members: GroupMemberDetail[] = membersRaw.map((m) => ({
    playerId: m.playerId,
    name: m.player.name,
    nickname: m.player.nickname ?? null,
    avatarColor: m.player.avatar_color ?? null,
    avatarUrl: m.player.avatar_url ?? null,
    isAccountLinked: m.player.auth_user_id !== null,
    role: (m.role === 'owner' || m.role === 'admin' ? m.role : 'member') as GroupMemberDetail['role'],
    joinedAt: m.joinedAt,
  }));

  const summary: GroupSummary = {
    id: group.id,
    slug: group.slug,
    name: group.name,
    icon: group.icon ?? null,
    accentColor: group.accent_color ?? null,
    description: group.description ?? null,
    memberCount: members.length,
    matchCount: groupMatches.length,
    myRole,
    ...(canManage ? { inviteCode: group.invite_code } : {}),
  };

  const leaderboard = computeLeaderboard(history);
  const tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as (typeof TABS)[number]['key']) : 'resumen';
  const accent = group.accent_color ?? '#f5b642';

  // Stats del resumen.
  const mostPlayed = [...history.reduce((acc, m) => acc.set(m.gameId, (acc.get(m.gameId) ?? 0) + 1), new Map<string, number>())]
    .sort((a, b) => b[1] - a[1])[0];
  const mostPlayedGame = mostPlayed ? groupMatches.find((m) => m.gameId === mostPlayed[0])?.game : null;
  const leader = leaderboard[0] ?? null;

  const series = buildCumulativeWins(history);
  const chartPlayers: ChartPlayer[] = series.players.slice(0, 8).map(({ playerId }) => {
    const p = playersById.get(playerId);
    return { id: playerId, name: p?.nickname || p?.name || 'Jugador', color: p?.avatar_color ?? null };
  });
  const chartData = series.labels.map((iso, index) => {
    const row: Record<string, string | number> = { fecha: formatDate(iso) };
    for (const p of series.players.slice(0, 8)) row[p.playerId] = p.wins[index] ?? 0;
    return row;
  });

  // Dune: Imperium dentro del grupo (solo si la mesa jugó al menos una vez).
  const duneGame = groupMatches.find((m) => m.game.slug === 'dune-imperium')?.game;
  const duneHistory = duneGame ? history.filter((h) => h.gameId === duneGame.id) : [];
  const duneStats = duneGame && duneHistory.length > 0 ? computeDuneStats(duneHistory, players) : null;
  const duneRecordHolder = duneStats?.recordScore?.playerId
    ? playersById.get(duneStats.recordScore.playerId)
    : undefined;
  const duneRecordHolderName = duneRecordHolder ? duneRecordHolder.nickname || duneRecordHolder.name : undefined;

  return (
    <div className="space-y-4">
      {/* Header del grupo */}
      <div className="card overflow-hidden p-0">
        <div className="flex items-center gap-3 p-4" style={{ backgroundColor: `${accent}17` }}>
          <span
            className="grid size-12 shrink-0 place-items-center rounded-2xl text-2xl"
            style={{ backgroundColor: `${accent}33` }}
          >
            {group.icon ?? '🎲'}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-lg font-extrabold leading-tight">{group.name}</h1>
              <Badge tone="accent">
                <Crown size={11} strokeWidth={2.5} /> {myRole === 'owner' ? 'Owner' : myRole === 'admin' ? 'Admin' : 'Miembro'}
              </Badge>
            </div>
            {group.description ? (
              <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{group.description}</p>
            ) : null}
            <p className="mt-0.5 text-xs text-muted-foreground">
              {members.length} {members.length === 1 ? 'miembro' : 'miembros'} · {groupMatches.length}{' '}
              {groupMatches.length === 1 ? 'partida' : 'partidas'}
            </p>
          </div>
          <Link
            href={`/matches/new?scope=${group.id}`}
            className="btn btn-primary btn-sm shrink-0"
          >
            <Plus size={14} strokeWidth={2.5} /> Registrar
          </Link>
          {canManage ? (
            <GroupHeaderActions
              group={summary}
              joinUrl={`/groups/join/${group.invite_code}`}
              viewerIsSoleOwner={myRole === 'owner' && members.filter((m) => m.role === 'owner').length === 1}
            />
          ) : null}
        </div>
        <div className="flex gap-1 border-t border-border p-2">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={`/groups/${group.slug}${t.key === 'resumen' ? '' : `?tab=${t.key}`}`}
              className={`btn btn-sm ${tab === t.key ? 'btn-primary' : 'btn-ghost'}`}
            >
              {t.label}
            </Link>
          ))}
        </div>
      </div>

      {tab === 'resumen' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2.5">
            <StatCard label="Partidas del grupo" value={String(groupMatches.length)} />
            <StatCard
              label="Juego más jugado"
              value={mostPlayedGame ? `${mostPlayedGame.icon ?? '🎲'} ${mostPlayedGame.name}` : '—'}
              hint={mostPlayed ? `${mostPlayed[1]} partidas` : undefined}
            />
            <StatCard
              label="Líder del grupo"
              value={leader ? playersById.get(leader.playerId)?.nickname || playersById.get(leader.playerId)?.name || '—' : '—'}
              hint={leader ? `${leader.wins} victorias` : undefined}
            />
          </div>

          <Card>
            <p className="text-sm font-bold">Ranking del grupo</p>
            {leaderboard.length === 0 ? (
              <p className="mt-1 text-sm text-muted-foreground">
                Todavía no hay partidas en este grupo.{' '}
                <Link href={`/matches/new?scope=${group.id}`} className="text-accent underline underline-offset-2">
                  Registrá la primera
                </Link>
                .
              </p>
            ) : (
              <div className="mt-2 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="py-1 pr-3">Jugador</th>
                      <th className="px-2 py-1 text-right">PJ</th>
                      <th className="px-2 py-1 text-right">V</th>
                      <th className="px-2 py-1 text-right">%</th>
                      <th className="px-2 py-1 text-right">Pts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leaderboard.map((row) => {
                      const p = playersById.get(row.playerId);
                      return (
                        <tr key={row.playerId} className="border-t border-border">
                          <td className="py-1.5 pr-3">
                            <Link href={`/players/${row.playerId}`} className="hover:text-accent">
                              {p?.nickname || p?.name || 'Jugador'}
                            </Link>
                          </td>
                          <td className="px-2 py-1.5 text-right tabular-nums">{row.played}</td>
                          <td className="px-2 py-1.5 text-right tabular-nums">{row.wins}</td>
                          <td className="px-2 py-1.5 text-right tabular-nums">{formatPercent(row.winrate)}</td>
                          <td className="px-2 py-1.5 text-right font-bold tabular-nums">{row.weightedPoints}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {chartData.length > 0 ? (
            <Card>
              <p className="mb-1 text-sm font-bold">Victorias acumuladas</p>
              <WinsEvolutionChart data={chartData} players={chartPlayers} />
            </Card>
          ) : null}

          {duneStats ? <DuneStatsPanel stats={duneStats} recordHolderName={duneRecordHolderName} /> : null}

          {groupMatches.length > 0 ? (
            <div className="space-y-2.5">
              <p className="text-sm font-bold">Últimas partidas</p>
              {groupMatches.slice(0, 3).map((m) => (
                <MatchCard key={m.id} match={m} />
              ))}
              <Link href={`/groups/${group.slug}?tab=historial`} className="btn btn-ghost btn-sm">
                Ver todo el historial
              </Link>
            </div>
          ) : null}
        </div>
      ) : null}

      {tab === 'historial' ? (
        <div className="space-y-2.5">
          {groupMatches.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Todavía no hay partidas en este grupo.
            </p>
          ) : (
            groupMatches.map((m) => <MatchCard key={m.id} match={m} />)
          )}
        </div>
      ) : null}

      {tab === 'miembros' ? (
        <GroupMembersPanel groupId={group.id} members={members} viewerPlayerId={session.player.id} viewerRole={myRole} />
      ) : null}
    </div>
  );
}
