'use client';

/** Histograma de puntajes de un juego (Recharts). */
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const TOOLTIP_STYLE = {
  background: 'var(--p-surface)',
  border: '1px solid var(--p-line)',
  borderRadius: 12,
  color: 'var(--p-text)',
  fontSize: 12,
} as const;

export function ScoreDistributionChart({
  data,
  height = 220,
  accent = '#f5b642',
}: {
  data: Array<{ label: string; count: number }>;
  height?: number;
  accent?: string;
}) {
  if (data.length === 0) return null;
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -18 }}>
          <CartesianGrid stroke="#94a3b8" strokeOpacity={0.25} vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 10, fill: '#94a3b8' }}
            tickLine={false}
            axisLine={{ stroke: '#94a3b8', strokeOpacity: 0.4 }}
          />
          <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} width={34} />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            labelStyle={{ color: 'var(--p-text-muted)' }}
            cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
          />
          <Bar dataKey="count" name="Resultados" fill={accent} radius={[6, 6, 0, 0]} maxBarSize={48} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
