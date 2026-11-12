import React, { useState } from 'react';
import { api } from '../../services/api';
import { RAGQueryResponse } from '../../types';
import { useToast } from '../../context/ToastContext';
import {
  Search,
  UploadCloud,
  FileText,
  Database,
  ExternalLink,
  Sparkles,
  Layers,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Tag,
  ArrowRight,
} from 'lucide-react';

export const MarketHubView: React.FC = () => {
  const { showToast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string>('');
  const [isUploading, setIsUploading] = useState<boolean>(false);

  const [query, setQuery] = useState<string>('Quy mô thị trường TMĐT Việt Nam và tác động của MOQ đến vốn');
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [ragResult, setRagResult] = useState<RAGQueryResponse | null>(null);
  const [hasSearched, setHasSearched] = useState<boolean>(false);

  const samplePrompts = [
    'Quy mô thị trường thương mại điện tử B2C Việt Nam năm 2025',
    'Ràng buộc vốn lưu động khi nhà cung cấp yêu cầu MOQ lớn',
    'Khó khăn tiếp cận tài chính của SME và shop bán lẻ TMĐT',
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
    setHasSearched(true);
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
      {/* Search & Q&A Box */}
      <div className="p-5 rounded-2xl border transition-colors glass-panel bg-white border-slate-200 dark:bg-[#111827] dark:border-slate-800/80 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center space-x-2">
            <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50 tracking-tight">
                Hỏi Đáp Bằng Chứng Thị Trường (Hybrid RAG)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tìm kiếm từ khóa chính xác FTS5 (BM25) kết hợp Vector Ngữ nghĩa Gemini 001 qua thuật toán RRF.
              </p>
            </div>
          </div>
        </div>

        {/* Input & Search Bar */}
        <div className="relative flex items-center mt-3">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            placeholder="Nhập câu hỏi tra cứu bằng chứng thị trường, khách hàng hoặc nhà cung cấp..."
            className="w-full pl-10 pr-28 py-3 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 placeholder-slate-400 dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100 dark:placeholder-slate-500 text-xs focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all font-sans"
          />
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5" />
          <button
            onClick={() => handleSearch()}
            disabled={isSearching}
            className="absolute right-2 px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs transition-all shadow-md flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer"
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

        {/* Sample Prompts */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-slate-500 font-medium">Gợi ý câu hỏi:</span>
          {samplePrompts.map((p, idx) => (
            <button
              key={idx}
              onClick={() => {
                setQuery(p);
                handleSearch(p);
              }}
              className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 dark:bg-white/[0.05] dark:hover:bg-white/[0.1] dark:text-slate-300 dark:border-white/[0.08] transition-colors cursor-pointer truncate max-w-xs"
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {/* RAG Results Display */}
      {ragResult && (
        <div className="space-y-4">
          {/* AI Synthesis Box */}
          <div className="p-5 rounded-2xl border glass-panel bg-white border-slate-200 dark:bg-[#111827] dark:border-slate-800/80 space-y-3 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.06] pb-3">
              <div className="flex items-center space-x-2">
                <span className="text-xs font-bold text-indigo-400 font-mono uppercase tracking-wider flex items-center space-x-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Tổng hợp phân tích AI (5 bước chuẩn hóa):</span>
                </span>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                {ragResult.model_id}
              </span>
            </div>

            <div className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line space-y-2 font-sans">
              {ragResult.synthesis}
            </div>
          </div>

          {/* Evidence Cards */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider flex items-center space-x-1.5">
                <Database className="w-3.5 h-3.5 text-emerald-400" />
                <span>Bằng chứng nguồn trích xuất ({ragResult.chunks.length} đoạn):</span>
              </h4>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {ragResult.chunks.map((c, idx) => (
                <div
                  key={c.chunk_id || idx}
                  className="p-4 rounded-xl border border-slate-200 bg-white text-slate-800 dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-200 text-xs space-y-2 hover:border-emerald-500/30 transition-all shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center space-x-1.5 flex-wrap">
                      <span className="font-mono font-bold text-[11px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                        [{c.chunk_id || `MKT-00${idx + 1}`}]
                      </span>
                      {c.data_label && (
                        <span className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded border font-semibold ${
                          c.data_label === 'actual'
                            ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20'
                            : c.data_label === 'synthetic'
                            ? 'bg-purple-500/10 text-purple-300 border-purple-500/20'
                            : 'bg-amber-500/10 text-amber-300 border-amber-500/20'
                        }`}>
                          {c.data_label}
                        </span>
                      )}
                      {c.provenance && (
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-300 border border-blue-500/20">
                          {c.provenance}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-mono text-slate-400">
                      RRF: {c.rrf_score.toFixed(4)}
                    </span>
                  </div>

                  <p className="text-slate-700 dark:text-slate-300 italic border-l-2 border-emerald-500/50 pl-3 my-2 leading-relaxed">
                    "{c.content}"
                  </p>

                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-white/[0.04]">
                    <span className="truncate max-w-[200px]" title={c.filename}>
                      📄 {c.filename}
                    </span>
                    <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 dark:bg-white/[0.04] dark:text-slate-400">
                      Trang {c.page_number}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Polite Empty State if no result after searching */}
      {hasSearched && ragResult && ragResult.chunks.length === 0 && (
        <div className="p-8 text-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 text-slate-800 dark:border-white/10 dark:bg-slate-900/40 dark:text-slate-200 text-xs space-y-2">
          <HelpCircle className="w-8 h-8 text-amber-400 mx-auto" />
          <h4 className="font-bold text-slate-900 dark:text-slate-200">Chưa đủ dữ liệu trong Data Hub</h4>
          <p className="text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
            Hệ thống không tìm thấy đoạn dữ liệu nào khớp với câu hỏi. Bạn có thể tải lên thêm tài liệu báo cáo hoặc báo giá bên dưới.
          </p>
        </div>
      )}

      {/* Upload New Document Panel */}
      <div className="p-4 rounded-xl border border-slate-200 bg-slate-100/80 dark:border-slate-800 dark:bg-slate-900/60 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
        <div className="flex items-center space-x-2.5">
          <UploadCloud className="w-4 h-4 text-emerald-400 shrink-0" />
          <div>
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              Bổ sung tài liệu vào Data Hub:
            </span>
            <span className="text-slate-500 dark:text-slate-400 text-[11px] ml-1 hidden sm:inline">
              Hỗ trợ PDF (lớp chữ), Excel (.xlsx), CSV, Text (.txt, .md).
            </span>
          </div>
        </div>

        <div className="flex items-center space-x-2 w-full sm:w-auto">
          <input
            type="file"
            accept=".pdf,.xlsx,.xls,.csv,.txt,.md"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="text-[11px] text-slate-500 dark:text-slate-400 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border file:border-slate-200 dark:file:border-slate-700 file:text-[11px] file:font-semibold file:bg-slate-200 file:text-slate-800 hover:file:bg-slate-300 dark:file:bg-slate-800 dark:file:text-slate-200 dark:hover:file:bg-slate-700 cursor-pointer"
          />
          <button
            onClick={handleUpload}
            disabled={!file || isUploading}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs transition-colors shrink-0 disabled:opacity-40 cursor-pointer"
          >
            {isUploading ? 'Đang nạp...' : 'Nạp tệp'}
          </button>
        </div>
      </div>
      {uploadStatus && (
        <p className="text-[11px] font-mono text-emerald-400 px-2">{uploadStatus}</p>
      )}
    </div>
  );
};
