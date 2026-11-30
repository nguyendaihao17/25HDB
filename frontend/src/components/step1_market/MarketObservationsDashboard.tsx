import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Database,
  Download,
  FileSpreadsheet,
  PieChart as PieChartIcon,
  Radio,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  TrendingDown,
  TrendingUp,
  UploadCloud,
  Wallet,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import type { MarketAnalyticsResponse, MarketCategoryScorecard, MarketObservationMetric, MarketTopProduct, MarketTopSeller, NichePrefillCandidate } from '../../types';
import type { MorphosOpportunitySeed } from './MarketHubView';
import { Card, EmptyState, Skeleton } from '../common';

const PAGE_SIZE = 25;
const SAMPLE_SOURCE_REF = 'VIETBIZ-SAMPLE-TMDT-2026';
const PLATFORM_COLORS = ['#14856f', '#5273c7', '#d38a35', '#8b6fc1', '#3d91a8', '#c35d72'];
const TEMPLATE_HEADERS = [
  'period', 'metric', 'value', 'currency', 'platform', 'region', 'category',
  'product_id', 'product_name', 'seller_id', 'seller_name', 'source_ref', 'source_url',
  'traffic_channel', 'creator_count', 'commission_pct', 'ad_spend_vnd', 'data_label',
];

const METRICS: Array<{ value: MarketObservationMetric; label: string; description: string }> = [
  { value: 'gmv', label: 'GMV', description: 'Tổng giá trị giao dịch trong kỳ' },
  { value: 'orders', label: 'Đơn hàng', description: 'Tổng số đơn trong kỳ' },
  { value: 'price', label: 'Giá bán', description: 'Giá quan sát trung bình, không trọng số' },
];

const CONCENTRATION_BADGE: Record<string, { label: string; cls: string; hint: string }> = {
  FRAGMENTED: {
    label: 'Phân mảnh',
    cls: 'border-success/25 bg-success/10 text-success',
    hint: 'Top 4 shop chiếm dưới 40% — shop mới dễ tham gia.',
  },
  MODERATE: {
    label: 'Cạnh tranh vừa',
    cls: 'border-warning/25 bg-warning/10 text-warning',
    hint: 'Top 4 shop chiếm 40%–70% — cần lợi thế giá hoặc ngách rõ.',
  },
  CONCENTRATED: {
    label: 'Tập trung cao',
    cls: 'border-danger/25 bg-danger/10 text-danger',
    hint: 'Top 4 shop chiếm từ 70% trở lên — rào cản gia nhập lớn.',
  },
  UNKNOWN: {
    label: 'Chưa đủ dữ liệu',
    cls: 'border-border bg-surface-2 text-muted',
    hint: 'Cần thêm mã shop (seller_id/seller_name) để đo độ tập trung.',
  },
};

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

function formatCompactMetric(value: number, currency?: string | null) {
  if (currency === 'VND') {
    if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)} tỷ VND`;
    if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)} tr VND`;
    return `${formatNumber(Math.round(value))} VND`;
  }
  return currency ? `${formatNumber(value)} ${currency}` : formatNumber(value);
}

function formatCompactAxis(value: number, currency?: string | null) {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000_000) return `${(value / 1_000_000_000_000).toFixed(1)}N tỷ`;
  if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)} tỷ`;
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(0)} tr`;
  if (abs >= 1_000 && currency === 'VND') return `${(value / 1_000).toFixed(0)}k`;
  return formatNumber(value);
}

function MarketSparkline({ points }: { points?: Array<{ period: string; gmv: number; orders: number }> }) {
  const values = (points || []).map(point => point.gmv);
  if (values.length < 2) {
    return <span className="text-xs text-muted" aria-label="Chưa đủ kỳ để vẽ xu hướng">—</span>;
  }
  const min = Math.min(...values);
  const range = Math.max(...values) - min || 1;
  const path = values
    .map((value, index) => `${(index / (values.length - 1)) * 60},${21 - ((value - min) / range) * 18}`)
    .join(' ');
  return (
    <svg viewBox="0 0 60 24" className="h-6 w-16" role="img" aria-label="Xu hướng GMV qua các kỳ">
      <polyline points={path} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-primary" />
    </svg>
  );
}

type ExtendedMarketKpis = NonNullable<MarketAnalyticsResponse['kpis']> & {
  has_macro_rows?: boolean;
  macro_summary?: {
    row_count: number;
    gmv_total: number | null;
    currency: string;
    currencies?: string[];
  } | null;
  sku_series?: MarketAnalyticsResponse['series'] | null;
};

