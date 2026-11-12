import React, { useState } from 'react';
import { api } from '../../services/api';
import { MorphosEvaluationResponse, CounterfactualResult } from '../../types';
import { useToast } from '../../context/ToastContext';
import {
  Wrench,
  AlertOctagon,
  Copy,
  Download,
  MessageSquare,
  Sparkles,
  X,
  FileText,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface BarrierDiagnosisPanelProps {
  morphosResponse: MorphosEvaluationResponse | null;
  rawPlanRequest: any;
}

export const BarrierDiagnosisPanel: React.FC<BarrierDiagnosisPanelProps> = ({
  morphosResponse,
  rawPlanRequest,
}) => {
  const { showToast } = useToast();
  const [counterfactual, setCounterfactual] = useState<CounterfactualResult | null>(null);
  const [isSolving, setIsSolving] = useState<boolean>(false);
  const [showNegotiationModal, setShowNegotiationModal] = useState<boolean>(false);

  if (!morphosResponse) return null;

  const handleComputeCounterfactual = async () => {
    setIsSolving(true);
    try {
      const res = await api.getCounterfactual(rawPlanRequest);
      setCounterfactual(res);
      showToast('Đã tính toán xong 4 đòn bẩy tháo gỡ rào cản!', 'success');
    } catch (e: any) {
      showToast(`Lỗi giải toán phản thực: ${e.message}`, 'error');
    } finally {
      setIsSolving(false);
    }
  };

  const isRejected = morphosResponse.status === 'REJECTED';
  const isConditional = morphosResponse.status === 'CONDITIONAL';

  // Thư đàm phán gửi nhà cung cấp
  const generateNegotiationDraft = () => {
    const sku = rawPlanRequest?.sku || 'BOX-CARTON-01';
    const name = rawPlanRequest?.product_name || 'Hộp carton đóng gói TMĐT';
    const qty = rawPlanRequest?.quantity || 1000;
    const unit = rawPlanRequest?.unit || 'hộp';

    return `Kính gửi: Bộ phận Kinh doanh / Ban Giám Đốc Xưởng Cung Cấp,

Chúng tôi rất quan tâm và trân trọng báo giá cho sản phẩm ${name} (Mã SKU: ${sku}) với quy mô đơn hàng ${qty.toLocaleString()} ${unit}.

Qua bước rà soát dòng tiền vận hành nội bộ, chúng tôi mong muốn đồng hành lâu dài cùng Quý xưởng và xin đề xuất một trong hai phương án hợp tác tối ưu như sau:

1. PHƯƠNG ÁN A (Điều chỉnh lịch thanh toán):
- Đợt 1 (Ngày 0): Thanh toán đặt cọc 35.000.000 VND theo đúng quy trình.
- Đợt 2: Đề xuất gia hạn thanh toán sau Ngày 17 (thay vì Ngày 14) để khớp với chu kỳ đối soát công nợ từ các sàn TMĐT.

2. PHƯƠNG ÁN B (Thanh toán 100% trả ngay tại Ngày 0):
- Nếu Quý xưởng hỗ trợ chính sách chiết khấu trả ngay với tổng giá trị hợp đồng là 60.000.000 VND, công ty chúng tôi sẵn sàng giải ngân toàn bộ 100% ngay khi ký hợp đồng.

Rất mong nhận được phản hồi quý báu từ Quý công ty để hai bên sớm hoàn tất thủ tục đặt hàng.

Trân trọng cảm ơn,
Đội ngũ Thu mua & Quản lý Chuỗi cung ứng`;
  };

  const handleCopyNegotiation = () => {
    const text = generateNegotiationDraft();
    navigator.clipboard.writeText(text);
    showToast('Đã sao chép nội dung thư đàm phán vào bộ nhớ tạm!', 'success');
  };

  const handleExportMarkdown = () => {
    const content = `# BÁO CÁO THẨM ĐỊNH DÒNG TIỀN & PHƯƠNG ÁN NHẬP HÀNG
**Hệ thống:** VIETBIZ GENESIS (Mô-đun MORPHOS)
**Mã sản phẩm:** ${rawPlanRequest?.sku || 'BOX-CARTON-01'}
**Tên sản phẩm:** ${rawPlanRequest?.product_name || 'Hộp bao bì carton đóng gói TMĐT'}
**Trạng thái thẩm định:** ${morphosResponse.status}
**Thời gian xuất:** ${new Date().toLocaleString('vi-VN')}

---

### 1. THÔNG SỐ PHƯƠNG ÁN
- Số lượng đặt: ${rawPlanRequest?.quantity?.toLocaleString()} ${rawPlanRequest?.unit || 'hộp'} (MOQ: ${rawPlanRequest?.moq?.toLocaleString()})
- Đơn giá: ${rawPlanRequest?.base_unit_price_vnd?.toLocaleString()} VND
- Tổng giá trị tiền hàng: ${morphosResponse.merchandise_subtotal_vnd?.toLocaleString()} VND
- Tổng tiền trả theo lịch: ${morphosResponse.total_scheduled_payment_vnd?.toLocaleString()} VND

### 2. KẾT LUẬN & RÀO CẢN
${morphosResponse.violations.map((v) => `- [VI PHẠM] ${v}`).join('\n') || '- Không có vi phạm quy định cơ bản.'}
${morphosResponse.conditional_notes.map((c) => `- [ĐIỀU KIỆN RÀNG BUỘC] ${c}`).join('\n')}

### 3. ĐỌN BẨY ĐIỀU CHỈNH ĐỊNH LƯỢNG (COUNTERFACTUAL LEVERS)
${counterfactual?.recommended_adjustments?.map((a) => `#### ${a.option_id}: ${a.lever}\n${a.description_vi}`).join('\n\n') || '- Chưa chạy giải toán phản thực.'}

---
*Báo cáo do Động cơ MORPHOS tính toán trên đơn vị VND nguyên đồng. AI chỉ giải thích bằng chứng, không thay thế quyết định của chủ doanh nghiệp.*`;

    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Bao_Cao_Tham_Dinh_${rawPlanRequest?.sku || 'VIETBIZ'}.md`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Đã tải xuống Báo cáo Thẩm định Markdown!', 'success');
  };

  return (
    <div className="p-6 rounded-2xl border transition-colors bg-white border-slate-200 dark:bg-[#0F1622] dark:border-slate-800 dark:border-t-slate-700/60 flex flex-col justify-between space-y-4 shadow-fintech">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div>
          <div className="flex items-center space-x-2">
            <span className="p-1.5 rounded-lg bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/20">
              <Wrench className="w-4 h-4" />
            </span>
            <h3 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-100 uppercase">
              Nguyên Nhân Rào Cản &amp; Điều Kiện Cần Điều Chỉnh
            </h3>
          </div>
          <p className="text-sm font-normal text-slate-600 dark:text-slate-300 mt-1">
            Bộ giải phản thực (Counterfactual Solver) tính toán định lượng các đòn bẩy tháo gỡ điểm thâm hụt tiền mặt.
          </p>
        </div>

        <button
          onClick={handleComputeCounterfactual}
          disabled={isSolving}
          className="px-3.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-100 dark:border-slate-700 border font-semibold text-xs transition-all flex items-center space-x-1.5 shadow-xs disabled:opacity-50 cursor-pointer self-start sm:self-auto"
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
          <span>{isSolving ? 'Đang giải...' : 'Giải 4 Đòn Bẩy'}</span>
        </button>
      </div>

      {/* Rào cản vi phạm */}
      {isRejected && (
        <div className="p-3.5 bg-rose-500/15 border border-rose-500/30 rounded-xl text-xs space-y-1.5">
          <div className="font-bold text-rose-700 dark:text-rose-300 flex items-center space-x-1.5">
            <AlertOctagon className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>RÀO CẢN VI PHẠM (TRẠNG THÁI REJECTED):</span>
          </div>
          <ul className="list-disc pl-5 space-y-1 text-slate-700 dark:text-slate-300 text-xs">
            {morphosResponse.violations.map((v, idx) => (
              <li key={idx}>{v}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Điều kiện ràng buộc nếu CONDITIONAL */}
      {isConditional && (
        <div className="p-3.5 bg-amber-500/15 border border-amber-500/30 rounded-xl text-xs space-y-1.5">
          <div className="font-bold text-amber-700 dark:text-amber-300 flex items-center space-x-1.5">
            <span>⚠️</span>
            <span>ĐIỀU KIỆN RÀNG BUỘC (TRẠNG THÁI CONDITIONAL):</span>
          </div>
          <ul className="list-disc pl-5 space-y-1 text-slate-700 dark:text-slate-300 text-xs">
            {morphosResponse.conditional_notes.map((c, idx) => (
              <li key={idx}>{c}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Danh sách 4 đòn bẩy phản thực */}
      {counterfactual?.recommended_adjustments && counterfactual.recommended_adjustments.length > 0 && (
        <div className="space-y-2.5">
          <div className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
            Các phương án điều chỉnh định lượng khả thi:
          </div>
          <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
            {counterfactual.recommended_adjustments.map((adj) => (
              <div
                key={adj.option_id}
                className="p-3 rounded-xl bg-slate-50 border-slate-200 dark:bg-[#080C12]/90 dark:border-slate-800 border text-xs space-y-1.5 hover:border-emerald-500/40 transition-all shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs px-2 py-0.5 rounded font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                    {adj.option_id} • {adj.lever}
                  </span>
                </div>
                <p className="text-slate-700 dark:text-slate-300 text-xs leading-relaxed">
                  {adj.description_vi}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Footer Export & Negotiation Action Buttons */}
      <div className="flex items-center space-x-2.5 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
        <button
          onClick={() => setShowNegotiationModal(true)}
          className="flex-1 py-2 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold transition-all flex items-center justify-center space-x-1.5 shadow-sm cursor-pointer"
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Soạn Thư Đàm Phán Xưởng</span>
        </button>

        <button
          onClick={handleExportMarkdown}
          className="py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-100 dark:border-slate-700 border font-semibold transition-all flex items-center space-x-1.5 shadow-xs cursor-pointer"
          title="Tải về báo cáo thẩm định định dạng Markdown"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Xuất Báo Cáo</span>
        </button>
      </div>

      {/* Modal Soạn Thư Đàm Phán */}
      <AnimatePresence>
        {showNegotiationModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="w-full max-w-2xl bg-white dark:bg-[#0F1622] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
            >
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <FileText className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  <span className="font-bold text-sm text-slate-900 dark:text-white">
                    Bản Thảo Thư Đàm Phán Nhà Cung Cấp
                  </span>
                </div>
                <button
                  onClick={() => setShowNegotiationModal(false)}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 flex-1 overflow-y-auto">
                <pre className="p-4 rounded-xl bg-slate-50 dark:bg-[#080C12] border border-slate-200 dark:border-slate-800 font-sans text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {generateNegotiationDraft()}
                </pre>
              </div>

              <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex justify-end space-x-2">
                <button
                  onClick={() => setShowNegotiationModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  onClick={handleCopyNegotiation}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white flex items-center space-x-1.5 shadow-sm cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Sao Chép Thư</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
