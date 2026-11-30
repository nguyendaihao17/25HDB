import React, { useState, useEffect } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { Card, EmptyState, SectionHeader, Skeleton } from '../common';
import { chartAxis, chartGrid } from '../common/ChartTooltip';
import { formatCompactVnd, formatVnd } from '../../utils/formatters';
import {
  getTrackingEventTypeLabel,
  getVarianceAmountClass,
  getVarianceAmountHint,
} from '../../utils/trackingVariance';
import { api } from '../../services/api';
import type { ActualEventType, VarianceSummaryResponse } from '../../types';

interface PlanVsActualChartProps {
  decisionId: string;
  refreshKey?: number;
}

export const PlanVsActualChart: React.FC<PlanVsActualChartProps> = ({
  decisionId,
  refreshKey,
}) => {
  const [summary, setSummary] = useState<VarianceSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isCancelled = false;

    const fetchVariance = async () => {
      if (!decisionId) return;
      try {
        setLoading(true);
        setError(null);
        const data = await api.getVarianceSummary(decisionId);
        if (!isCancelled) {
          setSummary(data);
        }
      } catch (err) {
        if (!isCancelled) {
          setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu biểu đồ');
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    };

    void fetchVariance();
    return () => {
      isCancelled = true;
    };
  }, [decisionId, refreshKey]);

  if (loading) {
    return (
      <Card className="space-y-4">
        <Skeleton className="h-6 w-1/3" />
        <Skeleton className="h-[280px] w-full" />
      </Card>
    );
  }

  // Chỉ đưa các sự kiện có dữ liệu tiền (inflow, payment, other) vào biểu đồ cột dòng tiền
  const cashEvents = (summary?.events || []).filter(
    (ev) => ev.event_type !== 'delivery' || (ev.planned_amount_vnd ?? 0) > 0 || (ev.actual_amount_vnd ?? 0) > 0,
  );

  const chartData = cashEvents.map((ev, idx) => {
    const hasPlanned = ev.planned_amount_vnd != null;
    const hasActual = ev.actual_amount_vnd != null;
    const planned = ev.planned_amount_vnd ?? 0;
    const actual = ev.actual_amount_vnd ?? 0;
    const variance = ev.variance_amount_vnd ?? (hasPlanned && hasActual ? actual - planned : null);
    const label = ev.description
      ? ev.description.length > 18
        ? `${ev.description.slice(0, 16)}…`
        : ev.description
      : `${getTrackingEventTypeLabel(ev.event_type)} #${idx + 1}`;
    return {
      id: idx + 1,
      eventType: ev.event_type as ActualEventType,
      typeLabel: getTrackingEventTypeLabel(ev.event_type),
      label,
      fullTitle: ev.description || `${getTrackingEventTypeLabel(ev.event_type)} (Mốc ${idx + 1})`,
      planned,
      actual,
      hasPlanned,
      variance,
      dayInfo: `Dự kiến: ${ev.planned_day != null ? `Ngày ${ev.planned_day}` : 'Phát sinh'} · Thực tế: ${
        ev.actual_day != null ? `Ngày ${ev.actual_day}` : '—'
      }`,
    };
  });

  return (
    <Card className="space-y-4">
      <SectionHeader
        title="Đối chiếu dòng tiền: Kế hoạch vs Thực tế"
        description="So sánh từng khoản Thu (inflow) & Chi (outflow) theo mốc đã ghi nhận."
        icon={<BarChart3 className="size-4 text-primary" />}
      />

      {error ? (
        <p className="rounded-control bg-danger/10 p-3 text-xs text-danger">{error}</p>
      ) : chartData.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="size-5" />}
          title="Chưa có dữ liệu so sánh"
          description="Hãy thêm ít nhất một sự kiện thu/chi thực tế để hiển thị biểu đồ đối chiếu."
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-caption text-muted">
            <span className="flex items-center gap-2">
              <i aria-hidden="true" className="size-3 rounded-sm bg-primary/70" /> Kế hoạch (Planned)
            </span>
            <span className="flex items-center gap-2">
              <i aria-hidden="true" className="size-3 rounded-sm bg-emerald-500" /> Thực tế (Actual)
            </span>
          </div>

          <div className="finance-chart h-[300px] w-full sm:h-[340px]" role="img" aria-label="Biểu đồ so sánh kế hoạch và thực tế">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 16, right: 16, left: 0, bottom: 24 }}>
                <CartesianGrid {...chartGrid} />
                <XAxis {...chartAxis} dataKey="label" interval={0} tick={{ fontSize: 11 }} />
                <YAxis {...chartAxis} width={76} tickFormatter={formatCompactVnd} />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const item = payload[0]?.payload as (typeof chartData)[number];
                    const toneClass = getVarianceAmountClass(item.eventType, item.variance);
                    const hint = getVarianceAmountHint(item.eventType, item.variance);
                    return (
                      <div className="space-y-1.5 rounded-card border border-border bg-surface p-3 text-xs shadow-lg">
                        <p className="font-semibold text-fg">{item.fullTitle}</p>
                        <p className="text-[11px] font-medium text-primary">{item.typeLabel}</p>
                        <p className="text-[11px] text-muted">{item.dayInfo}</p>
                        <div className="space-y-1 border-t border-border pt-1.5">
                          <p className="flex justify-between gap-4 text-muted">
                            <span>Kế hoạch:</span>
                            <span className="font-mono font-medium text-fg">
                              {item.hasPlanned ? formatVnd(item.planned) : 'Phát sinh ngoài KH'}
                            </span>
                          </p>
                          <p className="flex justify-between gap-4 text-muted">
                            <span>Thực tế:</span>
                            <span className="font-mono font-medium text-fg">{formatVnd(item.actual)}</span>
                          </p>
                          <p className={`flex justify-between gap-4 font-semibold ${toneClass}`}>
                            <span>Chênh lệch{hint ? ` (${hint})` : ''}:</span>
                            <span className="font-mono">
                              {item.variance == null
                                ? '—'
                                : `${item.variance > 0 ? '+' : ''}${formatVnd(item.variance)}`}
                            </span>
                          </p>
                        </div>
                      </div>
                    );
                  }}
                />
                <Legend verticalAlign="top" height={36} wrapperStyle={{ display: 'none' }} />
                <Bar dataKey="planned" name="Kế hoạch" fill="rgb(var(--primary))" radius={[4, 4, 0, 0]} maxBarSize={40} />
                <Bar dataKey="actual" name="Thực tế" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </Card>
  );
};
