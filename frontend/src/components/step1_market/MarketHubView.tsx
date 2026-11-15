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
} from 'lucide-react';
import { EmptyState } from '../common/EmptyState';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { DataLabelBadge } from '../common/DataLabelBadge';
import { AnalysisText } from '../common/AnalysisText';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';
import { Button as AstryxButton } from '@astryxdesign/core/Button';
import { formatVnd } from '../../utils/formatters';

export const MarketHubView: React.FC<{ initialCashVnd?: number; onOpenFinance: () => void }> = ({ initialCashVnd, onOpenFinance }) => {
  const { showToast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string>('');
  const [isUploading, setIsUploading] = useState<boolean>(false);

  const [query, setQuery] = useState('');
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [ragResult, setRagResult] = useState<RAGQueryResponse | null>(null);
  const [searchError, setSearchError] = useState('');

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
      const res = await api.uploadDocument(file);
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
    <div className="grid items-start gap-4 md:grid-cols-[minmax(0,2fr)_minmax(14rem,1fr)]">
      <div className="min-w-0 space-y-3">
        <section id="market-research" aria-labelledby="market-research-heading" className="market-search-panel space-y-4 rounded-card p-4 sm:p-6">
          <div className="flex items-start gap-3">
            <BookOpen className="market-research-icon mt-1 size-5 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 id="market-research-heading" className="text-2xl font-semibold leading-tight">Hỏi đáp có dẫn nguồn</h2>
              <p className="market-research-muted mt-1 text-sm">Kiểm tra câu trả lời bằng trích dẫn từ thư viện tài liệu.</p>
            </div>
          </div>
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

        <div role="status" className={isSearching ? 'rounded-card border border-border bg-surface p-4' : 'sr-only'}>
          {isSearching ? (
            <>
              <p className="mb-2 text-sm text-muted">Đang tra cứu tài liệu…</p>
              <ProgressBar isIndeterminate label="Tiến độ tra cứu" isLabelHidden className="workspace-progress" />
            </>
          ) : ragResult && `Tìm thấy ${ragResult.chunks.length} đoạn liên quan.`}
        </div>
        {searchError && <p role="alert" className="rounded-control border border-danger/20 bg-danger/5 p-3 text-sm text-danger">{searchError}</p>}
        {ragResult && !ragResult.chunks.length && <EmptyState title="Chưa tìm thấy nguồn phù hợp" description="Thử một câu hỏi cụ thể hơn hoặc thêm tài liệu vào thư viện." />}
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

      <Card padding="none" className="divide-y divide-border">
        <div className="space-y-3 p-4 sm:p-5">
          <div className="flex items-start gap-2.5">
            <FileText className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="text-h3">Thư viện tài liệu</h2>
              <p className="mt-0.5 text-sm text-muted">Thêm nguồn tra cứu từ tệp PDF hoặc TXT.</p>
            </div>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <input type="file" accept=".pdf,.txt" id="file-upload-input" onChange={event => setFile(event.target.files?.[0] || null)} className="peer sr-only" />
            <label htmlFor="file-upload-input" className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-border px-2.5 text-xs font-semibold text-primary hover:bg-primary/10 peer-focus-visible:ring-2 peer-focus-visible:ring-primary"><UploadCloud className="size-4" aria-hidden="true" /> Chọn tệp</label>
            <span className="min-w-0 flex-1 truncate text-xs text-muted" title={file?.name}>{file?.name ?? 'Chưa chọn tệp'}</span>
            {file && <Button variant="secondary" size="sm" className="min-h-11" onClick={handleUpload} isLoading={isUploading}>Tải lên</Button>}
          </div>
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
  );
};
