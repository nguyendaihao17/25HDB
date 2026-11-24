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
import { api } from '../../services/api';
import type { VarianceSummaryResponse } from '../../types';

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

  const events = summary?.events || [];
  const chartData = events.map((ev, idx) => {
    const planned = ev.planned_amount_vnd ?? 0;
    const actual = ev.actual_amount_vnd ?? 0;
    const label = ev.description ? (ev.description.length > 18 ? ev.description.slice(0, 16) + '…' : ev.description) : `Mốc #${idx + 1}`;
    return {
      id: idx + 1,
      label,
      fullTitle: ev.description || `Sự kiện ${ev.event_type} (Mốc ${idx + 1})`,
      planned,
      actual,
      variance: actual - planned,
      dayInfo: `Dự kiến: Ngày ${ev.planned_day ?? 0} · Thực tế: Ngày ${ev.actual_day ?? 0}`,
    };
  });

  return (
    <Card className="space-y-4">
      <SectionHeader
        title="Đối chiếu dòng tiền: Kế hoạch vs Thực tế"
        description="So sánh giá trị tài chính dự kiến theo mô phỏng MORPHOS với dòng tiền thực tế."
        icon={<BarChart3 className="size-4 text-primary" />}
      />

      {error ? (
        <p className="rounded-control bg-danger/10 p-3 text-xs text-danger">{error}</p>
      ) : chartData.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="size-5" />}
          title="Chưa có dữ liệu so sánh"
          description="Hãy thêm ít nhất một sự kiện thực tế để hiển thị biểu đồ đối chiếu."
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
                <XAxis
                  {...chartAxis}
                  dataKey="label"
                  interval={0}
                  tick={{ fontSize: 11 }}
                />
                <YAxis
                  {...chartAxis}
                  width={76}
                  tickFormatter={formatCompactVnd}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const item = payload[0]?.payload;
                    return (
                      <div className="rounded-card border border-border bg-surface p-3 shadow-lg text-xs space-y-1.5">
                        <p className="font-semibold text-fg">{item.fullTitle}</p>
                        <p className="text-[11px] text-muted">{item.dayInfo}</p>
                        <div className="border-t border-border pt-1.5 space-y-1">
                          <p className="flex justify-between gap-4 text-muted">
                            <span>Kế hoạch:</span>
                            <span className="font-mono font-medium text-fg">{formatVnd(item.planned)}</span>
                          </p>
                          <p className="flex justify-between gap-4 text-muted">
                            <span>Thực tế:</span>
                            <span className="font-mono font-medium text-fg">{formatVnd(item.actual)}</span>
                          </p>
                          <p className={`flex justify-between gap-4 font-semibold ${item.variance > 0 ? 'text-danger' : item.variance < 0 ? 'text-success' : 'text-muted'}`}>
                            <span>Chênh lệch:</span>
                            <span className="font-mono">
                              {item.variance > 0 ? `+${formatVnd(item.variance)}` : formatVnd(item.variance)}
                            </span>
                          </p>
                        </div>
                      </div>
                    );
                  }}
                />
                <Legend verticalAlign="top" height={36} wrapperStyle={{ display: 'none' }} />
                <Bar
                  dataKey="planned"
                  name="Kế hoạch"
                  fill="rgb(var(--primary))"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={40}
                />
                <Bar
                  dataKey="actual"
                  name="Thực tế"
                  fill="#10b981"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={40}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </Card>
  );
};
