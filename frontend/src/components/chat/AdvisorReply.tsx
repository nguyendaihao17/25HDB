import { useId } from 'react';
import { BookOpen, Check, ChevronDown, Copy } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useReducedMotion } from 'framer-motion';
import type { ChartSpec, ChatResponse } from '../../types';
import { AnalysisText } from '../common/AnalysisText';
import { chartAxis, chartGrid, ChartTooltip } from '../common/ChartTooltip';

const SERIES_PALETTE = [
  'rgb(var(--primary))',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
];

function renderChartByType(chart: ChartSpec, reduceMotion: boolean) {
  const commonMargin = { top: 6, right: 8, bottom: 2, left: 0 };
  const tooltipElement = (
    <Tooltip
      content={({ active, label, payload }) => (
        <ChartTooltip
          active={active}
          title={label}
          rows={(payload ?? []).map(entry => ({
            label: String(entry.name ?? entry.dataKey),
            color: entry.color ?? 'rgb(var(--primary))',
            value: typeof entry.value === 'number' ? entry.value.toLocaleString('vi-VN') : entry.value,
          }))}
        />
      )}
    />
  );

  if (chart.chart_type === 'line') {
    return (
      <LineChart data={chart.data} margin={commonMargin}>
        <CartesianGrid {...chartGrid} />
        <XAxis dataKey={chart.x_key} {...chartAxis} />
        <YAxis {...chartAxis} />
        {tooltipElement}
        {chart.y_keys.map((series, idx) => {
          const color = series.color || SERIES_PALETTE[idx % SERIES_PALETTE.length];
          return (
            <Line
              key={series.key}
              type="monotone"
              dataKey={series.key}
              name={series.name}
              stroke={color}
              strokeWidth={2.25}
              dot={{ r: 3, fill: color }}
              activeDot={{ r: 5 }}
              isAnimationActive={!reduceMotion}
              animationDuration={350}
            />
          );
        })}
      </LineChart>
    );
  }

  if (chart.chart_type === 'area') {
    return (
      <AreaChart data={chart.data} margin={commonMargin}>
        <CartesianGrid {...chartGrid} />
        <XAxis dataKey={chart.x_key} {...chartAxis} />
        <YAxis {...chartAxis} />
        {tooltipElement}
        {chart.y_keys.map((series, idx) => {
          const color = series.color || SERIES_PALETTE[idx % SERIES_PALETTE.length];
          return (
            <Area
              key={series.key}
              type="monotone"
              dataKey={series.key}
              name={series.name}
              stroke={color}
              fill={color}
              fillOpacity={0.18}
              strokeWidth={2}
              isAnimationActive={!reduceMotion}
              animationDuration={350}
            />
          );
        })}
      </AreaChart>
    );
  }

  if (chart.chart_type === 'composed') {
    return (
      <ComposedChart data={chart.data} margin={commonMargin}>
        <CartesianGrid {...chartGrid} />
        <XAxis dataKey={chart.x_key} {...chartAxis} />
        <YAxis {...chartAxis} />
        {tooltipElement}
        {chart.y_keys.map((series, idx) => {
          const color = series.color || SERIES_PALETTE[idx % SERIES_PALETTE.length];
          if (idx === 0) {
            return (
              <Bar
                key={series.key}
                dataKey={series.key}
                name={series.name}
                fill={color}
                radius={[4, 4, 0, 0]}
                isAnimationActive={!reduceMotion}
                animationDuration={350}
              />
            );
          }
          return (
            <Line
              key={series.key}
              type="monotone"
              dataKey={series.key}
              name={series.name}
              stroke={color}
              strokeWidth={2.25}
              dot={{ r: 3, fill: color }}
              isAnimationActive={!reduceMotion}
              animationDuration={350}
            />
          );
        })}
      </ComposedChart>
    );
  }

  return (
    <BarChart data={chart.data} margin={commonMargin}>
      <CartesianGrid {...chartGrid} />
      <XAxis dataKey={chart.x_key} {...chartAxis} />
      <YAxis {...chartAxis} />
      {tooltipElement}
      {chart.y_keys.map((series, idx) => (
        <Bar
          key={series.key}
          dataKey={series.key}
          name={series.name}
          fill={series.color || SERIES_PALETTE[idx % SERIES_PALETTE.length]}
          radius={[4, 4, 0, 0]}
          isAnimationActive={!reduceMotion}
          animationDuration={350}
        />
      ))}
    </BarChart>
  );
}

export function AdvisorReply({ reply, copied, onCopy }: { reply: ChatResponse; copied: boolean; onCopy: () => void }) {
  const reduceMotion = useReducedMotion();
  const sourceGroup = useId();
  const chart = reply.chart_spec;
  return (
    <article className="min-w-0 space-y-3" aria-label="Phản hồi của Cố vấn VietBiz">
      {reply.reply && <AnalysisText text={reply.reply} citationTarget={reference => reply.citations?.some(source => source.source_id === reference) ? `${sourceGroup}-${reference}` : undefined} />}
      {chart && (
        <figure className="finance-chart rounded-card border border-border bg-surface p-3 sm:p-4">
          <figcaption className="text-sm font-semibold">{chart.title}</figcaption>
          {chart.description && <p className="mt-1 text-caption text-muted">{chart.description}</p>}
          {chart.data && chart.data.length > 0 ? (
            <div className="mt-3 h-52 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                {renderChartByType(chart, Boolean(reduceMotion))}
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="mt-3 rounded-control border border-dashed border-border bg-surface-2 p-4 text-center">
              <p className="text-sm font-medium text-muted">Chưa có dữ liệu báo giá để vẽ biểu đồ</p>
              <p className="mt-1 text-caption text-subtle">Hãy xác nhận ít nhất một báo giá ở Bước 2 để hệ thống tổng hợp so sánh trực quan.</p>
            </div>
          )}
        </figure>
      )}
      {reply.citations?.length > 0 && (
        <details className="group rounded-control border border-border bg-surface-2">
          <summary className="focus-ring flex cursor-pointer list-none items-center gap-2 rounded-control px-3 py-2.5 text-sm font-semibold">
            <BookOpen className="size-4 text-primary" aria-hidden="true" /> Nguồn tham khảo ({reply.citations.length})
            <ChevronDown className="ml-auto size-4 text-muted transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <ul className="divide-y divide-border border-t border-border px-3">
            {reply.citations.map(source => <li key={source.source_id} id={`${sourceGroup}-${source.source_id}`} tabIndex={-1} className="break-words rounded-control py-3 text-sm focus:bg-primary/10"><p className="font-semibold">{source.title}</p><p className="mt-1 text-muted">{source.snippet}</p></li>)}
          </ul>
        </details>
      )}
      {reply.reply && <button type="button" onClick={onCopy} className="focus-ring inline-flex min-h-9 items-center gap-1.5 rounded-control px-2 text-caption text-muted transition-colors hover:bg-surface-2 hover:text-fg">
        {copied ? <Check className="size-4 text-success" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
        {copied ? 'Đã sao chép' : 'Sao chép'}
      </button>}
    </article>
  );
}
