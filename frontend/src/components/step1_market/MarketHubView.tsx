import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import type { KnowledgePackStatus, MarketAiBriefResponse, NichePrefillCandidate, RAGQueryResponse } from '../../types';
import { useToast } from '../../context/ToastContext';
import {
  Search,
  UploadCloud,
  BookOpen,
  ChevronDown,
  ArrowRight,
  ArrowUpRight,
  FileText,
  Wallet,
  Sparkles,
  TrendingUp,
  Store,
  Package,
} from 'lucide-react';
import { EmptyState } from '../common/EmptyState';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { DataLabelBadge } from '../common/DataLabelBadge';
import { AnalysisText } from '../common/AnalysisText';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';
import { Button as AstryxButton } from '@astryxdesign/core/Button';
import { formatVnd } from '../../utils/formatters';
import { MarketIntelligencePanel } from './MarketIntelligencePanel';
import { MarketObservationsDashboard } from './MarketObservationsDashboard';

export interface MorphosOpportunitySeed {
  sku: string;
  productName: string;
  platform: string;
  category: string;
  suggestedPriceVnd: number;
  recommendedMaxCogsVnd: number;
  monthlyOrders: number;
  settlementDelayDays: number;
}

export const MarketHubView: React.FC<{
  initialCashVnd?: number;
  onOpenFinance: () => void;
  onSelectProductForNiche?: (candidate: Omit<NichePrefillCandidate, 'nonce'>) => void;
  onEvaluateInMorphos?: (candidate: MorphosOpportunitySeed) => void;
  onAskQuantCopilot?: (prompt: string) => void;
}> = ({ initialCashVnd, onOpenFinance, onSelectProductForNiche, onEvaluateInMorphos, onAskQuantCopilot }) => {
  const { showToast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string>('');
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadLabel, setUploadLabel] = useState<'actual' | 'assumption' | 'synthetic'>('assumption');

  const [query, setQuery] = useState('');
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [ragResult, setRagResult] = useState<RAGQueryResponse | null>(null);
  const [searchError, setSearchError] = useState('');
  const [activeDiscovery, setActiveDiscovery] = useState('Tổng quan');
  const [kbStatus, setKbStatus] = useState<KnowledgePackStatus | null>(null);
  const [isSeedingKb, setIsSeedingKb] = useState<boolean>(false);
  const [aiBrief, setAiBrief] = useState<MarketAiBriefResponse | null>(null);
  const [isGeneratingBrief, setIsGeneratingBrief] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    api
      .getKnowledgePackStatus()
      .then((res) => {
        if (active) setKbStatus(res);
      })
      .catch(() => {
        // Bỏ qua lặng lẽ nếu chưa đăng nhập hoặc offline
      });
    return () => {
      active = false;
    };
  }, []);

  const discoveryTabs = [
    { label: 'Tổng quan', query: '' },
    { label: 'Ngành hàng', query: 'Phân tích quy mô, xu hướng và mức độ cạnh tranh của ngành hàng trong dữ liệu hiện có.' },
    { label: 'Thương hiệu & shop', query: 'Phân tích mô hình kinh doanh và lợi thế của thương hiệu hoặc shop trong dữ liệu hiện có.' },
    { label: 'Sản phẩm', query: 'Đánh giá cơ hội sản phẩm dựa trên nhu cầu, nguồn cung và rủi ro trong dữ liệu hiện có.' },
  ];

  const marketQuestions = [
    { label: 'Xu hướng ngách', query: 'Những xu hướng ngách nào nên theo dõi trong dữ liệu thị trường hiện có?' },
    { label: 'Phân tích gian hàng', query: 'Cách đánh giá mô hình vận hành và chiến lược tăng trưởng của một gian hàng TMĐT?' },
    { label: 'Chọn sản phẩm', query: 'Sản phẩm nào đáng xem xét dựa trên nhu cầu, nguồn cung và năng lực vốn?' },
  ];

  const discoveryPaths = [
    { label: 'Ngành hàng', detail: 'Chạm vào xu hướng, quy mô và mức độ cạnh tranh.', icon: TrendingUp, query: 'Phân tích ngành hàng, tốc độ tăng trưởng và rủi ro cạnh tranh.' },
    { label: 'Gian hàng', detail: 'So sánh mô hình bán hàng, giá và điểm mạnh.', icon: Store, query: 'So sánh chiến lược vận hành và tăng trưởng của các gian hàng.' },
    { label: 'Sản phẩm', detail: 'Tìm cơ hội dựa trên dữ kiện đã tải hoặc cung cấp.', icon: Package, query: 'Sàng lọc sản phẩm có tiềm năng theo nhu cầu và lợi nhuận.' },
  ];

  const samplePrompts = [
    { label: 'Quy mô TMĐT B2C', query: 'Quy mô thị trường thương mại điện tử B2C' },
    { label: 'Vốn lưu động', query: 'Ràng buộc vốn lưu động' },
    { label: 'Phí sàn Shopee & TikTok', query: 'Cơ cấu phí sàn TMĐT Việt Nam và công thức True Margin Break-even ROAS' },
    { label: 'Công thức CCC & MOQ', query: 'Chu kỳ chuyển đổi tiền mặt CCC và bẫy MOQ cao' },
    { label: 'Đàm phán xưởng 1688', query: 'Checklist điều khoản báo giá xưởng và kịch bản đàm phán 3 đòn bẩy' },
  ];

  const handleSeedKnowledgePack = async (refreshEmbeddings: boolean = false) => {
    setIsSeedingKb(true);
    try {
      const res = await api.seedKnowledgePack(refreshEmbeddings);
      setKbStatus(res);
      showToast(
        res.inserted_count > 0
          ? `Đã nạp ${res.inserted_count} tài liệu tri thức TMĐT chuẩn (${res.seeded_records}/${res.total_records}).`
          : `Bộ tri thức chuẩn đã sẵn sàng (${res.seeded_records}/${res.total_records} mục).`,
        'success'
      );
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : '';
      const isAuth = err?.status === 401 || /đăng nhập|unauthorized|401|cần xác thực/i.test(msg);
      showToast(
        isAuth ? 'Vui lòng đăng nhập để nạp bộ tri thức chuẩn.' : `Chưa nạp được bộ tri thức: ${msg || 'Lỗi hệ thống'}`,
        isAuth ? 'warning' : 'error'
      );
    } finally {
      setIsSeedingKb(false);
    }
  };

  const handleUpload = async () => {
    if (!file) return;
    setIsUploading(true);
    setUploadStatus('Đang thêm tài liệu vào thư viện…');
    try {
      const res = await api.uploadDocument(file, undefined, uploadLabel);
      setUploadStatus(
        `Đã thêm ${res.chunks_created} đoạn từ “${res.filename}”.`
      );
      showToast(`Đã thêm tài liệu vào thư viện.`, 'success');
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : '';
      const isAuth = err?.status === 401 || /đăng nhập|unauthorized|401|cần xác thực/i.test(msg);
      setUploadStatus(isAuth ? 'Vui lòng đăng nhập để tải tài liệu lên thư viện.' : `Thất bại: ${msg || 'Lỗi tải tệp lên'}`);
      showToast(isAuth ? 'Vui lòng đăng nhập để tải tài liệu lên thư viện.' : `Không thêm được tài liệu. Hãy kiểm tra tệp. ${msg}`, isAuth ? 'warning' : 'error');
    } finally {
      setIsUploading(false);
    }
  };

  const handleGenerateAiBrief = async (customQuery?: string) => {
    if (isGeneratingBrief) return;
    setIsGeneratingBrief(true);
    setSearchError('');
    try {
      const res = await api.getMarketAiBrief(customQuery ?? (query.trim() || 'Phân tích toàn cảnh thị trường và ngách cơ hội sàn TMĐT'));
      setAiBrief(res);
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : '';
      const isAuth = err?.status === 401 || /đăng nhập|unauthorized|401|cần xác thực/i.test(msg);
      showToast(
        isAuth ? 'Vui lòng đăng nhập để chạy AI Chẩn đoán Thị trường.' : `Không tạo được báo cáo AI: ${msg || 'Lỗi hệ thống'}`,
        isAuth ? 'warning' : 'error',
      );
    } finally {
      setIsGeneratingBrief(false);
    }
  };

  const handleSearch = async (customQuery?: string) => {
    const q = (customQuery ?? query).trim();
    if (!q || isSearching) return;
    setIsSearching(true);
    setSearchError('');
    setRagResult(null);
    try {
      const res = await api.queryRag(q);
      setRagResult(res);
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : '';
      const isAuth = err?.status === 401 || /đăng nhập|unauthorized|401|cần xác thực/i.test(msg);
      setSearchError(isAuth ? 'Vui lòng đăng nhập để tra cứu dữ liệu trong thư viện tài liệu.' : 'Chưa tra cứu được tài liệu. Hãy thử lại.');
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className="market-hub space-y-6">
      <nav aria-label="Điều hướng phân hệ Thị trường" className="market-subnav">
        <div className="flex items-center gap-2 min-w-0">
          <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary">
            <TrendingUp className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-primary">Không gian Thị trường & Ngách</p>
            <p className="truncate text-xs text-muted">Tra cứu RAG, biểu đồ số liệu TMĐT, kho tri thức & chấm điểm ngách</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'market-research', label: '01. Hỏi AI & Tài liệu', icon: Sparkles },
            { id: 'market-observations', label: '02. Bảng số liệu & Biểu đồ', icon: TrendingUp },
            { id: 'market-intelligence', label: '03. Kho tri thức', icon: BookOpen },
            { id: 'niche-screening', label: '04. Chấm điểm ngách', icon: Package },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="market-subnav-link focus-ring"
            >
              <Icon className="size-3.5 text-primary" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
          {kbStatus?.is_fully_seeded && (
            <span className="inline-flex items-center rounded-full border border-success/25 bg-success/10 px-2.5 py-1 text-[11px] font-semibold text-success">
              {kbStatus.seeded_records}/{kbStatus.total_records} tri thức chuẩn
            </span>
          )}
        </div>
      </nav>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.72fr)_minmax(20rem,0.92fr)]">
      <div className="min-w-0 space-y-4">
        <section id="market-research" aria-labelledby="market-research-heading" className="market-search-panel scroll-mt-24 space-y-4 p-4 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="market-research-mark"><Sparkles className="market-research-icon size-5 shrink-0" aria-hidden="true" /></span>
              <div className="min-w-0">
                <p className="market-research-kicker">01 <span aria-hidden="true">/</span> KHÁM PHÁ THỊ TRƯỜNG</p>
                <h2 id="market-research-heading" className="mt-1 text-2xl font-bold leading-tight">
                  Hỏi AI — <span className="bg-gradient-to-r from-[#6935D3] to-[#8B5CF6] bg-clip-text text-transparent dark:from-[#E9E2FF] dark:to-[#C4B5FD]">nhận insight có căn cứ</span>
                </h2>
                <p className="market-research-muted mt-1 text-sm">Phân tích số liệu thị trường, ngành hàng, gian hàng và sản phẩm đã có nguồn.</p>
              </div>
            </div>
            <img
              src="/mascots/mascot-chart.webp"
              alt=""
              className="hidden size-20 shrink-0 object-contain drop-shadow-[0_12px_22px_rgba(105,53,211,0.24)] sm:block"
              width={80}
              height={80}
            />
          </div>
          <div className="market-discovery-tabs flex max-w-full flex-wrap items-center gap-1.5" role="group" aria-label="Lối tắt khám phá thị trường">
            {discoveryTabs.map(({ label, query: prompt }) => (
              <button
                key={label}
                type="button"
                aria-pressed={activeDiscovery === label}
                disabled={isSearching}
                onClick={() => {
                  setActiveDiscovery(label);
                  if (prompt) {
                    setQuery(prompt);
                    void handleSearch(prompt);
                  } else {
                    document.getElementById('market-intelligence')?.scrollIntoView({ behavior: 'auto', block: 'start' });
                  }
                }}
                className={`market-discovery-tab shrink-0 whitespace-nowrap ${activeDiscovery === label ? 'is-active' : ''}`}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="market-scroll-hint sm:hidden">
            Vuốt ngang để xem thêm <ArrowRight className="size-3.5" aria-hidden="true" />
          </p>
          <p role="note" className="market-research-note rounded-control px-3 py-2 text-xs leading-relaxed">
            AI phân tích trong phạm vi dữ liệu đã nạp hoặc dữ liệu tham chiếu — không tự coi số liệu là dữ liệu thật nếu chưa có nguồn.
          </p>
          <form role="search" aria-label="Tra cứu thị trường" className="space-y-1.5" onSubmit={event => { event.preventDefault(); void handleSearch(); }}>
            <label htmlFor="market-rag-search" className="block text-sm font-semibold">Câu hỏi về thị trường</label>
            <div className="market-query flex items-center gap-2 rounded-control border bg-surface p-1 text-fg">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-2 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                <input id="market-rag-search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Ví dụ: Bao bì carton" className="min-h-11 w-full min-w-0 rounded-control bg-transparent pl-8 pr-1 text-base text-fg outline-none placeholder:text-subtle sm:text-sm" />
              </div>
              <AstryxButton type="submit" variant="primary" label="Tra cứu" isDisabled={!query.trim() || isSearching} isLoading={isSearching} endContent={<ArrowRight className="hidden size-4 sm:block" />} className="market-query-submit" />
            </div>
          </form>
          <div role="group" aria-label="Câu hỏi gợi ý" className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              isLoading={isGeneratingBrief}
              disabled={isSearching}
              onClick={() => void handleGenerateAiBrief()}
              leftIcon={<Sparkles className="size-3.5 text-primary" />}
              className="border-primary/40 bg-primary/10 text-primary hover:bg-primary/15"
            >
              AI Chẩn đoán Toàn cảnh Thị trường
            </Button>
            {samplePrompts.map(({ label, query: prompt }) => (
              <AstryxButton key={prompt} variant="secondary" size="sm" label={label} isDisabled={isSearching} onClick={() => { setQuery(prompt); void handleSearch(prompt); }} className="market-suggestion" />
            ))}
          </div>
        </section>

        {aiBrief && (
          <Card className="market-brief-container border-primary/30 bg-gradient-to-br from-primary/[0.06] via-surface to-surface space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Sparkles className="size-4 text-primary" aria-hidden="true" />
                  <h3 className="text-base font-bold text-fg">Báo cáo Chẩn đoán Thị trường AI (Market Intelligence Brief)</h3>
                </div>
                <p className="mt-0.5 text-xs text-muted">
                  {aiBrief.mode === 'gemini_live'
                    ? 'Tổng hợp bằng Gemini AI kết hợp dữ liệu định lượng Market Workbench & Hybrid RAG'
                    : aiBrief.mode === 'deterministic'
                    ? 'Tổng hợp tất định trực tiếp từ dữ liệu Market Workbench & Kho tri thức'
                    : 'Chưa đủ dữ liệu thị trường trong workspace'}
                </p>
              </div>
              <span className="rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                {aiBrief.mode === 'gemini_live' ? 'AI Live + Dữ liệu thật' : 'Engine Tất định'}
              </span>
            </div>

            <div className="rounded-xl border border-border/80 bg-surface/90 p-3.5 text-sm leading-relaxed text-fg">
              <AnalysisText text={aiBrief.summary} />
            </div>

            {aiBrief.insights && aiBrief.insights.length > 0 && (
              <section aria-label="Insight định lượng có căn cứ" className="market-brief-insights grid grid-cols-1 gap-2.5">
                {aiBrief.insights.map((insight, idx) => (
                  <article key={`${insight.conclusion}-${idx}`} className="rounded-xl border border-border bg-surface p-3">
                    <div className="flex items-start justify-between gap-3">
                      <h4 className="text-sm font-semibold text-fg">{insight.conclusion}</h4>
                      <span className="shrink-0 rounded-full border border-border bg-surface-2 px-2 py-0.5 text-[10px] font-semibold text-muted">
                        {insight.confidence}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-muted">
                      Kỳ {insight.scope.period_start || '—'} → {insight.scope.period_end || '—'} · {insight.scope.platforms.length ? insight.scope.platforms.join(', ') : 'chưa rõ sàn'}
                    </p>
                    <dl className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                      {Object.entries(insight.evidence).filter(([, value]) => value != null).map(([key, value]) => (
                        <div key={key} className="flex gap-1 text-[11px]">
                          <dt className="text-muted">{key.replace(/_/g, ' ')}:</dt>
                          <dd className="font-medium tabular-nums text-fg">
                            {typeof value === 'number' && key.endsWith('_vnd')
                              ? formatVnd(Math.round(value))
                              : typeof value === 'number'
                                ? value.toLocaleString('vi-VN')
                                : value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                    <p className="mt-2 border-t border-border pt-2 text-xs leading-relaxed text-muted">
                      <strong className="text-fg">Hành động:</strong> {insight.action}
                    </p>
                  </article>
                ))}
              </section>
            )}

            {aiBrief.has_market_data && aiBrief.metrics_snapshot && (
              <div className="market-brief-metrics grid grid-cols-1 gap-2.5">
                <div className="rounded-xl border border-border bg-surface-2 p-2.5">
                  <span className="text-[11px] text-muted block">Tổng GMV quan sát</span>
                  <strong className="font-display text-sm tabular-nums text-fg">
                    {aiBrief.metrics_snapshot.total_gmv != null && Number(aiBrief.metrics_snapshot.total_gmv) > 0
                      ? formatVnd(Math.round(Number(aiBrief.metrics_snapshot.total_gmv)))
                      : aiBrief.metrics_snapshot.macro_summary?.gmv_total != null
                        ? `${formatVnd(Math.round(Number(aiBrief.metrics_snapshot.macro_summary.gmv_total)))} · GMV tổng hợp, chưa ghép SKU`
                        : aiBrief.metrics_snapshot.total_gmv != null
                          ? formatVnd(Math.round(Number(aiBrief.metrics_snapshot.total_gmv)))
                          : '—'}
                  </strong>
                </div>
                <div className="rounded-xl border border-border bg-surface-2 p-2.5">
                  <span className="text-[11px] text-muted block">Đơn hàng · AOV</span>
                  <strong className="font-display text-sm tabular-nums text-fg">
                    {Number(aiBrief.metrics_snapshot.total_orders || 0).toLocaleString('vi-VN')} đơn ·{' '}
                    {aiBrief.metrics_snapshot.aov != null
                      ? formatVnd(Math.round(Number(aiBrief.metrics_snapshot.aov)))
                      : '—'}
                  </strong>
                </div>
                <div className="rounded-xl border border-border bg-surface-2 p-2.5">
                  <span className="text-[11px] text-muted block">CAGR / Dự báo kỳ sau</span>
                  <strong className="font-display text-sm tabular-nums text-primary">
                    {aiBrief.metrics_snapshot.cagr_pct != null ? `${Number(aiBrief.metrics_snapshot.cagr_pct).toFixed(1)}%` : '—'}
                    {aiBrief.metrics_snapshot.projected_change_pct != null
                      ? ` (${Number(aiBrief.metrics_snapshot.projected_change_pct) >= 0 ? '+' : ''}${Number(aiBrief.metrics_snapshot.projected_change_pct).toFixed(1)}%)`
                      : ''}
                  </strong>
                </div>
                <div className="rounded-xl border border-border bg-surface-2 p-2.5">
                  <span className="text-[11px] text-muted block">CR4 / Dải giá vàng</span>
                  <strong className="font-display text-sm tabular-nums text-fg truncate block">
                    {aiBrief.metrics_snapshot.cr4_pct != null ? `CR4 ${Number(aiBrief.metrics_snapshot.cr4_pct).toFixed(1)}%` : '—'}
                    {aiBrief.metrics_snapshot.sweet_spot_price_band ? ` · ${aiBrief.metrics_snapshot.sweet_spot_price_band}` : ''}
                  </strong>
                </div>
              </div>
            )}

            {aiBrief.recommended_actions.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-primary">Khuyến nghị hành động tiếp theo</p>
                <ul className="market-brief-actions grid grid-cols-1 gap-2">
                  {aiBrief.recommended_actions.map((act, idx) => (
                    <li key={idx} className="flex items-start gap-2 rounded-xl border border-success/25 bg-success/[0.05] px-3 py-2 text-xs leading-relaxed text-fg">
                      <span className="mt-0.5 font-mono text-[11px] font-bold text-success">{idx + 1}.</span>
                      <span>{act}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {aiBrief.top_opportunity_candidate && (onSelectProductForNiche || onEvaluateInMorphos || onAskQuantCopilot) && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/25 bg-primary/[0.04] px-3.5 py-2.5 text-xs">
                <div className="min-w-0">
                  <span className="text-muted">Ngách nổi bật từ dữ liệu AI: </span>
                  <strong className="text-fg">{aiBrief.top_opportunity_candidate.name}</strong>
                  <span className="text-muted"> · {aiBrief.top_opportunity_candidate.platform}</span>
                  {aiBrief.top_opportunity_candidate.recommended_max_cogs != null && (
                    <span className="text-primary font-semibold">
                      {' '}· Giá vốn trần ≤ {formatVnd(aiBrief.top_opportunity_candidate.recommended_max_cogs)}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {onAskQuantCopilot && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        onAskQuantCopilot(
                          `Sàng lọc giúp tôi các SKU đang tăng trưởng trên 15%, giá vốn trần hợp lý và kiểm tra điểm hiệu quả vốn từ Market Workbench.`
                        )
                      }
                      leftIcon={<Sparkles className="size-3.5 text-primary" />}
                    >
                      AI Quant Screener
                    </Button>
                  )}
                  {onSelectProductForNiche && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        const opp = aiBrief.top_opportunity_candidate!;
                        onSelectProductForNiche({
                          sku: opp.sku,
                          name: opp.name,
                          category: opp.category,
                          unit_price_vnd: opp.unit_price_vnd,
                          source: `Market AI Brief: ${opp.name} (${opp.platform})`,
                        });
                        document.getElementById('niche-screening')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                    >
                      Chấm điểm Ngách
                    </Button>
                  )}
                  {onEvaluateInMorphos && (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        const opp = aiBrief.top_opportunity_candidate!;
                        onEvaluateInMorphos({
                          sku: opp.sku,
                          productName: opp.name,
                          platform: opp.platform,
                          category: opp.category,
                          suggestedPriceVnd: opp.unit_price_vnd || 150000,
                          recommendedMaxCogsVnd: opp.recommended_max_cogs || Math.round((opp.unit_price_vnd || 150000) * 0.48),
                          monthlyOrders: 400,
                          settlementDelayDays: opp.platform.toLowerCase().includes('tiktok') ? 8 : 7,
                        });
                      }}
                      rightIcon={<ArrowRight className="size-3.5" />}
                    >
                      Thẩm định dòng tiền
                    </Button>
                  )}
                </div>
              </div>
            )}
          </Card>
        )}

        <section aria-labelledby="market-questions-heading" className="rounded-card border border-border bg-surface p-4 sm:p-5">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-caption font-semibold tracking-wide text-primary">CÂU HỎI PHỔ BIẾN</p>
              <h2 id="market-questions-heading" className="mt-1 text-h3">Bắt đầu phân tích nhanh</h2>
            </div>
            <span className="hidden text-caption text-muted sm:inline">Nhấn để đưa câu hỏi vào AI</span>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {marketQuestions.map(item => (
              <button
                key={item.label}
                type="button"
                onClick={() => { setQuery(item.query); void handleSearch(item.query); }}
                disabled={isSearching}
                className="focus-ring group flex min-h-16 items-center gap-3 rounded-control border border-border bg-surface-2 px-3.5 py-3 text-left transition hover:border-primary/30 hover:bg-primary/5 disabled:opacity-60"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-control bg-primary/10 text-primary"><Sparkles className="size-4" aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-caption font-semibold text-muted">{item.label}</span>
                  <span className="mt-0.5 block text-sm leading-snug text-fg">{item.query}</span>
                </span>
                <ArrowUpRight className="size-4 shrink-0 text-muted transition group-hover:text-primary" aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>

        <section aria-labelledby="market-discovery-heading" className="rounded-card border border-border bg-surface p-4 sm:p-5">
          <details className="market-discovery-disclosure">
            <summary className="focus-ring flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-control text-left">
              <span>
                <span className="block text-caption font-semibold tracking-wide text-muted">LUỒNG KHÁM PHÁ</span>
                <span id="market-discovery-heading" className="mt-1 block text-h3 font-semibold text-fg">Phân tích theo từng góc nhìn thương mại</span>
              </span>
              <ChevronDown className="size-5 shrink-0 text-muted transition-transform" aria-hidden="true" />
            </summary>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {discoveryPaths.map(({ label, detail, icon: Icon, query: prompt }) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => { setActiveDiscovery(label); setQuery(prompt); void handleSearch(prompt); }}
                  disabled={isSearching}
                  className="focus-ring min-h-32 rounded-card border border-border bg-surface-2 p-3 text-left transition hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-sm disabled:opacity-60"
                >
                  <span className="grid size-9 place-items-center rounded-control bg-primary/10 text-primary"><Icon className="size-4" aria-hidden="true" /></span>
                  <span className="mt-3 block text-sm font-semibold text-fg">{label}</span>
                  <span className="mt-1 block text-caption leading-relaxed text-muted">{detail}</span>
                </button>
              ))}
            </div>
          </details>
        </section>

        <div role="status" className={isSearching ? 'rounded-card border border-border bg-surface p-4' : 'sr-only'}>
          {isSearching ? (
            <>
              <p className="mb-2 text-sm text-muted">Đang tra cứu tài liệu…</p>
              <ProgressBar isIndeterminate label="Tiến độ tra cứu" isLabelHidden className="workspace-progress" />
            </>
          ) : ragResult && `Tìm thấy ${ragResult.chunks.length} đoạn liên quan.`}
        </div>
        {searchError && <p role="alert" className="rounded-control border border-danger/20 bg-danger/5 p-3 text-sm text-danger">{searchError}</p>}
        {ragResult && !ragResult.chunks.length && <EmptyState title="Chưa tìm thấy đoạn trích phù hợp" description="Thử từ khóa cụ thể hơn hoặc thêm tài liệu vào Data Hub. Kết quả trống nghĩa là chưa đủ bằng chứng trong kho dữ liệu hiện có." />}
        {ragResult && ragResult.chunks.length > 0 && (
          <Card className="space-y-5">
            <header className="space-y-1 border-b border-border pb-4">
              <h2>Kết quả tra cứu</h2>
              <p className="break-words text-sm text-muted">{ragResult.query}</p>
            </header>
            <div className="space-y-5">
              <AnalysisText text={ragResult.synthesis} citationTarget={reference => {
                const index = ragResult.citations.findIndex(citation => citation.source_id === reference);
                return ragResult.chunks[index] ? `market-source-${index + 1}` : undefined;
              }} />
              <section aria-labelledby="market-sources" className="space-y-3 border-t border-border pt-4">
                <h3 id="market-sources" className="flex items-center gap-2"><BookOpen className="size-4 text-primary" aria-hidden="true" /> Nguồn trích dẫn ({ragResult.chunks.length})</h3>
                <div className="divide-y divide-border rounded-card border border-border bg-surface-2">
                  {ragResult.chunks.map((chunk, index) => (
                    <details key={chunk.chunk_id || index} className="group">
                      <summary id={`market-source-${index + 1}`} className="focus-ring flex min-h-11 scroll-mt-20 cursor-pointer list-none items-start gap-2.5 rounded-control p-3 text-sm hover:bg-primary/5 focus:bg-primary/10">
                        <span className="shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-caption text-primary">{ragResult.citations[index]?.source_id || `REF-${index + 1}`}</span>
                        <span className="min-w-0 flex-1 break-words font-semibold">{chunk.filename} <span className="font-normal text-muted">· Trang {chunk.page_number}</span></span>
                        <ChevronDown className="mt-0.5 size-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden="true" />
                      </summary>
                      <div className="space-y-2 px-3 pb-3 text-sm">
                        {chunk.data_label && <DataLabelBadge label={chunk.data_label} />}
                        {chunk.provenance && <p className="text-caption text-muted">{chunk.provenance === 'seed' ? 'Dữ liệu tham chiếu' : chunk.provenance === 'user_upload' ? 'Tài liệu tải lên' : chunk.provenance}</p>}
                        <blockquote className="break-words border-l border-primary/40 pl-3 text-muted">{chunk.content}</blockquote>
                      </div>
                    </details>
                  ))}
                </div>
              </section>
            </div>
          </Card>
        )}
      </div>

      <Card padding="none" className="market-library-card divide-y divide-border lg:sticky lg:top-20">
        <div className="space-y-3 p-4 sm:p-5">
          <div className="flex items-start gap-2.5">
            <span className="market-library-mark"><FileText className="size-4" aria-hidden="true" /></span>
            <div className="min-w-0">
              <p className="market-library-kicker">NGUỒN THAM KHẢO</p>
              <h2 className="mt-1 text-h3">Thư viện tài liệu</h2>
              <p className="mt-0.5 text-sm text-muted">Tải PDF, bảng tính, CSV, văn bản hoặc ảnh để làm căn cứ tra cứu.</p>
            </div>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <input type="file" accept=".pdf,.txt,.md,.json,.csv,.xls,.xlsx,.png,.jpg,.jpeg" id="file-upload-input" onChange={event => setFile(event.target.files?.[0] || null)} className="peer sr-only" />
            <label htmlFor="file-upload-input" className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-border px-2.5 text-xs font-semibold text-primary hover:bg-primary/10 peer-focus-visible:ring-2 peer-focus-visible:ring-primary"><UploadCloud className="size-4" aria-hidden="true" /> Chọn tài liệu</label>
            <label className="flex min-h-11 items-center gap-2 rounded-control border border-border bg-surface px-2.5 text-xs text-muted">
              Nhãn dữ liệu
              <select
                value={uploadLabel}
                onChange={event => setUploadLabel(event.target.value as 'actual' | 'assumption' | 'synthetic')}
                className="bg-transparent text-xs font-semibold text-fg outline-none"
                aria-label="Nhãn dữ liệu tải lên"
              >
                <option value="actual">Thực tế</option>
                <option value="assumption">Giả định</option>
                <option value="synthetic">Tổng hợp mẫu</option>
              </select>
            </label>
            <span className="basis-full truncate text-xs text-muted" title={file?.name}>{file?.name ?? 'Chưa chọn tệp nào'}</span>
            {file && <Button variant="secondary" size="sm" className="min-h-11" onClick={handleUpload} isLoading={isUploading}>Tải lên</Button>}
          </div>
          {!file && !uploadStatus && (
            <div className="rounded-control border border-dashed border-border bg-surface-2 px-3 py-3">
              <p className="text-sm font-semibold text-fg">Chưa có tài liệu trong phiên này</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">Thêm báo giá hoặc dữ liệu bán hàng để AI có căn cứ phân tích.</p>
            </div>
          )}
          {uploadStatus && <p role="status" className="break-words text-xs text-muted">{uploadStatus}</p>}
          <div className="rounded-control border border-primary/20 bg-primary/5 px-3 py-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-fg">Bộ tri thức TMĐT chuẩn</p>
                <p className="text-[11px] text-muted">
                  {kbStatus
                    ? `${kbStatus.seeded_records}/${kbStatus.total_records} chuyên đề (Phí sàn, CCC, MOQ, 1688)`
                    : 'Phí sàn, True Margin, CCC, MOQ & đàm phán xưởng'}
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                className="shrink-0"
                onClick={() => handleSeedKnowledgePack(Boolean(kbStatus?.is_fully_seeded))}
                isLoading={isSeedingKb}
              >
                {kbStatus?.is_fully_seeded ? 'Cập nhật vector' : 'Nạp ngay'}
              </Button>
            </div>
          </div>
        </div>
        <button type="button" onClick={onOpenFinance} className="focus-ring flex w-full items-start gap-2.5 rounded-b-card p-4 text-left transition-colors hover:bg-surface-2 sm:p-5">
          <Wallet className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block font-display text-h3 text-fg">Bối cảnh tài chính</span>
            {initialCashVnd == null ? (
              <span className="mt-0.5 block text-sm text-muted">Thiết lập vốn và dự phòng</span>
            ) : (
              <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-caption text-muted">Vốn đầu kỳ</span>
                <span className="break-words text-sm font-semibold tabular-nums text-fg">{formatVnd(initialCashVnd)}</span>
              </span>
            )}
          </span>
          <ArrowUpRight className="mt-1 size-4 shrink-0 text-primary" aria-hidden="true" />
        </button>
      </Card>
      </div>
      <MarketObservationsDashboard
        onSelectProductForNiche={onSelectProductForNiche}
        onEvaluateInMorphos={onEvaluateInMorphos}
        onAskQuantCopilot={onAskQuantCopilot}
      />
      <MarketIntelligencePanel />
    </div>
  );
};
