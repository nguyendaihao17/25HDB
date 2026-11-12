import React, { useState } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts';
import { CashflowDaySnapshot } from '../../types';
import { Sliders, Clock, Percent } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { Card } from '../common/Card';
import { formatVnd, formatCompactVnd } from '../../utils/formatters';

interface CashflowStepChartProps {
  timeline: CashflowDaySnapshot[];
  minReserveVnd: number;
  initialCashVnd?: number;
  paymentSchedule?: Array<{ day: number; amount_vnd: number; label: string }>;
  expectedInflows?: Array<{ day: number; amount_vnd: number; label: string }>;
}

export const CashflowStepChart: React.FC<CashflowStepChartProps> = ({
  minReserveVnd,
  initialCashVnd = 40000000,
  paymentSchedule = [
    { day: 0, amount_vnd: 35000000, label: 'Đợt 1 Ngày 0' },
    { day: 14, amount_vnd: 30000000, label: 'Đợt 2 Ngày 14' },
  ],
  expectedInflows = [
    { day: 10, amount_vnd: 35000000, label: 'Tiền thu đơn hàng cũ' },
  ],
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // Scenario stress sliders (50% - 100% realization, 0 - 14 days delay)
  const [realizationRate, setRealizationRate] = useState<number>(100);
  const [delayDays, setDelayDays] = useState<number>(0);

  // Real-time simulated timeline based on sliders
  const simulateTimeline = () => {
    const daysSet = new Set<number>([0]);
    paymentSchedule.forEach((p) => daysSet.add(p.day));
    expectedInflows.forEach((inf) => daysSet.add(inf.day + delayDays));
    const sortedDays = Array.from(daysSet).sort((a, b) => a - b);

    let currentBalance = initialCashVnd;
    const simData: any[] = [];

    // Mốc mở đầu ngày 0
    simData.push({
      name: 'Ngày 0 (Đầu)',
      day: 0,
      phase: 'Mở đầu',
      balance: currentBalance,
      delta: 0,
      isDeficit: currentBalance < minReserveVnd,
    });

    for (const d of sortedDays) {
      // 1. Chi trước
      const dayOutflow = paymentSchedule
        .filter((p) => p.day === d)
        .reduce((sum, p) => sum + p.amount_vnd, 0);

      if (dayOutflow > 0) {
        currentBalance -= dayOutflow;
        simData.push({
          name: `Ngày ${d} (Chi)`,
          day: d,
          phase: `Chi trả: -${formatVnd(dayOutflow)}`,
          balance: currentBalance,
          delta: -dayOutflow,
          isDeficit: currentBalance < minReserveVnd,
        });
      }

      // 2. Thu sau
      const dayInflow = expectedInflows
        .filter((inf) => inf.day + delayDays === d)
        .reduce((sum, inf) => sum + Math.round(inf.amount_vnd * (realizationRate / 100)), 0);

      if (dayInflow > 0) {
        currentBalance += dayInflow;
        simData.push({
          name: `Ngày ${d} (Thu)`,
          day: d,
          phase: `Thu về: +${formatVnd(dayInflow)}`,
          balance: currentBalance,
          delta: dayInflow,
          isDeficit: currentBalance < minReserveVnd,
        });
      }
    }

    return simData;
  };

  const chartData = simulateTimeline();
  const hasDeficit = chartData.some((t) => t.isDeficit);
  const minBalance = Math.min(...chartData.map((d) => d.balance));

  // Gradient offset between positive and negative values
  const gradientOffset = () => {
    const dataMax = Math.max(...chartData.map((i) => i.balance));
    const dataMin = Math.min(...chartData.map((i) => i.balance));

    if (dataMax <= 0) return 0;
    if (dataMin >= 0) return 1;

    return dataMax / (dataMax - dataMin);
  };

  const off = gradientOffset();

  // Custom Dot renderer for deficit points
  const renderCustomDot = (props: any) => {
    const { cx, cy, payload } = props;
    if (payload.isDeficit) {
      return (
        <g key={`dot-${payload.name}`}>
          <circle cx={cx} cy={cy} r={7} fill="#EF4444" fillOpacity={0.25} />
          <circle cx={cx} cy={cy} r={4.5} fill="#EF4444" stroke="#FFFFFF" strokeWidth={1.5} />
        </g>
      );
    }
    return (
      <circle
        key={`dot-${payload.name}`}
        cx={cx}
        cy={cy}
        r={3}
        fill="#047857"
        stroke={isDark ? '#0F172A' : '#FFFFFF'}
        strokeWidth={1.5}
      />
    );
  };

  return (
    <Card className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <div className="flex items-center space-x-2.5 flex-wrap gap-y-1">
            <h3 className="text-body font-semibold tracking-tight text-fg flex items-center space-x-2 uppercase">
              <span>Biểu Đồ Bước Dòng Tiền 14–30 Ngày (Chi Trước — Thu Sau Cùng Ngày)</span>
            </h3>
            {hasDeficit ? (
              <span className="rounded-full px-2.5 py-0.5 text-caption font-semibold font-mono bg-danger/15 text-danger border border-danger/30">
                ÂM QUỸ TIỀN MẶT
              </span>
            ) : (
              <span className="rounded-full px-2.5 py-0.5 text-caption font-semibold font-mono bg-success/15 text-success border border-success/30">
                DÒNG TIỀN AN TOÀN
              </span>
            )}
          </div>
          <p className="text-caption text-muted mt-1">
            Mô phỏng chính xác số dư từng bước theo thứ tự ưu tiên: Mọi khoản chi phải trừ trước khi nguồn thu được ghi nhận trong cùng một ngày.
          </p>
        </div>

        <div className="text-right">
          <div className="text-caption uppercase font-mono text-muted font-medium">Số dư thấp nhất:</div>
          <div
            className={`text-h2 font-mono font-bold tabular-nums ${
              minBalance < minReserveVnd ? 'text-danger' : 'text-success'
            }`}
          >
            {formatVnd(minBalance)}
          </div>
        </div>
      </div>

      {/* Bento Middle Row: Chart (65%) + Sliders (35%) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: 65% Chart */}
        <div className="lg:col-span-8 rounded-card p-3 bg-bg border border-border relative">
          <div className="w-full h-[280px] min-h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 15, right: 15, left: 10, bottom: 5 }}>
                <defs>
                  <linearGradient id="cashFillSplit" x1="0" y1="0" x2="0" y2="1">
                    <stop offset={off} stopColor="#047857" stopOpacity={0.35} />
                    <stop offset={off} stopColor="#EF4444" stopOpacity={0.35} />
                  </linearGradient>
                  <linearGradient id="cashStrokeSplit" x1="0" y1="0" x2="0" y2="1">
                    <stop offset={off} stopColor="#047857" stopOpacity={1} />
                    <stop offset={off} stopColor="#EF4444" stopOpacity={1} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: isDark ? '#9AA7B5' : '#475569' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: isDark ? '#9AA7B5' : '#475569' }}
                  tickFormatter={(v) => formatCompactVnd(v)}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isDark ? '#121821' : '#FFFFFF',
                    borderColor: isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)',
                    color: isDark ? '#E6EDF3' : '#0F172A',
                    borderRadius: '8px',
                    fontSize: '12px',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
                  }}
                  itemStyle={{ color: isDark ? '#E6EDF3' : '#0F172A' }}
                  labelStyle={{ color: isDark ? '#E6EDF3' : '#0F172A', fontWeight: 'bold' }}
                  formatter={(val: any) => [formatVnd(Number(val)), 'Số Dư Tiền Mặt']}
                  labelFormatter={(label, payload) => {
                    const item = payload?.[0]?.payload;
                    return item ? `${label} • ${item.phase}` : label;
                  }}
                />
                {minReserveVnd > 0 && (
                  <ReferenceLine
                    y={minReserveVnd}
                    stroke="#EF4444"
                    strokeDasharray="4 4"
                    strokeWidth={1.5}
                    label={{
                      value: `Dự trữ an toàn: ${formatCompactVnd(minReserveVnd)}`,
                      fill: '#EF4444',
                      fontSize: 11,
                    }}
                  />
                )}
                <ReferenceLine y={0} stroke={isDark ? '#475569' : '#94A3B8'} strokeDasharray="2 2" />
                <Area
                  type="stepAfter"
                  dataKey="balance"
                  stroke="url(#cashStrokeSplit)"
                  strokeWidth={2.5}
                  fill="url(#cashFillSplit)"
                  dot={renderCustomDot}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right: 35% Sliders Risk Simulator */}
        <div className="lg:col-span-4 p-4 rounded-card bg-bg border border-border space-y-4 flex flex-col justify-between text-caption">
          <div>
            <div className="flex items-center space-x-1.5 text-fg font-semibold uppercase tracking-wider text-caption mb-1">
              <Sliders className="w-3.5 h-3.5 text-primary" />
              <span>Thử Tải Kịch Bản Rủi Ro</span>
            </div>
            <p className="text-caption text-muted leading-relaxed">
              Mô phỏng tình huống đơn hàng bán lẻ bị hoàn trả, khách trả chậm hoặc sàn giải ngân chậm trễ.
            </p>
          </div>

          {/* Slider 1: Tỷ lệ thu tiền */}
          <div className="space-y-1.5 p-3 rounded-card bg-surface border border-border">
            <div className="flex justify-between items-center text-caption">
              <label htmlFor="risk-realization-rate" className="text-fg flex items-center space-x-1 cursor-pointer">
                <Percent className="w-3 h-3 text-primary" />
                <span>Tỷ lệ thu tiền đúng hạn:</span>
              </label>
              <span className="font-mono font-bold text-primary">{realizationRate}%</span>
            </div>
            <input
              id="risk-realization-rate"
              type="range"
              min="40"
              max="100"
              step="5"
              value={realizationRate}
              aria-label="Tỷ lệ thu tiền đúng hạn"
              aria-valuenow={realizationRate}
              aria-valuemin={40}
              aria-valuemax={100}
              onChange={(e) => setRealizationRate(Number(e.target.value))}
              className="w-full accent-primary h-1.5 bg-bg rounded-lg cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-muted font-mono">
              <span>Bi quan (40%)</span>
              <span>Lạc quan (100%)</span>
            </div>
          </div>

          {/* Slider 2: Số ngày chậm trễ */}
          <div className="space-y-1.5 p-3 rounded-card bg-surface border border-border">
            <div className="flex justify-between items-center text-caption">
              <label htmlFor="risk-delay-days" className="text-fg flex items-center space-x-1 cursor-pointer">
                <Clock className="w-3 h-3 text-warning" />
                <span>Số ngày sàn chậm trả tiền:</span>
              </label>
              <span className="font-mono font-bold text-warning">+{delayDays} ngày</span>
            </div>
            <input
              id="risk-delay-days"
              type="range"
              min="0"
              max="14"
              step="1"
              value={delayDays}
              aria-label="Số ngày sàn chậm trả tiền"
              aria-valuenow={delayDays}
              aria-valuemin={0}
              aria-valuemax={14}
              onChange={(e) => setDelayDays(Number(e.target.value))}
              className="w-full accent-warning h-1.5 bg-bg rounded-lg cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-muted font-mono">
              <span>Đúng hạn (+0d)</span>
              <span>Trễ 2 tuần (+14d)</span>
            </div>
          </div>

          {/* Quick preset action buttons */}
          <div className="flex space-x-2 pt-1">
            <button
              onClick={() => {
                setRealizationRate(80);
                setDelayDays(0);
              }}
              className="flex-1 py-1.5 px-2 rounded-button bg-surface hover:bg-bg text-fg border border-border text-caption font-medium transition-colors cursor-pointer"
            >
              Thu 80% (TC-03)
            </button>
            <button
              onClick={() => {
                setRealizationRate(100);
                setDelayDays(7);
              }}
              className="flex-1 py-1.5 px-2 rounded-button bg-surface hover:bg-bg text-fg border border-border text-caption font-medium transition-colors cursor-pointer"
            >
              Trễ 7 ngày
            </button>
            <button
              onClick={() => {
                setRealizationRate(100);
                setDelayDays(0);
              }}
              className="py-1.5 px-2.5 rounded-button bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 text-caption font-medium transition-colors cursor-pointer"
            >
              Mặc định
            </button>
          </div>
        </div>
      </div>
    </Card>
  );
};
