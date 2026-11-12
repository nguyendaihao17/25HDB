import React, { useState } from 'react';
import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { Layers, ShieldCheck, AlertTriangle, ArrowUpDown } from 'lucide-react';

interface InflowFeasibilityChartProps {
  paymentSchedule: Array<{ day: number; amount_vnd: number; label: string }>;
  expectedInflows: Array<{ day: number; amount_vnd: number; label: string; is_uncertain?: boolean }>;
  initialCashVnd: number;
  minReserveVnd: number;
}

export const InflowFeasibilityChart: React.FC<InflowFeasibilityChartProps> = ({
  paymentSchedule,
  expectedInflows,
  initialCashVnd,
  minReserveVnd,
}) => {
  const [realizationRate, setRealizationRate] = useState<number>(100);
  const [delayDays, setDelayDays] = useState<number>(0);

  // Tập hợp tất cả các mốc ngày xuất hiện
  const daySet = new Set<number>([0]);
  paymentSchedule.forEach((p) => daySet.add(p.day));
  expectedInflows.forEach((inf) => daySet.add(inf.day + delayDays));
  const sortedDays = Array.from(daySet).sort((a, b) => a - b);

  let runningBalance = initialCashVnd;
  const chartData = sortedDays.map((d) => {
    const outflow = paymentSchedule
      .filter((p) => p.day === d)
      .reduce((sum, p) => sum + p.amount_vnd, 0);

    const inflow = expectedInflows
      .filter((inf) => inf.day + delayDays === d)
      .reduce((sum, inf) => sum + Math.round(inf.amount_vnd * (realizationRate / 100)), 0);

    // Quy tắc sống còn: Chi trước, Thu sau cùng ngày
    const balanceAfterOutflow = runningBalance - outflow;
    runningBalance = balanceAfterOutflow + inflow;

    return {
      name: `Ngày ${d}`,
      day: d,
      outflowVnd: outflow,
      inflowVnd: inflow,
      netBalanceVnd: runningBalance,
      isDeficit: balanceAfterOutflow < minReserveVnd || runningBalance < minReserveVnd,
    };
  });

  // Ma trận độ nhạy khả thi (Inflow Realization vs Inflow Delay)
  const rateOptions = [100, 80, 60, 40];
  const delayOptions = [0, 7, 14];

  const evaluateScenario = (rate: number, delay: number) => {
    let bal = initialCashVnd;
    const allDays = new Set<number>([0]);
    paymentSchedule.forEach((p) => allDays.add(p.day));
    expectedInflows.forEach((inf) => allDays.add(inf.day + delay));
    const days = Array.from(allDays).sort((a, b) => a - b);

    let hasDeficit = false;
    for (const d of days) {
      const out = paymentSchedule
        .filter((p) => p.day === d)
        .reduce((sum, p) => sum + p.amount_vnd, 0);
      const inf = expectedInflows
        .filter((i) => i.day + delay === d)
        .reduce((sum, i) => sum + Math.round(i.amount_vnd * (rate / 100)), 0);

      bal -= out;
      if (bal < minReserveVnd) {
        hasDeficit = true;
        break;
      }
      bal += inf;
    }
    return { isFeasible: !hasDeficit, endingBalance: bal };
  };

  return (
    <div className="p-5 rounded-2xl border transition-colors glass-panel-dark dark:glass-panel-dark light:glass-panel-light space-y-4">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.06] pb-3">
        <div>
          <div className="flex items-center space-x-2">
            <span className="p-1.5 rounded-lg bg-teal-500/10 text-teal-400 border border-teal-500/20">
              <Layers className="w-4 h-4" />
            </span>
            <h3 className="text-xs font-bold text-white dark:text-white light:text-slate-900 uppercase tracking-wide">
              Ma Trận Khả Thi Thu Tiền (Cash Inflow Feasibility Matrix)
            </h3>
          </div>
          <p className="text-[11px] text-slate-400 dark:text-slate-400 light:text-slate-500 mt-1">
            Mô phỏng khả năng tiền thu thực tế từ sàn TMĐT/khách hàng về kịp trước các hạn thanh toán cho xưởng.
          </p>
        </div>

        {/* Dynamic Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center space-x-1.5 text-xs bg-obsidian-900/90 dark:bg-obsidian-900/90 light:bg-slate-100 px-3 py-1.5 rounded-xl border border-white/10">
            <span className="text-slate-400 font-medium text-[11px]">Tỷ lệ thực thu:</span>
            <select
              value={realizationRate}
              onChange={(e) => setRealizationRate(Number(e.target.value))}
              className="bg-transparent font-semibold text-emerald-400 outline-none text-xs cursor-pointer"
            >
              <option value={100} className="bg-obsidian-900 text-white">100% (Chuẩn)</option>
              <option value={80} className="bg-obsidian-900 text-white">80% (Chậm nhẹ)</option>
              <option value={60} className="bg-obsidian-900 text-white">60% (Áp lực)</option>
              <option value={40} className="bg-obsidian-900 text-white">40% (Xấu nhất)</option>
            </select>
          </div>

          <div className="flex items-center space-x-1.5 text-xs bg-obsidian-900/90 dark:bg-obsidian-900/90 light:bg-slate-100 px-3 py-1.5 rounded-xl border border-white/10">
            <span className="text-slate-400 font-medium text-[11px]">Độ trễ sàn:</span>
            <select
              value={delayDays}
              onChange={(e) => setDelayDays(Number(e.target.value))}
              className="bg-transparent font-semibold text-amber-400 outline-none text-xs cursor-pointer"
            >
              <option value={0} className="bg-obsidian-900 text-white">0 ngày (Đúng hạn)</option>
              <option value={7} className="bg-obsidian-900 text-white">+7 ngày (Trễ 1 tuần)</option>
              <option value={14} className="bg-obsidian-900 text-white">+14 ngày (Trễ 2 tuần)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Composed Chart */}
      <div className="h-64 sm:h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 10, right: 10, left: 10, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={{ stroke: 'rgba(255,255,255,0.1)' }} />
            <YAxis
              yAxisId="left"
              tick={{ fontSize: 10, fill: '#94a3b8' }}
              tickFormatter={(v) => `${(v / 1000000).toFixed(0)}M`}
              axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
            />
            <YAxis
              yAxisId="right"
              orientation="right"
              tick={{ fontSize: 10, fill: '#94a3b8' }}
              tickFormatter={(v) => `${(v / 1000000).toFixed(0)}M`}
              axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
            />
            <Tooltip
              content={({ active, payload, label }) => {
                if (!active || !payload || !payload.length) return null;
                return (
                  <div className="p-3 bg-obsidian-900/95 border border-white/10 rounded-xl shadow-2xl backdrop-blur-md text-xs space-y-1.5">
                    <p className="font-bold text-white border-b border-white/10 pb-1">{label}</p>
                    {payload.map((entry, idx) => (
                      <div key={idx} className="flex items-center justify-between space-x-3">
                        <span className="text-slate-400 text-[11px] flex items-center space-x-1.5">
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
                          <span>{entry.name === 'outflowVnd' ? 'Chi trả NCC' : entry.name === 'inflowVnd' ? 'Thu dự kiến' : 'Số dư tích lũy'}</span>
                        </span>
                        <span className="font-mono tabular-nums font-bold text-white">
                          {Number(entry.value).toLocaleString()} VND
                        </span>
                      </div>
                    ))}
                  </div>
                );
              }}
            />
            <Legend
              formatter={(value) =>
                value === 'outflowVnd'
                  ? 'Tiền Chi Trả Xưởng (Khoản Chi)'
                  : value === 'inflowVnd'
                  ? 'Tiền Thu Dự Kiến Về Tài Khoản'
                  : 'Số Dư Tiền Mặt Sau Cùng'
              }
              wrapperStyle={{ fontSize: 11, paddingTop: 10 }}
            />
            <Bar yAxisId="left" dataKey="outflowVnd" fill="#F43F5E" radius={[4, 4, 0, 0]} maxBarSize={28} />
            <Bar yAxisId="left" dataKey="inflowVnd" fill="#10B981" radius={[4, 4, 0, 0]} maxBarSize={28} />
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="netBalanceVnd"
              stroke="#6366F1"
              strokeWidth={2.5}
              dot={{ r: 4, fill: '#6366F1' }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Stress Test Matrix */}
      <div className="pt-2">
        <div className="text-xs font-bold text-white dark:text-white light:text-slate-800 uppercase tracking-wide mb-2 flex items-center space-x-1.5">
          <ArrowUpDown className="w-3.5 h-3.5 text-teal-400" />
          <span>Ma Trận Độ Nhạy Thử Tải (Stress Test Feasibility Matrix):</span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-white/[0.08] dark:border-white/[0.08] light:border-slate-200">
          <table className="w-full text-xs text-center">
            <thead className="bg-obsidian-900/90 dark:bg-obsidian-900/90 light:bg-slate-100 text-slate-300 dark:text-slate-300 light:text-slate-700 text-[11px] font-semibold border-b border-white/[0.08]">
              <tr>
                <th className="py-2.5 px-3 text-left border-r border-white/[0.08]">Tỷ Lệ Thu \ Độ Trễ Sàn</th>
                {delayOptions.map((d) => (
                  <th key={d} className="py-2.5 px-3 border-r border-white/[0.08] last:border-r-0">
                    Trễ {d} ngày
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04] dark:divide-white/[0.04] light:divide-slate-200 bg-obsidian-850/40 dark:bg-obsidian-850/40 light:bg-white">
              {rateOptions.map((rate) => (
                <tr key={rate} className="hover:bg-white/[0.02] transition-colors">
                  <td className="py-2.5 px-3 font-semibold text-white dark:text-white light:text-slate-900 text-left border-r border-white/[0.08]">
                    Thực thu {rate}%
                  </td>
                  {delayOptions.map((delay) => {
                    const sc = evaluateScenario(rate, delay);
                    return (
                      <td key={delay} className="py-2.5 px-3 border-r border-white/[0.08] last:border-r-0 font-mono tabular-nums">
                        {sc.isFeasible ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                            ✓ An toàn ({Math.round(sc.endingBalance / 1000000)}M)
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20">
                            ✗ Âm quỹ
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