function downloadTemplate() {
  const blob = new Blob([`\uFEFF${TEMPLATE_HEADERS.join(',')}\r\n`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'vietbiz-market-observations-template.csv';
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function isAuthRequiredError(reason: unknown): boolean {
  if (!reason || typeof reason !== 'object') return false;
  const err = reason as { status?: unknown; code?: unknown; message?: unknown };
  if (err.status === 401 || err.code === 'AUTH_REQUIRED' || err.code === 'UNAUTHORIZED') return true;
  const msg = reason instanceof Error ? reason.message : typeof err.message === 'string' ? err.message : '';
  return /đăng nhập|unauthorized|401|cần xác thực/i.test(msg);
}

interface MarketObservationsDashboardProps {
  onSelectProductForNiche?: (candidate: Omit<NichePrefillCandidate, 'nonce'>) => void;
  onEvaluateInMorphos?: (candidate: MorphosOpportunitySeed) => void;
  onAskQuantCopilot?: (prompt: string) => void;
}

export function MarketObservationsDashboard({
  onSelectProductForNiche,
  onEvaluateInMorphos,
  onAskQuantCopilot,
}: MarketObservationsDashboardProps) {
  const { showToast } = useToast();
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
  const [authRequired, setAuthRequired] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [dataLabel, setDataLabel] = useState<'actual' | 'assumption' | 'synthetic'>('assumption');
  const [uploading, setUploading] = useState(false);
  const [sampleBusy, setSampleBusy] = useState(false);
  const [uploadMessage, setUploadMessage] = useState('');
  const [leaderboardTab, setLeaderboardTab] = useState<'categories' | 'products' | 'sellers'>('categories');
  const [leaderboardSort, setLeaderboardSort] = useState<'gmv' | 'orders' | 'growth'>('gmv');
  const [leaderboardPage, setLeaderboardPage] = useState(0);
  const [selectedMarketDetail, setSelectedMarketDetail] = useState<
    | { kind: 'category'; item: MarketCategoryScorecard }
    | { kind: 'product'; item: MarketTopProduct }
    | { kind: 'seller'; item: MarketTopSeller }
    | null
  >(null);
  const [bcgFilter, setBcgFilter] = useState<'ALL' | 'STAR' | 'CASH_COW' | 'RISING_NICHE' | 'SATURATED'>('ALL');
  const requestId = useRef(0);
  const fileInputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = async (request = ++requestId.current) => {
    setLoading(true);
    setError('');
    setAuthRequired(false);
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
        if (isAuthRequiredError(reason)) {
          setAuthRequired(true);
          setError('');
        } else {
          setError(reason instanceof Error ? reason.message : 'Không thể tải dữ liệu phân tích.');
        }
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

  const forecastFan = data?.forecast_fan || [];
  const trafficMix = data?.traffic_mix || null;
  const extKpis = (data?.kpis as ExtendedMarketKpis | undefined) ?? undefined;
  const macroSummary = extKpis?.macro_summary ?? null;
  const hasChartFilters = Boolean(granularity || platform || category || region || fromDate || toDate || currency);
  const hasAnyTableFilter = Boolean(hasChartFilters || search.trim());
  const resetFilters = () => {
    setGranularity('');
    setPlatform('');
    setCategory('');
    setRegion('');
    setCurrency('');
    setFromDate('');
    setToDate('');
    setSearch('');
    setPage(0);
  };
  const currencyAmbiguous = metric !== 'orders' && !currency && (data?.available_filters.currency.length || 0) > 1;
  const mixedGranularity = !granularity && (data?.available_filters.period_granularity.length || 0) > 1;
  const platformAmbiguous = !platform && (data?.available_filters.platform.length || 0) > 1;

  const chartModel = useMemo(() => {
    if (!data) {
      return {
        rows: [] as Array<Record<string, string | number>>,
        lines: [] as Array<{ key: string; name: string }>,
        hasForecast: false,
      };
    }
    const rawSeries = extKpis?.has_macro_rows
      ? extKpis.sku_series ?? []
      : extKpis?.sku_series && extKpis.sku_series.length > 0
        ? extKpis.sku_series
        : data.series;
    const hasSkuInSeries = rawSeries.some((point) => (point.product_count ?? 0) > 0);
    const activeSeries = hasSkuInSeries ? rawSeries.filter((point) => (point.product_count ?? 0) > 0) : rawSeries;
    const platforms = Array.from(new Set(activeSeries.map(point => point.platform)));
    const keys = new Map(platforms.map((name, index) => [name, `platform_${index}`]));
    const points = new Map<string, Record<string, string | number>>();
    const periodTotals = new Map<string, number>();
    for (const point of activeSeries) {
      const identity = `${point.granularity}:${point.period_start}`;
      const row = points.get(identity) || {
        period: formatPeriod(point.period_start, point.granularity),
        order: point.period_start,
      };
      row[keys.get(point.platform) || 'platform_0'] = point.value;
      points.set(identity, row);
      periodTotals.set(identity, (periodTotals.get(identity) || 0) + Number(point.value || 0));
    }
    const sortedRows = Array.from(points.values()).sort((left, right) =>
      String(left.order).localeCompare(String(right.order)),
    );
    const canAttachFan =
      forecastFan.length > 0 &&
      metric !== 'price' &&
      !currencyAmbiguous &&
      !mixedGranularity &&
      sortedRows.length >= 2;
    if (canAttachFan) {
      const lastRow = sortedRows[sortedRows.length - 1];
      const lastIdentity = `${activeSeries[0]?.granularity || 'month'}:${String(lastRow.order)}`;
      const lastAgg = periodTotals.get(lastIdentity) ?? 0;
      if (lastAgg > 0) {
        const roundedAgg = Math.round(lastAgg);
        lastRow.forecast_p10 = roundedAgg;
        lastRow.forecast_p50 = roundedAgg;
        lastRow.forecast_p90 = roundedAgg;
      }
      for (const fPoint of forecastFan) {
        const gran = activeSeries[0]?.granularity || 'month';
        sortedRows.push({
          period: `${formatPeriod(fPoint.period_start, gran)}*`,
          order: fPoint.period_start,
          forecast_p10: Math.round(fPoint.p10),
          forecast_p50: Math.round(fPoint.p50),
          forecast_p90: Math.round(fPoint.p90),
        });
      }
    }
    return {
      rows: sortedRows,
      lines: platforms.map((name, index) => ({ key: `platform_${index}`, name })),
      hasForecast: canAttachFan,
    };
  }, [data, extKpis, forecastFan, metric, currencyAmbiguous, mixedGranularity]);

  const pageCount = data ? Math.max(1, Math.ceil(data.records_total / PAGE_SIZE)) : 1;
  const firstRecord = data && data.records_total ? page * PAGE_SIZE + 1 : 0;
  const lastRecord = data ? Math.min((page + 1) * PAGE_SIZE, data.records_total) : 0;
  const metricLabel = METRICS.find(item => item.value === metric)?.label || metric;
  const hasMacroOnlyObservations = Boolean(
    data?.summary.observation_count &&
    data.summary.product_count === 0 &&
    extKpis?.has_macro_rows,
  );

  const hasSampleData = Boolean(data?.records.some(r => r.source_ref === SAMPLE_SOURCE_REF));
  const resolvedCurrency = currency || (data?.currencies.length === 1 ? data.currencies[0] : '');
  const kpis = data?.kpis;
  const concentration = data?.concentration;
  const concBadge = CONCENTRATION_BADGE[concentration?.tier || 'UNKNOWN'] || CONCENTRATION_BADGE.UNKNOWN;
  const priceBuckets = data?.price_buckets || [];
  const categoryScorecards = data?.category_scorecards || [];
  const bcgCounts = data?.bcg_counts || { STAR: 0, CASH_COW: 0, RISING_NICHE: 0, SATURATED: 0 };
  const topProducts = data?.top_products || [];
  const topSellers = data?.top_sellers || [];
  const filteredProducts = useMemo(() => {
    if (bcgFilter === 'ALL') return topProducts;
    return topProducts.filter((p) => p.bcg_quadrant === bcgFilter);
  }, [topProducts, bcgFilter]);
  const sortedProducts = useMemo(() => [...filteredProducts].sort((a, b) => {
    const av = leaderboardSort === 'orders' ? a.orders_total : leaderboardSort === 'growth' ? a.growth_pct : a.gmv_total;
    const bv = leaderboardSort === 'orders' ? b.orders_total : leaderboardSort === 'growth' ? b.growth_pct : b.gmv_total;
    return (bv ?? -Infinity) - (av ?? -Infinity);
  }), [filteredProducts, leaderboardSort]);
  const sortedSellers = useMemo(() => [...topSellers].sort((a, b) => {
    const av = leaderboardSort === 'orders' ? a.orders_total : leaderboardSort === 'growth' ? null : a.gmv_total;
    const bv = leaderboardSort === 'orders' ? b.orders_total : leaderboardSort === 'growth' ? null : b.gmv_total;
    return (bv ?? -Infinity) - (av ?? -Infinity);
  }), [topSellers, leaderboardSort]);
  const sortedCategories = useMemo(() => [...categoryScorecards].sort((a, b) => {
    if (leaderboardSort === 'growth') return (b.growth_pct ?? -Infinity) - (a.growth_pct ?? -Infinity);
    if (leaderboardSort === 'orders') return b.orders_total - a.orders_total;
    return (b.opportunity_score ?? -Infinity) - (a.opportunity_score ?? -Infinity) || b.gmv_total - a.gmv_total;
  }), [categoryScorecards, leaderboardSort]);
  const activeRankRows =
    leaderboardTab === 'categories' ? sortedCategories :
      leaderboardTab === 'products' ? sortedProducts : sortedSellers;
  const rankPageCount = Math.max(1, Math.ceil(activeRankRows.length / 10));
  const visibleProducts = sortedProducts.slice(leaderboardPage * 10, leaderboardPage * 10 + 10);
  const visibleSellers = sortedSellers.slice(leaderboardPage * 10, leaderboardPage * 10 + 10);
  const visibleCategories = sortedCategories.slice(leaderboardPage * 10, leaderboardPage * 10 + 10);
  useEffect(() => {
    setLeaderboardPage(current => Math.min(current, rankPageCount - 1));
  }, [rankPageCount]);
  useEffect(() => {
    if (!selectedMarketDetail) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedMarketDetail(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedMarketDetail]);
  const bcgScatterData = useMemo(
    () =>
      topProducts
        .filter((p) => p.share_pct != null && p.growth_pct != null)
        .map((p) => ({
          name: p.product_name,
          sku: p.product_id,
          platform: p.platform,
          share_pct: p.share_pct ?? 0,
          growth_pct: p.growth_pct ?? 0,
          gmv_total: p.gmv_total,
          bcg_quadrant: p.bcg_quadrant,
          bcg_label: p.bcg_label,
        })),
    [topProducts],
  );
  const handleExportProductsCsv = () => {
    if (!filteredProducts.length) return;
    const headers = [
      'SKU', 'Ten san pham', 'San', 'Nganh hang', 'Gian hang',
      'Kenh traffic', 'So KOC', 'Hoa hong (%)',
      'Gia ban TB', 'Doanh thu thuan/don', 'Gia von tran goi y',
      'So don', 'GMV', 'Thi phan (%)', 'Tang truong (%/ky)',
      'Dong luc Gia-Luong', 'Diem hieu qua von', 'Phan loai BCG',
    ];
    const escapeCell = (v: unknown) => {
      const s = String(v ?? '');
      return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [
      headers.join(','),
      ...filteredProducts.map((p) =>
        [
          p.product_id,
          p.product_name,
          p.platform,
          p.category,
          p.seller_name,
          p.traffic_channel ?? '',
          p.creator_count ?? 0,
          p.commission_pct ?? 0,
          p.avg_price ?? '',
          p.est_net_revenue_per_unit ?? '',
          p.recommended_max_cogs ?? '',
          p.orders_total,
          p.gmv_total,
          p.share_pct ?? '',
          p.growth_pct ?? '',
          p.growth_driver ?? '',
          p.risk_adjusted_score ?? '',
          p.bcg_label ?? '',
        ]
          .map(escapeCell)
          .join(','),
      ),
    ];
    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vietbiz-market-opportunities-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };
  const platformShareData = useMemo(() => {
    if (!data || currencyAmbiguous || mixedGranularity || metric === 'price') return [];
    return data.platforms.filter(p => !resolvedCurrency || p.currency === resolvedCurrency || !p.currency);
  }, [data, currencyAmbiguous, mixedGranularity, metric, resolvedCurrency]);

  const handleUpload = async () => {
    if (!file || uploading) return;
    setUploading(true);
    setUploadMessage('');
    try {
      const result = await api.importMarketObservations(file, dataLabel);
      setUploadMessage(`Đã xử lý ${result.parsed_count} dòng: thêm ${result.inserted_count}, cập nhật ${result.updated_count}, không đổi ${result.unchanged_count}.`);
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setRefreshKey(value => value + 1);
    } catch (reason) {
      setUploadMessage(
        isAuthRequiredError(reason)
          ? 'Đăng nhập để nhập tệp số liệu vào workspace của bạn.'
          : reason instanceof Error
            ? reason.message
            : 'Không thể nhập tệp số liệu.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleLoadSample = async () => {
    if (sampleBusy) return;
    setSampleBusy(true);
    setUploadMessage('');
    try {
      const result = await api.importSampleMarketObservations();
      setUploadMessage(`Đã nạp dữ liệu mẫu TMĐT (nhãn synthetic): ${result.parsed_count} dòng (${result.inserted_count} mới, ${result.unchanged_count} đã có).`);
      showToast('Đã nạp dữ liệu mẫu TMĐT để xem thử Dashboard.', 'success');
      setRefreshKey(value => value + 1);
    } catch (reason) {
      const msg = reason instanceof Error ? reason.message : 'Không thể nạp dữ liệu mẫu.';
      setUploadMessage(msg);
      showToast(msg, 'error');
    } finally {
      setSampleBusy(false);
    }
  };

  const handleClearSample = async () => {
    if (sampleBusy) return;
    setSampleBusy(true);
    setUploadMessage('');
    try {
      const result = await api.clearSampleMarketObservations();
      setUploadMessage(`Đã xóa ${result.deleted_count} dòng dữ liệu mẫu khỏi workspace.`);
      showToast('Đã xóa dữ liệu mẫu TMĐT.', 'success');
      setRefreshKey(value => value + 1);
    } catch (reason) {
      const msg = reason instanceof Error ? reason.message : 'Không thể xóa dữ liệu mẫu.';
      setUploadMessage(msg);
      showToast(msg, 'error');
    } finally {
      setSampleBusy(false);
    }
  };

  return (
    <section id="market-observations" aria-labelledby="market-observations-heading" className="scroll-mt-24 space-y-4 border-t border-border pt-6">
      <header className="market-observations-header flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-primary/15 p-4 sm:p-5 shadow-sm">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-control bg-primary/10 text-primary"><Database className="size-5" aria-hidden="true" /></span>
          <div className="min-w-0">
            <p className="text-caption font-semibold tracking-wide text-primary">02 / PHÂN TÍCH SỐ LIỆU & DASHBOARD</p>
            <h2 id="market-observations-heading" className="mt-1 text-h3">Market Data Workbench</h2>
            <p className="mt-1 max-w-[68ch] text-sm leading-relaxed text-muted">Nhập dữ liệu TMĐT hoặc dùng bộ dữ liệu mẫu để phân tích GMV, đơn hàng, AOV, phân khúc giá, thị phần sàn và top sản phẩm/gian hàng.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleLoadSample()}
            disabled={sampleBusy || loading}
            className="focus-ring inline-flex min-h-10 items-center gap-2 rounded-control border border-primary/30 bg-primary/10 px-3 text-sm font-semibold text-primary transition hover:bg-primary/15 disabled:opacity-50"
          >
            <Sparkles className="size-4" aria-hidden="true" />
            {sampleBusy ? 'Đang xử lý…' : 'Nạp Bộ Dữ Liệu Mẫu (324 quan sát)'}
          </button>
          {hasSampleData && (
            <button
              type="button"
              onClick={() => void handleClearSample()}
              disabled={sampleBusy || loading}
              className="focus-ring inline-flex min-h-10 items-center gap-1.5 rounded-control border border-border bg-surface px-3 text-xs font-semibold text-muted transition hover:border-danger/40 hover:text-danger disabled:opacity-50"
            >
              <Trash2 className="size-3.5" aria-hidden="true" /> Xóa dữ liệu mẫu
            </button>
          )}
          <button type="button" onClick={() => void load()} disabled={loading} className="focus-ring inline-flex min-h-10 items-center gap-2 rounded-control border border-border bg-surface px-3 text-sm font-semibold text-muted transition hover:border-primary/30 hover:text-primary disabled:opacity-50">
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" /> Làm mới
          </button>
        </div>
      </header>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-h3">Nạp database thị trường</h3>
            <p className="mt-1 text-caption text-muted">CSV hoặc XLSX · tối đa 10 MB · hỗ trợ sẵn các cột <code>seller_id</code>, <code>seller_name</code>, <code>product_id</code> để dựng Leaderboard & CR4.</p>
          </div>
          <button type="button" onClick={downloadTemplate} className="focus-ring inline-flex min-h-9 items-center gap-2 rounded-control border border-border px-3 text-caption font-semibold text-primary hover:bg-primary/5">
            <Download className="size-4" aria-hidden="true" /> Tải mẫu CSV
          </button>
        </div>
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(12rem,.7fr)_auto] lg:items-end">
          <div className="grid gap-1.5 text-caption font-medium text-muted">
            <span id={`${fileInputId}-label`}>Tệp số liệu</span>
            <div className="flex min-h-11 items-center gap-2 rounded-control border border-border bg-surface-2 px-2.5 py-1.5">
              <input
                ref={fileInputRef}
                id={fileInputId}
                type="file"
                accept=".csv,.xlsx,.xlsm"
                onChange={event => setFile(event.target.files?.[0] || null)}
                className="peer sr-only"
                aria-labelledby={`${fileInputId}-label`}
              />
              <label
                htmlFor={fileInputId}
                className="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary transition hover:bg-primary/15 peer-focus-visible:ring-2 peer-focus-visible:ring-primary"
              >
                <FileSpreadsheet className="size-3.5" aria-hidden="true" />
                Chọn tài liệu
              </label>
              <span className="min-w-0 flex-1 truncate text-xs font-normal text-muted" title={file?.name}>
                {file?.name ?? 'Chưa chọn tệp nào'}
              </span>
            </div>
          </div>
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
        <p className="text-xs leading-relaxed text-muted">Cột bắt buộc: <code>period, metric, value, source_ref</code>; GMV và giá cần thêm <code>currency</code>. Hỗ trợ metric <code>gmv</code>, <code>orders</code>, <code>price</code>; kỳ dạng YYYY, YYYY-MM hoặc YYYY-MM-DD.</p>
        {uploadMessage && <p role="status" className="whitespace-pre-line rounded-control border border-border bg-surface-2 p-3 text-sm text-muted">{uploadMessage}</p>}
      </Card>

      {loading && data && <p role="status" className="text-caption text-muted">Đang áp dụng bộ lọc; số liệu đang hiển thị là kết quả lần tải trước.</p>}
      {authRequired && !data && (
        <Card className="border-dashed bg-surface-2/50">
          <EmptyState
            icon={<Database className="size-5" />}
            title="Đăng nhập để mở Market Data Workbench"
            description="Đăng nhập để xem bảng phân tích GMV, đơn hàng, nhập tệp CSV/XLSX hoặc nạp dữ liệu mẫu TMĐT cho workspace của bạn."
          />
        </Card>
      )}
      {error && <p role="alert" className="whitespace-pre-line rounded-control border border-danger/30 bg-danger/10 p-4 text-sm text-danger">{error}</p>}
      {loading && !data && <div role="status" aria-label="Đang tải phân tích số liệu" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Skeleton className="h-24 w-full" /><Skeleton className="h-24 w-full" /><Skeleton className="h-24 w-full" /><Skeleton className="h-24 w-full" /></div>}

      {data && (
        <>
          {data.data_quality?.ambiguous_currency && !currency && (
            <p role="status" className="rounded-control border border-warning/30 bg-warning/10 px-3.5 py-3 text-xs leading-relaxed text-fg">
              Có nhiều đơn vị tiền tệ trong dữ liệu. Bảng xếp hạng và chỉ số tiền tệ đã được ẩn để tránh cộng gộp sai; hãy chọn một tiền tệ trong bộ lọc.
            </p>
          )}
          {data.data_quality && data.data_quality.invalid_gmv_without_orders > 0 && (
            <p role="status" className="rounded-control border border-warning/30 bg-warning/10 px-3.5 py-2.5 text-xs text-fg">
              Đã loại {data.data_quality.invalid_gmv_without_orders.toLocaleString('vi-VN')} dòng GMV cấp sản phẩm khỏi tính toán vì không có đơn hàng cùng kỳ. Dữ liệu gốc vẫn được giữ trong bảng quan sát.
            </p>
          )}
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

          {/* 4-Card Executive Market KPI Strip */}
          {macroSummary && (
            <div role="note" className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-primary/25 bg-primary/[0.06] px-3.5 py-2.5 text-xs text-fg">
              <span>
                <strong>Đã tách riêng {macroSummary.row_count} dòng tổng hợp vĩ mô</strong>{' '}
                ({macroSummary.gmv_total != null && macroSummary.gmv_total > 0 ? formatCompactMetric(macroSummary.gmv_total, macroSummary.currency) : 'dữ liệu toàn thị trường'}) khỏi AOV, tỷ trọng kênh và biểu đồ cấp SKU để tránh làm méo số liệu chi tiết.
              </span>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-busy={loading}>
            <Card className="market-intelligence-metric flex flex-col justify-between" title="GMV là tổng giá trị giao dịch; CAGR là tốc độ tăng trưởng kép hàng kỳ; CV đo độ ổn định doanh thu.">
              <div className="flex items-center justify-between gap-2">
                <p className="text-caption text-muted">{metric === 'price' ? 'Giá bán trung bình' : `Tổng ${metricLabel} (SKU)`}</p>
                {kpis?.growth_pct != null && (
                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                    kpis.growth_pct >= 0 ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger'
                  }`}>
                    {kpis.growth_pct >= 0 ? <TrendingUp className="size-3" aria-hidden="true" /> : <TrendingDown className="size-3" aria-hidden="true" />}
                    {kpis.growth_pct >= 0 ? '+' : ''}{kpis.growth_pct}%
                  </span>
                )}
              </div>
              <strong className="mt-2 block font-display text-2xl font-bold tabular-nums text-fg">
                {kpis?.total_metric_value != null
                  ? (metric === 'orders' ? `${formatNumber(kpis.total_metric_value)} đơn` : formatCompactMetric(kpis.total_metric_value, resolvedCurrency))
                  : '—'}
              </strong>
              <p className="mt-1 text-caption text-muted">
                {kpis?.cagr_pct != null
                  ? `CAGR ${kpis.cagr_pct >= 0 ? '+' : ''}${kpis.cagr_pct}%/kỳ · Biến động CV ${kpis.volatility_cv_pct ?? 0}%`
                  : kpis?.previous_period && kpis?.latest_period
                  ? `So kỳ ${kpis.latest_period.slice(0, 7)} với ${kpis.previous_period.slice(0, 7)}`
                  : `${data.summary.observation_count.toLocaleString('vi-VN')} dòng chuẩn hóa`}
              </p>
              {kpis?.projected_next_value != null && metric !== 'price' && (
                <p className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                  Dự báo kỳ tới: {metric === 'orders' ? `${formatNumber(Math.round(kpis.projected_next_value))} đơn` : formatCompactMetric(kpis.projected_next_value, resolvedCurrency)}
                  {kpis.projected_change_pct != null ? ` (${kpis.projected_change_pct >= 0 ? '+' : ''}${kpis.projected_change_pct}%)` : ''}
                </p>
              )}
            </Card>

            <Card className="market-intelligence-metric flex flex-col justify-between" title="AOV = Tổng GMV / Tổng số đơn trên các SKU có phát sinh đơn hàng, giúp định vị tầm giá khách hàng sẵn sàng chi trả.">
              <div className="flex items-center justify-between gap-2">
                <p className="text-caption text-muted">Giá trị đơn TB (AOV)</p>
                <ShoppingBag className="size-4 text-primary" aria-hidden="true" />
              </div>
              <strong className="mt-2 block font-display text-2xl font-bold tabular-nums text-fg">
                {kpis?.aov != null ? formatCompactMetric(kpis.aov, kpis.aov_currency) : '—'}
              </strong>
              <p className="mt-1 text-caption text-muted">
                {kpis?.sweet_spot_price_band
                  ? `Dải giá vàng: ${kpis.sweet_spot_price_band} (${kpis.total_orders.toLocaleString('vi-VN')} đơn)`
                  : kpis?.total_orders
                  ? `Trên ${kpis.total_orders.toLocaleString('vi-VN')} đơn hàng cùng bộ lọc`
                  : 'Cần đồng thời dữ liệu GMV & đơn hàng'}
              </p>
            </Card>

            <Card className="market-intelligence-metric flex flex-col justify-between" title="CR4 là thị phần cộng gộp của Top 4 gian hàng dẫn đầu. Dưới 40%: phân mảnh (dễ vào); trên 70%: tập trung cao (khó cạnh tranh).">
              <div className="flex items-center justify-between gap-2">
                <p className="text-caption text-muted">Độ tập trung (CR4 & HHI)</p>
                <div className="flex items-center gap-1">
                  {concentration?.saturation_warning && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-danger/30 bg-danger/10 px-2 py-0.5 text-[10px] font-bold text-danger" title="Top 4 shop đang gom thị phần nhanh (>= +8%/kỳ)">
                      <AlertTriangle className="size-3" aria-hidden="true" /> Ngách đóng cửa
                    </span>
                  )}
                  <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${concBadge.cls}`}>
                    {concBadge.label}
                  </span>
                </div>
              </div>
              <strong className="mt-2 block font-display text-2xl font-bold tabular-nums text-fg">
                {concentration?.cr4_pct != null ? `${concentration.cr4_pct}%` : '—'}
                {concentration?.cr4_velocity_pct != null && (
                  <span className={`ml-2 text-xs font-semibold ${concentration.cr4_velocity_pct >= 8 ? 'text-danger' : 'text-muted'}`}>
                    ({concentration.cr4_velocity_pct >= 0 ? '+' : ''}{concentration.cr4_velocity_pct}%)
                  </span>
                )}
              </strong>
              <p className="mt-1 text-caption text-muted" title={concBadge.hint}>
                {concentration?.seller_count
                  ? `${concentration.seller_count} shop · HHI ${concentration.hhi ?? '—'}`
                  : concBadge.hint}
              </p>
            </Card>

            <Card className="market-intelligence-metric flex flex-col justify-between" title="Quy luật Pareto 80/20 cho biết nhóm 20% SKU dẫn đầu đang nắm giữ bao nhiêu % doanh thu toàn ngách.">
              <div className="flex items-center justify-between gap-2">
                <p className="text-caption text-muted">Quy luật Pareto & Độ phủ</p>
                <Award className="size-4 text-primary" aria-hidden="true" />
              </div>
              <strong className="mt-2 block font-display text-2xl font-bold tabular-nums text-fg">
                {data.summary.product_count.toLocaleString('vi-VN')} <span className="text-sm font-medium text-muted">SKU</span>
                {kpis?.pareto_top20_sku_share_pct != null && (
                  <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                    Top 20% = {kpis.pareto_top20_sku_share_pct}% GMV
                  </span>
                )}
              </strong>
              <p className="mt-1 truncate text-caption text-muted">
                {data.summary.first_period ? `${data.summary.first_period} → ${data.summary.last_period}` : 'Chưa có dữ liệu kỳ'}
                {(kpis?.anomalies_count ?? 0) > 0 ? ` · ${kpis?.anomalies_count} tín hiệu đột biến` : ''}
              </p>
            </Card>
          </div>

          {/* Executive Strategic Insights & Platform Fee / Settlement Benchmark Banner */}
          {kpis?.strategic_takeaways && kpis.strategic_takeaways.length > 0 && (
            <Card className="border-primary/25 bg-gradient-to-br from-primary/[0.06] via-surface to-surface space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="grid size-8 place-items-center rounded-xl bg-primary/15 text-primary">
                    <Sparkles className="size-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-fg">Chẩn đoán Cấu trúc Thị trường & Tham chiếu Sàn TMĐT (2026)</h3>
                    <p className="text-caption text-muted">
                      Phân tích định lượng từ chuỗi GMV, dự báo giảm chấn P10–P90, tách Giá–Sản lượng, HHI/CR4 và khung phí sàn TMĐT
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {onAskQuantCopilot && (
                    <button
                      type="button"
                      onClick={() =>
                        onAskQuantCopilot(
                          'Hãy chạy Quant Screener sàng lọc các SKU tăng trưởng tốt, giá vốn trần an toàn và phân tích kênh KOC hiệu quả nhất trên Market Workbench.'
                        )
                      }
                      className="focus-ring inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/12 px-3 py-1 text-[11px] font-semibold text-primary transition hover:bg-primary/20"
                    >
                      <Zap className="size-3.5" aria-hidden="true" /> Sàng lọc bằng AI Quant Copilot
                    </button>
                  )}
                  <span className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
                    Tự động liên thông giá vốn trần (Target Max COGS)
                  </span>
                </div>
              </div>
              <ul className="grid gap-2 sm:grid-cols-2">
                {kpis.strategic_takeaways.map((insight, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 rounded-xl border border-border/80 bg-surface/90 px-3 py-2.5 text-xs leading-relaxed text-fg"
                  >
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-primary/12 font-mono text-[10px] font-bold text-primary">
                      {idx + 1}
                    </span>
                    <span>{insight}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {/* Quant Signals Row: Price-Volume Decomposition & Traffic / KOC Affiliate Ecosystem */}
          {(kpis?.price_volume_decomposition || trafficMix) && (
            <div className="grid gap-4 lg:grid-cols-2">
              {kpis?.price_volume_decomposition && (() => {
                const pv = kpis.price_volume_decomposition;
                const driverMeta: Record<string, { label: string; cls: string; desc: string }> = {
                  DEMAND_PULL: {
                    label: 'Tăng trưởng Lực cầu',
                    cls: 'border-success/30 bg-success/10 text-success',
                    desc: 'Sản lượng đơn tăng thực chất mà không phải phá giá sâu.',
                  },
                  PREMIUMIZATION: {
                    label: 'Nâng cấp Giá trị',
                    cls: 'border-primary/30 bg-primary/10 text-primary',
                    desc: 'Tăng đồng thời cả sản lượng lẫn giá bán bình quân (tín hiệu rất khỏe).',
                  },
                  PRICE_WAR: {
                    label: 'Chiến tranh Giá',
                    cls: 'border-warning/30 bg-warning/10 text-warning',
                    desc: 'Sản lượng tăng nhưng giá bán bị ép giảm — cẩn trọng co biên lợi nhuận.',
                  },
                  CONTRACTION: {
                    label: 'Thu hẹp Quy mô',
                    cls: 'border-danger/30 bg-danger/10 text-danger',
                    desc: 'Doanh số đang co lại so với kỳ liền trước.',
                  },
                  STABLE: {
                    label: 'Ổn định Cân bằng',
                    cls: 'border-border bg-surface-2 text-muted',
                    desc: 'Biến động giá và lượng ở trạng thái cân bằng.',
                  },
                };
                const dm = driverMeta[pv.dominant_driver] || driverMeta.STABLE;
                return (
                  <Card className="space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-h3">Phân rã Động lực Tăng trưởng (Giá – Sản lượng)</h3>
                        <p className="mt-0.5 text-caption text-muted">{dm.desc}</p>
                      </div>
                      <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${dm.cls}`}>
                        {dm.label}
                      </span>
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-3">
                      <div className="rounded-xl border border-border bg-surface-2/60 p-3">
                        <span className="text-[11px] text-muted block">Tác động Sản lượng</span>
                        <strong className={`mt-1 block font-mono text-sm font-bold tabular-nums ${pv.volume_effect_vnd >= 0 ? 'text-success' : 'text-danger'}`}>
                          {pv.volume_effect_vnd >= 0 ? '+' : ''}{formatCompactMetric(pv.volume_effect_vnd, resolvedCurrency || 'VND')}
                        </strong>
                      </div>
                      <div className="rounded-xl border border-border bg-surface-2/60 p-3">
                        <span className="text-[11px] text-muted block">Tác động Giá bán</span>
                        <strong className={`mt-1 block font-mono text-sm font-bold tabular-nums ${pv.price_effect_vnd >= 0 ? 'text-primary' : 'text-warning'}`}>
                          {pv.price_effect_vnd >= 0 ? '+' : ''}{formatCompactMetric(pv.price_effect_vnd, resolvedCurrency || 'VND')}
                        </strong>
                      </div>
                      <div className="rounded-xl border border-border bg-surface-2/60 p-3">
                        <span className="text-[11px] text-muted block">Biến động Ròng GMV</span>
                        <strong className="mt-1 block font-mono text-sm font-bold tabular-nums text-fg">
                          {pv.total_delta_vnd >= 0 ? '+' : ''}{formatCompactMetric(pv.total_delta_vnd, resolvedCurrency || 'VND')}
                        </strong>
                      </div>
                    </div>
                    {forecastFan.length > 0 && (
                      <div className="rounded-xl border border-primary/20 bg-primary/[0.04] px-3 py-2 text-xs text-muted">
                        <strong className="text-primary">Dự báo giảm chấn P50 ({forecastFan[0].period_start}):</strong>{' '}
                        <span className="font-mono font-semibold text-fg">
                          {formatCompactMetric(forecastFan[0].p50, resolvedCurrency || 'VND')}
                        </span>{' '}
                        · Biên an toàn P10–P90:{' '}
                        <span className="font-mono text-fg">
                          {formatCompactMetric(forecastFan[0].p10, resolvedCurrency || 'VND')} – {formatCompactMetric(forecastFan[0].p90, resolvedCurrency || 'VND')}
                        </span>
                      </div>
                    )}
                  </Card>
                );
              })()}

              {trafficMix && (
                <Card className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="flex items-center gap-2 text-h3">
                        <Radio className="size-4 text-primary" aria-hidden="true" /> Kênh Nội dung & KOC Affiliate
                      </h3>
                      <p className="mt-0.5 text-caption text-muted">
                        Tỷ trọng doanh thu theo định dạng bán hàng, mật độ KOC và ngưỡng hoa hồng an toàn
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                      <span className="rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-primary">
                        {trafficMix.total_creators.toLocaleString('vi-VN')} KOC
                      </span>
                      <span className="rounded-full border border-border bg-surface-2 px-2.5 py-0.5 text-fg">
                        HH TB: {trafficMix.avg_affiliate_commission_pct}%
                      </span>
                    </div>
                  </div>
                  <ul className="space-y-2">
                    {trafficMix.channels.slice(0, 5).map((ch) => (
                      <li key={ch.channel} className="space-y-1 rounded-xl border border-border/70 bg-surface-2/40 px-3 py-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-fg">{ch.label}</span>
                          <span className="tabular-nums text-muted">
                            <strong className="text-fg">{ch.share_pct}%</strong> · {formatCompactMetric(ch.gmv_total, resolvedCurrency || 'VND')}
                            {ch.roas != null ? ` · ROAS ${ch.roas}x` : ''}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                          <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, ch.share_pct)}%` }} />
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 text-[11px] text-muted">
                          <span>KOC: <strong className="text-fg">{ch.creator_count}</strong></span>
                          <span>Hoa hồng: <strong className="text-fg">{ch.avg_commission_pct}%</strong></span>
                          {ch.ad_spend_vnd > 0 && (
                            <span>Chi Ads: <strong className="text-fg">{formatCompactMetric(ch.ad_spend_vnd, resolvedCurrency || 'VND')}</strong></span>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-surface-2/60 px-3 py-2 text-xs">
                    <span className="text-muted">
                      Phụ thuộc Ads (Ads/GMV):{' '}
                      <strong className="font-mono text-fg">
                        {trafficMix.paid_dependency_ratio_pct != null ? `${trafficMix.paid_dependency_ratio_pct}%` : '—'}
                      </strong>
                    </span>
                    {trafficMix.max_affordable_affiliate_pct != null && (
                      <span className="text-muted">
                        Dư địa hoa hồng KOC an toàn:{' '}
                        <strong className="font-mono text-success">≤ {trafficMix.max_affordable_affiliate_pct}%</strong>
                      </span>
                    )}
                  </div>
                </Card>
              )}
            </div>
          )}

          <Card className="space-y-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-h3">{metric === 'gmv' ? 'Xu hướng GMV & Vùng dự báo P10–P90' : metric === 'orders' ? 'Xu hướng số đơn theo kỳ' : 'Giá bán quan sát theo kỳ'}</h3>
                  <p className="mt-1 text-caption text-muted">
                    {metric === 'price'
                      ? 'Giá trị là trung bình số học các quan sát, chưa trọng số theo sản lượng.'
                      : chartModel.hasForecast
                      ? 'Mỗi đường là một sàn thực tế (cấp SKU); các kỳ có dấu * là vùng dự báo giảm chấn (P10 / P50 / P90).'
                      : 'Mỗi đường là một sàn; không cộng gộp chéo sàn để tránh đếm trùng.'}
                  </p>
                </div>
                {hasChartFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="focus-ring inline-flex min-h-8 items-center gap-1 rounded-control border border-border bg-surface-2 px-2.5 text-xs font-medium text-muted transition hover:border-primary/40 hover:text-primary"
                  >
                    Đặt lại bộ lọc
                  </button>
                )}
              </div>
              <div className="sticky top-0 z-10 grid grid-cols-2 gap-2 rounded-control border border-border bg-surface/95 p-2 shadow-sm backdrop-blur sm:grid-cols-4 xl:grid-cols-7">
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
                    {data.available_filters.period_granularity.map(item => <option key={item} value={item}>{item === 'day' ? 'Ngày' : item === 'month' ? 'Tháng' : item === 'quarter' ? 'Quý' : 'Năm'}</option>)}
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
            {mixedGranularity && <p role="note" className="rounded-control border border-warning/25 bg-warning/5 p-3 text-sm text-muted">Chọn một cấp kỳ (ngày, tháng, quý hoặc năm) để so sánh đúng cùng khoảng thời gian.</p>}
            {platformAmbiguous && !!data.categories.length && <p role="note" className="rounded-control border border-warning/25 bg-warning/5 p-3 text-sm text-muted">Chọn một sàn để xem phân bổ ngành hàng. Cộng gộp nhiều sàn có thể trùng sản phẩm.</p>}
            {data.summary.source_count > 1 && metric !== 'price' && <p role="note" className="rounded-control border border-border bg-surface-2 p-3 text-xs text-muted">Tổng GMV/đơn theo sàn có thể trùng phạm vi nếu các nguồn ghi nhận cùng sản phẩm; hãy đối soát nguồn trước khi dùng cho quyết định thương mại.</p>}
            {!chartModel.rows.length ? (
              <EmptyState
              title={
                hasMacroOnlyObservations
                  ? 'Chưa có dữ liệu cấp SKU'
                  : hasChartFilters
                    ? 'Không tìm thấy chuỗi số liệu khớp với bộ lọc'
                    : 'Chưa có dữ liệu chuỗi số liệu'
              }
                description={
                hasMacroOnlyObservations
                  ? 'Dữ liệu tổng hợp vĩ mô được giữ riêng và không trộn vào biểu đồ cấp SKU. Nhập dữ liệu có mã hoặc tên sản phẩm để xem xu hướng SKU.'
                  : hasChartFilters
                    ? 'Thử nới lỏng hoặc đặt lại bộ lọc sàn, ngành hàng, kỳ hoặc khoảng ngày để xem biểu đồ.'
                    : 'Bấm “Nạp Bộ Dữ Liệu Kalodata & Sàn VN” ở góc trên hoặc nhập tệp CSV/XLSX theo mẫu để xem biểu đồ phân tích.'
                }
              />
            ) : currencyAmbiguous || mixedGranularity ? null : (
              <div className="market-chart" role="img" aria-label={`Biểu đồ ${metricLabel} theo thời gian`}>
                <ResponsiveContainer width="100%" height={300}>
                <LineChart data={chartModel.rows} margin={{ top: 8, right: 20, bottom: 8, left: 36 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="period" tick={{ fontSize: 11 }} minTickGap={24} />
                  <YAxis tickFormatter={value => formatCompactAxis(Number(value), resolvedCurrency)} tick={{ fontSize: 11 }} width={88} />
                    <Tooltip formatter={value => [formatNumber(Number(value)), `${metricLabel}${currency ? ` (${currency})` : ''}`]} />
                    <Legend />
                    {chartModel.lines.map((line, index) => (
                      <Line key={line.key} type="monotone" dataKey={line.key} name={line.name} stroke={PLATFORM_COLORS[index % PLATFORM_COLORS.length]} strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }} connectNulls />
                    ))}
                    {chartModel.hasForecast && (
                      <Line key="forecast_p90" type="monotone" dataKey="forecast_p90" name="Biên tích cực (P90)" stroke="#14856f" strokeWidth={1.8} strokeDasharray="3 3" dot={{ r: 3 }} connectNulls />
                    )}
                    {chartModel.hasForecast && (
                      <Line key="forecast_p50" type="monotone" dataKey="forecast_p50" name="Dự báo P50 (Damped)" stroke="#6935D3" strokeWidth={2.5} strokeDasharray="6 4" dot={{ r: 4 }} connectNulls />
                    )}
                    {chartModel.hasForecast && (
                      <Line key="forecast_p10" type="monotone" dataKey="forecast_p10" name="Biên phòng thủ (P10)" stroke="#d97706" strokeWidth={1.8} strokeDasharray="3 3" dot={{ r: 3 }} connectNulls />
                    )}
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
                    <BarChart data={data.categories.filter(item => !currency || item.currency === currency).slice(0, 10)} layout="vertical" margin={{ left: 16, right: 16 }}>
                      <CartesianGrid horizontal={false} strokeDasharray="3 3" />
                      <XAxis type="number" tickFormatter={value => formatCompactAxis(Number(value), resolvedCurrency)} tick={{ fontSize: 10 }} />
                      <YAxis type="category" dataKey="category" width={140} tick={{ fontSize: 10 }} />
                      <Tooltip formatter={value => [formatNumber(Number(value)), `${metricLabel}${currency ? ` (${currency})` : ''}`]} />
                      <Bar dataKey="metric_value" name={metricLabel} fill="#5273c7" radius={[0, 5, 5, 0]} maxBarSize={22} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </Card>

          {/* 2-Column Strategic Market Dashboards: Platform Share & Price Tier Distribution */}
          {(platformShareData.length > 0 || priceBuckets.length > 0 || data) && (
            <div className="grid gap-4 lg:grid-cols-2">
              <Card className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-2 text-h3"><PieChartIcon className="size-4 text-primary" aria-hidden="true" /> Cơ cấu thị phần theo sàn</h3>
                    <p className="mt-1 text-caption text-muted">Tỷ trọng {metricLabel} giữa các sàn trong bộ lọc hiện tại.</p>
                  </div>
                </div>
                {platformShareData.length === 0 ? (
                  <EmptyState title="Chưa đủ dữ liệu phân bổ sàn" description="Chọn chỉ số GMV hoặc Đơn hàng và một mã tiền tệ cụ thể để xem cơ cấu thị phần." />
                ) : (
                  <div className="grid items-center gap-4 sm:grid-cols-[12rem_minmax(0,1fr)]">
                    <div className="market-chart" role="img" aria-label="Biểu đồ tròn cơ cấu thị phần theo sàn">
                      <ResponsiveContainer width="100%" height={190}>
                        <PieChart>
                          <Pie
                            data={platformShareData}
                            dataKey="metric_value"
                            nameKey="platform"
                            innerRadius={48}
                            outerRadius={76}
                            paddingAngle={3}
                          >
                            {platformShareData.map((entry, idx) => (
                              <Cell key={`${entry.platform}-${idx}`} fill={PLATFORM_COLORS[idx % PLATFORM_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip formatter={value => [formatCompactMetric(Number(value), resolvedCurrency || (metric === 'orders' ? 'đơn' : '')), metricLabel]} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <ul className="space-y-3">
                      {platformShareData.map((item, idx) => (
                        <li key={item.platform} className="space-y-1.5 rounded-xl border border-border/70 bg-surface-2/40 p-2.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="flex items-center gap-2 font-semibold text-fg">
                              <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: PLATFORM_COLORS[idx % PLATFORM_COLORS.length] }} />
                              {item.platform}
                            </span>
                            <span className="tabular-nums text-muted">
                              <strong className="text-fg">{item.share_pct != null ? `${item.share_pct}%` : '—'}</strong> · {formatCompactMetric(item.metric_value, item.currency || (metric === 'orders' ? 'đơn' : ''))}
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.min(100, item.share_pct ?? 0)}%`,
                                backgroundColor: PLATFORM_COLORS[idx % PLATFORM_COLORS.length],
                              }}
                            />
                          </div>
                          {item.take_rate_pct != null && (
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[11px] text-muted">
                              <span>Phí sàn + Thuế: <strong className="text-fg">{(item.take_rate_pct + (item.tax_rate_pct ?? 1.5)).toFixed(1)}%</strong></span>
                              <span>Đối soát ví: <strong className="text-fg">T+{item.settlement_delay_days ?? 7} ngày</strong></span>
                              <span>Hoàn COD TB: <strong className="text-fg">{item.return_rate_benchmark_pct ?? 5.5}%</strong></span>
                              {item.aov != null && (
                                <span>AOV: <strong className="text-fg">{formatCompactMetric(item.aov, item.currency || 'VND')}</strong></span>
                              )}
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </Card>

              <Card className="space-y-4">
                <div>
                  <h3 className="text-h3">Phân khúc giá & nhu cầu đơn hàng</h3>
                  <p className="mt-1 text-caption text-muted">Phân bổ số sản phẩm và tổng đơn theo 4 khoảng giá quan sát để chọn dải giá dễ thắng.</p>
                </div>
                {priceBuckets.length === 0 ? (
                  <EmptyState title="Chưa có dữ liệu giá bán (price)" description="Bổ sung dòng metric = price vào CSV hoặc nạp dữ liệu mẫu để xem phân khúc giá." />
                ) : (
                  <div className="market-chart" role="img" aria-label="Biểu đồ phân khúc giá và số đơn">
                    <ResponsiveContainer width="100%" height={230}>
                      <BarChart data={priceBuckets} margin={{ top: 8, right: 16, bottom: 4, left: 12 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                        <YAxis yAxisId="left" allowDecimals={false} tick={{ fontSize: 11 }} width={40} />
                        <YAxis yAxisId="right" orientation="right" tickFormatter={v => formatCompactAxis(Number(v))} tick={{ fontSize: 11 }} width={64} />
                        <Tooltip formatter={(value, name) => [formatNumber(Number(value)), String(name)]} />
                        <Legend />
                        <Bar yAxisId="left" dataKey="product_count" name="Số sản phẩm" fill="#8b6fc1" radius={[4, 4, 0, 0]} maxBarSize={28} />
                        <Bar yAxisId="right" dataKey="total_orders" name="Tổng đơn hàng" fill="#14856f" radius={[4, 4, 0, 0]} maxBarSize={28} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Card>
            </div>
          )}

          {/* Category Opportunity Matrix & BCG Scatter Quadrant */}
          {(categoryScorecards.length > 0 || bcgScatterData.length > 0 || data) && (
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1.38fr)_minmax(19rem,0.82fr)]">
              {categoryScorecards.length > 0 && (
                <Card className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-h3">Ma trận Cơ hội Ngành hàng (Opportunity Finder)</h3>
                      <p className="mt-1 text-caption text-muted">
                        Điểm = min(35, tỷ trọng GMV/đơn ×110) + clamp(20 + tăng trưởng% ×0,65; 0–40) + clamp((100−CR4) ×0,35; 5–25). Thiếu thành phần thì hiện “—” và không chấm tổng điểm.
                      </p>
                    </div>
                    {category && (
                      <button
                        type="button"
                        onClick={() => { setCategory(''); setPage(0); }}
                        className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary/15"
                      >
                        Bỏ lọc: {category} ✕
                      </button>
                    )}
                  </div>
                  <div className="overflow-x-auto rounded-control border border-border">
                    <table className="market-data-table w-full text-left text-xs">
                      <thead className="bg-surface-2">
                        <tr className="border-b border-border text-muted">
                          <th scope="col" className="px-2.5 py-2 font-semibold">Ngành hàng / Sàn chính</th>
                          <th scope="col" className="px-2.5 py-2 text-right font-semibold">GMV & AOV</th>
                          <th scope="col" className="px-2.5 py-2 text-right font-semibold">Đơn / SP</th>
                          <th scope="col" className="px-2.5 py-2 text-right font-semibold">CR4 & Đà tăng</th>
                          <th scope="col" className="px-2.5 py-2 text-right font-semibold">Cơ hội</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {categoryScorecards.map((cat) => {
                          const isSelected = category === cat.category;
                          const scoreCls =
                            cat.opportunity_score != null && cat.opportunity_score >= 75
                              ? 'border-success/30 bg-success/10 text-success'
                              : cat.opportunity_score != null && cat.opportunity_score >= 55
                              ? 'border-primary/30 bg-primary/10 text-primary'
                              : 'border-border bg-surface-2 text-muted';
                          return (
                            <tr
                              key={cat.category}
                              onClick={() => { setCategory(isSelected ? '' : cat.category); setPage(0); }}
                              className={`cursor-pointer transition-colors hover:bg-primary/[0.04] ${isSelected ? 'bg-primary/[0.07]' : ''}`}
                            >
                              <td className="px-2.5 py-2.5">
                                <p className="font-semibold text-fg">{cat.category}</p>
                                <p className="mt-0.5 text-[11px] text-muted">
                                  Sàn dẫn: <strong className="text-fg">{cat.dominant_platform}</strong> · {cat.strategy_label}
                                </p>
                              </td>
                              <td className="whitespace-nowrap px-2.5 py-2.5 text-right tabular-nums">
                                <p className="font-semibold text-fg">{formatCompactMetric(cat.gmv_total, cat.currency)}</p>
                                <p className="mt-0.5 text-[11px] text-muted">AOV {cat.aov ? formatCompactMetric(cat.aov, cat.currency) : '—'}</p>
                              </td>
                              <td className="whitespace-nowrap px-2.5 py-2.5 text-right tabular-nums">
                                <p className="font-medium text-fg">{cat.orders_total.toLocaleString('vi-VN')} đơn</p>
                                <p className="mt-0.5 text-[11px] text-muted">{cat.product_count} SP · {cat.seller_count} shop</p>
                              </td>
                              <td className="whitespace-nowrap px-2.5 py-2.5 text-right tabular-nums">
                                <p className="text-fg">CR4: <strong>{cat.cr4_pct != null ? `${cat.cr4_pct}%` : '—'}</strong></p>
                                <p className={`mt-0.5 text-[11px] font-semibold ${(cat.growth_pct ?? 0) >= 0 ? 'text-success' : 'text-danger'}`}>
                                  {cat.growth_pct != null ? `${cat.growth_pct >= 0 ? '+' : ''}${cat.growth_pct}%/kỳ` : '—'}
                                </p>
                              </td>
                              <td className="whitespace-nowrap px-2.5 py-2.5 text-right">
                                <span className={`inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-xs font-bold ${scoreCls}`}>
                                  {cat.opportunity_score != null ? `${cat.opportunity_score}/100` : '—'}
                                </span>
                                <span className="mt-1 block text-[10px] text-muted">{cat.confidence || 'Không đủ dữ liệu'}</span>
                                {cat.score_components && (
                                  <span className="mt-1 block max-w-48 text-[9px] leading-relaxed text-muted">
                                    Nhu cầu {cat.score_components.demand}/35 · Tăng trưởng {cat.score_components.growth == null ? '—' : `${cat.score_components.growth}/40`} · Cạnh tranh {cat.score_components.competition == null ? '—' : `${cat.score_components.competition}/25`}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}

              {bcgScatterData.length > 0 && (
                <Card className="space-y-4">
                  <div>
                    <h3 className="text-h3">Ma trận BCG Sản phẩm (Thị phần vs Tăng trưởng)</h3>
                    <p className="mt-1 text-caption text-muted">
                      Phân định Ngôi sao tăng trưởng (góc phải trên) và Ngách mới nổi (góc trái trên) theo dữ liệu kỳ thực tế.
                    </p>
                  </div>
                  <div className="market-chart" role="img" aria-label="Biểu đồ phân tán Ma trận BCG">
                    <ResponsiveContainer width="100%" height={240}>
                      <ScatterChart margin={{ top: 12, right: 16, bottom: 8, left: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis
                          type="number"
                          dataKey="share_pct"
                          name="Thị phần"
                          unit="%"
                          tick={{ fontSize: 11 }}
                        />
                        <YAxis
                          type="number"
                          dataKey="growth_pct"
                          name="Tăng trưởng"
                          unit="%"
                          tick={{ fontSize: 11 }}
                        />
                        <ZAxis type="number" dataKey="gmv_total" range={[60, 260]} name="GMV" />
                        <ReferenceLine x={100 / Math.max(1, topProducts.length)} stroke="var(--border)" strokeDasharray="4 4" />
                        <ReferenceLine y={kpis?.growth_pct ?? 12} stroke="var(--border)" strokeDasharray="4 4" />
                        <Tooltip
                          cursor={{ strokeDasharray: '3 3' }}
                          formatter={(_val: any, _name: any, item: any) => [
                            `${item?.payload?.name ?? ''} · Thị phần ${item?.payload?.share_pct ?? 0}% · Tăng trưởng ${item?.payload?.growth_pct ?? 0}%`,
                            item?.payload?.bcg_label ?? 'BCG',
                          ]}
                        />
                        <Scatter name="SKU" data={bcgScatterData}>
                          {bcgScatterData.map((entry, idx) => {
                            const fill =
                              entry.bcg_quadrant === 'STAR'
                                ? '#6935d3'
                                : entry.bcg_quadrant === 'CASH_COW'
                                ? '#14856f'
                                : entry.bcg_quadrant === 'RISING_NICHE'
                                ? '#d97706'
                                : '#64748b';
                            return <Cell key={`bcg-${idx}`} fill={fill} />;
                          })}
                        </Scatter>
                      </ScatterChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="rounded-lg border border-primary/25 bg-primary/5 px-2.5 py-1.5">
                      <strong className="text-primary">★ Ngôi sao: {bcgCounts.STAR ?? 0} SKU</strong>
                    </div>
                    <div className="rounded-lg border border-success/25 bg-success/5 px-2.5 py-1.5">
                      <strong className="text-success">● Bò sữa: {bcgCounts.CASH_COW ?? 0} SKU</strong>
                    </div>
                    <div className="rounded-lg border border-warning/25 bg-warning/5 px-2.5 py-1.5">
                      <strong className="text-warning">▲ Ngách mới nổi: {bcgCounts.RISING_NICHE ?? 0} SKU</strong>
                    </div>
                    <div className="rounded-lg border border-border bg-surface-2 px-2.5 py-1.5">
                      <strong className="text-muted">■ Cần tối ưu COGS: {bcgCounts.SATURATED ?? 0} SKU</strong>
                    </div>
                  </div>
                </Card>
              )}
              {bcgScatterData.length === 0 && (
                <Card className="space-y-3">
                  <h3 className="text-h3">Ma trận BCG Sản phẩm</h3>
                  <EmptyState
                    title="Chưa đủ dữ liệu để dựng ma trận BCG"
                    description="Cần ít nhất hai kỳ liên tiếp có GMV hợp lệ và mã sản phẩm; dữ liệu GMV không có đơn đã bị loại khỏi phép tính."
                  />
                </Card>
              )}
            </div>
          )}

          {/* Top Products & Top Sellers Leaderboard */}
          {(topProducts.length > 0 || topSellers.length > 0 || categoryScorecards.length > 0) && (
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-h3">Bảng xếp hạng Thị trường (Leaderboard)</h3>
                  <p className="mt-1 text-caption text-muted">Xếp hạng theo GMV và sản lượng thực tế từ dữ liệu đã nạp. Nhấn “Chấm điểm ngách” để chuyển thẳng sang Bước 1.2.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {leaderboardTab === 'products' && filteredProducts.length > 0 && (
                    <button
                      type="button"
                      onClick={handleExportProductsCsv}
                      className="focus-ring inline-flex min-h-9 items-center gap-1.5 rounded-control border border-border bg-surface px-3 text-xs font-semibold text-fg transition hover:border-primary/40 hover:text-primary"
                    >
                      <Download className="size-3.5" aria-hidden="true" /> Xuất CSV Cơ hội
                    </button>
                  )}
                  <div className="inline-flex rounded-control border border-border bg-surface-2 p-1" role="tablist" aria-label="Chọn bảng xếp hạng">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={leaderboardTab === 'categories'}
                      onClick={() => { setLeaderboardTab('categories'); setLeaderboardPage(0); }}
                      className={`rounded-control px-3 py-1.5 text-xs font-semibold transition ${
                        leaderboardTab === 'categories' ? 'bg-surface text-primary shadow-sm' : 'text-muted hover:text-fg'
                      }`}
                    >
                      Ngành hàng ({categoryScorecards.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={leaderboardTab === 'products'}
                      onClick={() => { setLeaderboardTab('products'); setLeaderboardPage(0); }}
                      className={`inline-flex items-center gap-1.5 rounded-control px-3 py-1.5 text-xs font-semibold transition ${
                        leaderboardTab === 'products' ? 'bg-surface text-primary shadow-sm' : 'text-muted hover:text-fg'
                      }`}
                    >
                      <ShoppingBag className="size-3.5" aria-hidden="true" /> Top Sản phẩm ({topProducts.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={leaderboardTab === 'sellers'}
                      onClick={() => {
                        setLeaderboardTab('sellers');
                        setLeaderboardPage(0);
                        if (leaderboardSort === 'growth') setLeaderboardSort('gmv');
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-control px-3 py-1.5 text-xs font-semibold transition ${
                        leaderboardTab === 'sellers' ? 'bg-surface text-primary shadow-sm' : 'text-muted hover:text-fg'
                      }`}
                    >
                      <Store className="size-3.5" aria-hidden="true" /> Top Gian hàng ({topSellers.length})
                    </button>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs text-muted">
                  Sắp xếp theo
                  <select
                    value={leaderboardSort}
                    onChange={event => { setLeaderboardSort(event.target.value as 'gmv' | 'orders' | 'growth'); setLeaderboardPage(0); }}
                    className="workspace-input min-h-9"
                  >
                    <option value="gmv">GMV / Điểm cơ hội</option>
                    <option value="orders">Số đơn</option>
                    <option value="growth" disabled={leaderboardTab === 'sellers'}>Tăng trưởng</option>
                  </select>
                </label>
                <span className="text-xs text-muted">
                  {activeRankRows.length === 0 ? 'Không có kết quả' : `${leaderboardPage * 10 + 1}–${Math.min((leaderboardPage + 1) * 10, activeRankRows.length)} / ${activeRankRows.length}`}
                </span>
              </div>

              {leaderboardTab === 'products' && topProducts.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs" role="group" aria-label="Lọc theo phân loại BCG">
                  {[
                    { key: 'ALL' as const, label: `Tất cả (${topProducts.length})` },
                    { key: 'STAR' as const, label: `Ngôi sao (${bcgCounts.STAR ?? 0})` },
                    { key: 'CASH_COW' as const, label: `Bò sữa (${bcgCounts.CASH_COW ?? 0})` },
                    { key: 'RISING_NICHE' as const, label: `Ngách mới nổi (${bcgCounts.RISING_NICHE ?? 0})` },
                    { key: 'SATURATED' as const, label: `Cần tối ưu COGS (${bcgCounts.SATURATED ?? 0})` },
                  ].map((pill) => (
                    <button
                      key={pill.key}
                      type="button"
                      onClick={() => { setBcgFilter(pill.key); setLeaderboardPage(0); }}
                      aria-pressed={bcgFilter === pill.key}
                      className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                        bcgFilter === pill.key
                          ? 'border-primary bg-primary text-white shadow-2xs'
                          : 'border-border bg-surface-2 text-muted hover:text-fg'
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>
              )}

              {leaderboardTab === 'categories' ? (
                visibleCategories.length === 0 ? (
                  <EmptyState title="Chưa có dữ liệu ngành hàng" description="Nạp quan sát có ngành hàng và đủ số shop, kỳ để tính độ tăng trưởng, CR4 và điểm cơ hội." />
                ) : (
                  <div className="overflow-x-auto rounded-control border border-border">
                    <table className="market-data-table w-full min-w-[52rem] text-left text-sm">
                      <thead className="bg-surface-2">
                        <tr className="border-b border-border text-caption text-muted">
                          <th scope="col" className="px-3 py-2.5"># / Ngành hàng</th>
                          <th scope="col" className="px-3 py-2.5 text-right">GMV</th>
                          <th scope="col" className="px-3 py-2.5 text-right">Đơn</th>
                          <th scope="col" className="px-3 py-2.5 text-right">Xu hướng</th>
                          <th scope="col" className="px-3 py-2.5 text-right">Tăng trưởng</th>
                          <th scope="col" className="px-3 py-2.5 text-right">CR4</th>
                          <th scope="col" className="px-3 py-2.5 text-right">Cơ hội / Tin cậy</th>
                          <th scope="col" className="px-3 py-2.5"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {visibleCategories.map((item, index) => (
                          <tr key={item.category}>
                            <td className="px-3 py-3">
                              <span className="mr-2 font-mono text-xs text-muted">#{leaderboardPage * 10 + index + 1}</span>
                              <button type="button" className="font-semibold text-primary hover:underline" onClick={() => setSelectedMarketDetail({ kind: 'category', item })}>{item.category}</button>
                              <span className="mt-1 block text-xs text-muted">{item.seller_count} shop · {item.product_count} sản phẩm · {item.dominant_platform || '—'}</span>
                            </td>
                            <td className="px-3 py-3 text-right tabular-nums">{item.gmv_total > 0 ? formatCompactMetric(item.gmv_total, item.currency) : '—'}</td>
                            <td className="px-3 py-3 text-right tabular-nums">{item.orders_total > 0 ? formatNumber(item.orders_total) : '—'}</td>
                            <td className="px-3 py-3 text-right"><MarketSparkline points={item.sparkline} /></td>
                            <td className={`px-3 py-3 text-right tabular-nums ${item.growth_pct == null ? 'text-muted' : item.growth_pct >= 0 ? 'text-success' : 'text-danger'}`}>
                              {item.growth_pct == null ? '—' : `${item.growth_pct > 0 ? '+' : ''}${item.growth_pct}%`}
                            </td>
                            <td className="px-3 py-3 text-right tabular-nums">{item.cr4_pct == null ? '—' : `${item.cr4_pct}%`}</td>
                            <td className="px-3 py-3 text-right">
                              <strong>{item.opportunity_score == null ? '—' : `${item.opportunity_score}/100`}</strong>
                              <span className="mt-1 block text-[10px] text-muted">{item.confidence || 'Không đủ dữ liệu'}</span>
                              {item.score_components && (
                                <span className="mt-1 block max-w-52 text-[9px] leading-relaxed text-muted">
                                  Nhu cầu {item.score_components.demand}/35 · Tăng trưởng {item.score_components.growth == null ? '—' : `${item.score_components.growth}/40`} · Cạnh tranh {item.score_components.competition == null ? '—' : `${item.score_components.competition}/25`}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-3 text-right">
                              <button type="button" className="text-xs font-semibold text-primary hover:underline" onClick={() => setSelectedMarketDetail({ kind: 'category', item })}>Chi tiết</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              ) : leaderboardTab === 'products' ? (
                filteredProducts.length === 0 ? (
                  <EmptyState title="Chưa có sản phẩm phù hợp bộ lọc BCG" description="Chọn lại 'Tất cả' hoặc nạp thêm dữ liệu sản phẩm." />
                ) : (
                  <div className="overflow-x-auto rounded-control border border-border">
                    <table className="market-data-table w-full min-w-[68rem] text-left text-sm">
                      <thead className="bg-surface-2">
                        <tr className="border-b border-border text-caption text-muted">
                          <th scope="col" className="px-3 py-2.5 font-semibold">#</th>
                          <th scope="col" className="px-3 py-2.5 font-semibold">Sản phẩm / Phân loại Quant</th>
                          <th scope="col" className="px-3 py-2.5 font-semibold">Sàn / Kênh & KOC</th>
                          <th scope="col" className="px-3 py-2.5 text-right font-semibold">Giá bán TB</th>
                          <th scope="col" className="px-3 py-2.5 text-right font-semibold">Giá vốn trần gợi ý</th>
                          <th scope="col" className="px-3 py-2.5 text-right font-semibold">Số đơn</th>
                          <th scope="col" className="px-3 py-2.5 text-right font-semibold">GMV & Tăng trưởng</th>
                          <th scope="col" className="px-3 py-2.5 text-right font-semibold">Thị phần</th>
                          <th scope="col" className="px-3 py-2.5 text-right font-semibold">Thẩm định</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {visibleProducts.map((item, idx) => {
                          const bcgBadgeCls =
                            item.bcg_quadrant === 'STAR'
                              ? 'border-primary/30 bg-primary/10 text-primary'
                              : item.bcg_quadrant === 'CASH_COW'
                              ? 'border-success/30 bg-success/10 text-success'
                              : item.bcg_quadrant === 'RISING_NICHE'
                              ? 'border-warning/30 bg-warning/10 text-warning'
                              : 'border-border bg-surface-2 text-muted';
                          const platMatch = data.platforms.find((pl) => pl.platform === item.platform);
                          const settlementDays = platMatch?.settlement_delay_days ?? (item.platform.toLowerCase().includes('tiktok') ? 8 : 7);
                          const driverBadgeMap: Record<string, { label: string; cls: string }> = {
                            DEMAND_PULL: { label: 'Lực cầu kéo', cls: 'text-success bg-success/10 border-success/25' },
                            PREMIUMIZATION: { label: 'Tăng giá & lượng', cls: 'text-primary bg-primary/10 border-primary/25' },
                            PRICE_WAR: { label: 'Hạ giá kích cầu', cls: 'text-warning bg-warning/10 border-warning/25' },
                            CONTRACTION: { label: 'Co hẹp cầu', cls: 'text-danger bg-danger/10 border-danger/25' },
                            STABLE: { label: 'Ổn định', cls: 'text-muted bg-surface-2 border-border' },
                          };
                          const driverInfo = item.growth_driver ? driverBadgeMap[item.growth_driver] : null;
                          return (
                          <tr key={`${item.product_id}-${idx}`} className="transition-colors hover:bg-surface-2/70">
                            <td className="px-3 py-3 font-mono text-xs font-bold text-muted">#{leaderboardPage * 10 + idx + 1}</td>
                            <td className="max-w-72 px-3 py-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button type="button" className="font-semibold text-primary hover:underline" onClick={() => setSelectedMarketDetail({ kind: 'product', item })}>{item.product_name}</button>
                                {item.bcg_label && (
                                  <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${bcgBadgeCls}`}>
                                    {item.bcg_label}
                                  </span>
                                )}
                                {item.anomaly_flag && (
                                  <span
                                    className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${
                                      item.anomaly_flag === 'SPIKE_UP'
                                        ? 'border-success/30 bg-success/10 text-success'
                                        : 'border-danger/30 bg-danger/10 text-danger'
                                    }`}
                                    title={`Z-score ${item.anomaly_zscore ?? ''}`}
                                  >
                                    {item.anomaly_flag === 'SPIKE_UP' ? '⚡ Đột biến tăng' : '⚠ Sụt giảm bất thường'}
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-muted">
                                <span>{item.product_id}{item.seller_name ? ` · ${item.seller_name}` : ''}</span>
                                {item.risk_adjusted_score != null && (
                                  <span className="rounded bg-primary/10 px-1.5 py-0.5 font-sans text-[10px] font-bold text-primary" title="Điểm hiệu quả vốn điều chỉnh rủi ro (tăng trưởng, biên ròng, tốc độ T+ và độ ổn định)">
                                    Vốn: {item.risk_adjusted_score}/100
                                  </span>
                                )}
                                {item.enterprise_fit && (
                                  <span
                                    className={`rounded border px-1.5 py-0.5 font-sans text-[10px] font-bold ${
                                      item.enterprise_fit.status === 'OVER_BUDGET'
                                        ? 'border-danger/30 bg-danger/10 text-danger'
                                        : item.enterprise_fit.status === 'STRETCH'
                                        ? 'border-warning/30 bg-warning/10 text-warning'
                                        : 'border-success/30 bg-success/10 text-success'
                                    }`}
                                    title={
                                      item.enterprise_fit.reason ||
                                      `Enterprise Fit${item.enterprise_fit.max_safe_lot_qty ? ` · Lô an toàn ≤ ${item.enterprise_fit.max_safe_lot_qty} đv` : ''}${item.enterprise_fit.estimated_dio_days ? ` · DIO ~${item.enterprise_fit.estimated_dio_days} ngày` : ''}`
                                    }
                                  >
                                    {item.enterprise_fit.fit_label ||
                                      (item.enterprise_fit.status === 'OVER_BUDGET'
                                        ? 'Vượt vốn khả dụng'
                                        : item.enterprise_fit.status === 'STRETCH'
                                        ? 'Cân nhắc vốn'
                                        : 'Enterprise Fit')}
                                    {item.enterprise_fit.score != null ? ` (${item.enterprise_fit.score})` : ''}
                                  </span>
                                )}
                                {driverInfo && (
                                  <span className={`rounded border px-1.5 py-0.5 font-sans text-[10px] font-semibold ${driverInfo.cls}`}>
                                    {driverInfo.label}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-3">
                              <p className="font-medium text-fg">{item.platform}</p>
                              <p className="mt-0.5 text-caption text-muted">
                                {item.category}
                                {item.platform_fee_pct != null ? ` · Phí ~${item.platform_fee_pct}%` : ''}
                              </p>
                              {(item.traffic_channel || (item.creator_count ?? 0) > 0) && (
                                <p className="mt-0.5 text-[11px] text-muted">
                                  {item.traffic_channel ? `Kênh: ${item.traffic_channel}` : ''}
                                  {(item.creator_count ?? 0) > 0 ? ` · ${item.creator_count} KOC` : ''}
                                  {(item.commission_pct ?? 0) > 0 ? ` (HH ${item.commission_pct}%)` : ''}
                                </p>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-fg">
                              {item.avg_price != null ? formatCompactMetric(item.avg_price, item.currency) : '—'}
                              {item.est_net_revenue_per_unit != null && (
                                <span className="mt-0.5 block text-[11px] text-muted" title="Doanh thu thuần sau trừ phí sàn và thuế khoán">
                                  Thuần: {formatCompactMetric(item.est_net_revenue_per_unit, item.currency)}
                                </span>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                              {item.recommended_max_cogs != null ? (
                                <div title="Giá vốn nhập kho tối đa để đạt biên lãi ròng >= 22% sau phí sàn, thuế, hoàn COD và Ads">
                                  <strong className="font-mono text-xs font-bold text-success">
                                    ≤ {formatCompactMetric(item.recommended_max_cogs, item.currency)}
                                  </strong>
                                  <span className="mt-0.5 block text-[10px] text-muted">Biên mục tiêu ≥22%</span>
                                </div>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-fg">
                              {item.orders_total > 0 ? item.orders_total.toLocaleString('vi-VN') : '—'}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums text-fg">
                              <div>{item.gmv_total > 0 ? formatCompactMetric(item.gmv_total, item.currency) : '—'}</div>
                              <MarketSparkline points={item.sparkline} />
                              {item.growth_pct != null && (
                                <span className={`mt-0.5 inline-flex items-center gap-0.5 text-[11px] font-semibold ${item.growth_pct >= 0 ? 'text-success' : 'text-danger'}`}>
                                  {item.growth_pct >= 0 ? '+' : ''}{item.growth_pct}%/kỳ
                                </span>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-muted">
                              {item.share_pct != null ? `${item.share_pct}%` : '—'}
                            </td>
                            <td className="px-3 py-3 text-right">
                              <div className="flex flex-col items-end gap-1.5">
                                {onSelectProductForNiche && (
                                  <button
                                    type="button"
                                    onClick={() => onSelectProductForNiche({
                                      sku: item.product_id || `SKU-${idx + 1}`,
                                      name: item.product_name,
                                      category: item.category,
                                      region: item.region || 'Việt Nam',
                                      unit_price_vnd: item.avg_price ?? undefined,
                                      competitor_count: concentration?.seller_count || undefined,
                                      source: `Market Workbench (${item.platform} · ${item.product_id} · Giá bán TB ${item.avg_price?.toLocaleString('vi-VN') ?? '—'}đ · Giá vốn trần ≤${item.recommended_max_cogs?.toLocaleString('vi-VN') ?? '—'}đ)`,
                                    })}
                                    className="focus-ring inline-flex min-h-8 items-center gap-1 rounded-control border border-primary/30 bg-primary/10 px-2.5 text-xs font-semibold text-primary transition hover:bg-primary/15"
                                  >
                                    Chấm điểm ngách <ArrowRight className="size-3.5" aria-hidden="true" />
                                  </button>
                                )}
                                {onEvaluateInMorphos && (
                                  <button
                                    type="button"
                                    onClick={() => onEvaluateInMorphos({
                                      sku: item.product_id || `SKU-${idx + 1}`,
                                      productName: item.product_name,
                                      platform: item.platform,
                                      category: item.category,
                                      suggestedPriceVnd: Math.round(item.avg_price || 150000),
                                      recommendedMaxCogsVnd: Math.round(item.recommended_max_cogs || (item.avg_price ? item.avg_price * 0.48 : 70000)),
                                      monthlyOrders: Math.max(100, Math.round(item.orders_total / Math.max(1, kpis?.period_count || 2))),
                                      settlementDelayDays: settlementDays,
                                    })}
                                    className="focus-ring inline-flex min-h-8 items-center gap-1 rounded-control border border-success/35 bg-success/10 px-2.5 text-xs font-semibold text-success transition hover:bg-success/15"
                                    title="Đưa ngay SKU & giá vốn trần mục tiêu sang Trung tâm Thẩm định Dòng tiền (MORPHOS)"
                                  >
                                    <Wallet className="size-3.5" aria-hidden="true" /> Đưa sang MORPHOS
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                        })}
                      </tbody>
                    </table>
                  </div>
                )
              ) : topSellers.length === 0 ? (
                <EmptyState title="Chưa có dữ liệu gian hàng" description="Dữ liệu nhập cần có cột seller_id hoặc seller_name để xếp hạng shop dẫn đầu." />
              ) : (
                <div className="overflow-x-auto rounded-control border border-border">
                  <table className="market-data-table w-full min-w-[54rem] text-left text-sm">
                    <thead className="bg-surface-2">
                      <tr className="border-b border-border text-caption text-muted">
                        <th scope="col" className="px-3 py-2.5 font-semibold">#</th>
                        <th scope="col" className="px-3 py-2.5 font-semibold">Gian hàng</th>
                        <th scope="col" className="px-3 py-2.5 font-semibold">Sàn / Khu vực</th>
                        <th scope="col" className="px-3 py-2.5 text-right font-semibold">Xu hướng</th>
                        <th scope="col" className="px-3 py-2.5 text-right font-semibold">Số SP</th>
                        <th scope="col" className="px-3 py-2.5 text-right font-semibold">Số đơn</th>
                        <th scope="col" className="px-3 py-2.5 text-right font-semibold">GMV</th>
                        <th scope="col" className="px-3 py-2.5 text-right font-semibold">Thị phần</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {visibleSellers.map((seller, idx) => (
                        <tr key={`${seller.seller_id}-${idx}`} className="transition-colors hover:bg-surface-2/70">
                          <td className="px-3 py-3 font-mono text-xs font-bold text-muted">#{leaderboardPage * 10 + idx + 1}</td>
                          <td className="px-3 py-3">
                            <button type="button" className="font-semibold text-primary hover:underline" onClick={() => setSelectedMarketDetail({ kind: 'seller', item: seller })}>{seller.seller_name}</button>
                            <p className="mt-0.5 font-mono text-[11px] text-muted">{seller.seller_id}</p>
                          </td>
                          <td className="px-3 py-3">
                            <p className="font-medium text-fg">{seller.platform}</p>
                            <p className="mt-0.5 text-caption text-muted">{seller.region || 'Chưa rõ'}</p>
                          </td>
                          <td className="px-3 py-3 text-right"><MarketSparkline points={seller.sparkline} /></td>
                          <td className="px-3 py-3 text-right tabular-nums text-fg">{seller.product_count}</td>
                          <td className="px-3 py-3 text-right tabular-nums text-fg">{seller.orders_total.toLocaleString('vi-VN')}</td>
                          <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums text-fg">
                            {seller.gmv_total > 0 ? formatCompactMetric(seller.gmv_total, seller.currency) : '—'}
                          </td>
                          <td className="px-3 py-3 text-right">
                            <div className="inline-flex items-center gap-2">
                              <span className="h-1.5 w-16 overflow-hidden rounded-full bg-surface-2">
                                <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.min(100, seller.share_pct)}%` }} />
                              </span>
                              <span className="tabular-nums font-semibold text-fg">{seller.share_pct}%</span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {activeRankRows.length > 10 && (
                <nav aria-label="Phân trang bảng xếp hạng" className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setLeaderboardPage(current => Math.max(0, current - 1))}
                    disabled={leaderboardPage === 0}
                    className="focus-ring min-h-9 rounded-control border border-border px-3 text-caption text-muted hover:bg-surface-2 disabled:opacity-40"
                  >
                    Trước
                  </button>
                  <span className="text-caption text-muted">Trang {leaderboardPage + 1} / {rankPageCount}</span>
                  <button
                    type="button"
                    onClick={() => setLeaderboardPage(current => Math.min(rankPageCount - 1, current + 1))}
                    disabled={leaderboardPage + 1 >= rankPageCount}
                    className="focus-ring min-h-9 rounded-control border border-border px-3 text-caption text-muted hover:bg-surface-2 disabled:opacity-40"
                  >
                    Tiếp
                  </button>
                </nav>
              )}
            </Card>
          )}

          {selectedMarketDetail && (
            <div className="fixed inset-0 z-50 flex justify-end bg-black/40" role="presentation" onClick={() => setSelectedMarketDetail(null)}>
              <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="market-detail-title"
                className="h-full w-full max-w-xl overflow-y-auto border-l border-border bg-surface p-5 shadow-2xl"
                onClick={event => event.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-primary">Chi tiết dữ liệu thị trường</p>
                    <h2 id="market-detail-title" className="mt-1 text-xl font-bold text-fg">
                      {selectedMarketDetail.kind === 'category'
                        ? selectedMarketDetail.item.category
                        : selectedMarketDetail.kind === 'product'
                          ? selectedMarketDetail.item.product_name
                          : selectedMarketDetail.item.seller_name}
                    </h2>
                  </div>
                  <button type="button" className="focus-ring min-h-10 rounded-control border border-border px-3 text-sm text-muted" onClick={() => setSelectedMarketDetail(null)}>Đóng</button>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div className="rounded-control border border-border bg-surface-2 p-3">
                    <span className="text-xs text-muted">GMV</span>
                    <strong className="mt-1 block text-sm text-fg">
                      {formatCompactMetric(selectedMarketDetail.item.gmv_total, selectedMarketDetail.item.currency)}
                    </strong>
                  </div>
                  <div className="rounded-control border border-border bg-surface-2 p-3">
                    <span className="text-xs text-muted">Đơn hàng</span>
                    <strong className="mt-1 block text-sm text-fg">{formatNumber(selectedMarketDetail.item.orders_total)}</strong>
                  </div>
                  <div className="rounded-control border border-border bg-surface-2 p-3">
                    <span className="text-xs text-muted">Tăng trưởng kỳ gần nhất</span>
                    <strong className="mt-1 block text-sm text-fg">
                      {selectedMarketDetail.kind !== 'seller' && selectedMarketDetail.item.growth_pct != null
                        ? `${selectedMarketDetail.item.growth_pct > 0 ? '+' : ''}${selectedMarketDetail.item.growth_pct}%`
                        : '—'}
                    </strong>
                  </div>
                  <div className="rounded-control border border-border bg-surface-2 p-3">
                    <span className="text-xs text-muted">Độ tin cậy</span>
                    <strong className="mt-1 block text-sm text-fg">
                      {selectedMarketDetail.kind === 'seller'
                        ? selectedMarketDetail.item.confidence || 'Không đủ dữ liệu'
                        : selectedMarketDetail.item.confidence || 'Không đủ dữ liệu'}
                    </strong>
                  </div>
                </div>
                <div className="mt-5 rounded-control border border-border p-3">
                  <h3 className="text-sm font-semibold text-fg">Xu hướng theo kỳ</h3>
                  {selectedMarketDetail.item.sparkline && selectedMarketDetail.item.sparkline.length > 1 ? (
                    <div className="mt-2 h-48" role="img" aria-label="Xu hướng GMV và đơn hàng của dòng đã chọn">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={selectedMarketDetail.item.sparkline}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="period" tick={{ fontSize: 10 }} />
                          <YAxis tickFormatter={value => formatCompactAxis(Number(value), selectedMarketDetail.item.currency)} width={70} />
                          <Tooltip formatter={value => formatNumber(Number(value))} />
                          <Line type="monotone" dataKey="gmv" name="GMV" stroke="#6935D3" strokeWidth={2} dot={false} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-muted">Chưa đủ kỳ để hiển thị xu hướng.</p>
                  )}
                  <p className="mt-2 text-xs text-muted">
                    Phạm vi đang chọn: {data.filters.from_date || data.summary.first_period || '—'} → {data.filters.to_date || data.summary.last_period || '—'}
                    {data.filters.platform ? ` · ${data.filters.platform}` : ' · tất cả sàn'}
                  </p>
                </div>
                <div className="mt-5 rounded-control border border-primary/25 bg-primary/[0.05] p-3">
                  <h3 className="text-sm font-semibold text-fg">Insight có căn cứ</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted">
                    {selectedMarketDetail.kind !== 'seller' && selectedMarketDetail.item.growth_pct != null
                      ? `Tăng trưởng quan sát ${selectedMarketDetail.item.growth_pct}% trong kỳ gần nhất; độ tin cậy ${selectedMarketDetail.item.confidence || 'Không đủ dữ liệu'}.`
                      : 'Chưa đủ dữ liệu so sánh kỳ để kết luận về tăng trưởng.'}
                    {' '}GMV {formatCompactMetric(selectedMarketDetail.item.gmv_total, selectedMarketDetail.item.currency)} và {formatNumber(selectedMarketDetail.item.orders_total)} đơn theo bộ lọc hiện tại.
                  </p>
                  {onAskQuantCopilot && (
                    <button
                      type="button"
                      onClick={() => {
                        onAskQuantCopilot(
                          `Chỉ diễn giải các số đã tính sẵn; không tự tính thêm hay suy đoán. Dòng ${selectedMarketDetail.kind}: ${selectedMarketDetail.kind === 'category' ? selectedMarketDetail.item.category : selectedMarketDetail.kind === 'product' ? selectedMarketDetail.item.product_name : selectedMarketDetail.item.seller_name}. GMV=${selectedMarketDetail.item.gmv_total} ${selectedMarketDetail.item.currency}; orders=${selectedMarketDetail.item.orders_total}; confidence=${selectedMarketDetail.item.confidence || 'Không đủ dữ liệu'}. Phạm vi kỳ ${data.filters.from_date || data.summary.first_period || '—'} đến ${data.filters.to_date || data.summary.last_period || '—'}. Nêu kết luận, bằng chứng, độ tin cậy và hành động thận trọng.`
                        );
                      }}
                      className="focus-ring mt-3 min-h-10 rounded-control bg-primary px-3 text-sm font-semibold text-white hover:brightness-95"
                    >
                      Hỏi AI về dòng này
                    </button>
                  )}
                </div>
              </section>
            </div>
          )}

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
              <EmptyState
                title={hasAnyTableFilter ? 'Không tìm thấy kết quả khớp với bộ lọc hoặc từ khóa' : 'Chưa có dữ liệu quan sát'}
                description={
                  hasAnyTableFilter
                    ? 'Thử xóa từ khóa tìm kiếm hoặc đặt lại bộ lọc để xem toàn bộ quan sát đã nạp.'
                    : 'Nhập CSV/XLSX có cấu trúc hoặc bấm Nạp Bộ Dữ Liệu Kalodata & Sàn VN để xem quan sát chi tiết tại đây.'
                }
                actionLabel={hasAnyTableFilter ? 'Xóa bộ lọc & từ khóa' : undefined}
                onAction={hasAnyTableFilter ? resetFilters : undefined}
              />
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
