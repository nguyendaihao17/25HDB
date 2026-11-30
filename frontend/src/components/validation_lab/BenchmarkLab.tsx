import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  Circle,
  Clock,
  Download,
  FlaskConical,
  Info,
  Play,
  Search,
  XCircle,
} from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  SectionHeader,
  SegmentedControl,
  Skeleton,
  StatusBadge,
  StatusPill,
} from '../common';
import { api } from '../../services/api';
import type { MorphosBenchmarkCase } from '../../types';
import { formatVnd } from '../../utils/formatters';

type StatusFilter = 'all' | 'passed' | 'failed' | 'pending';
type EngineFilter = 'all' | 'morphos' | 'survival' | 'margin_ccc' | 'tracking';

interface BenchmarkLabProps {
  onSimulateMorphosCase?: (item: MorphosBenchmarkCase) => void;
}

const ENGINE_LABELS: Record<string, string> = {
  morphos: 'MORPHOS Dòng tiền',
  survival: 'Radar & Thuế HKD',
  margin_ccc: 'Margin & CCC',
  tracking: 'Thu/Chi Ròng',
};

function CaseResult({ item }: { item: MorphosBenchmarkCase }) {
  if (item.passed === undefined) return <StatusPill tone="neutral">Chưa chạy</StatusPill>;
  return <StatusPill tone={item.passed ? 'success' : 'danger'}>{item.passed ? 'Đạt' : 'Không đạt'}</StatusPill>;
}

