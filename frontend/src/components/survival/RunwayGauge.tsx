import React, { useId, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  ReferenceLine,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import { AlertTriangle, CheckCircle, ShieldAlert, TrendingDown } from 'lucide-react';
import { Card } from '../common';
import { formatVnd, formatCompactVnd } from '../../utils/formatters';
import type { RunwayResult, ShockResult, SurvivalLever } from '../../types';

interface RunwayGaugeProps {
  result: RunwayResult | null;
  isLoading?: boolean;
  minReserveVnd?: number;
  shocks?: ShockResult[];
  levers?: SurvivalLever[];
}

export function RunwayGauge({
  result,
  isLoading = false,
  minReserveVnd,
  shocks = [],
  levers = [],
}: RunwayGaugeProps) {
  const balanceGradientId = `balanceGrad-${useId().replace(/:/g, '')}`;
  const [showShockOverlay, setShowShockOverlay] = useState(true);
  const [showLeverOverlay, setShowLeverOverlay] = useState(true);

  if (isLoading) {
    return (
      <Card className="flex h-72 items-center justify-center border-border">
        <p className="text-sm text-muted animate-pulse">Đang mô phỏng chân trời sống sót (Runway)…</p>
      </Card>
    );
  }

  if (!result) {
    return (
      <Card className="flex h-72 items-center justify-center border-border text-center p-6">
        <div>
          <ShieldAlert className="size-10 text-muted mx-auto mb-2" />
          <h4 className="text-sm font-semibold text-fg">Chưa có kết quả Runway</h4>
          <p className="text-xs text-muted mt-1 max-w-sm">
            Thiết lập vốn, thêm khoản thu dự kiến và khai báo chi phí vận hành hoặc lịch thanh toán nhà cung cấp trong Bối cảnh tài chính.
          </p>
        </div>
      </Card>
    );
  }

  const { runway_days, runway_months, burn_rate_per_day_vnd, survived_full_period, monthly_snapshots, zero_cash_day } = result;
  const isBelowReserve = minReserveVnd !== undefined && result.min_balance_vnd < minReserveVnd;

  // Gauge calculation (max 365 days)
  const maxDays = 365;
  const pct = Math.min(100, Math.max(0, (runway_days / maxDays) * 100));
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (pct / 100) * circumference;

  const toneColor =
    runway_days < 30
      ? 'text-danger stroke-danger'
      : runway_days < 90
        ? 'text-warning stroke-warning'
        : 'text-success stroke-success';
  const statusTone = zero_cash_day === null
    ? 'bg-success/15 text-success'
    : runway_days < 30
      ? 'bg-danger/15 text-danger'
      : 'bg-warning/15 text-warning';
  const statusLabel = zero_cash_day === null
    ? 'Qua kỳ mô phỏng'
    : runway_days < 30
      ? 'Chạm ngưỡng trong < 1 tháng'
      : runway_days < 90
        ? 'Chạm ngưỡng trong < 3 tháng'
        : 'Chạm ngưỡng sau ≥ 3 tháng';

  const topLever = levers[0] ?? null;
  const worstShock = shocks.length
    ? [...shocks].sort((a, b) => a.shocked_runway_days - b.shocked_runway_days)[0]
    : null;

  const leverByMonth = new Map<number, number>(
    (topLever?.monthly_snapshots ?? []).map((m) => [m.month, m.closing_balance_vnd]),
  );
  const shockByMonth = new Map<number, number>(
    (worstShock?.monthly_snapshots ?? []).map((m) => [m.month, m.closing_balance_vnd]),
  );

  const chartData = monthly_snapshots.map((s) => {
    const baseBal = s.closing_balance_vnd;
    const leverBal = leverByMonth.get(s.month);
    const shockBal = shockByMonth.get(s.month);
    return {
      name: `T${s.month}`,
      balance: baseBal,
      leverBalance: leverBal !== undefined ? leverBal : undefined,
      shockBalance: shockBal !== undefined ? shockBal : undefined,
      outflows: s.cumulative_outflows_vnd,
    };
  });

  return (
    <Card className="survival-runway-card border-border">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-h3 font-semibold text-fg">
            <TrendingDown className="size-5 text-primary" aria-hidden="true" />
            Runway theo dòng tiền
          </h3>
          <p className="mt-1 text-caption text-muted">
            Số ngày đến khi tiền mặt chạm ngưỡng dự phòng, theo lịch thu chi hiện có.
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${statusTone}`}
        >
          {zero_cash_day !== null ? (
            <AlertTriangle className="size-3.5" aria-hidden="true" />
          ) : (
            <CheckCircle className="size-3.5" aria-hidden="true" />
          )}
          {statusLabel}
        </span>
      </div>

      <div className="grid items-center gap-5 lg:grid-cols-[minmax(12rem,.7fr)_minmax(0,1.8fr)] lg:gap-7">
        {/* SVG Circular Gauge */}
        <div className="relative flex flex-col items-center justify-center">
          <svg className="size-36 -rotate-90 transform sm:size-40" viewBox="0 0 140 140" role="img" aria-label={`Runway ${survived_full_period ? 'trên 365' : runway_days} ngày`}>
            <circle
              cx="70"
              cy="70"
              r={radius}
              stroke="currentColor"
              strokeWidth="12"
              fill="transparent"
              className="text-surface-2"
            />
            <circle
              cx="70"
              cy="70"
              r={radius}
              stroke="currentColor"
              strokeWidth="12"
              fill="transparent"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              className={`${toneColor} transition-all duration-700 ease-out`}
            />
          </svg>
          <div className="absolute flex flex-col items-center justify-center text-center">
            <span className="font-mono text-3xl font-extrabold text-fg">
              {survived_full_period ? '> 365' : runway_days}
            </span>
            <span className="text-xs font-semibold text-muted">NGÀY RUNWAY</span>
            <span className="mt-0.5 text-2xs text-muted">{runway_months} tháng</span>
          </div>
        </div>

        {/* Detailed Metrics */}
        <div className="min-w-0 space-y-3">
          <div className="survival-runway-metrics grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-control border border-border bg-surface-2/60 p-3">
              <span className="text-caption text-muted">Ngày chạm ngưỡng dự phòng</span>
              <p className="mt-1 font-mono text-base font-bold text-fg">
                {zero_cash_day !== null ? `Ngày thứ +${zero_cash_day}` : 'Vượt qua 365 ngày ✓'}
              </p>
              <span className="text-2xs text-muted">
                {zero_cash_day !== null ? 'Theo lịch dòng tiền đã nhập' : 'Không chạm ngưỡng trong kỳ mô phỏng'}
              </span>
            </div>

            <div className="rounded-control border border-border bg-surface-2/60 p-3">
              <span className="text-caption text-muted">Burn ròng bình quân</span>
              <p className={`mt-1 font-mono text-base font-bold ${burn_rate_per_day_vnd > 0 ? 'text-danger' : 'text-fg'}`}>
                {formatVnd(burn_rate_per_day_vnd)}
                <span className="text-xs font-normal text-muted">/ngày</span>
              </p>
              <span className="text-2xs text-muted">Chi ròng trừ thu trong kỳ mô phỏng</span>
            </div>

            <div className="rounded-control border border-border bg-surface-2/60 p-3 sm:col-span-2">
              <span className="text-caption text-muted">Số dư thấp nhất dự kiến</span>
              <p className={`mt-1 font-mono text-base font-bold ${isBelowReserve ? 'text-danger' : 'text-fg'}`}>
                {formatVnd(result.min_balance_vnd)}
              </p>
              <span className="text-2xs text-muted">
                {minReserveVnd !== undefined ? `Ngưỡng dự phòng ${formatVnd(minReserveVnd)} · ` : ''}
                ngày thứ +{result.min_balance_day}
              </span>
            </div>
          </div>

          <div className="rounded-control border border-border bg-surface-2/40 p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-caption font-semibold text-fg">
                Biểu đồ Đa kịch bản Dòng tiền theo tháng (Cơ sở vs Cú sốc vs Đòn bẩy)
              </span>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 font-medium text-primary">
                  ● Cơ sở
                </span>
                {topLever && (
                  <button
                    type="button"
                    onClick={() => setShowLeverOverlay((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium transition-colors ${
                      showLeverOverlay
                        ? 'border-success/40 bg-success/15 text-success'
                        : 'border-border bg-surface text-muted'
                    }`}
                  >
                    ● +Đòn bẩy (+{topLever.delta_days_survived}d)
                  </button>
                )}
                {worstShock && (
                  <button
                    type="button"
                    onClick={() => setShowShockOverlay((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium transition-colors ${
                      showShockOverlay
                        ? 'border-danger/40 bg-danger/15 text-danger'
                        : 'border-border bg-surface text-muted'
                    }`}
                  >
                    ● Cú sốc ({worstShock.shocked_runway_days}d)
                  </button>
                )}
              </div>
            </div>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id={balanceGradientId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="var(--primary)" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tickFormatter={(v) => formatCompactVnd(v)} tick={{ fontSize: 10 }} />
                  <Tooltip
                    formatter={(val: any, name: any) => {
                      const label =
                        name === 'leverBalance'
                          ? 'Sau bật đòn bẩy tối ưu'
                          : name === 'shockBalance'
                          ? 'Khi dính cú sốc'
                          : 'Số dư kịch bản cơ sở';
                      return [formatVnd(Number(val)), label];
                    }}
                    labelFormatter={(lbl) => `Tháng: ${lbl}`}
                    contentStyle={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', fontSize: '12px' }}
                  />
                  {minReserveVnd !== undefined && minReserveVnd > 0 && (
                    <ReferenceLine
                      y={minReserveVnd}
                      stroke="#d97706"
                      strokeDasharray="4 4"
                      label={{ value: 'Dự phòng', position: 'insideTopRight', fontSize: 10, fill: '#d97706' }}
                    />
                  )}
                  <Area
                    type="monotone"
                    dataKey="balance"
                    stroke="var(--primary)"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill={`url(#${balanceGradientId})`}
                  />
                  {topLever && showLeverOverlay && (
                    <Line
                      type="monotone"
                      dataKey="leverBalance"
                      stroke="#16a34a"
                      strokeWidth={2}
                      dot={false}
                    />
                  )}
                  {worstShock && showShockOverlay && (
                    <Line
                      type="monotone"
                      dataKey="shockBalance"
                      stroke="#dc2626"
                      strokeWidth={1.75}
                      strokeDasharray="4 4"
                      dot={false}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}
