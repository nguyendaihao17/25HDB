import React, { useState } from 'react';
import { api } from '../../services/api';
import { RAGQueryResponse } from '../../types';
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
  Video,
  Radio,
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

export const MarketHubView: React.FC<{ initialCashVnd?: number; onOpenFinance: () => void }> = ({ initialCashVnd, onOpenFinance }) => {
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

  const discoveryTabs = [
    { label: 'Tổng quan', query: '' },
    { label: 'Ngành hàng', query: 'Phân tích quy mô, xu hướng và mức độ cạnh tranh của ngành hàng trong dữ liệu hiện có.' },
    { label: 'Thương hiệu & shop', query: 'Phân tích mô hình kinh doanh và lợi thế của thương hiệu hoặc shop trong dữ liệu hiện có.' },
    { label: 'Sản phẩm', query: 'Đánh giá cơ hội sản phẩm dựa trên nhu cầu, nguồn cung và rủi ro trong dữ liệu hiện có.' },
    { label: 'Video', query: 'Phân tích thông điệp, hook và tín hiệu chuyển đổi của video bán hàng trong dữ liệu hiện có.' },
    { label: 'Livestream', query: 'Phân tích format, ưu đãi và tín hiệu tương tác livestream trong dữ liệu hiện có.' },
  ];

  const marketQuestions = [
    { label: 'Xu hướng ngách', query: 'Những xu hướng ngách nào nên theo dõi trong dữ liệu thị trường hiện có?' },
    { label: 'Phân tích gian hàng', query: 'Cách đánh giá mô hình vận hành và chiến lược tăng trưởng của một gian hàng TMĐT?' },
    { label: 'Chọn sản phẩm', query: 'Sản phẩm nào đáng xem xét dựa trên nhu cầu, nguồn cung và năng lực vốn?' },
    { label: 'Kịch bản nội dung', query: 'Đâu là ý tưởng video hoặc livestream có khả năng chuyển đổi tốt nhất?' },
  ];

  const discoveryPaths = [
    { label: 'Ngành hàng', detail: 'Chạm vào xu hướng, quy mô và mức độ cạnh tranh.', icon: TrendingUp, query: 'Phân tích ngành hàng, tốc độ tăng trưởng và rủi ro cạnh tranh.' },
    { label: 'Gian hàng', detail: 'So sánh mô hình bán hàng, giá và điểm mạnh.', icon: Store, query: 'So sánh chiến lược vận hành và tăng trưởng của các gian hàng.' },
    { label: 'Sản phẩm', detail: 'Tìm cơ hội dựa trên dữ kiện đã tải hoặc cung cấp.', icon: Package, query: 'Sàng lọc sản phẩm có tiềm năng theo nhu cầu và lợi nhuận.' },
    { label: 'Video', detail: 'Mổ xẻ thông điệp, hook và tín hiệu chuyển đổi.', icon: Video, query: 'Phân tích yếu tố nội dung giúp video TMĐT chuyển đổi.' },
    { label: 'Livestream', detail: 'Đối chiếu format, deal, tần suất và tương tác.', icon: Radio, query: 'Phân tích format livestream hiệu quả và cơ hội cải thiện.' },
  ];

  const samplePrompts = [
    { label: 'Quy mô TMĐT B2C', query: 'Quy mô thị trường thương mại điện tử B2C' },
    { label: 'Vốn lưu động', query: 'Ràng buộc vốn lưu động' },
    { label: 'Khó khăn của SME', query: 'Khó khăn SME' },
  ];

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
      setUploadStatus(`Thất bại: ${err.message}`);
      showToast(`Không thêm được tài liệu. Hãy kiểm tra tệp. ${err.message}`, 'error');
    } finally {
      setIsUploading(false);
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
    } catch {
      setSearchError('Chưa tra cứu được tài liệu. Hãy thử lại.');
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className="market-hub space-y-5">
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.8fr)_minmax(18rem,0.8fr)]">
      <div className="min-w-0 space-y-4">
        <section id="market-research" aria-labelledby="market-research-heading" className="market-search-panel space-y-4 rounded-card p-4 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="market-research-mark"><Sparkles className="market-research-icon size-5 shrink-0" aria-hidden="true" /></span>
            <div className="min-w-0">
              <p className="market-research-kicker">01 <span aria-hidden="true">/</span> KHÁM PHÁ THỊ TRƯỜNG</p>
              <h2 id="market-research-heading" className="mt-1 text-2xl font-semibold leading-tight">Hỏi AI — nhận insight có căn cứ</h2>
              <p className="market-research-muted mt-1 text-sm">Phân tích dữ liệu thị trường, gian hàng, sản phẩm và nội dung bán hàng.</p>
            </div>
          </div>
          <div className="market-discovery-tabs flex max-w-full items-center gap-1 overflow-x-auto" role="group" aria-label="Lối tắt khám phá thị trường">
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
                className={`market-discovery-tab ${activeDiscovery === label ? 'is-active' : ''}`}
              >
                {label}
              </button>
            ))}
          </div>
          <p role="note" className="rounded-control border border-white/15 bg-white/5 px-3 py-2 text-xs leading-relaxed text-white/85">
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
          <div role="group" aria-label="Câu hỏi gợi ý" className="flex flex-wrap gap-1.5">
            {samplePrompts.map(({ label, query: prompt }) => (
              <AstryxButton key={prompt} variant="secondary" size="sm" label={label} isDisabled={isSearching} onClick={() => { setQuery(prompt); void handleSearch(prompt); }} className="market-suggestion" />
            ))}
          </div>
        </section>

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
            <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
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
            <span className="min-w-0 flex-1 truncate text-xs text-muted" title={file?.name}>{file?.name ?? 'Chưa chọn tệp'}</span>
            {file && <Button variant="secondary" size="sm" className="min-h-11" onClick={handleUpload} isLoading={isUploading}>Tải lên</Button>}
          </div>
          {!file && !uploadStatus && (
            <div className="rounded-control border border-dashed border-border bg-surface-2 px-3 py-3">
              <p className="text-sm font-semibold text-fg">Chưa có tài liệu trong phiên này</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">Thêm báo giá hoặc dữ liệu bán hàng để AI có căn cứ phân tích.</p>
            </div>
          )}
          {uploadStatus && <p role="status" className="break-words text-xs text-muted">{uploadStatus}</p>}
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
      <MarketObservationsDashboard />
      <MarketIntelligencePanel />
    </div>
  );
};
