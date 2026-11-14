import React, { useState } from 'react';
import { api } from '../../services/api';
import { RAGQueryResponse } from '../../types';
import { useToast } from '../../context/ToastContext';
import {
  Search,
  UploadCloud,
  BookOpen,
  ChevronDown,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import { EmptyState } from '../common/EmptyState';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { DataLabelBadge } from '../common/DataLabelBadge';
import { AnalysisText } from '../common/AnalysisText';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';

export const MarketHubView: React.FC = () => {
  const { showToast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string>('');
  const [isUploading, setIsUploading] = useState<boolean>(false);

  const [query, setQuery] = useState('');
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [ragResult, setRagResult] = useState<RAGQueryResponse | null>(null);
  const [searchError, setSearchError] = useState('');

  const samplePrompts = [
    'Quy mô thị trường thương mại điện tử B2C',
    'Ràng buộc vốn lưu động',
    'Khó khăn SME',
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
    const q = customQuery || query;
    if (!q.trim()) return;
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
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card className="market-search-panel space-y-4">
          <div className="flex items-start gap-3">
            <span className="section-icon" aria-hidden="true"><Search className="size-5" /></span>
            <div>
              <h2>Hỏi đáp có dẫn nguồn</h2>
              <p className="text-sm text-muted">Đặt câu hỏi và kiểm tra câu trả lời ngay trong tài liệu gốc.</p>
            </div>
          </div>
          <form className="flex flex-wrap items-stretch gap-2" onSubmit={event => { event.preventDefault(); void handleSearch(); }}>
            <div className="relative min-w-[min(100%,11rem)] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <label htmlFor="market-rag-search" className="sr-only">Câu hỏi về thị trường</label>
              <input id="market-rag-search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Hỏi về thị trường TMĐT…" className="workspace-input pl-9" />
            </div>
            <Button type="submit" disabled={!query.trim()} disabledTooltip="Nhập câu hỏi để tra cứu." isLoading={isSearching} rightIcon={<ArrowRight className="size-4" />}>Tra cứu</Button>
          </form>
          <div role="group" aria-label="Câu hỏi gợi ý" className="flex flex-wrap gap-2">
            {samplePrompts.map(prompt => (
              <Button key={prompt} variant="secondary" size="sm" disabled={isSearching} onClick={() => { setQuery(prompt); void handleSearch(prompt); }}>{prompt}</Button>
            ))}
          </div>
        </Card>
        <Card className="flex flex-col gap-4">
          <div className="flex items-start gap-3">
            <span className="section-icon" aria-hidden="true"><UploadCloud className="size-5" /></span>
            <div>
              <h2>Thư viện tài liệu</h2>
              <p className="text-sm text-muted">Thêm báo cáo PDF hoặc tệp TXT để dùng khi tra cứu.</p>
            </div>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-control border border-dashed border-border bg-surface-2 p-2">
            <input type="file" accept=".pdf,.txt" id="file-upload-input" onChange={event => setFile(event.target.files?.[0] || null)} className="peer sr-only" />
            <label htmlFor="file-upload-input" className="inline-flex min-h-9 cursor-pointer items-center rounded-control bg-surface px-2.5 text-xs font-semibold text-primary hover:bg-primary/10 peer-focus-visible:ring-2 peer-focus-visible:ring-primary">Chọn tệp</label>
            <span className="min-w-[5rem] flex-1 truncate text-xs text-muted" title={file?.name}>{file?.name ?? 'Chưa chọn tệp'}</span>
            <Button variant="secondary" size="sm" onClick={handleUpload} disabled={!file} disabledTooltip="Chọn tài liệu trước khi tải." isLoading={isUploading}>Tải lên</Button>
          </div>
          {uploadStatus && <p role="status" className="break-words text-xs text-muted">{uploadStatus}</p>}
        </Card>
      </div>

      <div role="status" className={isSearching ? 'advisor-reveal rounded-card border border-border bg-surface p-4' : 'sr-only'}>
        {isSearching ? <ProgressBar isIndeterminate label="Đang tra cứu tài liệu…" className="workspace-progress" /> : ragResult && `Tìm thấy ${ragResult.chunks.length} đoạn liên quan.`}
      </div>
      {searchError && <p role="alert" className="rounded-control border border-danger/20 bg-danger/5 p-3 text-sm text-danger">{searchError}</p>}
      {ragResult && !ragResult.chunks.length && <EmptyState title="Chưa tìm thấy nguồn phù hợp" description="Thử một câu hỏi cụ thể hơn hoặc thêm tài liệu vào thư viện." />}
      {ragResult && ragResult.chunks.length > 0 && (
        <Card className="advisor-reveal space-y-5">
          <div className="flex flex-wrap items-start gap-3 border-b border-border pb-4">
            <span className="advisor-mark grid size-9 shrink-0 place-items-center rounded-control"><Sparkles className="size-4" aria-hidden="true" /></span>
            <div className="min-w-0 flex-1">
              <h2>Kết quả tra cứu</h2>
              <p className="break-words text-sm text-muted">{ragResult.query}</p>
            </div>
            <span className="rounded-full bg-primary/10 px-2.5 py-1 text-caption text-primary">{ragResult.chunks.length} đoạn tham chiếu</span>
          </div>
          <AnalysisText text={ragResult.synthesis} citationTarget={reference => {
            const index = ragResult.citations.findIndex(citation => citation.source_id === reference);
            return ragResult.chunks[index] ? `market-source-${index + 1}` : undefined;
          }} />
          <section aria-labelledby="market-sources" className="space-y-3 border-t border-border pt-4">
            <h3 id="market-sources" className="flex items-center gap-2"><BookOpen className="size-4 text-primary" aria-hidden="true" /> Nguồn trích dẫn ({ragResult.chunks.length})</h3>
            <div className="divide-y divide-border rounded-card border border-border bg-surface-2">
              {ragResult.chunks.map((chunk, index) => (
                <details key={chunk.chunk_id || index} className="group">
                  <summary id={`market-source-${index + 1}`} className="focus-ring flex scroll-mt-20 cursor-pointer list-none items-start gap-2.5 rounded-control p-3 text-sm focus:bg-primary/10">
                    <span className="shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-caption text-primary">{ragResult.citations[index]?.source_id || `REF-${index + 1}`}</span>
                    <span className="min-w-0 flex-1 break-words font-semibold">{chunk.filename} <span className="font-normal text-muted">· Trang {chunk.page_number}</span></span>
                    <ChevronDown className="mt-0.5 size-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden="true" />
                  </summary>
                  <div className="space-y-2 px-3 pb-3 text-sm">
                    {chunk.data_label && <DataLabelBadge label={chunk.data_label} />}
                    {chunk.provenance && <p className="text-caption text-muted">{chunk.provenance === 'seed' ? 'Dữ liệu tham chiếu' : chunk.provenance === 'user_upload' ? 'Tài liệu tải lên' : chunk.provenance}</p>}
                    <blockquote className="break-words border-l-2 border-primary/40 pl-3 text-muted">{chunk.content}</blockquote>
                  </div>
                </details>
              ))}
            </div>
          </section>
        </Card>
      )}

    </div>
  );
};
