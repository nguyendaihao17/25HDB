import { useEffect, useMemo, useRef, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Database, Download, FileSpreadsheet, RefreshCw, UploadCloud } from 'lucide-react';
import { api } from '../../services/api';
import type { MarketAnalyticsResponse, MarketObservationMetric } from '../../types';
import { Card, EmptyState, Skeleton } from '../common';

const PAGE_SIZE = 25;
const PLATFORM_COLORS = ['#14856f', '#5273c7', '#d38a35', '#8b6fc1', '#3d91a8', '#c35d72'];
const TEMPLATE_HEADERS = [
  'period', 'metric', 'value', 'currency', 'platform', 'region', 'category',
  'product_id', 'product_name', 'seller_id', 'seller_name', 'source_ref', 'source_url', 'data_label',
];

const METRICS: Array<{ value: MarketObservationMetric; label: string; description: string }> = [
  { value: 'gmv', label: 'GMV', description: 'Tổng giá trị giao dịch trong kỳ' },
  { value: 'orders', label: 'Đơn hàng', description: 'Tổng số đơn trong kỳ' },
  { value: 'price', label: 'Giá bán', description: 'Giá quan sát trung bình, không trọng số' },
];

function isExternalHttpUrl(value: string) {
  try {
    const protocol = new URL(value).protocol;
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

function formatPeriod(value: string, granularity: string) {
  if (granularity === 'year') return value.slice(0, 4);
  if (granularity === 'month') return value.slice(0, 7);
  return value.slice(0, 10);
}

function formatNumber(value: number) {
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(value);
}

function downloadTemplate() {
  const blob = new Blob([`\uFEFF${TEMPLATE_HEADERS.join(',')}\r\n`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'vietbiz-market-observations-template.csv';
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function MarketObservationsDashboard() {
  const [metric, setMetric] = useState<MarketObservationMetric>('gmv');
  const [granularity, setGranularity] = useState('');
  const [platform, setPlatform] = useState('');
  const [category, setCategory] = useState('');
  const [region, setRegion] = useState('');
  const [currency, setCurrency] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  const [data, setData] = useState<MarketAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [dataLabel, setDataLabel] = useState<'actual' | 'assumption' | 'synthetic'>('assumption');
  const [uploading, setUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState('');
  const requestId = useRef(0);

  const load = async (request = ++requestId.current) => {
    setLoading(true);
    setError('');
    try {
      const response = await api.getMarketAnalytics({
        metric,
        granularity: granularity || undefined,
        platform: platform || undefined,
        category: category || undefined,
        region: region || undefined,
        currency: currency || undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        search: search.trim() || undefined,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      });
      if (!Array.isArray(response.series) || !Array.isArray(response.records) || !response.available_filters) {
        throw new Error('API thị trường chưa hỗ trợ phân tích số liệu chuẩn hóa. Hãy cập nhật và khởi động lại backend.');
      }
      if (request === requestId.current) setData(response);
    } catch (reason) {
      if (request === requestId.current) {
        setError(reason instanceof Error ? reason.message : 'Không thể tải dữ liệu phân tích.');
      }
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  };

  useEffect(() => {
    const request = ++requestId.current;
    setLoading(true);
    const timer = window.setTimeout(() => { void load(request); }, search ? 250 : 0);
    return () => {
      window.clearTimeout(timer);
      if (request === requestId.current) requestId.current += 1;
    };
  }, [metric, granularity, platform, category, region, currency, fromDate, toDate, search, page, refreshKey]);

  useEffect(() => {
    if (!data || currency || metric === 'orders') return;
    if (data.available_filters.currency.length === 1) {
      setCurrency(data.available_filters.currency[0]);
    }
  }, [data, currency, metric]);

  const chartModel = useMemo(() => {
    if (!data) return { rows: [] as Array<Record<string, string | number>>, lines: [] as Array<{ key: string; name: string }> };
    const platforms = Array.from(new Set(data.series.map(point => point.platform)));
    const keys = new Map(platforms.map((name, index) => [name, `platform_${index}`]));
    const points = new Map<string, Record<string, string | number>>();
    for (const point of data.series) {
      const identity = `${point.granularity}:${point.period_start}`;
      const row = points.get(identity) || {
        period: formatPeriod(point.period_start, point.granularity),
        order: point.period_start,
      };
      row[keys.get(point.platform) || 'platform_0'] = point.value;
      points.set(identity, row);
    }
    return {
      rows: Array.from(points.values()).sort((left, right) => String(left.order).localeCompare(String(right.order))),
      lines: platforms.map((name, index) => ({ key: `platform_${index}`, name })),
    };
  }, [data]);

  const pageCount = data ? Math.max(1, Math.ceil(data.records_total / PAGE_SIZE)) : 1;
  const firstRecord = data && data.records_total ? page * PAGE_SIZE + 1 : 0;
  const lastRecord = data ? Math.min((page + 1) * PAGE_SIZE, data.records_total) : 0;
  const metricLabel = METRICS.find(item => item.value === metric)?.label || metric;
  const currencyAmbiguous = metric !== 'orders' && !currency && (data?.available_filters.currency.length || 0) > 1;
  const mixedGranularity = !granularity && (data?.available_filters.period_granularity.length || 0) > 1;
  const platformAmbiguous = !platform && (data?.available_filters.platform.length || 0) > 1;

  const handleUpload = async () => {
    if (!file || uploading) return;
    setUploading(true);
    setUploadMessage('');
    try {
      const result = await api.importMarketObservations(file, dataLabel);
      setUploadMessage(`Đã xử lý ${result.parsed_count} dòng: thêm ${result.inserted_count}, cập nhật ${result.updated_count}, không đổi ${result.unchanged_count}.`);
      setFile(null);
      setRefreshKey(value => value + 1);
    } catch (reason) {
      setUploadMessage(reason instanceof Error ? reason.message : 'Không thể nhập tệp số liệu.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <section aria-labelledby="market-observations-heading" className="space-y-4">
      <header className="market-observations-header flex flex-wrap items-start justify-between gap-4 rounded-card border border-border p-4 sm:p-5">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-control bg-primary/10 text-primary"><Database className="size-5" aria-hidden="true" /></span>
          <div className="min-w-0">
            <p className="text-caption font-semibold tracking-wide text-primary">PHÂN TÍCH SỐ LIỆU</p>
            <h2 id="market-observations-heading" className="mt-1 text-h3">Market Data Workbench</h2>
            <p className="mt-1 max-w-[68ch] text-sm leading-relaxed text-muted">Nhập dữ liệu có cấu trúc để phân tích GMV, đơn hàng và giá bán theo kỳ, sàn, ngành hàng và khu vực.</p>
          </div>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} className="focus-ring inline-flex min-h-10 items-center gap-2 rounded-control border border-border bg-surface px-3 text-sm font-semibold text-muted transition hover:border-primary/30 hover:text-primary disabled:opacity-50">
          <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" /> Làm mới
        </button>
      </header>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-h3">Nạp database thị trường</h3>
            <p className="mt-1 text-caption text-muted">CSV hoặc XLSX · tối đa 10 MB · lỗi một dòng sẽ hủy toàn bộ lần nhập.</p>
          </div>
          <button type="button" onClick={downloadTemplate} className="focus-ring inline-flex min-h-9 items-center gap-2 rounded-control border border-border px-3 text-caption font-semibold text-primary hover:bg-primary/5">
            <Download className="size-4" aria-hidden="true" /> Tải mẫu CSV
          </button>
        </div>
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(12rem,.7fr)_auto] lg:items-end">
          <label className="grid gap-1.5 text-caption font-medium text-muted">
            Tệp số liệu
            <span className="flex min-h-11 items-center gap-2 rounded-control border border-border bg-surface-2 px-3">
              <FileSpreadsheet className="size-4 shrink-0 text-primary" aria-hidden="true" />
              <input type="file" accept=".csv,.xlsx,.xlsm" onChange={event => setFile(event.target.files?.[0] || null)} className="min-w-0 flex-1 text-xs text-muted file:mr-2 file:rounded file:border-0 file:bg-primary/10 file:px-2 file:py-1 file:text-xs file:font-semibold file:text-primary" aria-label="Chọn tệp CSV hoặc Excel có cấu trúc" />
            </span>
          </label>
          <label className="grid gap-1.5 text-caption font-medium text-muted">
            Nhãn mặc định
            <select value={dataLabel} onChange={event => setDataLabel(event.target.value as 'actual' | 'assumption' | 'synthetic')} className="workspace-input min-h-11">
              <option value="assumption">Giả định</option>
              <option value="actual">Thực tế — người tải khai báo</option>
              <option value="synthetic">Tổng hợp mẫu</option>
            </select>
          </label>
          <button type="button" onClick={() => void handleUpload()} disabled={!file || uploading} className="focus-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-primary px-4 text-sm font-semibold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50">
            <UploadCloud className="size-4" aria-hidden="true" /> {uploading ? 'Đang nhập…' : 'Nhập dữ liệu'}
          </button>
        </div>
        <p className="text-xs leading-relaxed text-muted">Cột bắt buộc: <code>period, metric, value, source_ref</code>; GMV và giá cần thêm <code>currency</code>. Hỗ trợ metric <code>gmv</code>, <code>orders</code>, <code>price</code>; kỳ dạng YYYY, YYYY-MM hoặc YYYY-MM-DD. Có thể đặt nhãn từng dòng bằng cột <code>data_label</code>.</p>
        {uploadMessage && <p role="status" className="whitespace-pre-line rounded-control border border-border bg-surface-2 p-3 text-sm text-muted">{uploadMessage}</p>}
      </Card>

      {loading && data && <p role="status" className="text-caption text-muted">Đang áp dụng bộ lọc; số liệu đang hiển thị là kết quả lần tải trước.</p>}
      {error && <p role="alert" className="whitespace-pre-line rounded-control border border-danger/30 bg-danger/10 p-4 text-sm text-danger">{error}</p>}
      {loading && !data && <div role="status" aria-label="Đang tải phân tích số liệu" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Skeleton className="h-24 w-full" /><Skeleton className="h-24 w-full" /><Skeleton className="h-24 w-full" /><Skeleton className="h-24 w-full" /></div>}

      {data && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Chọn chỉ số cần phân tích">
              {METRICS.map(item => (
                <button key={item.value} type="button" aria-pressed={metric === item.value} onClick={() => { setMetric(item.value); setCurrency(''); setGranularity(''); setPage(0); setData(null); }} title={item.description} className={`focus-ring market-metric-tab ${metric === item.value ? 'is-active' : ''}`}>
                  {item.label}
                </button>
              ))}
            </div>
            <span className="text-caption text-muted">{data.summary.observation_count.toLocaleString('vi-VN')} quan sát · {metric === 'price' ? 'trung bình' : 'tổng hợp'} theo kỳ</span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-busy={loading}>
            <Card className="market-intelligence-metric">
              <p className="text-caption text-muted">Quan sát {metricLabel}</p>
              <strong className="mt-2 block font-display text-2xl font-bold tabular-nums">{data.summary.observation_count.toLocaleString('vi-VN')}</strong>
              <p className="mt-1 text-caption text-muted">dòng dữ liệu chuẩn hóa</p>
            </Card>
            <Card className="market-intelligence-metric">
              <p className="text-caption text-muted">Sản phẩm quan sát</p>
              <strong className="mt-2 block font-display text-2xl font-bold tabular-nums">{data.summary.product_count.toLocaleString('vi-VN')}</strong>
              <p className="mt-1 text-caption text-muted">mã/tên sản phẩm duy nhất</p>
            </Card>
            <Card className="market-intelligence-metric">
              <p className="text-caption text-muted">Nguồn tham chiếu</p>
              <strong className="mt-2 block font-display text-2xl font-bold tabular-nums">{data.summary.source_count.toLocaleString('vi-VN')}</strong>
              <p className="mt-1 text-caption text-muted">mã nguồn đã ghi nhận</p>
            </Card>
            <Card className="market-intelligence-metric">
              <p className="text-caption text-muted">Khoảng thời gian</p>
              <strong className="mt-2 block break-words font-display text-lg font-bold tabular-nums">{data.summary.first_period || '—'}</strong>
              <p className="mt-1 text-caption text-muted">đến {data.summary.last_period || 'chưa có dữ liệu'}</p>
            </Card>
          </div>

          <Card className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h3 className="text-h3">{metric === 'gmv' ? 'Xu hướng GMV theo kỳ' : metric === 'orders' ? 'Xu hướng số đơn theo kỳ' : 'Giá bán quan sát theo kỳ'}</h3>
                <p className="mt-1 text-caption text-muted">{metric === 'price' ? 'Giá trị là trung bình số học các quan sát, chưa trọng số theo sản lượng.' : 'Mỗi đường là một sàn; không cộng gộp chéo sàn để tránh đếm trùng.'}</p>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
                <label className="grid gap-1 text-[11px] font-medium text-muted">
                  Tiền tệ
                  <select value={currency} onChange={event => { setCurrency(event.target.value); setPage(0); }} className="workspace-input min-h-9 text-xs">
                    <option value="">Mọi tiền tệ</option>
                    {data.available_filters.currency.map(item => <option key={item} value={item}>{item}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 text-[11px] font-medium text-muted">
                  Kỳ
                  <select value={granularity} onChange={event => { setGranularity(event.target.value); setPage(0); }} className="workspace-input min-h-9 text-xs">
                    <option value="">Mọi kỳ</option>
                    {data.available_filters.period_granularity.map(item => <option key={item} value={item}>{item === 'day' ? 'Ngày' : item === 'month' ? 'Tháng' : 'Năm'}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 text-[11px] font-medium text-muted">
                  Sàn
                  <select value={platform} onChange={event => { setPlatform(event.target.value); setPage(0); }} className="workspace-input min-h-9 text-xs">
                    <option value="">Tất cả sàn</option>
                    {data.available_filters.platform.map(item => <option key={item} value={item}>{item}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 text-[11px] font-medium text-muted">
                  Ngành hàng
                  <select value={category} onChange={event => { setCategory(event.target.value); setPage(0); }} className="workspace-input min-h-9 text-xs">
                    <option value="">Tất cả ngành</option>
                    {data.available_filters.category.map(item => <option key={item} value={item}>{item}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 text-[11px] font-medium text-muted">
                  Khu vực
                  <select value={region} onChange={event => { setRegion(event.target.value); setPage(0); }} className="workspace-input min-h-9 text-xs">
                    <option value="">Tất cả khu vực</option>
                    {data.available_filters.region.map(item => <option key={item} value={item}>{item}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 text-[11px] font-medium text-muted">
                  Từ ngày
                  <input type="date" value={fromDate} onChange={event => { setFromDate(event.target.value); setPage(0); }} className="workspace-input min-h-9 text-xs" />
                </label>
                <label className="grid gap-1 text-[11px] font-medium text-muted">
                  Đến ngày
                  <input type="date" value={toDate} onChange={event => { setToDate(event.target.value); setPage(0); }} className="workspace-input min-h-9 text-xs" />
                </label>
              </div>
            </div>

            {currencyAmbiguous && <p role="note" className="rounded-control border border-warning/25 bg-warning/5 p-3 text-sm text-muted">Có nhiều tiền tệ trong dữ liệu. Chọn một mã tiền tệ để tránh so sánh hoặc cộng gộp khác tiền tệ.</p>}
            {mixedGranularity && <p role="note" className="rounded-control border border-warning/25 bg-warning/5 p-3 text-sm text-muted">Dữ liệu có nhiều cấp kỳ. Chọn ngày, tháng hoặc năm để tránh đặt các khoảng thời gian khác nhau lên cùng một trục.</p>}
            {platformAmbiguous && !!data.categories.length && <p role="note" className="rounded-control border border-warning/25 bg-warning/5 p-3 text-sm text-muted">Chọn một sàn để xem phân bổ ngành hàng; tránh cộng gộp các tập dữ liệu có thể trùng sản phẩm giữa các sàn.</p>}
            {data.summary.source_count > 1 && metric !== 'price' && <p role="note" className="rounded-control border border-border bg-surface-2 p-3 text-xs text-muted">Tổng GMV/đơn theo sàn có thể trùng phạm vi nếu các nguồn ghi nhận cùng sản phẩm; hãy đối soát nguồn trước khi dùng cho quyết định thương mại.</p>}
            {!data.series.length ? (
              <EmptyState title="Chưa có chuỗi số liệu cho bộ lọc này" description="Nhập tệp CSV/XLSX theo mẫu phía trên hoặc nới bộ lọc. Chưa có số liệu thì biểu đồ không tự sinh giá trị." />
            ) : currencyAmbiguous || mixedGranularity ? null : (
              <div className="market-chart" role="img" aria-label={`Biểu đồ ${metricLabel} theo thời gian`}>
                <ResponsiveContainer width="100%" height={320}>
                  <LineChart data={chartModel.rows} margin={{ top: 8, right: 20, bottom: 8, left: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="period" tick={{ fontSize: 11 }} minTickGap={24} />
                    <YAxis tickFormatter={value => formatNumber(Number(value))} tick={{ fontSize: 11 }} width={88} />
                    <Tooltip formatter={value => [formatNumber(Number(value)), `${metricLabel}${currency ? ` (${currency})` : ''}`]} />
                    <Legend />
                    {chartModel.lines.map((line, index) => (
                      <Line key={line.key} type="monotone" dataKey={line.key} name={line.name} stroke={PLATFORM_COLORS[index % PLATFORM_COLORS.length]} strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }} connectNulls />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}

            {!!data.categories.length && !currencyAmbiguous && !platformAmbiguous && !mixedGranularity && (
              <div className="border-t border-border pt-4">
                <h4 className="text-sm font-semibold text-fg">Phân bổ theo ngành hàng</h4>
                <p className="mt-1 text-caption text-muted">Giá bán dùng trung bình; GMV và đơn hàng dùng tổng cho sàn, kỳ và tiền tệ đang chọn.</p>
                <div className="market-chart mt-2" role="img" aria-label="Biểu đồ phân bổ theo ngành hàng">
                  <ResponsiveContainer width="100%" height={Math.max(180, Math.min(300, data.categories.length * 28))}>
                    <BarChart data={data.categories.filter(item => !currency || item.currency === currency).slice(0, 10)} layout="vertical" margin={{ left: 8, right: 16 }}>
                      <CartesianGrid horizontal={false} strokeDasharray="3 3" />
                      <XAxis type="number" tickFormatter={value => formatNumber(Number(value))} tick={{ fontSize: 10 }} />
                      <YAxis type="category" dataKey="category" width={132} tick={{ fontSize: 10 }} />
                      <Tooltip formatter={value => [formatNumber(Number(value)), `${metricLabel}${currency ? ` (${currency})` : ''}`]} />
                      <Bar dataKey="metric_value" name={metricLabel} fill="#5273c7" radius={[0, 5, 5, 0]} maxBarSize={22} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </Card>

          <Card className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h3 className="text-h3">Bảng quan sát chuẩn hóa</h3>
                <p className="mt-1 text-caption text-muted">Mỗi dòng giữ kỳ, sản phẩm, sàn, nguồn, nhãn và đơn vị ban đầu.</p>
              </div>
              <p className="text-caption text-muted" aria-live="polite">
                {data.records_total === 0 ? 'Không có kết quả' : `Hiển thị ${firstRecord}–${lastRecord} / ${data.records_total.toLocaleString('vi-VN')}`}
              </p>
            </div>
            <label className="block max-w-sm">
              <span className="sr-only">Tìm trong số liệu thị trường</span>
              <input value={search} onChange={event => { setSearch(event.target.value); setPage(0); }} maxLength={120} placeholder="Tìm sản phẩm, shop, ngành hoặc nguồn..." className="workspace-input min-h-10 w-full" />
            </label>
            {data.records.length === 0 ? (
              <EmptyState title="Chưa có dòng số liệu" description="Nhập CSV/XLSX có cấu trúc để xem quan sát chi tiết tại đây." />
            ) : (
              <>
                <div className="overflow-x-auto rounded-control border border-border">
                  <table className="market-data-table w-full min-w-[68rem] text-left text-sm">
                    <thead className="bg-surface-2">
                      <tr className="border-b border-border text-caption text-muted">
                        <th scope="col" className="px-3 py-3 font-semibold">Kỳ / chỉ số</th>
                        <th scope="col" className="px-3 py-3 font-semibold">Sàn / ngành</th>
                        <th scope="col" className="px-3 py-3 font-semibold">Sản phẩm / shop</th>
                        <th scope="col" className="px-3 py-3 font-semibold">Giá trị</th>
                        <th scope="col" className="px-3 py-3 font-semibold">Khu vực / nhãn</th>
                        <th scope="col" className="px-3 py-3 font-semibold">Nguồn</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {data.records.map(record => (
                        <tr key={record.observation_id} className="align-top transition-colors hover:bg-surface-2/70">
                          <td className="px-3 py-3">
                            <p className="font-semibold text-fg">{formatPeriod(record.period_start, record.period_granularity)}</p>
                            <p className="mt-1 text-caption uppercase text-muted">{record.metric}</p>
                          </td>
                          <td className="px-3 py-3">
                            <p className="font-medium text-fg">{record.platform}</p>
                            <p className="mt-1 text-caption text-muted">{record.category || 'Chưa phân loại'}</p>
                          </td>
                          <td className="max-w-52 px-3 py-3">
                            <p className="break-words font-medium text-fg">{record.product_name || '—'}</p>
                            <p className="mt-1 break-words text-caption text-muted">{record.product_id || record.seller_name || 'Chưa có mã sản phẩm'}</p>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 font-semibold tabular-nums text-fg">{formatNumber(record.metric_value)} {record.unit}</td>
                          <td className="px-3 py-3">
                            <p className="text-muted">{record.region || 'Chưa rõ'}</p>
                            <span className="mt-1 inline-flex rounded-full border border-border bg-surface-2 px-2 py-0.5 text-[10px] font-semibold text-muted">{record.data_label}</span>
                          </td>
                          <td className="max-w-48 px-3 py-3">
                            <p className="break-words text-muted">{record.source_ref}</p>
                            {isExternalHttpUrl(record.source_url) && (
                              <a href={record.source_url} target="_blank" rel="noreferrer" className="focus-ring mt-1 inline-flex items-center gap-1 text-caption text-primary hover:underline">
                                Mở nguồn <Download className="size-3 -rotate-90" aria-hidden="true" />
                              </a>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-caption text-muted">Mọi giá trị được giữ nguyên đơn vị/tiền tệ nhập vào; không quy đổi tỷ giá.</p>
                  <nav aria-label="Phân trang quan sát thị trường" className="flex items-center gap-2">
                    <button type="button" onClick={() => setPage(current => Math.max(0, current - 1))} disabled={page === 0 || loading} className="focus-ring min-h-9 rounded-control border border-border px-3 text-caption text-muted hover:bg-surface-2 disabled:opacity-40">Trước</button>
                    <span className="text-caption tabular-nums text-muted">Trang {page + 1} / {pageCount}</span>
                    <button type="button" onClick={() => setPage(current => Math.min(pageCount - 1, current + 1))} disabled={page + 1 >= pageCount || loading} className="focus-ring min-h-9 rounded-control border border-border px-3 text-caption text-muted hover:bg-surface-2 disabled:opacity-40">Tiếp</button>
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
