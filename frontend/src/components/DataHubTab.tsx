import React, { useState, useEffect } from 'react';
import { Workspace, DocumentSource } from '../types';
import { api } from '../services/api';

interface Props {
  currentWorkspace: Workspace | null;
}

export const DataHubTab: React.FC<Props> = ({ currentWorkspace }) => {
  const [sources, setSources] = useState<DocumentSource[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fetchSources = async () => {
    if (!currentWorkspace) return;
    try {
      const list = await api.getSources(currentWorkspace.id);
      setSources(list);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchSources();
  }, [currentWorkspace?.id]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentWorkspace) return;

    setUploading(true);
    setUploadError(null);
    setSuccessMsg(null);

    try {
      const created = await api.uploadSource(currentWorkspace.id, file);
      setSuccessMsg(`Đã tải lên và lập chỉ mục thành công: ${created.name} (${created.char_count} ký tự)`);
      fetchSources();
    } catch (err: any) {
      setUploadError(err.message || 'Lỗi tải tệp lên');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Info */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Quản lý Nguồn Dữ Liệu & Chỉ Mục RAG</h2>
          <p className="text-xs text-slate-500 mt-1">
            Tài liệu tải lên được phân đoạn, sinh embedding và lưu trữ phân lập theo workspace ({currentWorkspace?.name}).
          </p>
        </div>

        {/* Upload Button */}
        <div>
          <label className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer transition-colors shadow-xs">
            <span>{uploading ? 'Đang trích xuất & lập chỉ mục...' : '+ Tải tài liệu lên'}</span>
            <input
              type="file"
              accept=".txt,.csv,.pdf,.xlsx"
              onChange={handleFileUpload}
              disabled={uploading || !currentWorkspace}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {/* Disclaimers & Notifications */}
      {uploadError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs p-3.5 rounded-lg flex items-center justify-between">
          <span>{uploadError}</span>
          <button onClick={() => setUploadError(null)} className="font-bold cursor-pointer">&times;</button>
        </div>
      )}

      {successMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs p-3.5 rounded-lg flex items-center justify-between">
          <span>{successMsg}</span>
          <button onClick={() => setSuccessMsg(null)} className="font-bold cursor-pointer">&times;</button>
        </div>
      )}

      <div className="bg-amber-50 border border-amber-200 text-amber-800 text-xs p-3.5 rounded-lg flex items-start gap-2.5">
        <span className="font-bold text-amber-900 text-sm">⚠</span>
        <div>
          <span className="font-semibold">Lưu ý kỹ thuật:</span> Hệ thống chỉ trích xuất trực tiếp từ <strong>text layer</strong> của các tệp TXT, CSV, PDF và bảng tính XLSX. 
          Chưa hỗ trợ OCR scan; ảnh chụp văn bản hoặc PDF dạng quét sẽ không có chữ và được cảnh báo rõ ràng.
        </div>
      </div>

      {/* Sources Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 border-b border-slate-200 flex justify-between items-center bg-slate-50">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Danh sách tài liệu đã lập chỉ mục ({sources.length})
          </h3>
          <button
            onClick={fetchSources}
            className="text-xs text-emerald-600 hover:text-emerald-700 font-medium cursor-pointer"
          >
            Làm mới
          </button>
        </div>

        {sources.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Chưa có tài liệu nào trong workspace này. Hãy tải lên tệp TXT, CSV, PDF hoặc XLSX để bắt đầu.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Tên nguồn / Tài liệu</th>
                  <th className="py-2.5 px-3 font-semibold">Định dạng</th>
                  <th className="py-2.5 px-3 font-semibold">Phiên bản</th>
                  <th className="py-2.5 px-3 font-semibold">Dung lượng text</th>
                  <th className="py-2.5 px-3 font-semibold">Trạng thái</th>
                  <th className="py-2.5 px-4 font-semibold">Ghi chú trích xuất</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sources.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-medium text-slate-900">
                      <div className="flex items-center gap-2">
                        <span className="text-slate-400">📄</span>
                        <span>{s.name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-3 uppercase text-slate-600 font-medium">{s.file_type}</td>
                    <td className="py-3 px-3 text-slate-500">{s.version_id}</td>
                    <td className="py-3 px-3 text-slate-600">
                      {s.char_count > 0 ? `${s.char_count.toLocaleString()} ký tự` : '0 ký tự'}
                      {s.page_count > 1 ? ` (${s.page_count} trang)` : ''}
                    </td>
                    <td className="py-3 px-3">
                      {s.status === 'completed' && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Sẵn sàng RAG
                        </span>
                      )}
                      {s.status === 'indexing' && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                          Đang phân đoạn...
                        </span>
                      )}
                      {s.status === 'pending' && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                          Chờ xử lý
                        </span>
                      )}
                      {s.status === 'error' && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                          Lỗi trích xuất
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-500 text-[11px]">
                      {s.ocr_disclaimer || 'Trích xuất text-layer'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Grounded Benchmark Reference Data */}
      <div className="bg-slate-50 p-5 rounded-xl border border-slate-200">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-3">
          Nguồn dữ liệu tham chiếu vĩ mô tích hợp sẵn (Data Hub Service)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="p-3 bg-white rounded-lg border border-slate-200">
            <div className="font-semibold text-slate-800">Bộ Công Thương — Sách trắng TMĐT 2023</div>
            <p className="text-slate-500 text-[11px] mt-1">
              Quy mô thị trường B2C Việt Nam đạt 20.5 tỷ USD; tốc độ tăng trưởng 25%/năm; chi tiêu bình quân 300 USD/người.
            </p>
          </div>
          <div className="p-3 bg-white rounded-lg border border-slate-200">
            <div className="font-semibold text-slate-800">OECD — SME and Entrepreneurship Outlook 2024</div>
            <p className="text-slate-500 text-[11px] mt-1">
              Bình quân chu kỳ quay vòng tiền mặt 45-60 ngày; chi phí vốn vay ngắn hạn 8.5% - 11.2%/năm.
            </p>
          </div>
          <div className="p-3 bg-white rounded-lg border border-slate-200">
            <div className="font-semibold text-slate-800">Flexport Asia-Vietnam Freight Index</div>
            <p className="text-slate-500 text-[11px] mt-1">
              Cước vận tải đường biển Trung Quốc - Cát Lái/Hải Phòng bình quân 850-1,200 USD/FEU, thời gian 5-9 ngày.
            </p>
          </div>
          <div className="p-3 bg-white rounded-lg border border-slate-200">
            <div className="font-semibold text-slate-800">FiinGroup E-Commerce Seller Risk Report</div>
            <p className="text-slate-500 text-[11px] mt-1">
              Tỷ lệ hoàn hàng COD ngành thời trang/phụ kiện 12.8%; chi phí lưu kho chiếm 4.2% GMV.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
