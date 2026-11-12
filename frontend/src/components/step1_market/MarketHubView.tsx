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
  Lightbulb,
} from 'lucide-react';

export const MarketHubView: React.FC = () => {
  const { showToast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string>('');
  const [isUploading, setIsUploading] = useState<boolean>(false);

  const [query, setQuery] = useState<string>('Quy mô thị trường TMĐT Việt Nam và tác động của MOQ đến vốn...');
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [ragResult, setRagResult] = useState<RAGQueryResponse | null>(null);
  const [hasSearched, setHasSearched] = useState<boolean>(false);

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
      {/* Hero Search Card (theo mẫu image_6c0d48.jpg) */}
      <div className="rounded-3xl border transition-colors bg-gradient-to-r from-emerald-100/70 via-teal-50/40 to-white dark:from-emerald-950/30 dark:via-[#111922] dark:to-[#111922] border-emerald-100/90 dark:border-slate-800 p-6 md:p-8 shadow-xs relative overflow-hidden">
        <div className="flex flex-col md:flex-row items-center gap-6 md:gap-8">
          {/* Left Growth Graphic Illustration */}
          <div className="hidden sm:flex items-center justify-center shrink-0">
            <svg
              className="w-44 h-32 md:w-52 md:h-36 drop-shadow-sm select-none"
              viewBox="0 0 200 150"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              {/* Bars */}
              <rect x="25" y="105" width="22" height="35" rx="5" fill="#10B981" fillOpacity="0.4" />
              <rect x="58" y="85" width="22" height="55" rx="5" fill="#10B981" fillOpacity="0.6" />
              <rect x="91" y="60" width="22" height="80" rx="5" fill="#10B981" fillOpacity="0.8" />
              <rect x="124" y="30" width="22" height="110" rx="5" fill="#047857" />
              {/* Upward curved arrow */}
              <path
                d="M20 120 C 65 110, 95 65, 140 25"
                stroke="#047857"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
              <polygon points="150,22 136,20 144,34" fill="#047857" />
            </svg>
          </div>

          {/* Right Search & Question Box */}
          <div className="flex-1 w-full space-y-3.5">
            <div className="flex items-center space-x-2">
              <div className="w-7 h-7 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center border border-emerald-500/30 shrink-0">
                <Lightbulb className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                  Hỏi Đáp Bằng Chứng Thị Trường (Hybrid RAG)
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Tìm kiếm từ khóa chính xác, kết hợp Vector Ngữ nghĩa Gemini 001.
                </p>
              </div>
            </div>

            {/* Rounded Full Search Input & Button */}
            <div className="relative flex items-center w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-4 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                placeholder="Quy mô thị trường TMĐT Việt Nam và tác động của MOQ đến vốn..."
                className="w-full pl-11 pr-32 py-3 rounded-full bg-white dark:bg-slate-950 border border-slate-200/90 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 shadow-2xs transition-all font-sans"
              />
              <button
                onClick={() => handleSearch()}
                disabled={isSearching}
                className="absolute right-1.5 px-5 py-2 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-xs transition-all shadow-sm flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer"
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
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              <span className="text-slate-600 dark:text-slate-400 text-xs font-medium flex items-center space-x-1">
                <span>Gợi ý nhanh:</span>
                <Sparkles className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
              </span>
              {samplePrompts.map((p, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    setQuery(p);
                    handleSearch(p);
                  }}
                  className="text-xs px-3.5 py-1.5 rounded-full bg-white/90 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700 hover:border-emerald-400 hover:bg-emerald-50 dark:hover:bg-slate-700 transition-all cursor-pointer shadow-2xs truncate max-w-xs"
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
          <div className="p-5 rounded-2xl border glass-panel bg-white border-slate-200 dark:bg-[#111922] dark:border-slate-800 space-y-3 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 font-mono uppercase tracking-wider flex items-center space-x-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Tổng hợp phân tích AI (5 bước chuẩn hóa):</span>
                </span>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 font-semibold">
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
                <Database className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Bằng chứng nguồn trích xuất ({ragResult.chunks.length} đoạn):</span>
              </h4>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {ragResult.chunks.map((c, idx) => (
                <div
                  key={c.chunk_id || idx}
                  className="p-4 rounded-xl border border-slate-200 bg-white text-slate-800 dark:border-slate-800 dark:bg-[#111922] dark:text-slate-200 text-xs space-y-2 hover:border-emerald-500/40 transition-all shadow-2xs"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center space-x-1.5 flex-wrap">
                      <span className="font-mono font-bold text-[11px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                        [{c.chunk_id || `MKT-00${idx + 1}`}]
                      </span>
                      {c.data_label && (
                        <span className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded border font-semibold ${
                          c.data_label === 'actual'
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
                            : c.data_label === 'synthetic'
                            ? 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20'
                            : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20'
                        }`}>
                          {c.data_label}
                        </span>
                      )}
                      {c.provenance && (
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20">
                          {c.provenance}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-mono text-slate-400">
                      RRF: {c.rrf_score.toFixed(4)}
                    </span>
                  </div>

                  <p className="text-slate-700 dark:text-slate-300 italic border-l-2 border-emerald-500/60 pl-3 my-2 leading-relaxed">
                    "{c.content}"
                  </p>

                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                    <span className="truncate max-w-[200px]" title={c.filename}>
                      📄 {c.filename}
                    </span>
                    <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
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
      <div className="p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111922] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs shadow-2xs">
        <div className="flex items-center space-x-2.5">
          <UploadCloud className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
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
            className="text-[11px] text-slate-500 dark:text-slate-400 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border file:border-slate-200 dark:file:border-slate-700 file:text-[11px] file:font-semibold file:bg-slate-100 file:text-slate-800 hover:file:bg-slate-200 dark:file:bg-slate-800 dark:file:text-slate-200 cursor-pointer"
          />
          <button
            onClick={handleUpload}
            disabled={!file || isUploading}
            className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-medium text-xs transition-colors shrink-0 disabled:opacity-40 cursor-pointer"
          >
            {isUploading ? 'Đang nạp...' : 'Nạp tệp'}
          </button>
        </div>
      </div>
      {uploadStatus && (
        <p className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 px-2">{uploadStatus}</p>
      )}
    </div>
  );
};
