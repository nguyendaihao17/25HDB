import React, { useState } from 'react';
import { api } from '../../services/api';
import { MorphosEvaluationResponse, CounterfactualResult } from '../../types';
import { useToast } from '../../context/ToastContext';
import {
  Wrench,
  AlertTriangle,
  Copy,
  Download,
  MessageSquare,
  Sparkles,
  X,
  FileText,
  ArrowRight,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Card } from '../common/Card';
import { Button } from '../common/Button';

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

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowNegotiationModal(false);
      }
    };
    if (showNegotiationModal) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showNegotiationModal]);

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

## 1. Kết quả kiểm tra điều kiện dòng tiền
- **Trạng thái:** ${morphosResponse.status}
- **Tổng tiền hàng:** ${(rawPlanRequest?.quantity * rawPlanRequest?.base_unit_price_vnd || 0).toLocaleString()} VND
- **Vi phạm rào cản:** ${morphosResponse.violations.length > 0 ? morphosResponse.violations.join('; ') : 'Không vi phạm'}
- **Ghi chú điều kiện:** ${morphosResponse.conditional_notes.length > 0 ? morphosResponse.conditional_notes.join('; ') : 'Đạt chuẩn'}

## 2. Bản thảo thư đàm phán đề xuất
\`\`\`text
${generateNegotiationDraft()}
\`\`\`
`;
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `VIETBIZ_BaoCao_${rawPlanRequest?.sku || 'SKU'}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Đã tải về báo cáo định dạng Markdown!', 'success');
  };

  return (
    <Card className="flex flex-col justify-between space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex items-center space-x-2">
          <span className="p-1.5 rounded-lg bg-primary/10 text-primary">
            <Wrench className="w-4 h-4" />
          </span>
          <div>
            <h3 className="text-body font-semibold tracking-tight text-fg uppercase">
              Chẩn Đoán Rào Cản &amp; Đòn Bẩy Phản Thực
            </h3>
            <p className="text-caption text-muted mt-0.5">
              Phát hiện điểm thắt cổ chai và tự động tính toán các phương án đảo ngược tình thế.
            </p>
          </div>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={handleComputeCounterfactual}
          isLoading={isSolving}
          leftIcon={<Sparkles className="w-3.5 h-3.5 text-warning" />}
        >
          {isSolving ? 'Đang giải...' : 'Giải 4 Đòn Bẩy'}
        </Button>
      </div>

      {/* Violations if REJECTED */}
      {isRejected && (
        <div className="p-3.5 bg-danger/10 border border-danger/30 rounded-card text-caption space-y-1.5">
          <div className="font-semibold text-danger flex items-center space-x-1.5">
            <AlertTriangle className="w-4 h-4 text-danger shrink-0" />
            <span>RÀO CẢN VI PHẠM (TRẠNG THÁI REJECTED):</span>
          </div>
          <ul className="list-disc pl-5 space-y-1 text-fg text-caption">
            {morphosResponse.violations.map((v, idx) => (
              <li key={idx}>{v}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Conditions if CONDITIONAL */}
      {isConditional && (
        <div className="p-3.5 bg-warning/10 border border-warning/30 rounded-card text-caption space-y-1.5">
          <div className="font-semibold text-warning flex items-center space-x-1.5">
            <span>⚠️</span>
            <span>ĐIỀU KIỆN RÀNG BUỘC (TRẠNG THÁI CONDITIONAL):</span>
          </div>
          <ul className="list-disc pl-5 space-y-1 text-fg text-caption">
            {morphosResponse.conditional_notes.map((c, idx) => (
              <li key={idx}>{c}</li>
            ))}
          </ul>
        </div>
      )}

      {/* 4 Counterfactual levers */}
      {counterfactual?.recommended_adjustments && counterfactual.recommended_adjustments.length > 0 && (
        <div className="space-y-2.5">
          <div className="text-caption font-semibold text-fg uppercase tracking-wider">
            Các phương án điều chỉnh định lượng khả thi:
          </div>
          <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
            {counterfactual.recommended_adjustments.map((adj) => (
              <div
                key={adj.option_id}
                className="p-3 rounded-card bg-bg border border-border text-caption space-y-1.5 hover:border-primary/50 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-caption px-2 py-0.5 rounded font-semibold bg-primary/10 text-primary border border-primary/20">
                    {adj.option_id} • {adj.lever}
                  </span>
                </div>
                <p className="text-fg text-caption leading-relaxed">
                  {adj.description_vi}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Action Buttons: Soạn thư đàm phán & Xuất báo cáo */}
      <div className="flex items-center space-x-2.5 pt-2 border-t border-border text-caption">
        <Button
          variant="primary"
          size="md"
          className="flex-1"
          onClick={() => setShowNegotiationModal(true)}
          leftIcon={<MessageSquare className="w-3.5 h-3.5" />}
        >
          Soạn Thư Đàm Phán Xưởng
        </Button>

        <Button
          variant="secondary"
          size="md"
          onClick={handleExportMarkdown}
          leftIcon={<Download className="w-3.5 h-3.5" />}
        >
          Xuất Báo Cáo
        </Button>
      </div>

      {/* Modal Soạn Thư Đàm Phán */}
      <AnimatePresence>
        {showNegotiationModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="modal-negotiation-title"
              className="w-full max-w-2xl bg-surface rounded-card border border-border shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
            >
              <div className="p-4 border-b border-border flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <FileText className="w-4 h-4 text-primary" />
                  <span id="modal-negotiation-title" className="font-semibold text-body text-fg">
                    Bản Thảo Thư Đàm Phán Nhà Cung Cấp
                  </span>
                </div>
                <button
                  onClick={() => setShowNegotiationModal(false)}
                  aria-label="Đóng cửa sổ"
                  className="p-1 rounded-lg text-muted hover:text-fg hover:bg-bg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 overflow-y-auto flex-1 font-mono text-caption text-fg bg-bg whitespace-pre-wrap leading-relaxed select-text">
                {generateNegotiationDraft()}
              </div>

              <div className="p-4 border-t border-border flex justify-end space-x-2.5">
                <Button variant="secondary" size="sm" onClick={() => setShowNegotiationModal(false)}>
                  Đóng
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleCopyNegotiation}
                  leftIcon={<Copy className="w-3.5 h-3.5" />}
                >
                  Sao Chép Nội Dung
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </Card>
  );
};
