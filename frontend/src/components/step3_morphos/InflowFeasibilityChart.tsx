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
import { useTheme } from '../../context/ThemeContext';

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
  const { theme } = useTheme();
  const isDark = theme === 'dark';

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
    <div className="p-6 rounded-2xl border transition-colors bg-white border-slate-200 dark:bg-[#0F1622] dark:border-slate-800 dark:border-t-slate-700/60 space-y-4 shadow-fintech">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div>
          <div className="flex items-center space-x-2">
            <span className="p-1.5 rounded-lg bg-teal-500/15 text-teal-700 dark:text-teal-400 border border-teal-500/20">
              <Layers className="w-4 h-4" />
            </span>
            <h3 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-100 uppercase">
              Ma Trận Khả Thi Dòng Tiền Thu Về (Cash Inflow Feasibility)
            </h3>
          </div>
          <p className="text-sm font-normal text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
            Kiểm tra mức độ nhạy cảm của phương án mua hàng trước hai rủi ro thực tế: Khoản thu bị trễ ngày và Tỷ lệ thu hồi không trọn vẹn.
          </p>
        </div>

        {/* Dynamic Sliders Quick Controls */}
        <div className="flex items-center space-x-3 shrink-0 text-xs">
          <div className="flex items-center space-x-1.5 bg-slate-100 dark:bg-[#080C12] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Tỷ lệ thu:</span>
            <select
              value={realizationRate}
              onChange={(e) => setRealizationRate(Number(e.target.value))}
              className="bg-transparent font-semibold text-emerald-700 dark:text-emerald-400 outline-none text-xs cursor-pointer"
            >
              <option value={100} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">100% (Chuẩn)</option>
              <option value={80} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">80% (TC-03)</option>
              <option value={60} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">60% (Căng thẳng)</option>
              <option value={40} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">40% (Bi quan)</option>
            </select>
          </div>

          <div className="flex items-center space-x-1.5 bg-slate-100 dark:bg-[#080C12] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Trễ ngày:</span>
            <select
              value={delayDays}
              onChange={(e) => setDelayDays(Number(e.target.value))}
              className="bg-transparent font-semibold text-amber-700 dark:text-amber-400 outline-none text-xs cursor-pointer"
            >
              <option value={0} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">0 ngày (Đúng hạn)</option>
              <option value={7} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">+7 ngày (Trễ 1 tuần)</option>
              <option value={14} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">+14 ngày (Trễ 2 tuần)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Composed Chart with explicit wrapper min-height 280px */}
      <div className="w-full h-[280px] min-h-[280px]">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 10, right: 10, left: 10, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'} vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 10, fill: isDark ? '#CBD5E1' : '#475569' }} axisLine={{ stroke: isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)' }} />
            <YAxis
              yAxisId="left"
              tick={{ fontSize: 10, fill: isDark ? '#CBD5E1' : '#475569' }}
              tickFormatter={(v) => `${(v / 1000000).toFixed(0)}M`}
              axisLine={{ stroke: isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)' }}
            />
            <YAxis
              yAxisId="right"
              orientation="right"
              tick={{ fontSize: 10, fill: isDark ? '#CBD5E1' : '#475569' }}
              tickFormatter={(v) => `${(v / 1000000).toFixed(0)}M`}
              axisLine={{ stroke: isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)' }}
            />
            <Tooltip
              content={({ active, payload, label }) => {
                if (!active || !payload || !payload.length) return null;
                return (
                  <div className="p-3 bg-white dark:bg-[#0F1622] border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl backdrop-blur-md text-xs space-y-1.5">
                    <p className="font-bold text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-1">{label}</p>
                    {payload.map((entry, idx) => (
                      <div key={idx} className="flex items-center justify-between space-x-3">
                        <span className="text-slate-600 dark:text-slate-400 text-[11px] flex items-center space-x-1.5">
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
                          <span>{entry.name === 'outflowVnd' ? 'Chi trả NCC' : entry.name === 'inflowVnd' ? 'Thu dự kiến' : 'Số dư tích lũy'}</span>
                        </span>
                        <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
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
              stroke="#047857"
              strokeWidth={2.5}
              dot={{ r: 4, fill: '#047857' }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Stress Test Matrix */}
      <div className="pt-2">
        <div className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wide mb-2 flex items-center space-x-1.5">
          <ArrowUpDown className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
          <span>Ma Trận Độ Nhạy Thử Tải (Stress Test Feasibility Matrix):</span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-xs text-center border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-700 dark:bg-[#080C12] dark:text-slate-300 border-b border-slate-200 dark:border-slate-800 font-mono text-[11px]">
                <th className="py-2.5 px-3 text-left">Tỷ lệ thu \ Trễ hạn</th>
                {delayOptions.map((d) => (
                  <th key={d} className="py-2.5 px-3">
                    {d === 0 ? 'Đúng hạn (0d)' : `Trễ ${d} ngày`}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono text-[11px]">
              {rateOptions.map((r) => (
                <tr key={r} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                  <td className="py-2.5 px-3 text-left font-bold text-slate-800 dark:text-slate-200">
                    Thu {r}%
                  </td>
                  {delayOptions.map((d) => {
                    const sc = evaluateScenario(r, d);
                    const isSelected = r === realizationRate && d === delayDays;
                    return (
                      <td
                        key={d}
                        onClick={() => {
                          setRealizationRate(r);
                          setDelayDays(d);
                        }}
                        className={`py-2.5 px-3 cursor-pointer transition-all ${
                          isSelected ? 'ring-2 ring-emerald-500 rounded-lg' : ''
                        }`}
                      >
                        <span
                          className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                            sc.isFeasible
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                          }`}
                        >
                          {sc.isFeasible ? (
                            <>
                              <ShieldCheck className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                              <span>An toàn (+{(sc.endingBalance / 1000000).toFixed(1)}M)</span>
                            </>
                          ) : (
                            <>
                              <AlertTriangle className="w-3 h-3 text-rose-600 dark:text-rose-400" />
                              <span>Âm quỹ (Thâm hụt)</span>
                            </>
                          )}
                        </span>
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
