'use client';

/** Evolución de victorias acumuladas por jugador (Recharts). */
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export interface ChartPlayer {
  id: string;
  name: string;
  color: string | null;
}

const TOOLTIP_STYLE = {
  background: 'var(--p-surface)',
  border: '1px solid var(--p-line)',
  borderRadius: 12,
  color: 'var(--p-text)',
  fontSize: 12,
} as const;

export function WinsEvolutionChart({
  data,
  players,
  height = 260,
}: {
  data: Array<Record<string, number | string>>;
  players: ChartPlayer[];
  height?: number;
}) {
  if (data.length === 0 || players.length === 0) return null;
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -18 }}>
          <CartesianGrid stroke="#94a3b8" strokeOpacity={0.25} vertical={false} />
          <XAxis
            dataKey="fecha"
            tick={{ fontSize: 10, fill: '#94a3b8' }}
            tickLine={false}
            axisLine={{ stroke: '#94a3b8', strokeOpacity: 0.4 }}
            interval="preserveStartEnd"
          />
          <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} width={34} />
          <Tooltip contentStyle={TOOLTIP_STYLE} labelStyle={{ color: 'var(--p-text-muted)' }} />
          <Legend wrapperStyle={{ fontSize: 11 }} iconType="plainline" />
          {players.map((p) => (
            <Line
              key={p.id}
              type="monotone"
              dataKey={p.id}
              name={p.name}
              stroke={p.color ?? '#94a3b8'}
              strokeWidth={2.5}
              dot={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
