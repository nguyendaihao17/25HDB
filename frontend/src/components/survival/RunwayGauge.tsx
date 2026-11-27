import React, { useId } from 'react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip } from 'recharts';
import { AlertTriangle, CheckCircle, ShieldAlert, TrendingDown } from 'lucide-react';
import { Card } from '../common';
import { formatVnd, formatCompactVnd } from '../../utils/formatters';
import type { RunwayResult } from '../../types';

interface RunwayGaugeProps {
  result: RunwayResult | null;
  isLoading?: boolean;
  minReserveVnd?: number;
}

export function RunwayGauge({ result, isLoading = false, minReserveVnd }: RunwayGaugeProps) {
  const balanceGradientId = `balanceGrad-${useId().replace(/:/g, '')}`;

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

  const chartData = monthly_snapshots.map((s) => ({
    name: `T${s.month}`,
    balance: s.closing_balance_vnd,
    outflows: s.cumulative_outflows_vnd,
  }));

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
            <span className="mb-1 block text-caption text-muted">Số dư cuối tháng trong kỳ mô phỏng (VNĐ)</span>
            <div className="h-24 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
                  <defs>
                    <linearGradient id={balanceGradientId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="var(--primary)" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tickFormatter={(v) => formatCompactVnd(v)} tick={{ fontSize: 10 }} />
                  <Tooltip
                    formatter={(val: any) => [formatVnd(Number(val)), 'Số dư cuối kỳ']}
                    labelFormatter={(lbl) => `Tháng: ${lbl}`}
                    contentStyle={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', fontSize: '12px' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="balance"
                    stroke="var(--primary)"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill={`url(#${balanceGradientId})`}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}
