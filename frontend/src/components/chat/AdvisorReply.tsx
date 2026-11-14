import { useId } from 'react';
import { BookOpen, Check, ChevronDown, Copy } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { useReducedMotion } from 'framer-motion';
import type { ChatResponse } from '../../types';
import { AnalysisText } from '../common/AnalysisText';
import { chartAxis, chartGrid, ChartTooltip } from '../common/ChartTooltip';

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
                <BarChart data={chart.data} margin={{ top: 6, right: 8, bottom: 2, left: 0 }}>
                  <CartesianGrid {...chartGrid} />
                  <XAxis dataKey={chart.x_key} {...chartAxis} />
                  <YAxis {...chartAxis} />
                  <Tooltip content={({ active, label, payload }) => <ChartTooltip active={active} title={label} rows={(payload ?? []).map(entry => ({ label: String(entry.name ?? entry.dataKey), color: entry.color ?? 'rgb(var(--primary))', value: typeof entry.value === 'number' ? entry.value.toLocaleString('vi-VN') : entry.value }))} />} />
                  {chart.y_keys.map(series => <Bar key={series.key} dataKey={series.key} name={series.name} fill={series.color || 'rgb(var(--primary))'} radius={[4, 4, 0, 0]} isAnimationActive={!reduceMotion} animationDuration={350} />)}
                </BarChart>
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
