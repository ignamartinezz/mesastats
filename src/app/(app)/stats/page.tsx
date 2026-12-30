import type { Metadata } from 'next';
import Link from 'next/link';
import { ChartColumnBig, Dices, Info, Sprout, Swords, Trophy } from 'lucide-react';

import { PlayerAvatar } from '@/components/player-avatar.tsx';
import { ScoreDistributionChart } from '@/components/score-distribution-chart.tsx';
import { WinsEvolutionChart, type ChartPlayer } from '@/components/wins-evolution-chart.tsx';
import { Badge, Card, EmptyState, PageHeader } from '@/components/ui.tsx';
import { CATAN_COLORS, SCORING_MODE_LABELS } from '@/lib/games.ts';
import { computeDuneStats } from '@/lib/dune-imperium.ts';
import { DuneStatsPanel } from '@/components/games/dune-imperium/DuneStatsPanel.tsx';
import { getGames, getPlayers } from '@/lib/data.ts';
import { loadScopedView } from '@/lib/scope.ts';
import {
  buildCumulativeWins,
  catanInsights,
  computeGameSummary,
  computeLeaderboard,
  computeNemesisReports,
  scoreHistogram,
  splendorInsights,
  terraformingMarsInsights,
  type GamePlayerRow,
  type HistoryMatch,
} from '@/lib/stats.ts';
import { displayScore, formatDate, formatNumber, formatPercent } from '@/lib/utils.ts';
import { cn } from '@/lib/utils.ts';
import type { Game, Player, ScoringMode } from '@/types/database.ts';

export const metadata: Metadata = { title: 'Estadísticas' };

const POINTS_FORMULA =
  'Puntaje ponderado por tamaño de mesa: en una partida de N jugadores, la posición p suma 100 × (N − p) / (N − 1). Ej.: mesa de 4 → 1.º: 100, 2.º: 66,7, 3.º: 33,3, último: 0. Los empates comparten posición y puntaje. El total acumula todas las partidas.';

function colorLabel(hex: string): string {
  return CATAN_COLORS.find((c) => c.value === hex)?.label ?? hex;
}

function PointsInfo() {
  return (
    <span className="group relative inline-flex" title={POINTS_FORMULA}>
      <Info size={13} strokeWidth={2.5} className="cursor-help text-muted-foreground" aria-label="Cómo se calculan los puntos" />
      <span className="card pointer-events-none absolute bottom-full right-0 z-20 mb-1 hidden w-72 p-3 text-left text-[11px] font-normal leading-relaxed text-muted-foreground group-hover:block">
        {POINTS_FORMULA}
      </span>
    </span>
  );
}

function streakLabel(streak: { type: 'win' | 'loss' | 'none'; count: number }): React.ReactNode {
  if (streak.type === 'none') return '—';
  return (
    <span className={cn('font-semibold', streak.type === 'win' ? 'text-success' : 'text-danger')}>
      {streak.count}
      {streak.type === 'win' ? 'V' : 'D'}
    </span>
  );
}

