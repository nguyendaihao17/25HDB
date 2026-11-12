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
import { Scale, TrendingUp, AlertCircle, Sparkles, DollarSign } from 'lucide-react';

interface ImplicitCapitalChartProps {
  analysis?: ImplicitCapitalAnalysis | null;
}

export const ImplicitCapitalChart: React.FC<ImplicitCapitalChartProps> = ({ analysis }) => {
  // Mock fallback or actual analysis data
  const data = analysis || {
    trade_credit_implied_annual_rate_pct: 121.67,
    bank_annual_rate_pct: 15.0,
    deferred_is_more_expensive_than_bank: true,
    summary:
      'Lãi suất tín dụng thương mại quy đổi từ xưởng là 121.67%/năm, cao hơn 8.1 lần so với lãi suất vay ngắn hạn tham chiếu (15%/năm). Nếu vay ngân hàng 35.000.000 VND để trả ngay tại Ngày 0, doanh nghiệp tiết kiệm ròng được 4.798.630 VND.',
  };

  const chartData = [
    {
      name: 'Vay Ngân Hàng',
      rate: data.bank_annual_rate_pct,
      label: `${data.bank_annual_rate_pct.toFixed(1)}%/năm`,
      fill: '#0284C7', // Sky Blue
    },
    {
      name: 'Phí Trả Chậm NCC (Vốn Ngầm)',
      rate: data.trade_credit_implied_annual_rate_pct,
      label: `${data.trade_credit_implied_annual_rate_pct.toFixed(1)}%/năm`,
      fill: '#F43F5E', // Rose Warning
    },
  ];

  return (
    <div className="p-5 rounded-2xl border transition-colors glass-panel-dark dark:glass-panel-dark light:glass-panel-light flex flex-col justify-between space-y-4">
      {/* Header */}
      <div className="border-b border-white/[0.06] pb-3">
        <div className="flex items-center space-x-2">
          <span className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
            <Scale className="w-4 h-4" />
          </span>
          <h3 className="text-xs font-bold text-white dark:text-white light:text-slate-900 uppercase tracking-wide">
            Phân Tích Chi Phí Vốn Ngầm vs. Vay Ngắn Hạn
          </h3>
        </div>
        <p className="text-[11px] text-slate-400 dark:text-slate-400 light:text-slate-500 mt-1 leading-relaxed">
          Quy đổi mức chênh lệch giữa giá trả chậm và giá trả ngay sang lãi suất năm (%/năm theo chuẩn 365 ngày).
        </p>
      </div>

      {/* Bar Chart & Comparison */}
      <div className="h-44 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 15, right: 15, left: -15, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.06)" />
            <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#94A3B8' }} />
            <YAxis tick={{ fontSize: 10, fill: '#94A3B8' }} tickFormatter={(v) => `${v}%`} />
            <Tooltip
              contentStyle={{
                backgroundColor: '#111622',
                borderColor: 'rgba(255,255,255,0.1)',
                borderRadius: '8px',
                fontSize: '11px',
              }}
              formatter={(val: any) => [`${Number(val).toFixed(2)}%/năm`, 'Lãi suất quy đổi']}
            />
            <Bar dataKey="rate" radius={[4, 4, 0, 0]} maxBarSize={48}>
              {chartData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.fill} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Financial Takeaway Box */}
      <div className="p-3.5 rounded-xl bg-obsidian-900/80 dark:bg-obsidian-900/80 light:bg-slate-50 border border-white/[0.06] text-xs space-y-2">
        <div className="flex items-center space-x-1.5 font-bold text-amber-400">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>Bản chất kinh tế tín dụng thương mại:</span>
        </div>
        <p className="text-slate-300 dark:text-slate-300 light:text-slate-700 leading-relaxed text-[11px]">
          {data.summary}
        </p>
        <div className="flex items-center justify-between pt-1 border-t border-white/[0.04] text-[11px] font-mono">
          <span className="text-slate-400">Khuyến nghị tài chính:</span>
          <span className="text-emerald-400 font-bold">Vay trả ngay hoặc đàm phán giảm phụ phí</span>
        </div>
      </div>
    </div>
  );
};
