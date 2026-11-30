import React, { useRef, useState } from 'react';
import { api } from '../../services/api';
import type { MorphosEvaluationResponse, MorphosPlan, CounterfactualResult, NegotiationMessagesResponse } from '../../types';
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
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { formatVnd } from '../../utils/formatters';

interface BarrierDiagnosisPanelProps {
  morphosResponse: MorphosEvaluationResponse | null;
  rawPlanRequest: MorphosPlan;
}

export const BarrierDiagnosisPanel: React.FC<BarrierDiagnosisPanelProps> = ({
  morphosResponse,
  rawPlanRequest,
}) => {
  const { showToast } = useToast();
  const [counterfactual, setCounterfactual] = useState<CounterfactualResult | null>(null);
  const [isSolving, setIsSolving] = useState<boolean>(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [negotiationData, setNegotiationData] = useState<NegotiationMessagesResponse | null>(null);
  const [isLoadingNegotiation, setIsLoadingNegotiation] = useState<boolean>(false);
  const [selectedStrategyIdx, setSelectedStrategyIdx] = useState<number>(0);
  const [negotiationError, setNegotiationError] = useState(false);
  const [copyResult, setCopyResult] = useState('');

  React.useEffect(() => {
    setCounterfactual(null);
    setNegotiationData(null);
    setNegotiationError(false);
    setCopyResult('');
  }, [
    morphosResponse?.sku,
    morphosResponse?.status,
    morphosResponse?.total_scheduled_payment_vnd,
    rawPlanRequest?.quantity,
    rawPlanRequest?.base_unit_price_vnd,
    rawPlanRequest?.initial_cash_vnd,
  ]);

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
    setCopyResult('');
    if (!dialog.current?.open) dialog.current?.showModal();
    if (!negotiationData && !isLoadingNegotiation) {
      setIsLoadingNegotiation(true);
      setNegotiationError(false);
      try {
        const res = await api.getNegotiationMessages(rawPlanRequest);
        setNegotiationData(res);
      } catch {
        setNegotiationError(true);
      } finally {
        setIsLoadingNegotiation(false);
      }
    }
  };

  const isRejected = morphosResponse.status === 'REJECTED';
  const isConditional = morphosResponse.status === 'CONDITIONAL';

  const currentStrategy = negotiationData?.strategies?.[selectedStrategyIdx];

  const handleCopyNegotiation = async () => {
    if (currentStrategy?.message_body) {
      try {
        await navigator.clipboard.writeText(currentStrategy.message_body);
        setCopyResult('Đã sao chép bản nháp.');
      } catch {
        setCopyResult('Không sao chép được. Bạn có thể chọn văn bản để sao chép thủ công.');
      }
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
- **Tổng tiền hàng:** ${formatVnd(rawPlanRequest?.quantity * rawPlanRequest?.base_unit_price_vnd || 0)}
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
            <h2 className="text-h3 font-semibold tracking-tight text-fg">
              Gợi ý điều chỉnh để khả thi
            </h2>
            <p className="text-caption text-muted mt-0.5">
              Xem các điểm thiếu tiền và phương án điều chỉnh.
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
          {isSolving ? 'Đang giải...' : 'Xem gợi ý điều chỉnh'}
        </Button>
      </div>

      {/* Violations if REJECTED */}
      {isRejected && (
        <div className="p-3.5 bg-danger/10 border border-danger/30 rounded-card text-caption space-y-1.5">
          <div className="font-semibold text-danger flex items-center space-x-1.5">
            <AlertTriangle className="w-4 h-4 text-danger shrink-0" />
            <span>Rào cản cần xử lý</span>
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
            <span>Điều kiện cần đáp ứng</span>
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
          <div className="text-caption font-semibold text-fg">
            Các phương án điều chỉnh định lượng khả thi:
          </div>
          <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
            {counterfactual.recommended_adjustments.map((adj) => (
              <div
                key={adj.option_id}
                className="p-3 rounded-card bg-bg border border-border text-caption space-y-1.5 hover:border-primary/50 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="tabular-nums text-caption px-2 py-0.5 rounded font-semibold bg-primary/10 text-primary border border-primary/20">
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
      <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-border text-caption">
        <Button
          variant="primary"
          size="md"
          className="flex-1"
          onClick={handleOpenNegotiationModal}
          leftIcon={<MessageSquare className="w-3.5 h-3.5" />}
        >
          Cố vấn đàm phán
        </Button>

        <Button
          variant="secondary"
          size="md"
          onClick={handleExportMarkdown}
          leftIcon={<Download className="w-3.5 h-3.5" />}
        >
          Xuất báo cáo
        </Button>
      </div>

      {/* Modal Soạn Thư Đàm Phán 3 Chiến Thuật */}
    <dialog
      ref={dialog}
      aria-labelledby="modal-negotiation-title"
      className="workspace-dialog surface-raised fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-3xl overflow-hidden p-0 text-fg"
    >
      <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
      {/* Modal Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex items-center space-x-2">
          <FileText className="w-4 h-4 text-primary" />
          <div>
            <h2 id="modal-negotiation-title" className="text-h3">
              Cố vấn đàm phán nhà cung cấp
            </h2>
            <p className="text-caption text-muted">
              Chọn phương án và xem kết quả kiểm tra dòng tiền trước khi sao chép.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => dialog.current?.close()}
          aria-label="Đóng cửa sổ"
          className="advisor-icon-button"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Strategy Selector Tabs */}
      {negotiationData?.strategies && negotiationData.strategies.length > 0 && (
        <div className="flex shrink-0 items-center gap-2 overflow-x-auto border-b border-border bg-surface-2 px-4 py-2" role="group" aria-label="Chọn phương án đàm phán">
          {negotiationData.strategies.map((strat, idx) => {
            const isSelected = selectedStrategyIdx === idx;
            return (
              <button
                key={strat.strategy_id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => { setSelectedStrategyIdx(idx); setCopyResult(''); }}
                className={`focus-ring flex min-h-9 items-center gap-2 whitespace-nowrap rounded-control border px-3 py-2 text-caption font-medium transition-colors ${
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
      <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain p-4">
        {isLoadingNegotiation ? (
          <div role="status" className="flex items-center justify-center gap-2 py-10 text-center text-sm text-muted">
            <span className="advisor-dots flex gap-1 text-primary" aria-hidden="true"><i /><i /><i /></span>
            Đang kiểm tra các phương án…
          </div>
        ) : currentStrategy ? (
          <div className="space-y-3">
            {/* Strategy Status & Verification Pill */}
            <div className="p-3 rounded-card bg-bg border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-caption">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-2 py-0.5 rounded text-caption font-semibold ${
                    currentStrategy.feasible
                      ? 'bg-success/15 text-success border border-success/30'
                      : 'bg-danger/15 text-danger border border-danger/30'
                  }`}
                >
                  {currentStrategy.feasible ? '✓ Khả thi & Tối ưu dòng tiền' : '✗ Không khả thi'}
                </span>
                <span className="text-fg font-medium">{currentStrategy.target_metric}</span>
              </div>
              <div className="text-caption tabular-nums text-muted">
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
            <div className="select-text whitespace-pre-wrap break-words rounded-card border border-border bg-surface-2 p-4 text-body">
              {currentStrategy.message_body}
            </div>
          </div>
        ) : (
          <div className="space-y-3 py-6 text-center text-sm text-muted">
            <p role={negotiationError ? 'alert' : 'status'}>{negotiationError ? 'Chưa tải được phương án đàm phán.' : 'Chưa có phương án cho báo giá này.'}</p>
            {negotiationError && <Button variant="secondary" size="sm" onClick={handleOpenNegotiationModal}>Thử lại</Button>}
          </div>
        )}
      </div>

      {/* Modal Footer */}
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border bg-surface-2 p-3">
        <p role="status" className="mr-auto text-caption text-muted">{copyResult}</p>
        <Button variant="secondary" size="sm" onClick={() => dialog.current?.close()}>
          Đóng
        </Button>
        <Button
          variant="primary"
          size="sm"
          disabled={!currentStrategy}
          onClick={handleCopyNegotiation}
          leftIcon={<Copy className="w-3.5 h-3.5" />}
        >
          Sao chép tin nhắn
        </Button>
      </div>
      </div>
    </dialog>
    </Card>
  );
};
