import type { ReactNode } from 'react';

export function ChartTooltip({ active, title, rows }: { active?: boolean; title: ReactNode; rows: { label: string; color: string; value: ReactNode }[] }) {
  if (!active || !rows.length) return null;
  return <div className="chart-tooltip space-y-2">
    <p className="font-semibold">{title}</p>
    <dl className="space-y-1">{rows.map(row => <div key={row.label} className="flex items-baseline justify-between gap-4">
      <dt className="flex items-center gap-2 text-muted"><i aria-hidden="true" className="size-2 rounded-full" style={{ background: row.color }} />{row.label}</dt>
      <dd className="text-right font-semibold tabular-nums">{row.value}</dd>
    </div>)}</dl>
  </div>;
}

export const chartAxis = { tickLine: false, axisLine: false, tick: { fontSize: 12, fill: 'rgb(var(--muted))' } };
export const chartGrid = { vertical: false, stroke: 'rgb(var(--muted) / .4)', strokeDasharray: '3 3' };
