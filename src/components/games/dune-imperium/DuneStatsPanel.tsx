/**
 * Panel de estadísticas de Dune: Imperium (server component; barras CSS
 * puras para no sumar Recharts al bundle de la página de stats).
 * Nulo-tolerante: sin datos muestra un mensaje discreto y nunca rendering
 * NaN ni Infinity.
 */
import { Landmark, Swords } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import { cn, displayScore, formatDate, formatNumber, formatPercent } from '../../../lib/utils.ts';
import type { DuneFaction, DuneFlagStat, DuneStatsPanelProps } from '../../../types/dune-imperium.ts';
import { Card } from '../../ui.tsx';
import { DUNE_COLORS, DUNE_COLOR_HEX } from './constants.ts';

/** Relleno desértico por facción para las barras de alianzas. */
const FACTION_BAR: Record<DuneFaction, string> = {
  Emperador: 'bg-amber-500',
  'Gremio Espacial': 'bg-amber-600',
  'Bene Gesserit': 'bg-orange-500',
  Fremen: 'bg-yellow-500',
};

const KPI_CARD = 'rounded-xl border border-border bg-muted/40 p-2.5 text-center';
const BAR_TRACK = 'h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted';

export function DuneStatsPanel({
  stats,
  recordHolderName,
}: DuneStatsPanelProps & {
  /** Extra opcional, fuera del contrato: nombre del dueño del récord («con quién»). */
  recordHolderName?: string;
}) {
  const leaders = stats.leaders
    .filter((leader) => leader.played > 0)
    .sort((a, b) => b.wins - a.wins || b.winrate - a.winrate || a.leader.localeCompare(b.leader))
    .slice(0, 8);
  const alliances = stats.alliances
    .filter((faction) => faction.playedWithAlliance > 0)
    .sort(
      (a, b) =>
        (b.winrateWithAlliance ?? -1) - (a.winrateWithAlliance ?? -1) ||
        b.playedWithAlliance - a.playedWithAlliance,
    );
  const colorsWithData = stats.colors.some((color) => color.played > 0);

  const hasAnything =
    stats.recordScore !== null ||
    stats.avgWinnerScore !== null ||
    stats.avgRounds !== null ||
    leaders.length > 0 ||
    alliances.length > 0 ||
    colorsWithData ||
    stats.swordmaster.matchesWithData > 0 ||
    stats.highCouncil.matchesWithData > 0;

  if (stats.totalMatches === 0 || !hasAnything) {
    return (
      <Card>
        <h2 className="text-base font-bold">Arrakis en números</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Todavía no hay datos de Dune para mostrar: cargá la primera partida (con PV alcanza) y acá
          aparecen los números de Arrakis.
        </p>
      </Card>
    );
  }

  // Ancho relativo al máximo (la barra top llena el track); nunca NaN.
  const maxAllianceWinrate = alliances.reduce(
    (max, faction) => Math.max(max, faction.winrateWithAlliance ?? 0),
    0,
  );

  return (
    <Card>
      <h2 className="text-base font-bold">Arrakis en números</h2>

      {/* KPIs */}
      <div className="mt-3 grid grid-cols-3 gap-2">
        <div className={KPI_CARD}>
          <p className="text-lg font-extrabold leading-tight tabular-nums">
            {stats.avgWinnerScore === null ? '—' : formatNumber(stats.avgWinnerScore)}
          </p>
          <p className="text-[11px] leading-tight text-muted-foreground">PV prom. del ganador</p>
        </div>
        <div className={KPI_CARD}>
          <p className="text-lg font-extrabold leading-tight tabular-nums">
            {stats.recordScore === null ? '—' : displayScore(stats.recordScore.score)}
          </p>
          <p className="text-[11px] leading-tight text-muted-foreground">Récord PV</p>
          {stats.recordScore !== null ? (
            <p className="mt-0.5 truncate text-[10px] leading-tight text-muted-foreground">
              {recordHolderName !== undefined ? `${recordHolderName} · ` : ''}
              {formatDate(stats.recordScore.playedAt)}
            </p>
          ) : null}
        </div>
        <div className={KPI_CARD}>
          <p className="text-lg font-extrabold leading-tight tabular-nums">
            {stats.avgRounds === null ? '—' : formatNumber(stats.avgRounds)}
          </p>
          <p className="text-[11px] leading-tight text-muted-foreground">Rondas prom.</p>
          {stats.avgRounds === null ? (
            <p className="mt-0.5 text-[10px] leading-tight text-muted-foreground">
              cargá rondas para ver el promedio
            </p>
          ) : null}
        </div>
      </div>

      {/* Top líderes */}
      {leaders.length > 0 ? (
        <div className="mt-4">
          <h3 className="mb-1.5 text-sm font-bold">Top líderes</h3>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-[10px] uppercase tracking-wide text-muted-foreground">
                <th className="py-1 text-left font-semibold">Líder</th>
                <th className="py-1 text-center font-semibold">PJ</th>
                <th className="py-1 text-center font-semibold">V</th>
                <th className="py-1 text-right font-semibold">WR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {leaders.map((leader) => (
                <tr key={leader.leader}>
                  <td className="py-1.5 pr-2 font-medium">
                    <span className="block max-w-44 truncate">{leader.leader}</span>
                  </td>
                  <td className="py-1.5 text-center tabular-nums text-muted-foreground">{leader.played}</td>
                  <td className="py-1.5 text-center font-semibold tabular-nums">{leader.wins}</td>
                  <td className="py-1.5 text-right tabular-nums">{formatPercent(leader.winrate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {/* Alianzas más ganadoras */}
      <div className="mt-4">
        <h3 className="mb-2 text-sm font-bold">Alianzas más ganadoras</h3>
        {alliances.length === 0 ? (
          <p className="text-sm text-muted-foreground">Todavía no hay alianzas registradas.</p>
        ) : (
          <div className="space-y-2">
            {alliances.map((faction) => {
              const winrate = faction.winrateWithAlliance;
              const pct =
                winrate !== null && Number.isFinite(winrate) && maxAllianceWinrate > 0
                  ? Math.max(0, Math.min(100, (winrate / maxAllianceWinrate) * 100))
                  : 0;
              return (
                <div key={faction.faction} className="flex items-center gap-2">
                  <span className="w-28 shrink-0 truncate text-xs font-semibold">{faction.faction}</span>
                  <div className={BAR_TRACK}>
                    <div
                      className={cn('h-full rounded-full', FACTION_BAR[faction.faction])}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-24 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground">
                    {winrate === null ? '—' : formatPercent(winrate)} · {faction.playedWithAlliance} PJ
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Extras de los ganadores: ocultos sin datos. */}
      {stats.swordmaster.matchesWithData > 0 || stats.highCouncil.matchesWithData > 0 ? (
        <div className="mt-4 grid grid-cols-2 gap-2">
          {stats.swordmaster.matchesWithData > 0 ? (
            <FlagMini icon={Swords} label="Maestro de Espadas" stat={stats.swordmaster} />
          ) : null}
          {stats.highCouncil.matchesWithData > 0 ? (
            <FlagMini icon={Landmark} label="Alto Consejo" stat={stats.highCouncil} />
          ) : null}
        </div>
      ) : null}

      {/* Winrate por color: con el color real; oculto sin datos. */}
      {colorsWithData ? (
        <div className="mt-4">
          <h3 className="mb-2 text-sm font-bold">Winrate por color</h3>
          <div className="space-y-2">
            {DUNE_COLORS.map((name) => {
              const stat = stats.colors.find((color) => color.color === name);
              const played = stat?.played ?? 0;
              const wins = stat?.wins ?? 0;
              const winrate = stat?.winrate ?? 0;
              const pct = Number.isFinite(winrate) ? Math.max(0, Math.min(100, winrate * 100)) : 0;
              return (
                <div key={name} className="flex items-center gap-2">
                  <span className="flex w-28 shrink-0 items-center gap-1.5 truncate text-xs font-semibold">
                    <span
                      aria-hidden="true"
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: DUNE_COLOR_HEX[name] }}
                    />
                    {name}
                  </span>
                  <div className={BAR_TRACK}>
                    <div
                      className="h-full rounded-full"
                      style={{ backgroundColor: DUNE_COLOR_HEX[name], width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-24 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground">
                    {wins}V de {played} · {formatPercent(winrate)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </Card>
  );
}

function FlagMini({ icon: Icon, label, stat }: { icon: LucideIcon; label: string; stat: DuneFlagStat }) {
  const winrate = stat.winrateWith;
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-border bg-muted/40 p-2.5">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400">
        <Icon size={16} strokeWidth={2.5} />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-bold leading-tight tabular-nums">
          {winrate === null ? '—' : formatPercent(winrate)}
        </p>
        <p className="truncate text-[11px] leading-tight text-muted-foreground">
          {label} · {stat.matchesWithData} partidas con dato
        </p>
      </div>
    </div>
  );
}
