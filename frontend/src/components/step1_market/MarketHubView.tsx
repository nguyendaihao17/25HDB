import React, { useState } from 'react';
import { api } from '../../services/api';
import { RAGQueryResponse } from '../../types';
import { useToast } from '../../context/ToastContext';
import {
  Search,
  UploadCloud,
  Database,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import { EmptyState } from '../common/EmptyState';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { DataLabelBadge } from '../common/DataLabelBadge';

export const MarketHubView: React.FC = () => {
  const { showToast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string>('');
  const [isUploading, setIsUploading] = useState<boolean>(false);

  const [query, setQuery] = useState('');
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [ragResult, setRagResult] = useState<RAGQueryResponse | null>(null);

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
    try {
      const res = await api.queryRag(q);
      setRagResult(res);
      showToast(`Tìm thấy ${res.chunks.length} đoạn liên quan.`, 'success');
    } catch (err: any) {
      showToast(`Không tra cứu được. Hãy thử lại. ${err.message}`, 'error');
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
        <Card className="space-y-4">
          <div>
            <h2>Hỏi đáp có dẫn nguồn</h2>
            <p className="mt-1 text-sm text-muted">Tìm thông tin có trích dẫn từ tài liệu thị trường.</p>
          </div>
          <form className="flex flex-wrap items-stretch gap-2" onSubmit={event => { event.preventDefault(); void handleSearch(); }}>
            <div className="relative min-w-[min(100%,15rem)] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <label htmlFor="market-rag-search" className="sr-only">Câu hỏi về thị trường</label>
              <input id="market-rag-search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Ví dụ: Quy mô thị trường TMĐT Việt Nam" className="workspace-input pl-9" />
            </div>
            <Button type="submit" disabled={!query.trim()} disabledTooltip="Nhập câu hỏi để tra cứu." isLoading={isSearching} rightIcon={<ArrowRight className="size-4" />}>Tra cứu</Button>
          </form>
          <div className="flex flex-wrap gap-2">
            {samplePrompts.map(prompt => (
              <Button key={prompt} variant="secondary" size="sm" disabled={isSearching} onClick={() => { setQuery(prompt); void handleSearch(prompt); }}>{prompt}</Button>
            ))}
          </div>
        </Card>
        <Card className="flex flex-col justify-between gap-4">
          <div>
            <UploadCloud className="mb-2.5 size-5 text-primary" aria-hidden="true" />
            <h2>Thư viện tài liệu</h2>
            <p className="mt-1 text-sm text-muted">Thêm báo cáo PDF hoặc tệp TXT để dùng khi tra cứu.</p>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <input type="file" accept=".pdf,.txt" id="file-upload-input" onChange={event => setFile(event.target.files?.[0] || null)} className="peer sr-only" />
            <label htmlFor="file-upload-input" className="cursor-pointer rounded-control bg-primary/10 px-2.5 py-2 text-xs font-semibold text-primary hover:bg-primary/15 peer-focus-visible:ring-2 peer-focus-visible:ring-primary">Chọn tệp</label>
            <span className="min-w-0 flex-1 truncate text-xs text-muted" title={file?.name}>{file?.name ?? 'Chưa chọn tệp'}</span>
            <Button variant="secondary" size="sm" onClick={handleUpload} disabled={!file} disabledTooltip="Chọn tài liệu trước khi tải." isLoading={isUploading}>Tải lên</Button>
          </div>
          {uploadStatus && <p role="status" className="break-words text-xs text-muted">{uploadStatus}</p>}
        </Card>
      </div>

      {/* RAG Results Display */}
      {ragResult && !ragResult.chunks.length && <EmptyState title="Chưa tìm thấy nguồn phù hợp" description="Thử một câu hỏi cụ thể hơn hoặc thêm tài liệu vào thư viện." />}
      {ragResult && ragResult.chunks.length > 0 && (
        <div className="space-y-4">
          {/* AI Synthesis Box */}
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <div className="flex items-center space-x-2">
                <span className="text-caption font-semibold text-primary flex items-center space-x-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Tóm tắt kết quả</span>
                </span>
              </div>
              <details className="text-caption text-muted">
                <summary className="cursor-pointer">Chi tiết kỹ thuật</summary>
                <code className="font-mono">{ragResult.model_id}</code>
              </details>
            </div>

            <div className="prose-limit text-body text-fg whitespace-pre-line break-words">
              {ragResult.synthesis}
            </div>
          </Card>

          {/* Evidence Cards */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-caption font-semibold text-fg  flex items-center space-x-1.5">
                <Database className="w-3.5 h-3.5 text-primary" />
                <span>Nguồn trích dẫn ({ragResult.chunks.length} đoạn)</span>
              </h4>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {ragResult.chunks.map((c, idx) => (
                <div
                  key={c.chunk_id || idx}
                  className="p-4 rounded-card border border-border bg-surface text-fg text-caption space-y-2 hover:border-primary/50 transition-all shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center space-x-1.5 flex-wrap">
                      <span className="font-mono font-bold text-caption px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                        [{c.chunk_id || `MKT-00${idx + 1}`}]
                      </span>
                      {c.data_label && <DataLabelBadge label={c.data_label} />}
                      {c.provenance && (
                        <span className="text-caption tabular-nums px-1.5 py-0.5 rounded-full bg-info/10 text-info border border-info/20">
                          {c.provenance}
                        </span>
                      )}
                    </div>

                  </div>

                  <p className="text-fg italic border-l-2 border-primary/60 pl-3 my-2 leading-relaxed">
                    "{c.content}"
                  </p>

                  <div className="flex items-center justify-between text-caption text-muted pt-1 border-t border-border/60">
                    <span className="truncate max-w-[200px]" title={c.filename}>
                      {c.filename}
                    </span>
                    <span className="text-caption tabular-nums px-2 py-0.5 rounded-full bg-bg text-muted border border-border">
                      Trang {c.page_number}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