export default async function StatsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; game?: string; scope?: string; allGames?: string }>;
}) {
  const sp = await searchParams;
  const view = await loadScopedView(sp.scope);
  const { allMatches, scopedMatches, activeGroups, scope } = view;
  const history = view.scopedHistory;
  const [games, players] = await Promise.all([getGames(), getPlayers({ includeInactive: true })]);
  const playersById = new Map<string, Player>(players.map((p) => [p.id, p]));
  const tab = sp.tab === 'juego' ? 'juego' : 'global';
  const activeGroup =
    scope !== 'all' && scope !== 'standalone' ? activeGroups.find((g) => g.groupId === scope.groupId) : undefined;
  const scopeSuffix =
    activeGroup ? `&scope=${activeGroup.groupId}` : scope === 'standalone' ? '&scope=standalone' : '';

  if (allMatches.length === 0) {
    return (
      <div>
        <PageHeader title="Estadísticas" />
        <EmptyState
          icon={ChartColumnBig}
          title="Sin datos para analizar todavía"
          description="Cuando carguen algunas partidas, acá aparecen el ranking ponderado del grupo, las némesis de cada uno y los números finos de cada juego."
          action={
            <Link href="/matches/new" className="btn btn-primary">
              Registrar la primera partida
            </Link>
          }
        />
      </div>
    );
  }

  const subtitle = activeGroup
    ? `Stats de «${activeGroup.name}» — usá el selector de arriba para cambiar el alcance.`
    : scope === 'standalone'
      ? 'Stats de las partidas sueltas (sin grupo).'
      : 'El grupo en números: ranking, rachas y cruces.';

  if (scopedMatches.length === 0) {
    return (
      <div>
        <PageHeader title="Estadísticas" subtitle={subtitle} />
        <EmptyState
          icon={ChartColumnBig}
          title="Nada en este alcance todavía"
          description={
            activeGroup
              ? `Todavía no hay partidas en «${activeGroup.name}»: las stats del grupo arrancan con la primera.`
              : 'Todavía no hay partidas sueltas: las que registres sin grupo se analizan acá.'
          }
          action={
            <Link
              href={`/matches/new${activeGroup ? `?scope=${activeGroup.groupId}` : ''}`}
              className="btn btn-primary"
            >
              Registrar una partida
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Estadísticas" subtitle={subtitle} />

      <div className="card grid grid-cols-2 p-1">
        <Link
          href={`/stats?tab=global${scopeSuffix}`}
          className={cn('rounded-xl py-2 text-center text-sm font-semibold transition-colors', tab === 'global' ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:text-foreground')}
        >
          Global
        </Link>
        <Link
          href={`/stats?tab=juego${scopeSuffix}`}
          className={cn('rounded-xl py-2 text-center text-sm font-semibold transition-colors', tab === 'juego' ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:text-foreground')}
        >
          Por juego
        </Link>
      </div>

      {tab === 'global' ? (
        <GlobalStats history={history} playersById={playersById} />
      ) : (
        <GameStatsTab
          history={history}
          games={games}
          playersById={playersById}
          selectedSlug={sp.game}
          extraQuery={scopeSuffix}
          showAllGames={sp.allGames === '1'}
        />
      )}
    </div>
  );
}

/* ── pestaña global ──────────────────────────────────────────────────── */

async function GlobalStats({
  history,
  playersById,
}: {
  history: HistoryMatch[];
  playersById: Map<string, Player>;
}) {
  const rows = computeLeaderboard(history);
  const series = buildCumulativeWins(history);
  const chartPlayers: ChartPlayer[] = series.players.slice(0, 8).map(({ playerId }) => {
    const p = playersById.get(playerId);
    return { id: playerId, name: p ? p.nickname || p.name : '¿?', color: p?.avatar_color ?? null };
  });
  const chartData = series.labels.map((iso, index) => {
    const row: Record<string, number | string> = { fecha: formatDate(iso) };
    for (const p of series.players.slice(0, 8)) row[p.playerId] = p.wins[index] ?? 0;
    return row;
  });
  const reports = computeNemesisReports(history);

  return (
    <div className="space-y-5">
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border text-[11px] uppercase tracking-wide text-muted-foreground">
              <th className="px-3 py-2.5 font-semibold">#</th>
              <th className="px-3 py-2.5 font-semibold">Jugador</th>
              <th className="px-2 py-2.5 text-center font-semibold">PJ</th>
              <th className="px-2 py-2.5 text-center font-semibold">V</th>
              <th className="px-2 py-2.5 text-center font-semibold">%</th>
              <th className="hidden px-2 py-2.5 text-center font-semibold sm:table-cell">Podios</th>
              <th className="px-2 py-2.5 text-center font-semibold">Racha</th>
              <th className="hidden px-2 py-2.5 text-center font-semibold sm:table-cell">Mejor</th>
              <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">
                Pts <PointsInfo />
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              const player = playersById.get(row.playerId);
              if (!player) return null;
              return (
                <tr key={row.playerId} className="border-b border-border last:border-b-0">
                  <td className="px-3 py-2.5 font-bold text-muted-foreground">{index + 1}</td>
                  <td className="px-3 py-2.5">
                    <Link
                      href={`/players/${player.id}`}
                      className="flex items-center gap-2 font-semibold transition-colors hover:text-accent"
                    >
                      <PlayerAvatar name={player.name} color={player.avatar_color} size="sm" />
                      <span className="truncate">{player.nickname || player.name}</span>
                      {!player.is_active ? <Badge>archivado</Badge> : null}
                    </Link>
                  </td>
                  <td className="px-2 py-2.5 text-center">{row.played}</td>
                  <td className="px-2 py-2.5 text-center font-semibold">{row.wins}</td>
                  <td className="px-2 py-2.5 text-center whitespace-nowrap">{formatPercent(row.winrate)}</td>
                  <td className="hidden px-2 py-2.5 text-center sm:table-cell">{row.podiums}</td>
                  <td className="px-2 py-2.5 text-center">{streakLabel(row.currentStreak)}</td>
                  <td className="hidden px-2 py-2.5 text-center text-muted-foreground sm:table-cell">
                    {row.bestStreak > 0 ? `${row.bestStreak}V` : '—'}
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold text-accent">
                    {formatNumber(row.weightedPoints)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Card>
        <h2 className="mb-1 text-base font-bold">Victorias acumuladas</h2>
        <p className="mb-3 text-xs text-muted-foreground">
          Cómo se fue construyendo el palmarés de cada uno, partida a partida.
        </p>
        <WinsEvolutionChart data={chartData} players={chartPlayers} />
      </Card>

      <section>
        <h2 className="mb-1 text-base font-bold">Némesis y rivales</h2>
        <p className="mb-3 text-xs text-muted-foreground">
          Con un mínimo de 3 mesas compartidas: contra quién se pierde más, y a quién se le gana más.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {reports.map((report) => {
            const player = playersById.get(report.playerId);
            if (!player) return null;
            const nemesisPlayer = report.nemesis ? playersById.get(report.nemesis.opponentId) : null;
            const rivalPlayer = report.rival ? playersById.get(report.rival.opponentId) : null;
            return (
              <Card key={report.playerId}>
                <div className="mb-2.5 flex items-center gap-2">
                  <PlayerAvatar name={player.name} color={player.avatar_color} size="sm" />
                  <p className="font-semibold">{player.nickname || player.name}</p>
                </div>
                {report.nemesis && nemesisPlayer ? (
                  <p className="flex items-start gap-2 text-sm leading-snug">
                    <Swords size={15} strokeWidth={2.5} className="mt-0.5 shrink-0 text-danger" />
                    <span>
                      Némesis: <strong>{nemesisPlayer.nickname || nemesisPlayer.name}</strong> — le pierde{' '}
                      {formatPercent(report.nemesis.losses / report.nemesis.shared)} de {report.nemesis.shared} mesas.
                    </span>
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">Sin némesis todavía.</p>
                )}
                {report.rival && rivalPlayer ? (
                  <p className="mt-1.5 flex items-start gap-2 text-sm leading-snug">
                    <Trophy size={15} strokeWidth={2.5} className="mt-0.5 shrink-0 text-success" />
                    <span>
                      Le domina a <strong>{rivalPlayer.nickname || rivalPlayer.name}</strong> — le gana{' '}
                      {formatPercent(report.rival.wins / report.rival.shared)} de {report.rival.shared} mesas.
                    </span>
                  </p>
                ) : null}
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}

/* ── pestaña por juego ───────────────────────────────────────────────── */

async function GameStatsTab({
  history,
  games,
  playersById,
  selectedSlug,
  extraQuery = '',
  showAllGames = false,
}: {
  history: HistoryMatch[];
  games: Game[];
  playersById: Map<string, Player>;
  selectedSlug?: string;
  /** Sufijo de query ya codificado (p. ej. '&scope=<id>') para preservar el alcance. */
  extraQuery?: string;
  /** Ver también los juegos del catálogo global sin partidas en el alcance. */
  showAllGames?: boolean;
}) {
  const gamesWithMatches = games.filter((g) => history.some((h) => h.gameId === g.id));
  if (gamesWithMatches.length === 0 && !showAllGames) {
    return <EmptyState icon={Dices} title="Ningún juego tiene partidas en este alcance todavía" />;
  }
  const catalog = showAllGames ? games : gamesWithMatches;
  const game =
    catalog.find((g) => g.slug === selectedSlug) ?? gamesWithMatches[0] ?? catalog[0];
  if (!game) {
    return <EmptyState icon={Dices} title="Ningún juego tiene partidas todavía" />;
  }
  const gameHistory = history.filter((h) => h.gameId === game.id);
  const summary = computeGameSummary(gameHistory);
  const withScores = game.scoring_mode !== 'winner_only';
  const scores = gameHistory.flatMap((h) => h.results.map((r) => r.score)).filter((s): s is number => s !== null);
  const bins = scoreHistogram(scores, 8);
  const recordPlayer = summary.record ? playersById.get(summary.record.playerId) : null;
  const duneStats =
    game.slug === 'dune-imperium' ? computeDuneStats(gameHistory, [...playersById.values()]) : null;
  const duneRecordHolder = duneStats?.recordScore?.playerId
    ? playersById.get(duneStats.recordScore.playerId)
    : undefined;

  return (
    <div className="space-y-5">
      {/* selector de juego */}
      <div className="flex flex-wrap items-center gap-2">
        {catalog.map((g) => {
          const active = g.id === game.id;
          return (
            <Link
              key={g.id}
              href={`/stats?tab=juego&game=${g.slug}${extraQuery}${showAllGames ? '&allGames=1' : ''}`}
              className={cn(
                'card flex items-center gap-2 px-3 py-2 text-sm font-semibold transition-colors',
                active ? 'border-accent ring-2 ring-accent/40' : 'hover:border-accent/40',
              )}
            >
              <span>{g.icon ?? '🎲'}</span>
              {g.name}
            </Link>
          );
        })}
        <Link
          href={`/stats?tab=juego${extraQuery}${showAllGames ? '' : '&allGames=1'}`}
          className="text-xs font-semibold text-muted-foreground underline underline-offset-2 hover:text-accent"
        >
          {showAllGames ? 'Ver solo los jugados acá' : 'Ver todo el catálogo'}
        </Link>
      </div>

      <div className="card overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border text-[11px] uppercase tracking-wide text-muted-foreground">
              <th className="px-3 py-2.5 font-semibold">Jugador</th>
              <th className="px-2 py-2.5 text-center font-semibold">PJ</th>
              <th className="px-2 py-2.5 text-center font-semibold">V</th>
              <th className="px-2 py-2.5 text-center font-semibold">%</th>
              {withScores ? (
                <>
                  <th className="px-2 py-2.5 text-center font-semibold">Prom.</th>
                  <th className="px-3 py-2.5 text-center font-semibold">Mejor</th>
                </>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {summary.players.map((row: GamePlayerRow) => {
              const player = playersById.get(row.playerId);
              if (!player) return null;
              return (
                <tr key={row.playerId} className="border-b border-border last:border-b-0">
                  <td className="px-3 py-2.5">
                    <Link
                      href={`/players/${player.id}`}
                      className="flex items-center gap-2 font-semibold transition-colors hover:text-accent"
                    >
                      <PlayerAvatar name={player.name} color={player.avatar_color} size="sm" />
                      <span className="truncate">{player.nickname || player.name}</span>
                    </Link>
                  </td>
                  <td className="px-2 py-2.5 text-center">{row.played}</td>
                  <td className="px-2 py-2.5 text-center font-semibold">{row.wins}</td>
                  <td className="px-2 py-2.5 text-center whitespace-nowrap">{formatPercent(row.winrate)}</td>
                  {withScores ? (
                    <>
                      <td className="px-2 py-2.5 text-center">{row.avgScore === null ? '—' : formatNumber(row.avgScore)}</td>
                      <td className="px-3 py-2.5 text-center font-semibold">
                        {row.bestScore === null ? '—' : formatNumber(row.bestScore)}
                      </td>
                    </>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {summary.record && recordPlayer ? (
        <Card>
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <Trophy size={16} strokeWidth={2.5} className="text-accent" />
            <span>
              Récord histórico
              {game.scoring_mode === 'lowest_wins' ? ' (puntaje más bajo)' : ''}:{' '}
              <strong>{displayScore(summary.record.score)}</strong> —{' '}
              <strong>{recordPlayer.nickname || recordPlayer.name}</strong>
              <span className="text-muted-foreground"> ({formatDate(summary.record.playedAt)})</span>
            </span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Promedio general de puntajes: {summary.avgScore === null ? '—' : formatNumber(summary.avgScore)} ·{' '}
            {SCORING_MODE_LABELS[game.scoring_mode as ScoringMode]}
          </p>
        </Card>
      ) : null}

      {withScores && bins.length > 0 ? (
        <Card>
          <h2 className="mb-1 text-base font-bold">Distribución de puntajes</h2>
          <p className="mb-3 text-xs text-muted-foreground">Todos los resultados registrados en {game.name}.</p>
          <ScoreDistributionChart
            data={bins.map((bin) => ({
              label: `${formatNumber(bin.start)}–${formatNumber(bin.end)}`,
              count: bin.count,
            }))}
            accent={game.accent_color ?? '#f5b642'}
          />
        </Card>
      ) : null}

      {game.slug === 'catan' ? <CatanCard matches={gameHistory} /> : null}
      {game.slug === 'terraforming-mars' ? <TerraformingMarsCard matches={gameHistory} playersById={playersById} /> : null}
      {game.slug === 'splendor' ? <SplendorCard matches={gameHistory} /> : null}
      {duneStats ? (
        <DuneStatsPanel
          stats={duneStats}
          recordHolderName={duneRecordHolder ? duneRecordHolder.nickname || duneRecordHolder.name : undefined}
        />
      ) : null}
    </div>
  );
}

/* ── insights específicos ────────────────────────────────────────────── */

function CatanCard({ matches }: { matches: HistoryMatch[] }) {
  const insights = catanInsights(matches);
  return (
    <Card>
      <h2 className="mb-3 text-base font-bold">Ojo de Catán</h2>
      <div className="flex flex-wrap gap-2">
        {insights.colors.map((c) => (
          <span
            key={c.color}
            className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs"
          >
            <span className="size-3 rounded-full ring-1 ring-white/30" style={{ backgroundColor: c.color }} />
            <strong>{colorLabel(c.color)}</strong> {c.wins}V de {c.played} · {formatPercent(c.winrate)}
          </span>
        ))}
      </div>
      <p className="mt-3 text-sm leading-relaxed">
        🛣️ Quien tuvo la <strong>Ruta más larga</strong> ganó {insights.longestRoad.wonWithIt} de{' '}
        {insights.longestRoad.hadIt} veces que la tuvo.
      </p>
      <p className="mt-1 text-sm leading-relaxed">
        ⚔️ Quien tuvo el <strong>Ejército más grande</strong> ganó {insights.largestArmy.wonWithIt} de{' '}
        {insights.largestArmy.hadIt} veces que lo tuvo.
      </p>
    </Card>
  );
}

function TerraformingMarsCard({
  matches,
  playersById,
}: {
  matches: HistoryMatch[];
  playersById: Map<string, Player>;
}) {
  const insights = terraformingMarsInsights(matches);
  return (
    <Card>
      <h2 className="mb-3 text-base font-bold">Marte en números</h2>
      <p className="text-sm leading-relaxed">
        Promedio de generaciones: <strong>{insights.avgGenerations === null ? '—' : formatNumber(insights.avgGenerations)}</strong>
      </p>
      {insights.maps.length > 0 ? (
        <div className="mt-3 space-y-1">
          {insights.maps.map((m) => {
            const topPlayer = m.topPlayerId ? playersById.get(m.topPlayerId) : null;
            return (
              <p key={m.map} className="text-sm leading-relaxed">
                <strong>{m.map}</strong> · {m.played} {m.played === 1 ? 'partida' : 'partidas'}
                {topPlayer
                  ? ` — lidera ${topPlayer.nickname || topPlayer.name} (${m.topWins}V, ${formatPercent(m.topWinrate)})`
                  : ''}
              </p>
            );
          })}
        </div>
      ) : null}
      {insights.corporations.length > 0 ? (
        <div className="mt-3">
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Corporaciones más ganadoras
          </p>
          <div className="flex flex-wrap gap-2">
            {insights.corporations.slice(0, 6).map((c) => (
              <span key={c.corporation} className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs">
                <strong>{c.corporation}</strong> {c.wins}V de {c.played}
              </span>
            ))}
          </div>
        </div>
      ) : null}
      <Link
        href="/tools/terraforming-mars"
        className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-accent"
      >
        <Sprout size={14} strokeWidth={2.5} /> Abrir el tablero en vivo
      </Link>
    </Card>
  );
}

function SplendorCard({ matches }: { matches: HistoryMatch[] }) {
  const insights = splendorInsights(matches);
  return (
    <Card>
      <h2 className="mb-3 text-base font-bold">Joyas de Splendor</h2>
      <p className="text-sm leading-relaxed">
        Puntaje promedio del ganador:{' '}
        <strong>{insights.avgWinnerScore === null ? '—' : formatNumber(insights.avgWinnerScore)}</strong>
      </p>
      <p className="mt-1 text-sm leading-relaxed">
        Nobles promedio del ganador:{' '}
        <strong>{insights.avgWinnerNobles === null ? '—' : formatNumber(insights.avgWinnerNobles)}</strong>
      </p>
      <p className="mt-1 text-sm leading-relaxed">
        Cartas promedio del ganador:{' '}
        <strong>{insights.avgWinnerCards === null ? '—' : formatNumber(insights.avgWinnerCards)}</strong>
      </p>
    </Card>
  );
}
