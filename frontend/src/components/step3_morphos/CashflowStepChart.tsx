import { useId } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Area, AreaChart, CartesianGrid, ReferenceArea, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartNoAxesCombined } from 'lucide-react';
import { Card, EmptyState, SectionHeader } from '../common';
import { chartAxis, chartGrid, ChartTooltip } from '../common/ChartTooltip';
import { formatCompactVnd, formatVnd } from '../../utils/formatters';
import type { CashflowDaySnapshot } from '../../types';

interface CashflowStepChartProps {
  timeline: CashflowDaySnapshot[];
  minReserveVnd: number;
  initialCashVnd: number;
}

export function CashflowStepChart({ timeline, minReserveVnd, initialCashVnd }: CashflowStepChartProps) {
  const id = useId();
  const reduced = useReducedMotion();
  const data = [
    { id: 0, name: 'Đầu kỳ', balance: initialCashVnd, details: '' },
    ...timeline.filter(point => point.total_outflow_vnd || point.total_inflow_vnd).map((point, index) => ({
      id: index + 1,
      name: 'Ngày ' + point.day + (point.total_outflow_vnd ? ' · Chi' : point.total_inflow_vnd ? ' · Thu' : ''),
      balance: point.closing_balance_vnd,
      details: [...point.outflow_details, ...point.inflow_details].join(' · '),
    })),
  ];
  const lowest = data.reduce((min, item) => item.balance < min.balance ? item : min);
  const belowReserve = lowest.balance < minReserveVnd;
  const brand = 'rgb(var(--step-ink))';

  return (
    <Card className="space-y-4">
      <SectionHeader title={!timeline.length ? 'Diễn biến dòng tiền' : belowReserve ? 'Số dư thấp nhất dưới mức dự trữ' : 'Số dư thấp nhất đạt mức dự trữ'} description="Khoản chi được ghi nhận trước khoản thu cùng ngày." icon={<ChartNoAxesCombined className="size-4" />} />
      {timeline.length ? (
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-caption text-muted">
            <span className="flex items-center gap-2"><i aria-hidden="true" className="size-2 rounded-full" style={{ background: brand }} /> Số dư tiền mặt</span>
            <span className="flex items-center gap-2"><i aria-hidden="true" className="w-4 border-t border-dashed border-warning" /> Dự trữ tối thiểu · <span className="tabular-nums">{formatVnd(minReserveVnd)}</span></span>
          </div>
          <div className="finance-chart h-[300px] w-full sm:h-[360px]" role="img" aria-label="Biểu đồ số dư tiền mặt theo mốc thanh toán">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} margin={{ top: 16, right: 12, left: 0, bottom: 8 }}>
                <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={brand} stopOpacity={0.16} /><stop offset="100%" stopColor={brand} stopOpacity={0} /></linearGradient></defs>
                <CartesianGrid {...chartGrid} />
                <XAxis {...chartAxis} dataKey="id" minTickGap={20} tickFormatter={index => data[index]?.name ?? ''} />
                <YAxis {...chartAxis} width={72} tickFormatter={formatCompactVnd} />
                <Tooltip content={({ active, payload }) => <ChartTooltip active={active} title={payload?.[0]?.payload?.name} rows={payload?.length ? [{ label: 'Số dư', color: brand, value: formatVnd(Number(payload[0].value)) }] : []} />} />
                {belowReserve && <ReferenceArea y1={lowest.balance} y2={minReserveVnd} fill="rgb(var(--danger))" fillOpacity={0.09} />}
                <ReferenceLine y={minReserveVnd} ifOverflow="extendDomain" stroke="rgb(var(--warning))" strokeDasharray="3 3" label={{ value: 'Dự trữ tối thiểu', position: 'insideTopRight', fill: 'rgb(var(--warning))', fontSize: 12 }} />
                <Area type="stepAfter" dataKey="balance" stroke={brand} strokeWidth={2.5} fill={`url(#${id})`} dot={false} activeDot={{ r: 4 }} isAnimationActive={!reduced} animationDuration={600} animationEasing="ease-out" />
                <ReferenceDot x={lowest.id} y={lowest.balance} r={4} fill={belowReserve ? 'rgb(var(--danger))' : brand} stroke="rgb(var(--surface))" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <p className="rounded-control bg-surface-2 px-3 py-2 text-sm text-muted">Điểm thấp nhất · {lowest.name} · <strong className={'tabular-nums ' + (belowReserve ? 'text-danger' : 'text-fg')}>{formatVnd(lowest.balance)}</strong></p>
          <details className="border-t border-border pt-3">
            <summary className="focus-ring cursor-pointer text-sm text-muted">Xem các mốc thu, chi và số dư</summary>
            <ul className="mt-3 divide-y divide-border text-sm">
              {data.map(point => <li key={point.id} className="flex flex-wrap justify-between gap-2 py-2"><span><span className="tabular-nums">{point.name}</span> {point.details && <span className="text-muted">· {point.details}</span>}</span><strong className={'ml-auto text-right tabular-nums ' + (point.balance < minReserveVnd ? 'text-danger' : '')}>{formatVnd(point.balance)}</strong></li>)}
            </ul>
          </details>
        </>
      ) : <EmptyState title="Chưa có mốc dòng tiền" description="Kiểm tra lịch thanh toán rồi chạy lại mô phỏng." />}
    </Card>
  );
}
