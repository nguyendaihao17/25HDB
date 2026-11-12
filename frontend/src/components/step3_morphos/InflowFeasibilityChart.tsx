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

    // Quy tắc: Chi trước, Thu sau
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
    <div className="bg-white p-4 sm:p-5 rounded-lg border border-slate-200 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-2">
            <span>📊</span>
            <span>Biểu Đồ Ma Trận Khả Thi Thu Tiền (Cash Inflow Feasibility Matrix)</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Mô phỏng khả năng tiền thu từ đơn hàng kịp về trước các mốc thanh toán đợt chi cho nhà cung cấp.
          </p>
        </div>

        {/* Dynamic Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center space-x-1.5 text-xs bg-slate-50 px-2.5 py-1 rounded border border-slate-200">
            <span className="text-slate-500 font-medium">Tỷ lệ thu:</span>
            <select
              value={realizationRate}
              onChange={(e) => setRealizationRate(Number(e.target.value))}
              className="bg-white font-semibold text-slate-800 border-none outline-none text-xs rounded px-1 cursor-pointer"
            >
              <option value={100}>100% (Kịch bản chuẩn)</option>
              <option value={80}>80% (Khách trả chậm nhẹ)</option>
              <option value={60}>60% (Áp lực công nợ)</option>
              <option value={40}>40% (Kịch bản xấu)</option>
            </select>
          </div>

          <div className="flex items-center space-x-1.5 text-xs bg-slate-50 px-2.5 py-1 rounded border border-slate-200">
            <span className="text-slate-500 font-medium">Độ trễ thu:</span>
            <select
              value={delayDays}
              onChange={(e) => setDelayDays(Number(e.target.value))}
              className="bg-white font-semibold text-slate-800 border-none outline-none text-xs rounded px-1 cursor-pointer"
            >
              <option value={0}>0 ngày (Đúng hạn)</option>
              <option value={7}>+7 ngày (Trễ 1 tuần)</option>
              <option value={14}>+14 ngày (Trễ 2 tuần)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Composed Chart: Inflow vs Outflow vs Cumulative Cashflow */}
      <div className="h-64 sm:h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 10, right: 10, left: 10, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 10 }} />
            <YAxis
              yAxisId="left"
              tick={{ fontSize: 10 }}
              tickFormatter={(v) => `${(v / 1000000).toFixed(0)}M`}
            />
            <YAxis
              yAxisId="right"
              orientation="right"
              tick={{ fontSize: 10 }}
              tickFormatter={(v) => `${(v / 1000000).toFixed(0)}M`}
            />
            <Tooltip
              formatter={(val: any, name: string) => [
                `${Number(val).toLocaleString()} VND`,
                name === 'outflowVnd'
                  ? 'Khoản Chi'
                  : name === 'inflowVnd'
                  ? 'Khoản Thu'
                  : 'Số Dư Tích Lũy',
              ]}
            />
            <Legend
              formatter={(value) =>
                value === 'outflowVnd'
                  ? 'Tiền Chi Trả Nhà Cung Cấp'
                  : value === 'inflowVnd'
                  ? 'Tiền Thu Dự Kiến'
                  : 'Số Dư Tiền Mặt'
              }
              wrapperStyle={{ fontSize: 11 }}
            />
            <Bar yAxisId="left" dataKey="outflowVnd" fill="#ef4444" radius={[3, 3, 0, 0]} maxBarSize={32} />
            <Bar yAxisId="left" dataKey="inflowVnd" fill="#10b981" radius={[3, 3, 0, 0]} maxBarSize={32} />
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="netBalanceVnd"
              stroke="#0284c7"
              strokeWidth={2}
              dot={{ r: 4 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Ma trận độ nhạy (Stress Test Matrix) */}
      <div className="pt-2">
        <div className="text-xs font-bold text-slate-700 uppercase tracking-wide mb-2 flex items-center space-x-1">
          <span>🎯</span>
          <span>Ma Trận Độ Nhạy Thử Tải (Stress Test Feasibility Matrix):</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border border-slate-200 rounded-md overflow-hidden text-center">
            <thead className="bg-slate-100 text-slate-700 text-[11px] font-semibold">
              <tr>
                <th className="py-2 px-3 text-left border-r border-slate-200">Tỷ Lệ Thực Thu \ Độ Trễ</th>
                {delayOptions.map((d) => (
                  <th key={d} className="py-2 px-3 border-r border-slate-200 last:border-r-0">
                    Trễ {d} ngày
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rateOptions.map((rate) => (
                <tr key={rate} className="hover:bg-slate-50/50">
                  <td className="py-2 px-3 font-semibold text-slate-800 text-left border-r border-slate-100">
                    Thực thu {rate}%
                  </td>
                  {delayOptions.map((delay) => {
                    const sc = evaluateScenario(rate, delay);
                    return (
                      <td key={delay} className="py-2 px-3 border-r border-slate-100 last:border-r-0">
                        {sc.isFeasible ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            ✓ An toàn ({Math.round(sc.endingBalance / 1000000)}M)
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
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
