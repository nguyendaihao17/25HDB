import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, BarChart3, BookOpen, ChevronLeft, ChevronRight, Database, ExternalLink, RefreshCw, Search, ShieldCheck, Sparkles } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../../services/api';
import type { MarketIntelligenceResponse } from '../../types';
import { Card, EmptyState, Skeleton } from '../common';

const PAGE_SIZE = 25;
const DATA_LABELS = [
  { value: 'actual', label: 'Thực tế (người tải gắn nhãn)', color: '#0f9f84' },
  { value: 'assumption', label: 'Giả định', color: '#e9a23b' },
  { value: 'synthetic', label: 'Tổng hợp mẫu', color: '#8b7ae6' },
] as const;

function isExternalHttpUrl(value: string) {
  try {
    const protocol = new URL(value).protocol;
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

function isAuthRequiredError(reason: unknown): boolean {
  if (!reason || typeof reason !== 'object') return false;
  const err = reason as { status?: unknown; code?: unknown; message?: unknown };
  if (err.status === 401 || err.code === 'AUTH_REQUIRED' || err.code === 'UNAUTHORIZED') return true;
  const msg = reason instanceof Error ? reason.message : typeof err.message === 'string' ? err.message : '';
  return /đăng nhập|unauthorized|401|cần xác thực/i.test(msg);
}

export function MarketIntelligencePanel() {
  const [region, setRegion] = useState('');
  const [period, setPeriod] = useState('');
  const [search, setSearch] = useState('');
  const [topic, setTopic] = useState('');
  const [dataLabel, setDataLabel] = useState('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<MarketIntelligenceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [authRequired, setAuthRequired] = useState(false);
  const requestId = useRef(0);

  const load = async (request = ++requestId.current) => {
    setLoading(true);
    setError('');
    setAuthRequired(false);
    try {
      const response = await api.getMarketIntelligence(region || undefined, period || undefined, {
        search: search.trim() || undefined,
        topic: topic || undefined,
        dataLabel: dataLabel ? dataLabel as 'actual' | 'assumption' | 'synthetic' : undefined,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      });
      if (!Array.isArray(response.records) || typeof response.records_total !== 'number') {
        throw new Error('API thị trường chưa hỗ trợ Database Explorer. Hãy cập nhật và khởi động lại backend.');
      }
      if (request === requestId.current) setData(response);
    } catch (reason) {
      if (request === requestId.current) {
        if (isAuthRequiredError(reason)) {
          setAuthRequired(true);
          setError('');
        } else {
          setError(reason instanceof Error ? reason.message : 'Không thể tải dữ liệu thị trường.');
        }
      }
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  };

  useEffect(() => {
    const request = ++requestId.current;
    const timer = window.setTimeout(() => { void load(request); }, search ? 250 : 0);
    return () => {
      window.clearTimeout(timer);
      if (request === requestId.current) requestId.current += 1;
    };
  }, [region, period, search, topic, dataLabel, page]);

  const labelChartData = data
    ? DATA_LABELS.map(label => ({
        name: label.label,
        value: label.value,
        count: data.coverage[`${label.value}_count` as 'actual_count' | 'assumption_count' | 'synthetic_count'],
        color: label.color,
      })).filter(label => label.count > 0)
    : [];
  const pageCount = data ? Math.max(1, Math.ceil(data.records_total / PAGE_SIZE)) : 1;
  const firstRecord = data && data.records_total > 0 ? page * PAGE_SIZE + 1 : 0;
  const lastRecord = data ? Math.min((page + 1) * PAGE_SIZE, data.records_total) : 0;

  return (
    <section id="market-intelligence" aria-labelledby="market-intelligence-heading" className="market-intelligence scroll-mt-24 space-y-5">
      <header className="market-intelligence-header flex flex-wrap items-end justify-between gap-4 rounded-card border border-border p-4 sm:p-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="grid size-9 place-items-center rounded-control bg-primary/10 text-primary"><Sparkles className="size-4" aria-hidden="true" /></span>
            <p className="text-caption font-semibold tracking-wide text-primary">MARKET INTELLIGENCE</p>
          </div>
          <h2 id="market-intelligence-heading" className="mt-3 text-h3">Tín hiệu thị trường & độ phủ dữ liệu</h2>
          <p className="mt-1 max-w-[65ch] text-sm leading-relaxed text-muted">Database bằng chứng theo workspace, có bộ lọc, phân trang và truy xuất về nguồn gốc.</p>
        </div>
        <div className="market-intelligence-filters flex w-full flex-wrap items-end gap-2 sm:w-auto">
          <label className="grid min-w-36 flex-1 gap-1 text-caption font-medium text-muted sm:flex-none">
            Khu vực
            <select aria-label="Lọc khu vực thị trường" value={region} onChange={event => { setRegion(event.target.value); setPage(0); }} className="workspace-input min-h-10">
              <option value="">Mọi khu vực</option>
              <option value="Việt Nam">Việt Nam</option>
              <option value="TP.HCM">TP.HCM</option>
              <option value="Hà Nội">Hà Nội</option>
              <option value="Toàn quốc">Toàn quốc</option>
            </select>
          </label>
          <label className="grid min-w-36 flex-1 gap-1 text-caption font-medium text-muted sm:flex-none">
            Thời gian
            <select aria-label="Lọc thời gian" value={period} onChange={event => { setPeriod(event.target.value); setPage(0); }} className="workspace-input min-h-10">
              <option value="">Mọi thời kỳ</option>
              <option value="2026">Năm 2026</option>
              <option value="2025">Năm 2025</option>
              <option value="2023-2026">2023–2026</option>
            </select>
          </label>
          <button type="button" onClick={() => void load()} disabled={loading} className="focus-ring grid size-10 shrink-0 place-items-center rounded-control border border-border bg-surface text-muted transition hover:border-primary/30 hover:text-primary disabled:cursor-wait disabled:opacity-60" aria-label="Làm mới dữ liệu thị trường">
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>
        </div>
      </header>

      <p role="note" className="rounded-control border border-primary/15 bg-primary/5 px-3.5 py-3 text-xs leading-relaxed text-muted">
        Database hiện phân tích các đoạn bằng chứng từ dữ liệu đã nạp; chưa có chuỗi GMV, đơn hàng, giá bán hoặc feed sàn tự động. Biểu đồ bên dưới phản ánh độ phủ tài liệu, không phải biến động thị trường.
      </p>

      {loading && !data && <div role="status" aria-label="Đang tải dữ liệu thị trường" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Skeleton className="h-28 w-full" /><Skeleton className="h-28 w-full" /><Skeleton className="h-28 w-full" /><Skeleton className="h-28 w-full" /></div>}
      {loading && data && <p role="status" className="text-caption text-muted">Đang cập nhật dữ liệu theo bộ lọc…</p>}
      {authRequired && !data && (
        <Card className="border-dashed bg-surface-2/50">
          <EmptyState
            icon={<Database className="size-5" />}
            title="Đăng nhập để xem kho bằng chứng thị trường"
            description="Kho dữ liệu bằng chứng và biểu đồ độ phủ tài liệu theo workspace sẽ hiển thị sau khi bạn đăng nhập."
          />
        </Card>
      )}
      {error && <p role="alert" className="rounded-control border border-danger/30 bg-danger/10 p-4 text-sm text-danger">{error}</p>}

      {data && (
        <>
          <div className={`grid gap-3 sm:grid-cols-2 xl:grid-cols-4 ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
            <Card className="market-intelligence-metric" title="Tổng số đoạn văn bản / bảng biểu được trích xuất từ tài liệu bạn đã tải hoặc nạp mẫu.">
              <div className="flex items-center gap-2 text-caption text-muted"><Database className="size-4 text-primary" />Đoạn dữ liệu</div>
              <strong className="mt-2 block font-display text-2xl font-bold tabular-nums">{data.coverage.record_count}</strong>
              <p className="mt-1 text-caption text-muted">đoạn được lưu trong database</p>
            </Card>
            <Card className="market-intelligence-metric" title="Số nhóm chủ đề thị trường (ngành hàng, chi phí, đối thủ...) có bằng chứng hỗ trợ.">
              <div className="flex items-center gap-2 text-caption text-muted"><BarChart3 className="size-4 text-primary" />Chủ đề thị trường</div>
              <strong className="mt-2 block font-display text-2xl font-bold tabular-nums">{data.coverage.topic_count}</strong>
              <p className="mt-1 text-caption text-muted">nhóm dữ kiện phân tích</p>
            </Card>
            <Card className="market-intelligence-metric" title="Số tài liệu / báo cáo độc lập làm nguồn đối chiếu cho AI khi trả lời.">
              <div className="flex items-center gap-2 text-caption text-muted"><BookOpen className="size-4 text-primary" />Nguồn tham chiếu</div>
              <strong className="mt-2 block font-display text-2xl font-bold tabular-nums">{data.coverage.source_count}</strong>
              <p className="mt-1 text-caption text-muted">mã nguồn trong database</p>
            </Card>
            <Card className="market-intelligence-metric" title="Tỷ lệ dữ liệu thực tế do bạn tự tải lên so với dữ liệu giả định hoặc dữ liệu mẫu.">
              <div className="flex items-center gap-2 text-caption text-muted"><ShieldCheck className="size-4 text-primary" />Nhãn “thực tế”</div>
              <strong className="mt-2 block font-display text-2xl font-bold tabular-nums">{data.coverage.actual_ratio_pct}%</strong>
              <p className="mt-1 text-caption text-muted">{data.coverage.actual_count} đoạn do người tải gắn nhãn</p>
            </Card>
          </div>

          {data.coverage.status === 'LIMITED' && (
            <div className="flex items-start gap-3 rounded-card border border-warning/30 bg-warning/10 p-4">
              <AlertTriangle className="mt-0.5 size-5 shrink-0 text-warning" />
              <div>
                <p className="text-sm font-semibold text-fg">Chưa đạt độ phủ thị trường chuyên sâu</p>
                <p className="mt-1 text-sm leading-relaxed text-muted">Độ phủ còn mỏng theo số đoạn, nguồn và nhãn hiện có. Chưa đủ cơ sở để kết luận xu hướng thị trường hay so sánh benchmark.</p>
              </div>
            </div>
          )}

          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.75fr)]">
            <Card className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-h3">Độ tin cậy của dữ liệu</h3>
                  <p className="mt-1 text-caption text-muted">Chỉ số độ phủ heuristic — không phải kiểm chứng nguồn hay ý nghĩa thống kê.</p>
                </div>
                <span className={`rounded-full border px-2.5 py-1 text-caption font-semibold ${
                  data.coverage.status === 'READY'
                    ? 'border-success/30 bg-success/10 text-success'
                    : data.coverage.status === 'PARTIAL'
                      ? 'border-warning/30 bg-warning/10 text-warning'
                      : 'border-danger/30 bg-danger/10 text-danger'
                }`}>
                  {data.coverage.status === 'READY' ? 'Độ phủ khá' : data.coverage.status === 'PARTIAL' ? 'Đang xây dựng' : 'Độ phủ mỏng'}
                </span>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <div className="rounded-control border border-border bg-surface-2 p-3">
                  <p className="text-caption text-muted">Nguồn cập nhật trong 180 ngày</p>
                  <strong className="mt-1 block text-lg tabular-nums text-fg">{data.coverage.fresh_source_count}</strong>
                </div>
                <div className="rounded-control border border-border bg-surface-2 p-3">
                  <p className="text-caption text-muted">Nguồn mới nhất</p>
                  <strong className="mt-1 block break-words text-sm text-fg">{data.coverage.latest_source_date || 'Chưa rõ'}</strong>
                </div>
                <div className="rounded-control border border-border bg-surface-2 p-3">
                  <p className="text-caption text-muted">Chủ đề chiếm đa số</p>
                  <strong className="mt-1 block text-lg tabular-nums text-fg">{data.coverage.max_topic_share_pct}%</strong>
                </div>
              </div>
            </Card>

            <Card className="space-y-3">
              <h3 className="text-h3">Cảnh báo rủi ro dữ liệu</h3>
              {data.coverage.risk_flags.length === 0 ? (
                <p className="rounded-control border border-success/20 bg-success/5 p-3 text-sm text-success">Chưa phát hiện rủi ro phủ dữ liệu trọng yếu.</p>
              ) : (
                <ul className="space-y-2">
                  {data.coverage.risk_flags.map(flag => (
                    <li key={flag} className="flex items-start gap-2 rounded-control border border-warning/20 bg-warning/5 p-2.5 text-sm leading-relaxed text-muted">
                      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
                      {flag}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(18rem,0.75fr)]">
            <Card className="space-y-4">
              <div>
                <h3 className="text-h3">Cơ cấu database theo chủ đề</h3>
                <p className="mt-1 text-caption text-muted">Số đoạn tài liệu được lưu theo chủ đề; đây không phải quy mô hay doanh số thị trường.</p>
              </div>
              {data.topics.length === 0 ? (
                <EmptyState title="Chưa có dữ liệu phù hợp" description="Thay đổi bộ lọc hoặc tải tài liệu thị trường vào thư viện." />
              ) : (
                <div className="market-chart" role="img" aria-label="Biểu đồ số đoạn dữ liệu theo chủ đề">
                  <ResponsiveContainer width="100%" height={Math.max(240, Math.min(360, data.topics.slice(0, 10).length * 34))}>
                    <BarChart data={data.topics.slice(0, 10)} layout="vertical" margin={{ top: 4, right: 12, bottom: 4, left: 8 }}>
                      <CartesianGrid horizontal={false} strokeDasharray="3 3" />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                      <YAxis type="category" dataKey="name" width={128} tick={{ fontSize: 11 }} />
                      <Tooltip formatter={value => [`${value} đoạn`, 'Database']} />
                      <Bar dataKey="record_count" name="Số đoạn" fill="#16856f" radius={[0, 5, 5, 0]} maxBarSize={22} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card className="space-y-4">
              <div>
                <h3 className="text-h3">Cơ cấu nhãn dữ liệu</h3>
                <p className="mt-1 text-caption text-muted">Nhãn do người tải chọn; hệ thống chưa xác minh độc lập.</p>
              </div>
              {labelChartData.length === 0 ? <p className="text-sm text-muted">Chưa có nhãn dữ liệu trong bộ lọc.</p> : (
                <>
                  <div className="market-chart" role="img" aria-label="Biểu đồ cơ cấu nhãn dữ liệu trong database">
                    <ResponsiveContainer width="100%" height={210}>
                      <PieChart>
                        <Pie data={labelChartData} dataKey="count" nameKey="name" innerRadius={55} outerRadius={82} paddingAngle={3}>
                          {labelChartData.map(entry => <Cell key={entry.value} fill={entry.color} />)}
                        </Pie>
                        <Tooltip formatter={value => [`${value} đoạn`, 'Số lượng']} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="space-y-2">
                    {DATA_LABELS.map(label => {
                      const count = data.coverage[`${label.value}_count` as 'actual_count' | 'assumption_count' | 'synthetic_count'];
                      return (
                        <li key={label.value} className="flex items-center justify-between gap-3 text-caption">
                          <span className="flex min-w-0 items-center gap-2 text-muted">
                            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: label.color }} />
                            <span className="truncate">{label.label}</span>
                          </span>
                          <strong className="tabular-nums text-fg">{count}</strong>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </Card>
          </div>

          <Card className="space-y-4">
            <div>
              <h3 className="text-h3">Nguồn dữ liệu trong database</h3>
              <p className="mt-1 text-caption text-muted">10 mã tham chiếu có nhiều đoạn nhất; số đoạn không đại diện cho số mẫu độc lập.</p>
            </div>
            {data.sources.length === 0 ? (
              <EmptyState title="Chưa có nguồn dữ liệu" description="Tải tài liệu có nguồn gốc rõ ràng để bắt đầu xây dựng database thị trường." />
            ) : (
              <div className="overflow-x-auto">
                <table className="market-data-table w-full min-w-[42rem] text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-caption text-muted">
                      <th scope="col" className="px-3 py-2.5 font-semibold">Nguồn</th>
                      <th scope="col" className="px-3 py-2.5 font-semibold">Số đoạn</th>
                      <th scope="col" className="px-3 py-2.5 font-semibold">Ngày nguồn mới nhất</th>
                      <th scope="col" className="px-3 py-2.5 font-semibold">Liên kết</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.sources.slice(0, 10).map(source => (
                      <tr key={source.name} className="align-top">
                        <td className="max-w-72 break-words px-3 py-3 font-medium text-fg">{source.name}</td>
                        <td className="px-3 py-3 tabular-nums text-muted">{source.records}</td>
                        <td className="px-3 py-3 text-muted">{source.date || 'Chưa rõ'}</td>
                        <td className="px-3 py-3">
                          {isExternalHttpUrl(source.url) ? (
                            <a href={source.url} target="_blank" rel="noreferrer" className="focus-ring inline-flex items-center gap-1 text-primary hover:underline">
                              Mở nguồn <ExternalLink className="size-3.5" aria-hidden="true" />
                            </a>
                          ) : <span className="text-muted">Tài liệu nội bộ</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h3 className="text-h3">Database Explorer</h3>
                <p className="mt-1 text-caption text-muted">Tra cứu từng đoạn dữ liệu cùng chủ đề, kỳ, khu vực, nguồn và nhãn.</p>
              </div>
              <p className="text-caption text-muted" aria-live="polite">
                {data.records_total === 0 ? 'Không có kết quả' : `Hiển thị ${firstRecord}–${lastRecord} / ${data.records_total.toLocaleString('vi-VN')} đoạn`}
              </p>
            </div>

            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(14rem,1.5fr)_minmax(10rem,1fr)_minmax(10rem,1fr)]">
              <label className="relative block">
                <span className="sr-only">Tìm trong database</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                <input value={search} onChange={event => { setSearch(event.target.value); setPage(0); }} maxLength={120} placeholder="Tìm chủ đề, chỉ số, nội dung, nguồn..." className="workspace-input min-h-10 w-full pl-9" />
              </label>
              <label className="grid gap-1 text-caption font-medium text-muted">
                Chủ đề
                <select value={topic} onChange={event => { setTopic(event.target.value); setPage(0); }} className="workspace-input min-h-10">
                  <option value="">Tất cả chủ đề</option>
                  {data.topics.map(item => <option key={item.name} value={item.name}>{item.name}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-caption font-medium text-muted">
                Nhãn dữ liệu
                <select value={dataLabel} onChange={event => { setDataLabel(event.target.value); setPage(0); }} className="workspace-input min-h-10">
                  <option value="">Tất cả nhãn</option>
                  {DATA_LABELS.map(label => <option key={label.value} value={label.value}>{label.label}</option>)}
                </select>
              </label>
            </div>

            {data.records.length === 0 ? (
              <EmptyState
                title={search.trim() || topic || dataLabel || region || period ? 'Không tìm thấy đoạn dữ liệu khớp bộ lọc' : 'Chưa có dữ liệu trong kho bằng chứng'}
                description={
                  search.trim() || topic || dataLabel || region || period
                    ? 'Thử bỏ bớt bộ lọc hoặc từ khóa để xem thêm kết quả.'
                    : 'Tải lên tài liệu PDF/CSV hoặc nạp bộ tri thức TMĐT chuẩn ở phía trên để bắt đầu.'
                }
              />
            ) : (
              <>
                <div className="overflow-x-auto rounded-control border border-border">
                  <table className="market-data-table w-full min-w-[68rem] text-left text-sm">
                    <thead className="bg-surface-2">
                      <tr className="border-b border-border text-caption text-muted">
                        <th scope="col" className="px-3 py-3 font-semibold">Chủ đề / chỉ số</th>
                        <th scope="col" className="px-3 py-3 font-semibold">Kỳ / khu vực</th>
                        <th scope="col" className="px-3 py-3 font-semibold">Nguồn / ngày</th>
                        <th scope="col" className="px-3 py-3 font-semibold">Nhãn</th>
                        <th scope="col" className="px-3 py-3 font-semibold">Bằng chứng</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {data.records.map(record => (
                        <tr key={record.record_id} className="align-top transition-colors hover:bg-surface-2/70">
                          <td className="max-w-56 px-3 py-3">
                            <p className="break-words font-semibold text-fg">{record.topic || 'Chưa phân loại'}</p>
                            <p className="mt-1 break-words text-caption text-muted">{record.metric || 'Chưa có chỉ số'}</p>
                            <code className="mt-1 block text-[10px] text-subtle">{record.record_id}</code>
                          </td>
                          <td className="px-3 py-3 text-muted">
                            <p>{record.period || 'Chưa rõ kỳ'}</p>
                            <p className="mt-1">{record.region || 'Chưa rõ khu vực'}</p>
                          </td>
                          <td className="max-w-48 px-3 py-3">
                            <p className="break-words font-medium text-fg">{record.source || 'Chưa rõ nguồn'}</p>
                            <p className="mt-1 text-caption text-muted">{record.source_date || 'Chưa rõ ngày'}</p>
                          </td>
                          <td className="px-3 py-3">
                            <span className={`inline-flex rounded-full border px-2 py-1 text-[11px] font-semibold ${
                              record.data_label === 'actual'
                                ? 'border-success/25 bg-success/10 text-success'
                                : record.data_label === 'assumption'
                                  ? 'border-warning/25 bg-warning/10 text-warning'
                                  : 'border-primary/20 bg-primary/10 text-primary'
                            }`}>
                              {record.data_label === 'actual' ? 'Thực tế*' : record.data_label === 'assumption' ? 'Giả định' : 'Tổng hợp mẫu'}
                            </span>
                            <p className="mt-1 text-[10px] text-subtle">{record.provenance === 'seed' ? 'Dữ liệu tham chiếu' : 'Tài liệu đã nạp'}</p>
                          </td>
                          <td className="max-w-[22rem] px-3 py-3">
                            <details className="market-evidence-detail">
                              <summary className="focus-ring cursor-pointer text-caption font-semibold text-primary">Xem trích đoạn</summary>
                              <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-muted">{record.content}</p>
                              {isExternalHttpUrl(record.source_url) && (
                                <a href={record.source_url} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs text-primary hover:underline">
                                  Mở nguồn <ExternalLink className="size-3" aria-hidden="true" />
                                </a>
                              )}
                            </details>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-caption text-muted">* Nhãn “Thực tế” do người tải lên khai báo, chưa được xác minh độc lập.</p>
                  <nav aria-label="Phân trang database" className="flex items-center gap-2">
                    <button type="button" onClick={() => setPage(current => Math.max(0, current - 1))} disabled={page === 0 || loading} className="focus-ring inline-flex min-h-9 items-center gap-1 rounded-control border border-border px-2.5 text-caption text-muted hover:bg-surface-2 disabled:opacity-40">
                      <ChevronLeft className="size-4" aria-hidden="true" /> Trước
                    </button>
                    <span className="text-caption tabular-nums text-muted">Trang {page + 1} / {pageCount}</span>
                    <button type="button" onClick={() => setPage(current => Math.min(pageCount - 1, current + 1))} disabled={page + 1 >= pageCount || loading} className="focus-ring inline-flex min-h-9 items-center gap-1 rounded-control border border-border px-2.5 text-caption text-muted hover:bg-surface-2 disabled:opacity-40">
                      Tiếp <ChevronRight className="size-4" aria-hidden="true" />
                    </button>
                  </nav>
                </div>
              </>
            )}
          </Card>
        </>
      )}
    </section>
  );
}
