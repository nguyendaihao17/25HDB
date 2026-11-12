import React, { useState } from 'react';
import { api } from '../../services/api';
import { MorphosEvaluationResponse, CounterfactualResult, NegotiationMessagesResponse } from '../../types';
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
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { formatVnd } from '../../utils/formatters';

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
  const [negotiationData, setNegotiationData] = useState<NegotiationMessagesResponse | null>(null);
  const [isLoadingNegotiation, setIsLoadingNegotiation] = useState<boolean>(false);
  const [selectedStrategyIdx, setSelectedStrategyIdx] = useState<number>(0);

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

  const handleOpenNegotiationModal = async () => {
    setShowNegotiationModal(true);
    if (!negotiationData) {
      setIsLoadingNegotiation(true);
      try {
        const res = await api.getNegotiationMessages(rawPlanRequest);
        setNegotiationData(res);
      } catch (err: any) {
        showToast(`Không thể tải chiến thuật đàm phán: ${err.message}`, 'error');
      } finally {
        setIsLoadingNegotiation(false);
      }
    }
  };

  const isRejected = morphosResponse.status === 'REJECTED';
  const isConditional = morphosResponse.status === 'CONDITIONAL';

  const currentStrategy = negotiationData?.strategies?.[selectedStrategyIdx];

  const handleCopyNegotiation = () => {
    if (currentStrategy?.message_body) {
      navigator.clipboard.writeText(currentStrategy.message_body);
      showToast(`Đã sao chép tin nhắn chiến thuật "${currentStrategy.title}"!`, 'success');
    }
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

## 2. Chiến thuật đàm phán đề xuất
\`\`\`text
${currentStrategy?.message_body || 'Chưa tải bản thảo đàm phán từ server.'}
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
          onClick={handleOpenNegotiationModal}
          leftIcon={<MessageSquare className="w-3.5 h-3.5" />}
        >
          Cố Vấn Đàm Phán (3 Chiến Thuật)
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

      {/* Modal Soạn Thư Đàm Phán 3 Chiến Thuật */}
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
              className="w-full max-w-3xl bg-surface rounded-card border border-border shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
            >
              {/* Modal Header */}
              <div className="p-4 border-b border-border flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <FileText className="w-4 h-4 text-primary" />
                  <div>
                    <span id="modal-negotiation-title" className="font-semibold text-body text-fg">
                      Cố Vấn Đàm Phán Nhà Cung Cấp (3 Chiến Thuật)
                    </span>
                    <p className="text-caption text-muted">
                      Được kiểm chứng khả thi bởi MORPHOS • Không để lộ thông tin tài chính nội bộ
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowNegotiationModal(false)}
                  aria-label="Đóng cửa sổ"
                  className="p-1 rounded-lg text-muted hover:text-fg hover:bg-bg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Strategy Selector Tabs */}
              {negotiationData?.strategies && negotiationData.strategies.length > 0 && (
                <div className="px-4 pt-3 pb-1 border-b border-border/50 bg-bg flex items-center space-x-2 overflow-x-auto">
                  {negotiationData.strategies.map((strat, idx) => {
                    const isSelected = selectedStrategyIdx === idx;
                    return (
                      <button
                        key={strat.strategy_id}
                        onClick={() => setSelectedStrategyIdx(idx)}
                        className={`px-3 py-2 rounded-button text-caption font-medium border flex items-center space-x-2 transition-all whitespace-nowrap cursor-pointer ${
                          isSelected
                            ? 'bg-surface border-primary text-primary font-semibold shadow-xs'
                            : 'border-transparent text-muted hover:text-fg hover:bg-surface/50'
                        }`}
                      >
                        {strat.feasible ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-success shrink-0" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5 text-danger shrink-0" />
                        )}
                        <span>{strat.title}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Modal Body */}
              <div className="p-4 overflow-y-auto flex-1 space-y-3.5">
                {isLoadingNegotiation ? (
                  <div className="py-12 text-center text-caption text-muted flex flex-col items-center space-y-2">
                    <Sparkles className="w-6 h-6 text-primary animate-spin" />
                    <span>Đang chạy mô phỏng MORPHOS và tính toán 3 chiến thuật đàm phán...</span>
                  </div>
                ) : currentStrategy ? (
                  <div className="space-y-3">
                    {/* Strategy Status & Verification Pill */}
                    <div className="p-3 rounded-card bg-bg border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-caption">
                      <div className="flex items-center space-x-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold uppercase ${
                            currentStrategy.feasible
                              ? 'bg-success/15 text-success border border-success/30'
                              : 'bg-danger/15 text-danger border border-danger/30'
                          }`}
                        >
                          {currentStrategy.feasible ? '✓ Khả thi & Tối ưu dòng tiền' : '✗ Không khả thi'}
                        </span>
                        <span className="text-fg font-medium">{currentStrategy.target_metric}</span>
                      </div>
                      <div className="text-[11px] font-mono text-muted">
                        Số dư thấp nhất sau điều chỉnh:{' '}
                        <strong className="text-fg">
                          {formatVnd(currentStrategy.verification.min_balance_after_vnd)}
                        </strong>
                      </div>
                    </div>

                    {currentStrategy.infeasible_reason && (
                      <div className="p-2.5 rounded-button bg-danger/10 border border-danger/30 text-danger text-caption flex items-center space-x-2">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>{currentStrategy.infeasible_reason}</span>
                      </div>
                    )}

                    {/* Pre-formatted message */}
                    <div className="p-4 rounded-card bg-bg border border-border font-mono text-caption text-fg whitespace-pre-wrap leading-relaxed select-text shadow-inner">
                      {currentStrategy.message_body}
                    </div>
                  </div>
                ) : (
                  <div className="py-8 text-center text-caption text-muted">
                    Bấm "Cố Vấn Đàm Phán" để nhận đề xuất.
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="p-4 border-t border-border flex justify-end space-x-2.5">
                <Button variant="secondary" size="sm" onClick={() => setShowNegotiationModal(false)}>
                  Đóng
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!currentStrategy}
                  onClick={handleCopyNegotiation}
                  leftIcon={<Copy className="w-3.5 h-3.5" />}
                >
                  Sao Chép Tin Nhắn
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </Card>
  );
};
