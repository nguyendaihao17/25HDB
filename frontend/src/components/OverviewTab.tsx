import React, { useEffect, useState } from 'react';
import { ChartPayload } from '../types';
import { api } from '../services/api';
import { ChartRenderer } from './ChartRenderer';

interface Props {
  onSwitchTab: (tab: string) => void;
}

export const OverviewTab: React.FC<Props> = ({ onSwitchTab }) => {
  const [macroChart, setMacroChart] = useState<ChartPayload | null>(null);
  const [loadingChart, setLoadingChart] = useState(false);

  useEffect(() => {
    async function loadChart() {
      setLoadingChart(true);
      try {
        const data = await api.getEcommerceGrowthChart();
        setMacroChart(data);
      } catch (e) {
        console.error('Không thể nạp biểu đồ vĩ mô', e);
      } finally {
        setLoadingChart(false);
      }
    }
    loadChart();
  }, []);

  return (
    <div className="space-y-6">
      {/* Hero Invariants Banner */}
      <div className="bg-gradient-to-r from-emerald-900 via-emerald-800 to-slate-900 text-white rounded-2xl p-6 sm:p-8 shadow-sm">
        <div className="max-w-3xl">
          <span className="text-xs uppercase tracking-wider font-semibold text-emerald-300 bg-emerald-950/60 px-3 py-1 rounded-full border border-emerald-700/50">
            Nguyên tắc cốt lõi VIETBIZ GENESIS
          </span>
          <h2 className="text-2xl sm:text-3xl font-bold mt-3 tracking-tight">
            AI Đọc & Truy Xuất • Code Tính Toán • Người Dùng Quyết Định
          </h2>
          <p className="text-sm sm:text-base text-slate-300 mt-2.5 leading-relaxed">
            Hệ thống hỗ trợ quyết định kinh doanh dành riêng cho SME thương mại điện tử Việt Nam.
            Gemini tìm kiếm dữ kiện có trích dẫn; MORPHOS xác định dòng tiền bằng số nguyên VND; 
            AI tuyệt đối không tự phê duyệt, không tự chuyển khoản hay vay vốn.
          </p>
        </div>

        {/* 3 Pillars */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6 pt-6 border-t border-emerald-700/40">
          <div className="bg-emerald-950/40 p-4 rounded-xl border border-emerald-700/30">
            <div className="text-emerald-400 font-bold text-sm flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              1. RAG & Gemini API Thật
            </div>
            <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
              Truy xuất dữ liệu phân tách theo từng workspace. Trích dẫn số trang, vị trí dòng, đoạn trích thực tế.
            </p>
          </div>

          <div className="bg-emerald-950/40 p-4 rounded-xl border border-emerald-700/30">
            <div className="text-emerald-400 font-bold text-sm flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              2. MORPHOS Engine (VND integer)
            </div>
            <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
              Mô phỏng dòng tiền cùng ngày (trả trước nhận hàng), chi phí vốn ẩn, kiểm tra ràng buộc MOQ và vốn lưu động.
            </p>
          </div>

          <div className="bg-emerald-950/40 p-4 rounded-xl border border-emerald-700/30">
            <div className="text-emerald-400 font-bold text-sm flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              3. Human-in-the-Loop
            </div>
            <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
              Báo giá được trích xuất phải gắn nhãn unconfirmed. Người dùng xác nhận dữ liệu; AI không bao giờ tự đưa ra quyết định.
            </p>
          </div>
        </div>
      </div>

      {/* Grid: Macro Chart & Quick Flow */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Real Macro Data Chart */}
        <div className="lg:col-span-2">
          {loadingChart ? (
            <div className="bg-white p-8 rounded-xl border border-slate-200 text-center text-sm text-slate-500">
              Đang nạp dữ liệu thống kê TMĐT Việt Nam...
            </div>
          ) : macroChart ? (
            <ChartRenderer payload={macroChart} />
          ) : null}
        </div>

        {/* Action Shortcuts */}
        <div className="space-y-4">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Quy trình vận hành chuẩn</h3>
            <ol className="space-y-3 text-xs text-slate-600">
              <li className="flex gap-2.5">
                <span className="flex-shrink-0 w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center text-[11px]">
                  1
                </span>
                <div>
                  <span className="font-semibold text-slate-800">Tải tài liệu</span> (TXT, CSV, PDF, XLSX). Trích xuất text layer và lập chỉ mục pgvector.
                </div>
              </li>
              <li className="flex gap-2.5">
                <span className="flex-shrink-0 w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center text-[11px]">
                  2
                </span>
                <div>
                  <span className="font-semibold text-slate-800">Đặt câu hỏi nghiên cứu</span>. Trợ lý tra cứu dữ liệu workspace và trả lời kèm bằng chứng citation.
                </div>
              </li>
              <li className="flex gap-2.5">
                <span className="flex-shrink-0 w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center text-[11px]">
                  3
                </span>
                <div>
                  <span className="font-semibold text-slate-800">Trích xuất & duyệt báo giá</span>. Con người kiểm tra đơn giá, MOQ, điều khoản thanh toán.
                </div>
              </li>
              <li className="flex gap-2.5">
                <span className="flex-shrink-0 w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center text-[11px]">
                  4
                </span>
                <div>
                  <span className="font-semibold text-slate-800">Mô phỏng MORPHOS</span>. Đánh giá tính khả thi dòng tiền, thâm hụt vốn và điều kiện thương lượng.
                </div>
              </li>
            </ol>

            <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col gap-2">
              <button
                onClick={() => onSwitchTab('research')}
                className="w-full py-2 px-3 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer text-center"
              >
                Mở Trợ lý Nghiên cứu Copilot &rarr;
              </button>
              <button
                onClick={() => onSwitchTab('morphos')}
                className="w-full py-2 px-3 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer text-center"
              >
                Mở Mô phỏng Dòng tiền MORPHOS &rarr;
              </button>
            </div>
          </div>

          {/* Model Scope Card */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs text-slate-600 space-y-2">
            <div className="font-semibold text-slate-800">Giới hạn phạm vi mô hình (MVP):</div>
            <ul className="list-disc pl-4 space-y-1">
              <li>1 SKU, 1 nhà cung cấp cho mỗi kế hoạch.</li>
              <li>Nhóm mua chung: 2 đến 6 doanh nghiệp.</li>
              <li>Chi phí vốn tín dụng thương mại ẩn: công thức chuẩn 360 ngày.</li>
              <li>Chưa hỗ trợ OCR scan; chỉ nhận văn bản có text-layer rõ ràng.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
