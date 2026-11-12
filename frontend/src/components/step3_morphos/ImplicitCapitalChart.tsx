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
import { Scale, AlertCircle } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

interface ImplicitCapitalChartProps {
  analysis?: ImplicitCapitalAnalysis | null;
}

export const ImplicitCapitalChart: React.FC<ImplicitCapitalChartProps> = ({ analysis }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // Fallback or actual analysis data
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
    <div className="glass-panel p-5 rounded-2xl border transition-colors bg-white border-slate-200 dark:bg-[#111827] dark:border-slate-800/80 flex flex-col justify-between space-y-4 shadow-sm">
      {/* Header */}
      <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="flex items-center space-x-2">
          <span className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
            <Scale className="w-4 h-4" />
          </span>
          <h3 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50 uppercase">
            Phân Tích Chi Phí Vốn Ngầm vs. Vay Ngắn Hạn
          </h3>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
          Quy đổi mức chênh lệch giữa giá trả chậm và giá trả ngay sang lãi suất năm (%/năm theo chuẩn 365 ngày).
        </p>
      </div>

      {/* Bar Chart with explicit wrapper min-height 280px */}
      <div className="w-full h-[280px] min-h-[280px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 15, right: 15, left: -10, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'} />
            <XAxis dataKey="name" tick={{ fontSize: 10, fill: isDark ? '#94A3B8' : '#475569' }} />
            <YAxis tick={{ fontSize: 10, fill: isDark ? '#94A3B8' : '#475569' }} tickFormatter={(v) => `${v}%`} />
            <Tooltip
              contentStyle={{
                backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                borderColor: isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)',
                color: isDark ? '#F8FAFC' : '#0F172A',
                borderRadius: '8px',
                fontSize: '11px',
                boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
              }}
              itemStyle={{ color: isDark ? '#F1F5F9' : '#1E293B' }}
              labelStyle={{ color: isDark ? '#F8FAFC' : '#0F172A', fontWeight: 'bold' }}
              formatter={(val: any) => [`${Number(val).toFixed(2)}%/năm`, 'Lãi suất quy đổi']}
            />
            <Bar dataKey="rate" radius={[4, 4, 0, 0]} maxBarSize={56}>
              {chartData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.fill} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Financial Takeaway Box */}
      <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#090D16]/80 border border-slate-200 dark:border-slate-800 text-xs space-y-2 shadow-sm">
        <div className="flex items-center space-x-1.5 font-bold text-amber-600 dark:text-amber-400">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span className="text-xs">Bản chất kinh tế tín dụng thương mại:</span>
        </div>
        <p className="text-slate-700 dark:text-slate-300 leading-relaxed text-xs">
          {data.summary}
        </p>
        <div className="flex items-center justify-between pt-1 border-t border-slate-200 dark:border-slate-800 text-[11px] font-mono">
          <span className="text-slate-500 dark:text-slate-400">Khuyến nghị tài chính:</span>
          <span className="text-emerald-600 dark:text-emerald-400 font-bold">Vay trả ngay hoặc đàm phán giảm phụ phí</span>
        </div>
      </div>
    </div>
  );
};
