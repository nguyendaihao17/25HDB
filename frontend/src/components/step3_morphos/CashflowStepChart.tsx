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
          phase: `Chi trả: -${dayOutflow.toLocaleString()} VND`,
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
          phase: `Thu về: +${dayInflow.toLocaleString()} VND`,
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

  // Tính tỷ lệ gradient phân vùng dương/âm
  const gradientOffset = () => {
    const dataMax = Math.max(...chartData.map((i) => i.balance));
    const dataMin = Math.min(...chartData.map((i) => i.balance));

    if (dataMax <= 0) return 0;
    if (dataMin >= 0) return 1;

    return dataMax / (dataMax - dataMin);
  };

  const off = gradientOffset();

  // Custom Dot renderer to highlight deficit points with glowing red circle
  const renderCustomDot = (props: any) => {
    const { cx, cy, payload } = props;
    if (payload.isDeficit) {
      return (
        <g key={`dot-${payload.name}`}>
          <circle cx={cx} cy={cy} r={8} fill="#F43F5E" fillOpacity={0.25} />
          <circle cx={cx} cy={cy} r={5} fill="#F43F5E" stroke="#FFFFFF" strokeWidth={2} />
        </g>
      );
    }
    return (
      <circle
        key={`dot-${payload.name}`}
        cx={cx}
        cy={cy}
        r={3.5}
        fill="#10B981"
        stroke={isDark ? '#080C12' : '#FFFFFF'}
        strokeWidth={1.5}
      />
    );
  };

  return (
    <div className="p-6 rounded-2xl border transition-colors bg-white border-slate-200 dark:bg-[#0F1622] dark:border-slate-800 dark:border-t-slate-700/60 space-y-4 shadow-fintech">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <div className="flex items-center space-x-2.5 flex-wrap gap-y-1">
            <h3 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-100 flex items-center space-x-2">
              <span>📈</span>
              <span>Biểu Đồ Bước Dòng Tiền 14–30 Ngày (Chi Trước — Thu Sau Cùng Ngày)</span>
            </h3>
            {hasDeficit ? (
              <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold font-mono bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                ÂM QUỸ TIỀN MẶT
              </span>
            ) : (
              <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold font-mono bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                DÒNG TIỀN AN TOÀN
              </span>
            )}
          </div>
          <p className="text-sm font-normal text-slate-600 dark:text-slate-300 mt-1">
            Mô phỏng chính xác số dư từng bước theo thứ tự ưu tiên: Mọi khoản chi phải trừ trước khi nguồn thu được ghi nhận trong cùng một ngày.
          </p>
        </div>

        <div className="text-right">
          <div className="text-xs uppercase font-mono text-slate-500 dark:text-slate-400 font-medium">Số dư thấp nhất:</div>
          <div
            className={`text-lg font-mono font-bold tabular-nums ${
              minBalance < minReserveVnd ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {minBalance.toLocaleString()} VND
          </div>
        </div>
      </div>

      {/* Bento Middle Row: Chart (65%) + Sliders (35%) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: 65% Chart with explicit wrapper min-height 280px */}
        <div className="lg:col-span-8 rounded-xl p-3 bg-slate-50 dark:bg-[#080C12]/90 border border-slate-200 dark:border-slate-800 relative shadow-inner">
          <div className="w-full h-[280px] min-h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 15, right: 15, left: 10, bottom: 5 }}>
                <defs>
                  {/* Gradient phân vùng Dương (Xanh) - Âm (Đỏ) */}
                  <linearGradient id="cashFillSplit" x1="0" y1="0" x2="0" y2="1">
                    <stop offset={off} stopColor="#10B981" stopOpacity={0.4} />
                    <stop offset={off} stopColor="#F43F5E" stopOpacity={0.4} />
                  </linearGradient>
                  <linearGradient id="cashStrokeSplit" x1="0" y1="0" x2="0" y2="1">
                    <stop offset={off} stopColor="#10B981" stopOpacity={1} />
                    <stop offset={off} stopColor="#F43F5E" stopOpacity={1} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'} />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: isDark ? '#CBD5E1' : '#475569' }} />
                <YAxis
                  tick={{ fontSize: 10, fill: isDark ? '#CBD5E1' : '#475569' }}
                  tickFormatter={(v) => `${(v / 1000000).toFixed(0)}M`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isDark ? '#0F1622' : '#FFFFFF',
                    borderColor: isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)',
                    color: isDark ? '#F8FAFC' : '#0F172A',
                    borderRadius: '10px',
                    fontSize: '11px',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                  }}
                  itemStyle={{ color: isDark ? '#F1F5F9' : '#1E293B' }}
                  labelStyle={{ color: isDark ? '#F8FAFC' : '#0F172A', fontWeight: 'bold' }}
                  formatter={(val: any) => [`${Number(val).toLocaleString()} VND`, 'Số Dư Tiền Mặt']}
                  labelFormatter={(label, payload) => {
                    const item = payload?.[0]?.payload;
                    return item ? `${label} • ${item.phase}` : label;
                  }}
                />
                {minReserveVnd > 0 && (
                  <ReferenceLine
                    y={minReserveVnd}
                    stroke="#F43F5E"
                    strokeDasharray="4 4"
                    strokeWidth={1.5}
                    label={{
                      value: `Dự trữ an toàn: ${(minReserveVnd / 1000000).toFixed(1)}M`,
                      fill: '#F43F5E',
                      fontSize: 10,
                    }}
                  />
                )}
                <ReferenceLine y={0} stroke={isDark ? '#64748B' : '#94A3B8'} strokeDasharray="2 2" />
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
        <div className="lg:col-span-4 p-4 rounded-xl bg-slate-50 dark:bg-[#080C12]/80 border border-slate-200 dark:border-slate-800 space-y-4 flex flex-col justify-between text-xs">
          <div>
            <div className="flex items-center space-x-1.5 text-slate-800 dark:text-slate-200 font-bold uppercase tracking-wider text-[11px] mb-1">
              <Sliders className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
              <span>Thử Tải Kịch Bản Rủi Ro</span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              Mô phỏng tình huống đơn hàng bán lẻ bị hoàn trả, khách trả chậm hoặc sàn giải ngân chậm trễ.
            </p>
          </div>

          {/* Slider 1: Tỷ lệ thu tiền */}
          <div className="space-y-1.5 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-slate-700 dark:text-slate-300 flex items-center space-x-1">
                <Percent className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                <span>Tỷ lệ thu tiền đúng hạn:</span>
              </span>
              <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">{realizationRate}%</span>
            </div>
            <input
              type="range"
              min="40"
              max="100"
              step="5"
              value={realizationRate}
              onChange={(e) => setRealizationRate(Number(e.target.value))}
              className="w-full accent-emerald-500 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-slate-500 font-mono">
              <span>Bi quan (40%)</span>
              <span>Lạc quan (100%)</span>
            </div>
          </div>

          {/* Slider 2: Số ngày chậm trễ */}
          <div className="space-y-1.5 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-slate-700 dark:text-slate-300 flex items-center space-x-1">
                <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                <span>Số ngày sàn chậm trả tiền:</span>
              </span>
              <span className="font-mono font-bold text-amber-600 dark:text-amber-400">+{delayDays} ngày</span>
            </div>
            <input
              type="range"
              min="0"
              max="14"
              step="1"
              value={delayDays}
              onChange={(e) => setDelayDays(Number(e.target.value))}
              className="w-full accent-amber-500 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-slate-500 font-mono">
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
              className="flex-1 py-1 px-2 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 text-[10px] font-semibold transition-colors cursor-pointer"
            >
              Thu 80% (TC-03)
            </button>
            <button
              onClick={() => {
                setRealizationRate(100);
                setDelayDays(7);
              }}
              className="flex-1 py-1 px-2 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 text-[10px] font-semibold transition-colors cursor-pointer"
            >
              Trễ 7 ngày
            </button>
            <button
              onClick={() => {
                setRealizationRate(100);
                setDelayDays(0);
              }}
              className="py-1 px-2 rounded-lg bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 text-[10px] font-semibold transition-colors cursor-pointer"
            >
              Reset
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
