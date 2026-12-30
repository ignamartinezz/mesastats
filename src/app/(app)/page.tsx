import Link from 'next/link';
import { Dices, Plus, Sprout, Trophy, Users } from 'lucide-react';

import { MatchCard } from '@/components/match-card.tsx';
import { PlayerAvatar } from '@/components/player-avatar.tsx';
import { EmptyState, PageHeader, StatCard } from '@/components/ui.tsx';
import { getGames, getPlayers } from '@/lib/data.ts';
import { loadScopedView } from '@/lib/scope.ts';
import { computeLeaderboard } from '@/lib/stats.ts';
import { formatNumber } from '@/lib/utils.ts';

export const dynamic = 'force-dynamic';

export default async function HomePage({ searchParams }: { searchParams: Promise<{ scope?: string }> }) {
  const sp = await searchParams;
  const view = await loadScopedView(sp.scope);
  const { allMatches, scopedMatches, scopedHistory, activeGroups, scope } = view;
  const [games, players] = await Promise.all([getGames(), getPlayers({ includeInactive: true })]);
  const activePlayers = players.filter((p) => p.is_active);
  const activeGroup = scope !== 'all' && scope !== 'standalone' ? activeGroups.find((g) => g.groupId === scope.groupId) : undefined;

  if (allMatches.length === 0) {
    return (
      <div>
        <PageHeader title="Inicio" subtitle="El centro de mando de las mesas del grupo." />
        <EmptyState
          icon={Dices}
          title="Carguemos la primera partida"
          description={
            activePlayers.length === 0
              ? 'Primero creá los jugadores del grupo; después ya podés registrar la primera partida.'
              : 'Ya están los jugadores cargados: registrá la primera partida y de acá en más todo suma al ranking.'
          }
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {activePlayers.length === 0 ? (
                <Link href="/players" className="btn btn-primary">
                  <Users size={16} strokeWidth={2.5} /> Crear jugadores
                </Link>
              ) : null}
              <Link href="/matches/new" className="btn btn-primary">
                <Plus size={16} strokeWidth={2.5} /> Registrar partida
              </Link>
              <Link href="/tools/terraforming-mars" className="btn btn-ghost">
                <Sprout size={16} strokeWidth={2.5} /> Tablero TM
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  const subtitle =
    activeGroup
      ? `${activeGroup.icon ?? '🎲'} ${activeGroup.name}: lo último de la mesa.`
      : scope === 'standalone'
        ? 'Solo partidas sueltas, sin grupo.'
        : 'Lo último de las mesas del grupo.';

  const groupsById = new Map(activeGroups.map((g) => [g.groupId, g]));

  if (scopedMatches.length === 0) {
    return (
      <div>
        <PageHeader title="Inicio" subtitle={subtitle} />
        <EmptyState
          icon={Dices}
          title="Nada en este alcance todavía"
          description={
            activeGroup
              ? `Todavía no hay partidas registradas en «${activeGroup.name}». Registrá la primera y las stats del grupo arrancan acá.`
              : 'Todavía no hay partidas sueltas: las que registres sin grupo quedan acá.'
          }
          action={
            <Link
              href={`/matches/new${activeGroup ? `?scope=${activeGroup.groupId}` : ''}`}
              className="btn btn-primary"
            >
              <Plus size={16} strokeWidth={2.5} /> Registrar partida
            </Link>
          }
        />
      </div>
    );
  }

  const leaderboard = computeLeaderboard(scopedHistory);
  const leader = leaderboard[0];
  const leaderPlayer = leader ? players.find((p) => p.id === leader.playerId) : undefined;

  const countByGame = new Map<string, number>();
  for (const h of scopedHistory) countByGame.set(h.gameId, (countByGame.get(h.gameId) ?? 0) + 1);
  const topGameEntry = [...countByGame.entries()].sort((a, b) => b[1] - a[1])[0];
  const topGame = games.find((g) => g.id === topGameEntry?.[0]);

  return (
    <div className="space-y-5">
      <PageHeader title="Inicio" subtitle={subtitle} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard label="Partidas registradas" value={scopedMatches.length} icon={Dices} />
        <StatCard
          label="Juego más jugado"
          value={topGame ? `${topGame.icon ?? '🎲'} ${topGame.name}` : '—'}
          hint={topGameEntry ? `${topGameEntry[1]} ${topGameEntry[1] === 1 ? 'partida' : 'partidas'}` : undefined}
        />
        <StatCard
          label="Líder del ranking"
          icon={Trophy}
          value={
            leaderPlayer ? (
              <span className="flex items-center gap-2 truncate">
                <PlayerAvatar name={leaderPlayer.name} color={leaderPlayer.avatar_color} size="sm" />
                {leaderPlayer.nickname || leaderPlayer.name}
              </span>
            ) : (
              '—'
            )
          }
          hint={leader ? `${formatNumber(leader.weightedPoints)} pts ponderados` : undefined}
        />
      </div>

      <div className="flex gap-2">
        <Link
          href={`/matches/new${activeGroup ? `?scope=${activeGroup.groupId}` : ''}`}
          className="btn btn-primary h-12 flex-1 text-base"
        >
          <Plus size={18} strokeWidth={2.5} /> Registrar partida
        </Link>
        <Link href="/tools/terraforming-mars" className="btn btn-ghost h-12 shrink-0 px-3.5 text-sm">
          <Sprout size={18} strokeWidth={2.5} /> Tablero TM
        </Link>
      </div>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold">Últimas partidas</h2>
          <Link href="/matches" className="text-sm font-semibold text-accent">
            Ver todo
          </Link>
        </div>
        <div className="space-y-3">
          {scopedMatches.slice(0, 5).map((m) => {
            const g = m.groupId ? groupsById.get(m.groupId) : undefined;
            return (
              <MatchCard
                key={m.id}
                match={m}
                group={g ? { name: g.name, icon: g.icon, accentColor: g.accentColor } : undefined}
              />
            );
          })}
        </div>
      </section>
    </div>
  );
}
