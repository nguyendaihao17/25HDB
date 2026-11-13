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
import { useReducedMotion } from 'framer-motion';
import { chartAxis, ChartTooltip } from '../common/ChartTooltip';
import { Card } from '../common/Card';
import { EmptyState } from '../common/EmptyState';
import { formatPct } from '../../utils/formatters';

interface ImplicitCapitalChartProps {
  analysis?: ImplicitCapitalAnalysis | null;
}

export const ImplicitCapitalChart: React.FC<ImplicitCapitalChartProps> = ({ analysis }) => {
  const reduced = useReducedMotion();

  if (!analysis) {
    return (
      <Card className="flex flex-col justify-between space-y-4">
        <div className="border-b border-border pb-3">
          <div className="flex items-center space-x-2">
            <span className="p-1.5 rounded-lg bg-primary/10 text-primary">
              <Scale className="w-4 h-4" />
            </span>
            <h2 className="text-h3 font-semibold tracking-tight text-fg">
              Chi phí vốn ngầm và vay ngắn hạn
            </h2>
          </div>
        </div>
        <div className="py-8">
          <EmptyState
            icon={<Scale className="w-6 h-6" />}
            title="Chưa có phân tích chi phí vốn ngầm"
            description="Nhập tổng giá trả ngay và lãi vay trong phần thiết lập để tính chi phí vốn."
          />
        </div>
      </Card>
    );
  }

  const chartData = [
    {
      name: 'Vay ngân hàng',
      rate: analysis.bank_annual_rate_pct,
      label: `${formatPct(analysis.bank_annual_rate_pct)}/năm`,
      fill: 'var(--chart-blue)',
    },
    {
      name: 'Trả chậm',
      rate: analysis.trade_credit_implied_annual_rate_pct,
      label: `${formatPct(analysis.trade_credit_implied_annual_rate_pct)}/năm`,
      fill: 'rgb(var(--primary))',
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
          <h2 className="text-h3 font-semibold tracking-tight text-fg">
            {analysis.trade_credit_implied_annual_rate_pct === analysis.bank_annual_rate_pct
              ? 'Hai mức lãi suất bằng nhau'
              : analysis.deferred_is_more_expensive_than_bank ? 'Trả chậm có lãi suất cao hơn' : 'Vay ngắn hạn có lãi suất cao hơn'}
          </h2>
        </div>
        <p className="text-caption text-muted mt-1 leading-relaxed">
          So sánh giá trả chậm với chi phí vay theo lãi suất năm.
        </p>
      </div>

      {/* Horizontal Bar Chart */}
      <div className="finance-chart w-full h-[240px] min-h-[240px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            layout="vertical"
            data={chartData}
            margin={{ top: 15, right: 16, left: 0, bottom: 5 }}
          >
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="rgb(var(--muted) / .4)" />
            <XAxis {...chartAxis} type="number" tickFormatter={value => formatPct(value, 0)} />
            <YAxis {...chartAxis} type="category" dataKey="name" width={96} />
            <Tooltip content={({ active, payload, label }) => <ChartTooltip active={active} title={label} rows={payload?.length ? [{ label: 'Lãi suất năm', color: payload[0].payload.fill, value: formatPct(Number(payload[0].value)) }] : []} />} />
            <Bar dataKey="rate" radius={[0, 6, 6, 0]} maxBarSize={36} isAnimationActive={!reduced} animationDuration={600} animationEasing="ease-out">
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
          <span className="text-caption">Kết quả so sánh</span>
        </div>
        <p className="text-fg leading-relaxed text-caption">
          {analysis.summary ||
            `Lãi suất vốn ngầm từ phương án trả chậm là ${formatPct(analysis.trade_credit_implied_annual_rate_pct)}/năm, đắt gấp ${ratio} lần so với lãi suất vay tín chấp ngân hàng (${analysis.bank_annual_rate_pct}%/năm).`}
        </p>
        <div className="text-caption text-muted tabular-nums pt-1 border-t border-border/60">
          * Giả định: Chu kỳ 365 ngày/năm, tính trên tỷ lệ chiết khấu thanh toán ngay của xưởng.
        </div>
      </div>
    </Card>
  );
};