export function BenchmarkLab({ onSimulateMorphosCase }: BenchmarkLabProps) {
  const [cases, setCases] = useState<MorphosBenchmarkCase[]>([]);
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [engineFilter, setEngineFilter] = useState<EngineFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    let active = true;
    api
      .getBenchmarkSuite(false)
      .then((suite) => {
        if (active) {
          setCases(suite.cases);
          setElapsedMs(suite.elapsed_ms ?? 0);
          setFilter('all');
        }
      })
      .catch((reason) => {
        if (!active) return;
        setError(reason instanceof Error ? reason.message : 'Chưa tải được danh sách kiểm chứng.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const run = async () => {
    setRunning(true);
    setError('');
    try {
      const suite = await api.getBenchmarkSuite(true);
      setCases(suite.cases);
      setElapsedMs(suite.elapsed_ms ?? 0);
      setFilter('all');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Chưa chạy được kiểm chứng. Hãy thử lại.');
    } finally {
      setRunning(false);
    }
  };

  const exportQaReport = () => {
    if (cases.length === 0) return;
    const report = {
      generated_at: new Date().toISOString(),
      total_cases: cases.length,
      passed: cases.filter((c) => c.passed === true).length,
      failed: cases.filter((c) => c.passed === false).length,
      elapsed_ms: elapsedMs,
      cases: cases.map((c) => ({
        case_id: c.case_id,
        engine_group: c.engine_group ?? 'morphos',
        title: c.title,
        passed: c.passed ?? null,
        expected_status: c.expected_status,
        actual_status: c.actual_status ?? null,
        expected_ending_cash_vnd: c.expected_ending_cash_vnd,
        actual_ending_cash_vnd: c.actual_ending_cash_vnd ?? null,
        expected_summary_text: c.expected_summary_text ?? null,
        actual_summary_text: c.actual_summary_text ?? null,
        diagnostics: c.diagnostics ?? [],
        elapsed_ms: c.elapsed_ms ?? null,
      })),
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(report, null, 2)], { type: 'application/json;charset=utf-8' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `vietbiz-qa-benchmark-${cases.length}cases.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const engineCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: cases.length,
      morphos: 0,
      survival: 0,
      margin_ccc: 0,
      tracking: 0,
    };
    for (const c of cases) {
      const g = c.engine_group || 'morphos';
      counts[g] = (counts[g] || 0) + 1;
    }
    return counts;
  }, [cases]);

  const passed = cases.filter((item) => item.passed === true).length;
  const failed = cases.filter((item) => item.passed === false).length;
  const pending = cases.length - passed - failed;
  const completed = passed + failed;

  const visible = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return cases.filter((item) => {
      const g = item.engine_group || 'morphos';
      if (engineFilter !== 'all' && g !== engineFilter) return false;
      if (filter === 'passed' && item.passed !== true) return false;
      if (filter === 'failed' && item.passed !== false) return false;
      if (filter === 'pending' && item.passed !== undefined) return false;
      if (q) {
        const hay = `${item.case_id} ${item.title} ${(item.input_summary ?? []).join(' ')} ${(item.diagnostics ?? []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [cases, engineFilter, filter, searchTerm]);

  return (
    <Card className="space-y-5">
      <SectionHeader
        title={`Bộ kiểm chứng ${cases.length || 30} tình huống đa động cơ`}
        description="QA tự kiểm đối chiếu Đầu vào → Engine thực tế → Kỳ vọng & Lý do chẩn đoán (MORPHOS, Radar & Thuế HKD, True Margin/CCC, Đối soát Thu/Chi)."
        icon={<FlaskConical className="size-4" />}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={exportQaReport}
              disabled={loading || completed === 0}
              disabledTooltip="Hãy bấm Chạy kiểm chứng trước để xuất báo cáo kết quả QA."
              leftIcon={<Download className="size-3.5" />}
            >
              Xuất báo cáo QA
            </Button>
            <Button
              onClick={() => void run()}
              isLoading={running}
              disabled={loading}
              leftIcon={<Play className="size-4" />}
            >
              {running ? 'Đang kiểm chứng' : `Chạy ${cases.length || 30} tình huống`}
            </Button>
          </div>
        }
      />

      {error && <p role="alert" className="rounded-control bg-danger/10 p-3 text-sm text-danger">{error}</p>}

      {loading ? (
        <div role="status" aria-label="Đang tải bộ đối chứng">
          <Skeleton className="h-36 w-full" />
        </div>
      ) : cases.length === 0 ? (
        <EmptyState title="Chưa tải được danh sách kiểm chứng" description="Chọn Chạy tình huống để thử lại." />
      ) : (
        <>
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <div className="workspace-tinted-panel rounded-card border border-border p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold">Tiến độ kiểm chứng</p>
                {completed > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2 py-0.5 text-[11px] font-medium text-muted">
                    <Clock className="size-3" /> {elapsedMs} ms
                  </span>
                )}
              </div>
              <p className="my-2 font-display text-h1 tabular-nums">
                {completed} <span className="text-caption text-muted">/ {cases.length} đã chạy</span>
              </p>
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

          {/* Bộ lọc theo Động cơ & Tìm kiếm nhanh */}
          <div className="space-y-3 rounded-card border border-border bg-surface-2 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lọc theo động cơ tính toán">
                {(
                  [
                    { id: 'all', label: `Tất cả (${engineCounts.all})` },
                    { id: 'morphos', label: `MORPHOS (${engineCounts.morphos})` },
                    { id: 'survival', label: `Radar & Thuế HKD (${engineCounts.survival})` },
                    { id: 'margin_ccc', label: `Margin & CCC (${engineCounts.margin_ccc})` },
                    { id: 'tracking', label: `Thu/Chi Ròng (${engineCounts.tracking})` },
                  ] as Array<{ id: EngineFilter; label: string }>
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={engineFilter === tab.id}
                    onClick={() => setEngineFilter(tab.id)}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      engineFilter === tab.id
                        ? 'border-primary bg-primary text-white shadow-2xs'
                        : 'border-border bg-surface text-muted hover:border-primary/40 hover:text-fg'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Tìm mã ca, MOQ, HKD, CCC..."
                  aria-label="Tìm kiếm tình huống kiểm chứng"
                  className="focus-ring w-full rounded-full border border-border bg-surface py-1.5 pl-8 pr-3 text-xs text-fg"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-2.5">
              <SegmentedControl
                label="Lọc theo kết quả chạy"
                value={filter}
                onChange={setFilter}
                options={[
                  { id: 'all', label: 'Tất cả' },
                  { id: 'passed', label: 'Đạt' },
                  { id: 'failed', label: 'Không đạt' },
                  { id: 'pending', label: 'Chưa chạy' },
                ]}
              />
              <p className="text-caption tabular-nums text-muted">{visible.length} tình huống hiển thị</p>
            </div>
          </div>

          {visible.length === 0 && (
            <EmptyState title="Không có tình huống phù hợp" description="Thử đổi bộ lọc động cơ hoặc từ khóa tìm kiếm." />
          )}

          <div className="space-y-2">
            {visible.map((item) => {
              const engineLabel = ENGINE_LABELS[item.engine_group || 'morphos'] || 'MORPHOS';
              const isMorphos = (item.engine_group || 'morphos') === 'morphos';
              return (
                <details key={item.case_id} className="group rounded-card border border-border bg-surface">
                  <summary className="focus-ring flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-2 rounded-card px-3 py-3 text-sm hover:bg-surface-2">
                    <span className="font-mono text-xs font-semibold text-primary">{item.case_id}</span>
                    <span className="rounded-full border border-border bg-surface-2 px-2 py-0.5 text-[10px] font-semibold text-muted">
                      {engineLabel}
                    </span>
                    <span className="min-w-[min(100%,12rem)] flex-1 leading-relaxed">{item.title}</span>
                    {item.elapsed_ms != null && (
                      <span className="hidden text-[11px] tabular-nums text-muted sm:inline">
                        {item.elapsed_ms} ms
                      </span>
                    )}
                    <CaseResult item={item} />
                    <ChevronDown className="ml-1 size-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden="true" />
                  </summary>

                  <div className="space-y-3 border-t border-border bg-surface-2/70 p-3.5">
                    {/* Thông số đầu vào minh bạch cho QA & Người dùng */}
                    {item.input_summary && item.input_summary.length > 0 && (
                      <div className="rounded-control border border-border bg-surface p-3 text-xs">
                        <p className="mb-1.5 font-semibold text-fg">Thông số đầu vào (Input Scenario)</p>
                        <ul className="space-y-1 text-muted">
                          {item.input_summary.map((line, i) => (
                            <li key={i} className="leading-relaxed">• {line}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Đối chiếu Kỳ vọng vs Thực tế */}
                    <div className="grid gap-3 sm:grid-cols-2">
                      {[
                        {
                          label: 'Kỳ vọng (Expected)',
                          status: item.expected_status,
                          cash: item.expected_ending_cash_vnd,
                          deficits: item.expected_deficit_count,
                          summaryText: item.expected_summary_text,
                        },
                        {
                          label: 'Kết quả thực tế (Actual Engine)',
                          status: item.actual_status,
                          cash: item.actual_ending_cash_vnd,
                          deficits: item.actual_deficit_count,
                          summaryText: item.actual_summary_text,
                        },
                      ].map((detail) => (
                        <div key={detail.label} className="space-y-2 rounded-control border border-border bg-surface p-3 text-xs text-muted">
                          <div className="flex flex-wrap items-center gap-2">
                            <strong className="text-fg">{detail.label}</strong>
                            {detail.status && <StatusBadge status={detail.status} size="sm" />}
                          </div>
                          {detail.status ? (
                            isMorphos ? (
                              <dl className="grid grid-cols-[1fr_auto] gap-2">
                                <dt>Số dư cuối kỳ</dt>
                                <dd className="text-right tabular-nums text-fg">
                                  {detail.cash == null ? '—' : formatVnd(detail.cash)}
                                </dd>
                                <dt>Mốc thiếu tiền</dt>
                                <dd className="text-right tabular-nums text-fg">{detail.deficits}</dd>
                              </dl>
                            ) : (
                              <p className="font-medium text-fg">
                                {detail.summaryText || (detail.cash == null ? '—' : formatVnd(detail.cash))}
                              </p>
                            )
                          ) : (
                            <p>Chưa chạy — bấm "Chạy {cases.length} tình huống" ở trên</p>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Lý do kết luận & Chẩn đoán từ Engine */}
                    {item.diagnostics && item.diagnostics.length > 0 && (
                      <div className="rounded-control border border-primary/20 bg-primary/[0.04] p-3 text-xs">
                        <p className="mb-1 flex items-center gap-1.5 font-semibold text-primary">
                          <Info className="size-3.5" /> Lý do / Chẩn đoán từ động cơ
                        </p>
                        <ul className="space-y-1 text-fg/90">
                          {item.diagnostics.map((d, i) => (
                            <li key={i} className="leading-relaxed">• {d}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Nút chạy thử trực tiếp sang MORPHOS */}
                    {item.simulation_payload && onSimulateMorphosCase && (
                      <div className="flex justify-end">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => onSimulateMorphosCase(item)}
                          rightIcon={<ArrowUpRight className="size-3.5" />}
                        >
                          Mô phỏng thử ở Dòng tiền (MORPHOS)
                        </Button>
                      </div>
                    )}
                  </div>
                </details>
              );
            })}
          </div>
        </>
      )}
    </Card>
  );
}
