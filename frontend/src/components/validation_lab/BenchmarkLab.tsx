import { useEffect, useState } from 'react';
import { CheckCircle2, ChevronDown, Circle, FlaskConical, Play, XCircle } from 'lucide-react';
import { Button, Card, EmptyState, SectionHeader, SegmentedControl, Skeleton, StatusBadge, StatusPill } from '../common';
import { api } from '../../services/api';
import type { MorphosBenchmarkCase } from '../../types';
import { formatVnd } from '../../utils/formatters';

type Filter = 'all' | 'passed' | 'failed' | 'pending';

function CaseResult({ item }: { item: MorphosBenchmarkCase }) {
  if (item.passed === undefined) return <StatusPill tone="neutral">Chưa chạy</StatusPill>;
  return <StatusPill tone={item.passed ? 'success' : 'danger'}>{item.passed ? 'Đạt' : 'Không đạt'}</StatusPill>;
}

export function BenchmarkLab() {
  const [cases, setCases] = useState<MorphosBenchmarkCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const CACHE_KEY = 'vietbiz_cached_benchmark_results';

  useEffect(() => {
    let active = true;
    try {
      const cached = localStorage.getItem(CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setCases(parsed);
          setFilter('all');
          setLoading(false);
          return;
        }
      }
    } catch {
      // Ignore cache parse error
    }

    // Tự động chạy đánh giá lần đầu để hiển thị ngay kết quả, không để 20 dòng 'Chưa chạy'
    api.getBenchmarks(true)
      .then(data => {
        if (active) {
          setCases(data);
          setFilter('all');
          try {
            localStorage.setItem(CACHE_KEY, JSON.stringify(data));
          } catch {}
        }
      })
      .catch(reason => {
        if (active) setError(reason instanceof Error ? reason.message : 'Chưa tải được danh sách kiểm chứng.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const run = async () => {
    setRunning(true);
    setError('');
    try {
      const data = await api.getBenchmarks(true);
      setCases(data);
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(data));
      } catch {}
      setFilter('all');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Chưa chạy được kiểm chứng. Hãy thử lại.');
    } finally {
      setRunning(false);
    }
  };

  const passed = cases.filter(item => item.passed === true).length;
  const failed = cases.filter(item => item.passed === false).length;
  const pending = cases.length - passed - failed;
  const completed = passed + failed;
  const visible = cases.filter(item => filter === 'all' || (filter === 'passed' && item.passed === true) || (filter === 'failed' && item.passed === false) || (filter === 'pending' && item.passed === undefined));

  return (
    <Card className="space-y-5">
      <SectionHeader title="Kết quả kiểm chứng" description="Đối chiếu trạng thái, số dư cuối kỳ và số mốc thiếu tiền mặt." icon={<FlaskConical className="size-4" />} action={<Button onClick={run} isLoading={running} disabled={loading} leftIcon={<Play className="size-4" />}>{running ? 'Đang kiểm chứng' : 'Chạy 20 tình huống'}</Button>} />
      {error && <p role="alert" className="rounded-control bg-danger/10 p-3 text-sm text-danger">{error}</p>}
      {loading ? <div role="status" aria-label="Đang tải bộ đối chứng"><Skeleton className="h-36 w-full" /></div> : cases.length === 0 ? (
        <EmptyState title="Chưa tải được danh sách kiểm chứng" description="Chọn Chạy 20 tình huống để thử lại." />
      ) : (
        <>
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <div className="workspace-tinted-panel rounded-card border border-border p-4 sm:p-5">
              <p className="text-sm font-semibold">Tiến độ kiểm chứng</p>
              <p className="my-2 font-display text-h1 tabular-nums">{completed} <span className="text-caption text-muted">/ {cases.length} đã chạy</span></p>
              <progress className="benchmark-progress block h-2 w-full" aria-label="Tình huống đã chạy" value={completed} max={cases.length} />
            </div>
            <dl className="grid grid-cols-3 gap-2 sm:gap-3" aria-live="polite">
              {[
                { label: 'Đạt', count: passed, Icon: CheckCircle2, color: 'text-success' },
                { label: 'Không đạt', count: failed, Icon: XCircle, color: failed ? 'text-danger' : 'text-muted' },
                { label: 'Chưa chạy', count: pending, Icon: Circle, color: 'text-muted' },
              ].map(({ label, count, Icon, color }) => (
                <div key={label} className="min-w-0 rounded-card border border-border bg-surface-2 p-2.5 sm:p-4">
                  <Icon className={`mb-2 size-4 ${color}`} aria-hidden="true" />
                  <dt className="text-caption text-muted">{label}</dt>
                  <dd className={`mt-1 font-display text-h1 tabular-nums ${color}`}>{count}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-surface-2 px-3 py-2.5">
            <SegmentedControl label="Lọc tình huống kiểm chứng" value={filter} onChange={setFilter} options={[{ id: 'all', label: 'Tất cả' }, { id: 'passed', label: 'Đạt' }, { id: 'failed', label: 'Không đạt' }, { id: 'pending', label: 'Chưa chạy' }]} />
            <p className="text-caption tabular-nums text-muted">{visible.length} tình huống</p>
          </div>
          {visible.length === 0 && <EmptyState title="Không có tình huống phù hợp" description="Chọn một bộ lọc khác để xem kết quả." />}
          <div className="space-y-2">
            {visible.map(item => (
              <details key={item.case_id} className="group rounded-card border border-border">
                <summary className="focus-ring flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-2 rounded-card px-3 py-3 text-sm hover:bg-surface-2">
                  <span className="font-mono text-xs font-semibold text-primary">{item.case_id}</span>
                  <span className="min-w-[min(100%,12rem)] flex-1 leading-relaxed">{item.title}</span>
                  <CaseResult item={item} />
                  <ChevronDown className="ml-1 size-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <div className="grid gap-3 border-t border-border bg-surface-2 p-3 sm:grid-cols-2">
                  {[
                    { label: 'Kỳ vọng', status: item.expected_status, cash: item.expected_ending_cash_vnd, deficits: item.expected_deficit_count },
                    { label: 'Kết quả thực tế', status: item.actual_status, cash: item.actual_ending_cash_vnd, deficits: item.actual_deficit_count },
                  ].map(detail => (
                    <div key={detail.label} className="space-y-2 rounded-control border border-border bg-surface p-3 text-xs text-muted">
                      <div className="flex flex-wrap items-center gap-2"><strong className="text-fg">{detail.label}</strong>{detail.status && <StatusBadge status={detail.status} size="sm" />}</div>
                      {detail.status ? <dl className="grid grid-cols-[1fr_auto] gap-2"><dt>Số dư cuối</dt><dd className="text-right tabular-nums text-fg">{detail.cash == null ? '—' : formatVnd(detail.cash)}</dd><dt>Mốc thiếu tiền</dt><dd className="text-right tabular-nums text-fg">{detail.deficits}</dd></dl> : <p>Chưa chạy</p>}
                    </div>
                  ))}
                </div>
              </details>
            ))}
          </div>
        </>
      )}
    </Card>
  );
}
