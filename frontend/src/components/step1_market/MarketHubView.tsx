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
  Lightbulb,
  FileText,
} from 'lucide-react';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { DataLabelBadge } from '../common/DataLabelBadge';

export const MarketHubView: React.FC = () => {
  const { showToast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string>('');
  const [isUploading, setIsUploading] = useState<boolean>(false);

  const [query, setQuery] = useState<string>('Quy mô thị trường TMĐT Việt Nam và tác động của MOQ đến vốn...');
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [ragResult, setRagResult] = useState<RAGQueryResponse | null>(null);

  const samplePrompts = [
    'Quy mô thị trường thương mại điện tử B2C',
    'Rào buộc vốn lưu động',
    'Khó khăn SME',
  ];

  const handleUpload = async () => {
    if (!file) return;
    setIsUploading(true);
    setUploadStatus('Đang tải lên, chia đoạn và tạo vector nhúng 768 chiều...');
    try {
      const res = await api.uploadDocument(file);
      setUploadStatus(
        `Thành công: Đã tạo ${res.chunks_created} đoạn từ "${res.filename}" (${res.page_count} trang). Mô hình: ${res.embedding_model}`
      );
      showToast(`Đã nạp ${res.chunks_created} đoạn dữ liệu vào Data Hub!`, 'success');
    } catch (err: any) {
      setUploadStatus(`Thất bại: ${err.message}`);
      showToast(`Lỗi tải tệp: ${err.message}`, 'error');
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
      showToast(`Tìm thấy ${res.chunks.length} bằng chứng từ Data Hub`, 'success');
    } catch (err: any) {
      showToast(`Lỗi truy vấn: ${err.message}`, 'error');
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Hero Search Card */}
      <div className="rounded-card border transition-colors bg-gradient-to-r from-primary/10 via-surface to-surface border-primary/20 p-6 md:p-8 shadow-sm relative overflow-hidden">
        <div className="flex flex-col md:flex-row items-center gap-6 md:gap-8">
          {/* Left Growth Graphic Illustration */}
          <div className="hidden sm:flex items-center justify-center shrink-0">
            <svg
              className="w-44 h-32 md:w-52 md:h-36 drop-shadow-xs select-none"
              viewBox="0 0 200 150"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              {/* Bars */}
              <rect x="25" y="105" width="22" height="35" rx="5" fill="#047857" fillOpacity="0.3" />
              <rect x="58" y="85" width="22" height="55" rx="5" fill="#047857" fillOpacity="0.5" />
              <rect x="91" y="60" width="22" height="80" rx="5" fill="#047857" fillOpacity="0.7" />
              <rect x="124" y="30" width="22" height="110" rx="5" fill="#047857" />
              {/* Upward curved arrow */}
              <path
                d="M20 120 C 65 110, 95 65, 140 25"
                stroke="#047857"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <polygon points="150,22 136,20 144,34" fill="#047857" />
            </svg>
          </div>

          {/* Right Search & Question Box */}
          <div className="flex-1 w-full space-y-3.5">
            <div className="flex items-center space-x-2">
              <div className="w-7 h-7 rounded-full bg-primary/15 text-primary flex items-center justify-center border border-primary/30 shrink-0">
                <Lightbulb className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-h2 font-semibold text-fg tracking-tight">
                  Hỏi Đáp Bằng Chứng Thị Trường (Hybrid RAG)
                </h2>
                <p className="text-caption text-muted">
                  Tìm kiếm từ khóa chính xác FTS5 kết hợp Vector ngữ nghĩa Gemini.
                </p>
              </div>
            </div>

            {/* Rounded Full Search Input & Button */}
            <div className="relative flex items-center w-full">
              <label htmlFor="market-rag-search" className="sr-only">
                Nội dung câu hỏi phân tích thị trường
              </label>
              <Search className="w-4 h-4 text-muted absolute left-4 pointer-events-none" />
              <input
                id="market-rag-search"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                placeholder="Quy mô thị trường TMĐT Việt Nam và tác động của MOQ đến vốn..."
                className="w-full pl-11 pr-32 py-3 rounded-full bg-surface border border-border text-body text-fg placeholder-muted focus:outline-none focus:border-primary shadow-xs transition-all font-sans"
              />
              <button
                onClick={() => handleSearch()}
                disabled={isSearching}
                className="absolute right-1.5 px-5 py-2 rounded-full bg-primary hover:opacity-90 text-white font-semibold text-caption transition-all shadow-xs flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer focus-ring"
              >
                {isSearching ? (
                  <span>Đang tra...</span>
                ) : (
                  <>
                    <span>Tra cứu</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>

            {/* Quick Suggestion Chips */}
            <div className="flex flex-wrap items-center gap-2 pt-1 text-caption">
              <span className="text-muted text-caption font-medium flex items-center space-x-1">
                <span>Gợi ý nhanh:</span>
                <Sparkles className="w-3 h-3 text-primary" />
              </span>
              {samplePrompts.map((p, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    setQuery(p);
                    handleSearch(p);
                  }}
                  className="text-caption px-3.5 py-1.5 rounded-full bg-surface text-fg border border-border hover:border-primary hover:text-primary transition-all cursor-pointer shadow-xs truncate max-w-xs focus-ring"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* RAG Results Display */}
      {ragResult && (
        <div className="space-y-4">
          {/* AI Synthesis Box */}
          <Card className="space-y-3">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center space-x-2">
                <span className="text-caption font-semibold text-primary font-mono uppercase tracking-wider flex items-center space-x-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Tổng hợp phân tích AI (5 bước chuẩn hóa):</span>
                </span>
              </div>
              <span className="text-caption font-mono px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 font-semibold">
                {ragResult.model_id}
              </span>
            </div>

            <div className="text-body text-fg leading-relaxed whitespace-pre-line space-y-2 font-sans">
              {ragResult.synthesis}
            </div>
          </Card>

          {/* Evidence Cards */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-caption font-semibold text-fg uppercase tracking-wider flex items-center space-x-1.5">
                <Database className="w-3.5 h-3.5 text-primary" />
                <span>Bằng chứng nguồn trích xuất ({ragResult.chunks.length} đoạn):</span>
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
                        <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-full bg-info/10 text-info border border-info/20">
                          {c.provenance}
                        </span>
                      )}
                    </div>
                    <span className="text-caption font-mono text-muted tabular-nums">
                      RRF: {c.rrf_score.toFixed(4)}
                    </span>
                  </div>

                  <p className="text-fg italic border-l-2 border-primary/60 pl-3 my-2 leading-relaxed">
                    "{c.content}"
                  </p>

                  <div className="flex items-center justify-between text-caption text-muted pt-1 border-t border-border/60">
                    <span className="truncate max-w-[200px]" title={c.filename}>
                      📄 {c.filename}
                    </span>
                    <span className="text-caption uppercase font-mono px-2 py-0.5 rounded-full bg-bg text-muted border border-border">
                      Trang {c.page_number}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Upload Document to Data Hub Bar */}
      <Card className="flex flex-col sm:flex-row items-center justify-between gap-3 text-caption">
        <div className="flex items-center space-x-2.5">
          <UploadCloud className="w-5 h-5 text-primary shrink-0" />
          <div>
            <span className="font-semibold text-fg">
              Nạp thêm tài liệu thị trường vào Data Hub:
            </span>
            <p className="text-muted text-caption">
              Hỗ trợ định dạng PDF báo cáo ngành, nghiên cứu thị trường (tự động phân đoạn và đánh chỉ mục FTS5 + Vector).
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2.5 shrink-0">
          <input
            type="file"
            accept=".pdf,.txt"
            id="file-upload-input"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="text-caption text-muted file:mr-2 file:py-1.5 file:px-3 file:rounded-button file:border file:border-border file:text-caption file:bg-bg file:text-fg hover:file:bg-surface cursor-pointer"
          />
          <Button
            variant="primary"
            size="sm"
            onClick={handleUpload}
            disabled={!file || isUploading}
            isLoading={isUploading}
          >
            {isUploading ? 'Đang nạp...' : 'Tải lên'}
          </Button>
        </div>
      </Card>
      {uploadStatus && (
        <div className="text-caption font-mono text-muted px-2">
          {uploadStatus}
        </div>
      )}
    </div>
  );
};
