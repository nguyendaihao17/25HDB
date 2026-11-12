import React from 'react';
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

interface CashflowStepChartProps {
  timeline: CashflowDaySnapshot[];
  minReserveVnd: number;
}

export const CashflowStepChart: React.FC<CashflowStepChartProps> = ({ timeline, minReserveVnd }) => {
  if (!timeline || timeline.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center bg-slate-50 border border-dashed border-slate-300 rounded-md text-xs text-slate-400">
        Chưa có dữ liệu dòng tiền. Vui lòng bấm "Chạy Mô Phỏng MORPHOS".
      </div>
    );
  }

  const chartData = timeline.map((step) => ({
    name: `Ngày ${step.day}`,
    day: step.day,
    balance: step.closing_balance_vnd,
    opening: step.opening_balance_vnd,
    outflow: step.total_outflow_vnd,
    inflow: step.total_inflow_vnd,
    isNegative: step.is_negative,
  }));

  const hasDeficit = timeline.some((t) => t.is_negative);

  return (
    <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-sm space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-2">
            <span>📈</span>
            <span>Biểu Đồ Bước Dòng Tiền Tức Thời (Quy Tắc: Chi Trước — Thu Sau Cùng Ngày)</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Phản ánh số dư tiền mặt sau khi xử lý các khoản chi trước khi có nguồn thu trong cùng ngày.
          </p>
        </div>
        {hasDeficit && (
          <span className="px-2.5 py-1 bg-rose-50 border border-rose-300 text-rose-700 text-xs font-bold rounded-md animate-pulse">
            ⚠️ Phát hiện mốc thâm hụt tiền mặt!
          </span>
        )}
      </div>

      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 20, bottom: 0 }}>
            <defs>
              <linearGradient id="balanceGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#059669" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#059669" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 11 }} />
            <YAxis
              tick={{ fontSize: 11 }}
              tickFormatter={(v) => `${(v / 1000000).toFixed(0)}M`}
            />
            <Tooltip
              formatter={(val: any) => [`${Number(val).toLocaleString()} VND`, 'Số dư đóng kỳ']}
              labelFormatter={(label) => `${label}`}
            />
            {minReserveVnd > 0 && (
              <ReferenceLine
                y={minReserveVnd}
                label={{ value: `Dự trữ tối thiểu: ${(minReserveVnd / 1000000).toFixed(1)}M`, fill: '#ef4444', fontSize: 10 }}
                stroke="#ef4444"
                strokeDasharray="4 4"
              />
            )}
            <ReferenceLine y={0} stroke="#94a3b8" />
            <Area
              type="stepAfter"
              dataKey="balance"
              stroke="#059669"
              strokeWidth={2}
              fillOpacity={1}
              fill="url(#balanceGrad)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Snapshot Data Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-[11px] text-left border-collapse font-sans">
          <thead>
            <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
              <th className="py-2 px-3 font-bold">Mốc Ngày</th>
              <th className="py-2 px-3 font-bold text-right">Đầu Ngày (VND)</th>
              <th className="py-2 px-3 font-bold text-right text-rose-600">Khoản Chi (VND)</th>
              <th className="py-2 px-3 font-bold text-right text-emerald-600">Khoản Thu (VND)</th>
              <th className="py-2 px-3 font-bold text-right">Cuối Ngày (VND)</th>
              <th className="py-2 px-3 font-bold text-center">Trạng Thái</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {timeline.map((step, idx) => (
              <tr key={idx} className={step.is_negative ? 'bg-rose-50/70 font-semibold' : 'hover:bg-slate-50'}>
                <td className="py-2 px-3 font-mono font-medium">Ngày {step.day}</td>
                <td className="py-2 px-3 text-right font-mono tabular-nums">{step.opening_balance_vnd.toLocaleString()}</td>
                <td className="py-2 px-3 text-right font-mono tabular-nums text-rose-600">
                  {step.total_outflow_vnd > 0 ? `-${step.total_outflow_vnd.toLocaleString()}` : '0'}
                </td>
                <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-600">
                  {step.total_inflow_vnd > 0 ? `+${step.total_inflow_vnd.toLocaleString()}` : '0'}
                </td>
                <td className={`py-2 px-3 text-right font-mono tabular-nums ${step.closing_balance_vnd < minReserveVnd ? 'text-rose-600 font-bold' : 'text-slate-800'}`}>
                  {step.closing_balance_vnd.toLocaleString()}
                </td>
                <td className="py-2 px-3 text-center">
                  {step.is_negative ? (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-700">
                      THÂM HỤT
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-700">
                      AN TOÀN
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
