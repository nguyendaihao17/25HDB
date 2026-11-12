import React, { useState } from 'react';
import { api } from '../../services/api';
import { RAGQueryResponse } from '../../types';

export const MarketHubView: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string>('');
  const [isUploading, setIsUploading] = useState<boolean>(false);

  const [query, setQuery] = useState<string>('Nhu cầu hộp carton sóng E đóng gói hàng TMĐT tại TP.HCM');
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [ragResult, setRagResult] = useState<RAGQueryResponse | null>(null);

  const handleUpload = async () => {
    if (!file) return;
    setIsUploading(true);
    setUploadStatus('Đang tải lên, chia đoạn và tạo vector nhúng...');
    try {
      const res = await api.uploadDocument(file);
      setUploadStatus(
        `Thành công! Đã tạo ${res.chunks_created} đoạn từ "${res.filename}" (${res.page_count} trang). Mô hình: ${res.embedding_model}`
      );
    } catch (err: any) {
      setUploadStatus(`Thất bại: ${err.message}`);
    } finally {
      setIsUploading(false);
    }
  };

  const handleSearch = async () => {
    if (!query.trim()) return;
    setIsSearching(true);
    try {
      const res = await api.queryRag(query);
      setRagResult(res);
    } catch (err: any) {
      alert(`Lỗi truy vấn: ${err.message}`);
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Upload Box */}
      <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-sm">
        <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-2 flex items-center space-x-2">
          <span>📁</span>
          <span>Kho Dữ Liệu Thị Trường & Báo Giá (Data Hub)</span>
        </h2>
        <p className="text-xs text-slate-500 mb-4">
          Nạp tài liệu thực tế của doanh nghiệp (.PDF có chữ, .XLSX, .CSV, .TXT). Hệ thống chia đoạn và lập chỉ mục kết hợp BM25 (FTS5) + Vector Cosine.
        </p>

        <div className="flex flex-col sm:flex-row items-center gap-3">
          <input
            type="file"
            accept=".pdf,.xlsx,.xls,.csv,.txt,.md"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="text-xs text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100 cursor-pointer w-full sm:w-auto"
          />
          <button
            onClick={handleUpload}
            disabled={!file || isUploading}
            className="w-full sm:w-auto px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-md shadow-sm transition-colors disabled:opacity-50"
          >
            {isUploading ? 'Đang xử lý...' : 'Nạp vào Hệ thống RAG'}
          </button>
        </div>

        {uploadStatus && (
          <div className="mt-3 p-3 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-700 font-mono">
            {uploadStatus}
          </div>
        )}
      </div>

      {/* RAG Query Box */}
      <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-sm">
        <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-2 flex items-center space-x-2">
          <span>🔍</span>
          <span>Truy Vấn Bằng Chứng Hybrid RAG (BM25 + Cosine Vector + RRF)</span>
        </h2>
        <p className="text-xs text-slate-500 mb-4">
          Đặt câu hỏi để tìm kiếm bằng chứng thị trường, thông tin nhà cung cấp và rủi ro. AI trả lời theo cấu trúc 5 bước chuẩn hóa kèm trích dẫn nguồn xác thực.
        </p>

        <div className="flex gap-2 mb-4">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            placeholder="Nhập câu hỏi tìm kiếm bằng chứng thị trường..."
            className="flex-1 px-3 py-2 border border-slate-300 rounded-md text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          <button
            onClick={handleSearch}
            disabled={isSearching}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-md transition-colors disabled:opacity-50"
          >
            {isSearching ? 'Đang tìm...' : 'Truy vấn RAG'}
          </button>
        </div>

        {/* Results */}
        {ragResult && (
          <div className="space-y-4 pt-3 border-t border-slate-100">
            {/* 5-Step Synthesis */}
            <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-700">Tổng Hợp Phân Tích (5 Bước Chuẩn):</span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                  ragResult.data_status === 'CONDITIONAL' ? 'bg-amber-50 text-amber-700 border-amber-300' :
                  ragResult.data_status === 'REJECTED' ? 'bg-rose-50 text-rose-700 border-rose-300' :
                  'bg-slate-100 text-slate-700 border-slate-300'
                }`}>
                  Trạng thái: {ragResult.data_status}
                </span>
              </div>
              <div className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed font-sans">
                {ragResult.synthesis}
              </div>
            </div>

            {/* Grounded Citations */}
            {ragResult.citations.length > 0 && (
              <div>
                <h4 className="text-xs font-bold text-slate-700 mb-2">Trích Dẫn Nguồn Bằng Chứng (Citations):</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {ragResult.citations.map((c) => (
                    <div key={c.source_id} className="p-3 bg-white rounded border border-slate-200 shadow-2xs text-xs">
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold text-emerald-700 font-mono text-[11px]">[{c.source_id}]</span>
                        <span className="text-[10px] text-slate-400">{c.access_date}</span>
                      </div>
                      <div className="font-semibold text-slate-800 text-[11px] mb-1">{c.title}</div>
                      <div className="text-slate-600 text-[11px] italic bg-slate-50 p-1.5 rounded border border-slate-100">
                        "{c.snippet}"
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
