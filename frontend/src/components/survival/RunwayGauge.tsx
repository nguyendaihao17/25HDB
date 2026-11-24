import React from 'react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip } from 'recharts';
import { AlertTriangle, CheckCircle, ShieldAlert, TrendingDown } from 'lucide-react';
import { Card } from '../common';
import { formatVnd, formatCompactVnd } from '../../utils/formatters';
import type { RunwayResult } from '../../types';

interface RunwayGaugeProps {
  result: RunwayResult | null;
  isLoading?: boolean;
}

export function RunwayGauge({ result, isLoading = false }: RunwayGaugeProps) {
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
            Nhập vốn đầu kỳ, định phí hàng tháng và các khoản thu dự kiến để tính toán ngày sống sót của doanh nghiệp.
          </p>
        </div>
      </Card>
    );
  }

  const { runway_days, runway_months, burn_rate_per_day_vnd, survived_full_period, monthly_snapshots, zero_cash_day } = result;

  // Gauge calculation (max 365 days)
  const maxDays = 365;
  const pct = Math.min(100, Math.max(0, (runway_days / maxDays) * 100));
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (pct / 100) * circumference;

  const toneColor =
    runway_days < 30 ? 'text-danger stroke-danger' : runway_days < 90 ? 'text-warning stroke-warning' : 'text-success stroke-success';

  const chartData = monthly_snapshots.map((s) => ({
    name: `T${s.month}`,
    balance: s.closing_balance_vnd,
    outflows: s.cumulative_outflows_vnd,
  }));

  return (
    <Card className="border-border">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="text-h3 font-semibold text-fg flex items-center gap-2">
            <TrendingDown className="size-5 text-primary" />
            Đồng hồ Runway Sinh tồn
          </h3>
          <p className="text-caption text-muted">
            Mô phỏng chân thực ngày tiền mặt giảm xuống dưới ngưỡng an toàn theo quy tắc CHI TRƯỚC - THU SAU.
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
            runway_days < 30
              ? 'bg-danger/15 text-danger'
              : runway_days < 90
              ? 'bg-warning/15 text-warning'
              : 'bg-success/15 text-success'
          }`}
        >
          {runway_days < 30 ? (
            <AlertTriangle className="size-3.5" />
          ) : (
            <CheckCircle className="size-3.5" />
          )}
          {runway_days < 30 ? 'Nguy cấp (< 1 tháng)' : runway_days < 90 ? 'Cảnh giác (< 3 tháng)' : 'An toàn (> 3 tháng)'}
        </span>
      </div>

      <div className="grid gap-6 md:grid-cols-[220px_1fr] items-center">
        {/* SVG Circular Gauge */}
        <div className="relative flex flex-col items-center justify-center">
          <svg className="size-40 -rotate-90 transform" viewBox="0 0 140 140">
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
            <span className="text-xs font-semibold text-muted">NGÀY SỐNG</span>
            <span className="text-2xs text-muted mt-0.5">({runway_months} tháng)</span>
          </div>
        </div>

        {/* Detailed Metrics */}
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-control border border-border bg-surface-2/60 p-3">
              <span className="text-caption text-muted">Ngày hết tiền mặt dự kiến</span>
              <p className="mt-1 font-mono text-base font-bold text-fg">
                {zero_cash_day !== null ? `Ngày thứ +${zero_cash_day}` : 'Vượt qua 365 ngày ✓'}
              </p>
              <span className="text-2xs text-muted">
                {zero_cash_day !== null ? 'Chạm ngưỡng dự phòng tối thiểu' : 'Dòng tiền tự bù đắp chi phí'}
              </span>
            </div>

            <div className="rounded-control border border-border bg-surface-2/60 p-3">
              <span className="text-caption text-muted">Tốc độ đốt tiền (Burn Rate)</span>
              <p className="mt-1 font-mono text-base font-bold text-danger">
                {formatVnd(burn_rate_per_day_vnd)}
                <span className="text-xs font-normal text-muted">/ngày</span>
              </p>
              <span className="text-2xs text-muted">Bình quân chi trừ thu mỗi ngày</span>
            </div>
          </div>

          <div className="rounded-control border border-border bg-surface-2/40 p-3">
            <span className="text-caption text-muted block mb-1">Xu hướng số dư tiền mặt 12 tháng (VNĐ)</span>
            <div className="h-24 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
                  <defs>
                    <linearGradient id="balanceGrad" x1="0" y1="0" x2="0" y2="1">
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
                    fill="url(#balanceGrad)"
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
