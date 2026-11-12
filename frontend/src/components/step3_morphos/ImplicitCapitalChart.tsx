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
import { Card } from '../common/Card';
import { EmptyState } from '../common/EmptyState';
import { formatPct } from '../../utils/formatters';

interface ImplicitCapitalChartProps {
  analysis?: ImplicitCapitalAnalysis | null;
}

export const ImplicitCapitalChart: React.FC<ImplicitCapitalChartProps> = ({ analysis }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  if (!analysis) {
    return (
      <Card className="flex flex-col justify-between space-y-4">
        <div className="border-b border-border pb-3">
          <div className="flex items-center space-x-2">
            <span className="p-1.5 rounded-lg bg-primary/10 text-primary">
              <Scale className="w-4 h-4" />
            </span>
            <h3 className="text-body font-semibold tracking-tight text-fg uppercase">
              Phân Tích Chi Phí Vốn Ngầm vs. Vay Ngắn Hạn
            </h3>
          </div>
        </div>
        <div className="py-8">
          <EmptyState
            icon={<Scale className="w-6 h-6" />}
            title="Chưa có phân tích chi phí vốn ngầm"
            description="Dữ liệu so sánh lãi suất vốn ngầm từ xưởng sẽ hiển thị khi Động cơ MORPHOS hoàn tất tính toán."
          />
        </div>
      </Card>
    );
  }

  const chartData = [
    {
      name: 'Vay Ngân Hàng',
      rate: analysis.bank_annual_rate_pct,
      label: `${formatPct(analysis.bank_annual_rate_pct)}/năm`,
      fill: '#1D4ED8', // Primary Blue
    },
    {
      name: 'Vốn Ngầm NCC (Trả chậm)',
      rate: analysis.trade_credit_implied_annual_rate_pct,
      label: `${formatPct(analysis.trade_credit_implied_annual_rate_pct)}/năm`,
      fill: '#B91C1C', // Danger Red
    },
  ];

  const ratio = (analysis.trade_credit_implied_annual_rate_pct / (analysis.bank_annual_rate_pct || 1)).toFixed(1);

  return (
    <Card className="flex flex-col justify-between space-y-4">
      {/* Header */}
      <div className="border-b border-border pb-3">
        <div className="flex items-center space-x-2">
          <span className="p-1.5 rounded-lg bg-primary/10 text-primary">
            <Scale className="w-4 h-4" />
          </span>
          <h3 className="text-body font-semibold tracking-tight text-fg uppercase">
            Phân Tích Chi Phí Vốn Ngầm vs. Vay Ngắn Hạn
          </h3>
        </div>
        <p className="text-caption text-muted mt-1 leading-relaxed">
          Quy đổi mức chênh lệch giữa giá trả chậm và giá trả ngay sang lãi suất năm (%/năm theo chuẩn 365 ngày).
        </p>
      </div>

      {/* Horizontal Bar Chart */}
      <div className="w-full h-[240px] min-h-[240px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            layout="vertical"
            data={chartData}
            margin={{ top: 15, right: 35, left: 30, bottom: 5 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              horizontal={false}
              stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'}
            />
            <XAxis
              type="number"
              tick={{ fontSize: 11, fill: isDark ? '#9AA7B5' : '#475569' }}
              tickFormatter={(v) => `${v}%`}
            />
            <YAxis
              type="category"
              dataKey="name"
              tick={{ fontSize: 11, fill: isDark ? '#E6EDF3' : '#0F172A', fontWeight: 500 }}
              width={140}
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
              formatter={(val: any) => [`${formatPct(Number(val))}/năm`, 'Lãi suất quy đổi']}
            />
            <Bar dataKey="rate" radius={[0, 6, 6, 0]} maxBarSize={36}>
              {chartData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.fill} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Financial Takeaway Box */}
      <div className="p-3.5 rounded-card bg-bg border border-border text-caption space-y-2">
        <div className="flex items-center space-x-1.5 font-semibold text-warning">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="text-caption">Bản chất kinh tế tín dụng thương mại:</span>
        </div>
        <p className="text-fg leading-relaxed text-caption">
          {analysis.summary ||
            `Lãi suất vốn ngầm từ phương án trả chậm là ${formatPct(analysis.trade_credit_implied_annual_rate_pct)}/năm, đắt gấp ${ratio} lần so với lãi suất vay tín chấp ngân hàng (${analysis.bank_annual_rate_pct}%/năm).`}
        </p>
        <div className="text-[11px] text-muted font-mono pt-1 border-t border-border/60">
          * Giả định: Chu kỳ 365 ngày/năm, tính trên tỷ lệ chiết khấu thanh toán ngay của xưởng.
        </div>
      </div>
    </Card>
  );
};
