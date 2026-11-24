import React, { useState, useEffect } from 'react';
import { ClipboardList, PlusCircle, CheckCircle2, CircleAlert, Calendar, FileText, ArrowRight, RefreshCw, Hash } from 'lucide-react';
import { Card, Button, StatusBadge, EmptyState, SectionHeader, Skeleton } from '../common';
import { api } from '../../services/api';
import type { DecisionRecord, MorphosPlan, MorphosEvaluationResponse, ConfirmedQuoteItem } from '../../types';

interface DecisionLogPanelProps {
  selectedDecisionId?: string | null;
  onSelectDecision: (decisionId: string) => void;
  currentQuoteId?: string;
  currentPlan?: MorphosPlan;
  currentResult?: MorphosEvaluationResponse;
}

export const DecisionLogPanel: React.FC<DecisionLogPanelProps> = ({
  selectedDecisionId,
  onSelectDecision,
  currentQuoteId,
  currentPlan,
  currentResult,
}) => {
  const [decisions, setDecisions] = useState<DecisionRecord[]>([]);
  const [quotes, setQuotes] = useState<ConfirmedQuoteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Form state
  const [quoteId, setQuoteId] = useState<string>(currentQuoteId || '');
  const [orderDateDay, setOrderDateDay] = useState<number>(0);
  const [notes, setNotes] = useState<string>('');

  useEffect(() => {
    if (currentQuoteId) {
      setQuoteId(currentQuoteId);
    }
  }, [currentQuoteId]);

  const fetchDecisions = async () => {
    try {
      setLoading(true);
      setError(null);
      const [decisionList, quoteList] = await Promise.all([
        api.listDecisions(50),
        api.listConfirmedQuotes().catch(() => []),
      ]);
      setDecisions(decisionList);
      setQuotes(quoteList);
      if (!quoteId && quoteList.length > 0) {
        setQuoteId(currentQuoteId || quoteList[0].quote_id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách quyết định');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchDecisions();
  }, []);

  const handleCreateDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quoteId.trim()) {
      setError('Vui lòng chọn hoặc nhập mã báo giá');
      return;
    }

    try {
      setSaving(true);
      setError(null);
      setSuccessMsg(null);

      const created = await api.createDecision({
        quote_id: quoteId.trim(),
        order_date_day: Number(orderDateDay) || 0,
        planned_payment_schedule: currentPlan?.payment_schedule || [],
        planned_inflows: currentPlan?.expected_inflows || [],
        morphos_result_snapshot: currentResult ? (currentResult as any) : undefined,
        morphos_status: currentResult?.status || 'CONDITIONAL',
        notes: notes.trim(),
      });

      setSuccessMsg(`Đã lưu quyết định: ${created.decision_id}`);
      setNotes('');
      await fetchDecisions();
      onSelectDecision(created.decision_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu quyết định');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Form Lưu Hồ Sơ Quyết Định */}
      <Card className="space-y-4">
        <SectionHeader
          title="Ghi nhận quyết định nhập hàng"
          description="Chốt báo giá và mốc ngày đặt hàng thực tế để bắt đầu quy trình đối soát."
          icon={<PlusCircle className="size-4 text-primary" />}
        />

        {error && (
          <div role="alert" className="flex items-start gap-3 rounded-control border border-danger/30 bg-danger/10 p-3 text-sm text-danger">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Không thể tải danh sách quyết định.</p>
              <p className="mt-1 text-caption">Kiểm tra kết nối dịch vụ rồi thử lại.</p>
              <details className="mt-2 text-caption">
                <summary className="w-fit cursor-pointer font-semibold">Chi tiết lỗi</summary>
                <p className="mt-1 break-words">{error}</p>
              </details>
            </div>
            <Button type="button" variant="secondary" size="sm" onClick={() => void fetchDecisions()} isLoading={loading}>
              Thử lại
            </Button>
          </div>
        )}

        {successMsg && (
          <div role="status" className="flex items-center gap-2 rounded-control border border-success/30 bg-success/10 p-3 text-xs text-success">
            <CheckCircle2 className="size-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleCreateDecision} className="space-y-3.5">
          <div>
            <label htmlFor="quote-select" className="mb-1 block text-xs font-semibold text-fg">
              Báo giá đã chọn <span className="text-danger">*</span>
            </label>
            {quotes.length > 0 ? (
              <select
                id="quote-select"
                value={quoteId}
                onChange={(e) => setQuoteId(e.target.value)}
                className="focus-ring w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
              >
                <option value="">-- Chọn báo giá đã xác nhận --</option>
                {quotes.map((q) => (
                  <option key={q.quote_id} value={q.quote_id}>
                    {q.payload?.product_name || q.quote_id} ({q.quote_id.slice(0, 8)})
                  </option>
                ))}
              </select>
            ) : (
              <input
                id="quote-select"
                type="text"
                placeholder="Nhập mã quote_id..."
                value={quoteId}
                onChange={(e) => setQuoteId(e.target.value)}
                className="focus-ring w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
              />
            )}
          </div>

          <div>
            <label htmlFor="order-date-day" className="mb-1 block text-xs font-semibold text-fg">
              Mốc ngày đặt hàng (Day offset)
            </label>
            <input
              id="order-date-day"
              type="number"
              min="0"
              value={orderDateDay}
              onChange={(e) => setOrderDateDay(Math.max(0, parseInt(e.target.value) || 0))}
              className="focus-ring w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
            />
            <p className="mt-1 text-[11px] text-muted">
              Ngày 0 là thời điểm bắt đầu kế hoạch, tương ứng với ngày xác nhận đặt cọc/đơn hàng.
            </p>
          </div>

          <div>
            <label htmlFor="decision-notes" className="mb-1 block text-xs font-semibold text-fg">
              Ghi chú quyết định / Điều kiện ràng buộc
            </label>
            <textarea
              id="decision-notes"
              rows={2}
              placeholder="VD: Đã thỏa thuận giảm cọc đợt 1 xuống 30%, giao làm 2 đợt..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="focus-ring w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
            />
          </div>

          <Button
            type="submit"
            variant="primary"
            disabled={saving || !quoteId}
            className="w-full justify-center"
            leftIcon={<PlusCircle className="size-4" />}
          >
            {saving ? 'Đang lưu quyết định...' : 'Lưu hồ sơ quyết định'}
          </Button>
        </form>
      </Card>

      {/* Danh Sách Hồ Sơ Quyết Định */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <SectionHeader
            title="Lịch sử quyết định"
            description={`Đã lưu ${decisions.length} quyết định.`}
            icon={<ClipboardList className="size-4 text-primary" />}
          />
          <button
            type="button"
            onClick={fetchDecisions}
            title="Làm mới danh sách"
            aria-label="Làm mới danh sách quyết định"
            className="focus-ring rounded-control p-1.5 text-muted hover:bg-surface-2 hover:text-fg"
          >
            <RefreshCw className="size-4" />
          </button>
        </div>

        {loading ? (
          <div className="space-y-2.5">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : decisions.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="size-5" />}
            title="Chưa có quyết định nào"
            description="Hãy lưu quyết định nhập hàng đầu tiên từ biểu mẫu phía trên."
          />
        ) : (
          <div className="space-y-2.5 max-h-[500px] overflow-y-auto pr-1">
            {decisions.map((item) => {
              const isSelected = item.decision_id === selectedDecisionId;
              return (
                <div
                  key={item.decision_id}
                  className={`rounded-card border p-3 transition-all ${
                    isSelected
                      ? 'border-primary bg-primary/5 shadow-sm'
                      : 'border-border bg-surface hover:border-primary/40 hover:bg-surface-2'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-fg">
                        <Hash className="size-3 text-muted shrink-0" />
                        <span className="truncate">{item.decision_id}</span>
                      </div>
                      <p className="mt-1 flex items-center gap-1 text-[11px] text-muted">
                        <Calendar className="size-3 shrink-0" />
                        <span>Mốc: Ngày {item.order_date_day}</span>
                        {item.created_at && (
                          <span>· {new Date(item.created_at).toLocaleDateString('vi-VN')}</span>
                        )}
                      </p>
                    </div>
                    {item.morphos_status && (
                      <StatusBadge status={item.morphos_status as any} />
                    )}
                  </div>

                  <div className="mt-2 text-xs text-muted">
                    <span className="font-medium text-fg">Mã báo giá:</span> {item.quote_id}
                  </div>

                  {item.notes && (
                    <p className="mt-1 text-xs text-fg/80 line-clamp-2 italic bg-surface-2/60 p-1.5 rounded">
                      "{item.notes}"
                    </p>
                  )}

                  <div className="mt-3 flex justify-end">
                    <Button
                      type="button"
                      variant={isSelected ? 'primary' : 'secondary'}
                      size="sm"
                      onClick={() => onSelectDecision(item.decision_id)}
                      rightIcon={<ArrowRight className="size-3" />}
                    >
                      {isSelected ? 'Đang chọn' : 'Xem chi tiết'}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
};
