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
  Dot,
} from 'recharts';
import { CashflowDaySnapshot } from '../../types';
import { Sliders, AlertTriangle, ShieldCheck, TrendingDown, Clock, Percent } from 'lucide-react';

interface CashflowStepChartProps {
  timeline: CashflowDaySnapshot[];
  minReserveVnd: number;
  initialCashVnd?: number;
  paymentSchedule?: Array<{ day: number; amount_vnd: number; label: string }>;
  expectedInflows?: Array<{ day: number; amount_vnd: number; label: string }>;
}

export const CashflowStepChart: React.FC<CashflowStepChartProps> = ({
  timeline,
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

  // Custom Dot renderer to highlight deficit points with glowing red circle
  const renderCustomDot = (props: any) => {
    const { cx, cy, payload } = props;
    if (payload.isDeficit) {
      return (
        <g key={`dot-${payload.name}`}>
          <circle cx={cx} cy={cy} r={8} fill="#F43F5E" fillOpacity={0.25} className="animate-ping" />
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
        stroke="#0B0E14"
        strokeWidth={1.5}
      />
    );
  };

  return (
    <div className="p-5 rounded-2xl border transition-colors glass-panel-dark dark:glass-panel-dark light:glass-panel-light space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.06] pb-3">
        <div>
          <div className="flex items-center space-x-2">
            <h3 className="text-sm font-bold text-white dark:text-white light:text-slate-900 tracking-tight flex items-center space-x-2">
              <span>📈</span>
              <span>Biểu Đồ Bước Dòng Tiền 14–30 Ngày (Chi Trước — Thu Sau Cùng Ngày)</span>
            </h3>
            {hasDeficit ? (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold font-mono bg-rose-500/10 text-rose-400 border border-rose-500/30 animate-pulse">
                ÂM QUỸ TIỀN MẶT
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                DÒNG TIỀN AN TOÀN
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 dark:text-slate-400 light:text-slate-500 mt-0.5">
            Mô phỏng chính xác số dư từng bước theo thứ tự ưu tiên: Mọi khoản chi phải trừ trước khi nguồn thu được ghi nhận trong cùng một ngày.
          </p>
        </div>

        <div className="text-right">
          <div className="text-[10px] uppercase font-mono text-slate-400">Số dư thấp nhất:</div>
          <div
            className={`text-sm font-mono font-bold tabular-nums ${
              minBalance < minReserveVnd ? 'text-rose-400' : 'text-emerald-400'
            }`}
          >
            {minBalance.toLocaleString()} VND
          </div>
        </div>
      </div>

      {/* Bento Middle Row: Chart (65%) + Sliders (35%) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: 65% Chart */}
        <div className="lg:col-span-8 h-72 rounded-xl p-3 bg-obsidian-900/60 dark:bg-obsidian-900/60 light:bg-slate-50 border border-white/[0.04] relative">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 15, right: 15, left: 10, bottom: 5 }}>
              <defs>
                <linearGradient id="cashGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#6366F1" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.06)" />
              <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#94A3B8' }} />
              <YAxis
                tick={{ fontSize: 10, fill: '#94A3B8' }}
                tickFormatter={(v) => `${(v / 1000000).toFixed(0)}M`}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#111622',
                  borderColor: 'rgba(255,255,255,0.1)',
                  borderRadius: '10px',
                  fontSize: '11px',
                }}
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
              <ReferenceLine y={0} stroke="#64748B" strokeDasharray="2 2" />
              <Area
                type="stepAfter"
                dataKey="balance"
                stroke="#10B981"
                strokeWidth={2.5}
                fill="url(#cashGradient)"
                dot={renderCustomDot}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Right: 35% Sliders Risk Simulator */}
        <div className="lg:col-span-4 p-4 rounded-xl bg-obsidian-900/60 dark:bg-obsidian-900/60 light:bg-slate-50 border border-white/[0.04] space-y-4 flex flex-col justify-between text-xs">
          <div>
            <div className="flex items-center space-x-1.5 text-slate-200 font-bold uppercase tracking-wider text-[11px] mb-1">
              <Sliders className="w-3.5 h-3.5 text-indigo-400" />
              <span>Thử Tải Kịch Bản Rủi Ro (60fps)</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Mô phỏng tình huống đơn hàng bán lẻ bị hoàn trả, khách trả chậm hoặc sàn giải ngân chậm trễ.
            </p>
          </div>

          {/* Slider 1: Tỷ lệ thu tiền */}
          <div className="space-y-1.5 p-3 rounded-xl bg-white/[0.02] border border-white/[0.04]">
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-slate-300 flex items-center space-x-1">
                <Percent className="w-3 h-3 text-emerald-400" />
                <span>Tỷ lệ thu tiền đúng hạn:</span>
              </span>
              <span className="font-mono font-bold text-emerald-400">{realizationRate}%</span>
            </div>
            <input
              type="range"
              min="40"
              max="100"
              step="5"
              value={realizationRate}
              onChange={(e) => setRealizationRate(Number(e.target.value))}
              className="w-full accent-emerald-500 h-1.5 bg-white/10 rounded-lg cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-slate-500 font-mono">
              <span>40% (Xấu)</span>
              <span>100% (Chuẩn)</span>
            </div>
          </div>

          {/* Slider 2: Độ trễ tiền về */}
          <div className="space-y-1.5 p-3 rounded-xl bg-white/[0.02] border border-white/[0.04]">
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-slate-300 flex items-center space-x-1">
                <Clock className="w-3 h-3 text-amber-400" />
                <span>Độ trễ dòng tiền về:</span>
              </span>
              <span className="font-mono font-bold text-amber-400">+{delayDays} ngày</span>
            </div>
            <input
              type="range"
              min="0"
              max="14"
              step="1"
              value={delayDays}
              onChange={(e) => setDelayDays(Number(e.target.value))}
              className="w-full accent-amber-500 h-1.5 bg-white/10 rounded-lg cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-slate-500 font-mono">
              <span>0 ngày (Đúng hạn)</span>
              <span>+14 ngày (Trễ 2 tuần)</span>
            </div>
          </div>

          <div className="text-[11px] text-slate-400 bg-white/[0.02] p-2 rounded-lg border border-white/[0.04] leading-relaxed">
            {hasDeficit ? (
              <span className="text-rose-400 font-medium">
                ⚠️ Cảnh báo: Kịch bản này làm quỹ bị âm. Vui lòng xem 3 đòn bẩy tháo gỡ rào cản bên dưới.
              </span>
            ) : (
              <span className="text-emerald-400 font-medium">
                ✓ An toàn: Dòng tiền luôn duy trì trên ngưỡng an toàn trong suốt chu kỳ.
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
