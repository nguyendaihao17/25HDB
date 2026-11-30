import { useId, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  ReferenceArea,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartNoAxesCombined, Download, Layers } from 'lucide-react';
import { Card, EmptyState, SectionHeader } from '../common';
import { chartAxis, chartGrid, ChartTooltip } from '../common/ChartTooltip';
import { formatCompactVnd, formatVnd } from '../../utils/formatters';
import type { CashflowDaySnapshot } from '../../types';

interface CashflowStepChartProps {
  timeline: CashflowDaySnapshot[];
  minReserveVnd: number;
  initialCashVnd: number;
  sku?: string;
}

export function CashflowStepChart({ timeline, minReserveVnd, initialCashVnd, sku }: CashflowStepChartProps) {
  const id = useId();
  const reduced = useReducedMotion();
  const [showFlowBars, setShowFlowBars] = useState(true);

  const activePoints = timeline.filter(point => point.total_outflow_vnd || point.total_inflow_vnd);
  const data = [
    {
      id: 0,
      day: 0,
      name: 'Đầu kỳ',
      balance: initialCashVnd,
      inflow: 0,
      outflow: 0,
      details: 'Tiền mặt đầu kỳ khả dụng',
    },
    ...activePoints.map((point, index) => ({
      id: index + 1,
      day: point.day,
      name: 'Ngày ' + point.day + (point.total_outflow_vnd && point.total_inflow_vnd ? ' · Thu/Chi' : point.total_outflow_vnd ? ' · Chi' : ' · Thu'),
      balance: point.closing_balance_vnd,
      inflow: point.total_inflow_vnd,
      outflow: point.total_outflow_vnd,
      details: [...point.outflow_details, ...point.inflow_details].join(' · '),
    })),
  ];

  const lowest = data.reduce((min, item) => (item.balance < min.balance ? item : min), data[0]);
  const belowReserve = lowest.balance < minReserveVnd;
  const shortfallGap = Math.max(0, minReserveVnd - lowest.balance);
  const totalInflow = activePoints.reduce((acc, p) => acc + p.total_inflow_vnd, 0);
  const totalOutflow = activePoints.reduce((acc, p) => acc + p.total_outflow_vnd, 0);
  const brand = 'rgb(var(--step-ink))';

  const handleExportCsv = () => {
    if (!timeline.length) return;
    const headers = ['Ngay', 'So_du_dau_ky_VND', 'Thu_vao_VND', 'Chi_ra_VND', 'So_du_cuoi_ngay_VND', 'Trang_thai', 'Chi_tiet'];
    const esc = (v: unknown) => {
      const s = String(v ?? '');
      return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = [
      headers.join(','),
      ...data.map(pt =>
        [
          pt.day,
          pt.id === 0 ? initialCashVnd : pt.balance - pt.inflow + pt.outflow,
          pt.inflow,
          pt.outflow,
          pt.balance,
          pt.balance < minReserveVnd ? 'DUOI_NGUONG_DU_PHONG' : 'AN_TOAN',
          pt.details,
        ].map(esc).join(','),
      ),
    ];
    const blob = new Blob([`\uFEFF${rows.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vietbiz-dong-tien-${sku || 'MORPHOS'}.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  return (
    <Card className="space-y-4">
      <SectionHeader
        title={!timeline.length ? 'Diễn biến dòng tiền' : belowReserve ? 'Cảnh báo: Số dư chạm dưới mức dự trữ' : 'An toàn: Số dư duy trì trên mức dự trữ'}
        description="Quy tắc thận trọng: Khoản chi được ghi nhận trước khoản thu cùng ngày."
        icon={<ChartNoAxesCombined className="size-4" />}
        action={
          timeline.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowFlowBars(v => !v)}
                aria-pressed={showFlowBars}
                className={`focus-ring inline-flex min-h-8 items-center gap-1.5 rounded-control border px-2.5 text-xs font-semibold transition ${
                  showFlowBars
                    ? 'border-primary/40 bg-primary/10 text-primary'
                    : 'border-border bg-surface text-muted hover:text-fg'
                }`}
              >
                <Layers className="size-3.5" aria-hidden="true" />
                {showFlowBars ? 'Ẩn cột Thu/Chi' : 'Hiện cột Thu/Chi'}
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="focus-ring inline-flex min-h-8 items-center gap-1.5 rounded-control border border-border bg-surface px-2.5 text-xs font-semibold text-fg transition hover:border-primary/40 hover:text-primary"
              >
                <Download className="size-3.5" aria-hidden="true" /> Xuất CSV
              </button>
            </div>
          )
        }
      />
      {timeline.length ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-caption text-muted">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <span className="flex items-center gap-1.5"><i aria-hidden="true" className="size-2.5 rounded-full" style={{ background: brand }} /> Số dư tiền mặt</span>
              {showFlowBars && (
                <>
                  <span className="flex items-center gap-1.5"><i aria-hidden="true" className="size-2.5 rounded-sm bg-emerald-500/80" /> Thu vào ({formatCompactVnd(totalInflow)})</span>
                  <span className="flex items-center gap-1.5"><i aria-hidden="true" className="size-2.5 rounded-sm bg-rose-500/75" /> Chi ra ({formatCompactVnd(totalOutflow)})</span>
                </>
              )}
              <span className="flex items-center gap-1.5"><i aria-hidden="true" className="w-4 border-t border-dashed border-warning" /> Dự trữ tối thiểu ({formatCompactVnd(minReserveVnd)})</span>
            </div>
          </div>
          <div className="finance-chart h-[310px] w-full sm:h-[360px]" role="img" aria-label="Biểu đồ số dư tiền mặt và dòng thu chi theo mốc thanh toán">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data} margin={{ top: 16, right: 12, left: 0, bottom: 8 }}>
                <defs>
                  <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor={brand} stopOpacity={0.18} />
                    <stop offset="100%" stopColor={brand} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid {...chartGrid} />
                <XAxis {...chartAxis} dataKey="id" minTickGap={18} tickFormatter={index => data[index]?.name ?? ''} />
                <YAxis {...chartAxis} width={76} tickFormatter={formatCompactVnd} />
                <Tooltip
                  content={({ active, payload }) => {
                    const row = payload?.[0]?.payload;
                    if (!active || !row) return null;
                    const rows = [
                      { label: 'Số dư cuối ngày', color: brand, value: formatVnd(Number(row.balance)) },
                      ...(row.inflow > 0 ? [{ label: 'Thu vào (+)', color: '#10b981', value: `+${formatVnd(Number(row.inflow))}` }] : []),
                      ...(row.outflow > 0 ? [{ label: 'Chi ra (-)', color: '#f43f5e', value: `-${formatVnd(Number(row.outflow))}` }] : []),
                    ];
                    return <ChartTooltip active={active} title={row.name} rows={rows} />;
                  }}
                />
                {belowReserve && <ReferenceArea y1={lowest.balance} y2={minReserveVnd} fill="rgb(var(--danger))" fillOpacity={0.09} />}
                <ReferenceLine y={minReserveVnd} ifOverflow="extendDomain" stroke="rgb(var(--warning))" strokeDasharray="3 3" label={{ value: 'Dự trữ tối thiểu', position: 'insideTopRight', fill: 'rgb(var(--warning))', fontSize: 12 }} />
                {showFlowBars && (
                  <>
                    <Bar dataKey="inflow" name="Thu vào" fill="#10b981" fillOpacity={0.65} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={!reduced} />
                    <Bar dataKey="outflow" name="Chi ra" fill="#f43f5e" fillOpacity={0.65} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={!reduced} />
                  </>
                )}
                <Area type="stepAfter" dataKey="balance" stroke={brand} strokeWidth={2.5} fill={`url(#${id})`} dot={false} activeDot={{ r: 4 }} isAnimationActive={!reduced} animationDuration={600} animationEasing="ease-out" />
                <ReferenceDot x={lowest.id} y={lowest.balance} r={4.5} fill={belowReserve ? 'rgb(var(--danger))' : brand} stroke="rgb(var(--surface))" strokeWidth={2} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className={`flex flex-wrap items-center justify-between gap-2 rounded-control border px-3.5 py-2.5 text-xs ${
            belowReserve ? 'border-danger/30 bg-danger/10 text-fg' : 'border-success/25 bg-success/10 text-fg'
          }`}>
            <span>
              Điểm trũng tiền mặt: <strong>{lowest.name}</strong> · Số dư{' '}
              <strong className={`tabular-nums ${belowReserve ? 'text-danger' : 'text-success'}`}>{formatVnd(lowest.balance)}</strong>
            </span>
            <span className="font-semibold tabular-nums">
              {belowReserve
                ? `Thiếu hụt ${formatVnd(shortfallGap)} so với dự phòng (cần bổ sung vốn hoặc dãn lịch chi)`
                : `Đệm an toàn dư +${formatVnd(lowest.balance - minReserveVnd)} trên ngưỡng dự phòng`}
            </span>
          </div>
          <details className="border-t border-border pt-3">
            <summary className="focus-ring cursor-pointer text-sm font-medium text-muted hover:text-fg">
              Xem sổ cái dòng tiền chi tiết theo từng mốc ({data.length} sự kiện)
            </summary>
            <div className="mt-3 overflow-x-auto rounded-control border border-border">
              <table className="w-full min-w-[34rem] text-left text-xs">
                <thead className="bg-surface-2 text-muted">
                  <tr className="border-b border-border">
                    <th className="px-3 py-2 font-semibold">Mốc</th>
                    <th className="px-3 py-2 font-semibold">Diễn giải</th>
                    <th className="px-3 py-2 text-right font-semibold">Thu (+)</th>
                    <th className="px-3 py-2 text-right font-semibold">Chi (−)</th>
                    <th className="px-3 py-2 text-right font-semibold">Số dư cuối ngày</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.map(point => (
                    <tr key={point.id} className={point.balance < minReserveVnd ? 'bg-danger/[0.04]' : ''}>
                      <td className="whitespace-nowrap px-3 py-2 font-mono font-semibold text-fg">N{point.day}</td>
                      <td className="px-3 py-2 text-muted">{point.details || point.name}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-success">
                        {point.inflow > 0 ? `+${formatVnd(point.inflow)}` : '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-danger">
                        {point.outflow > 0 ? `−${formatVnd(point.outflow)}` : '—'}
                      </td>
                      <td className={`whitespace-nowrap px-3 py-2 text-right font-mono font-bold tabular-nums ${point.balance < minReserveVnd ? 'text-danger' : 'text-fg'}`}>
                        {formatVnd(point.balance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      ) : <EmptyState title="Chưa có mốc dòng tiền" description="Kiểm tra lịch thanh toán rồi chạy lại mô phỏng." />}
    </Card>
  );
}
