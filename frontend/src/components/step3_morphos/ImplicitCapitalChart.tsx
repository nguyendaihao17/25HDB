import React from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { ImplicitCapitalAnalysis } from '../../types';

interface ImplicitCapitalChartProps {
  analysis?: ImplicitCapitalAnalysis;
}

export const ImplicitCapitalChart: React.FC<ImplicitCapitalChartProps> = ({ analysis }) => {
  if (!analysis) {
    return (
      <div className="h-64 flex items-center justify-center bg-slate-50 border border-dashed border-slate-300 rounded-md text-xs text-slate-400">
        Chưa có số liệu chi phí vốn ngầm (Cần nhập giá trả ngay spot_total_price_vnd).
      </div>
    );
  }

  const chartData = [
    {
      name: 'Lãi Suất Vay Ngân Hàng Ngắn Hạn',
      rate: analysis.bank_annual_rate_pct,
      fill: '#0284c7', // Sky blue
    },
    {
      name: 'Lãi Suất Quy Đổi Tín Dụng Thương Mại (Nhà Cung Cấp)',
      rate: analysis.trade_credit_implied_annual_rate_pct,
      fill: analysis.deferred_is_more_expensive_than_bank ? '#e11d48' : '#059669', // Rose if higher
    },
  ];

  return (
    <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-sm space-y-4">
      <div>
        <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-2">
          <span>⚖️</span>
          <span>Phân Tích Chi Phí Vốn Ngầm (Implicit Capital Cost) & Đối Chiếu Lãi Suất Vay</span>
        </h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Quy đổi mức chênh lệch giữa giá trả chậm nhiều đợt và giá trả ngay sang lãi suất năm (%/năm) để phát hiện chi phí vốn ẩn.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 10, left: 10, bottom: 25 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} textAnchor="middle" />
              <YAxis
                tick={{ fontSize: 10 }}
                tickFormatter={(v) => `${v}%`}
              />
              <Tooltip formatter={(val: any) => [`${Number(val).toFixed(2)}%/năm`, 'Lãi suất quy đổi']} />
              <Bar dataKey="rate" radius={[4, 4, 0, 0]}>
                {chartData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="flex flex-col justify-center bg-slate-50 p-4 rounded-md border border-slate-200 text-xs space-y-3">
          <div className="font-bold text-slate-800 flex items-center space-x-1.5">
            <span>{analysis.deferred_is_more_expensive_than_bank ? '🚨' : '✅'}</span>
            <span>Kết luận chi phí vốn:</span>
          </div>
          <p className="text-slate-700 leading-relaxed font-sans">
            {analysis.summary}
          </p>
          <div className="text-[11px] text-slate-500 bg-white p-2.5 rounded border border-slate-200 font-mono">
            💡 Lưu ý kinh tế: Trả chậm nhiều đợt bản chất là một khoản vay tín dụng thương mại từ nhà cung cấp. Nếu lãi suất này vượt xa lãi suất vay ngân hàng, việc chủ shop vay vốn ngắn hạn để trả ngay tại Ngày 0 sẽ tiết kiệm chi phí hơn đáng kể.
          </div>
        </div>
      </div>
    </div>
  );
};
