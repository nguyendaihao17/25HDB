import React, { useState, useEffect } from 'react';
import {
  ClipboardList,
  PlusCircle,
  CheckCircle2,
  CircleAlert,
  Calendar,
  ArrowRight,
  RefreshCw,
  Hash,
  Trash2,
} from 'lucide-react';
import { Card, Button, StatusBadge, EmptyState, SectionHeader, Skeleton } from '../common';
import { api, isAuthRequiredError } from '../../services/api';
import { useToast } from '../../context/ToastContext';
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
  const { showToast } = useToast();
  const [decisions, setDecisions] = useState<DecisionRecord[]>([]);
  const [quotes, setQuotes] = useState<ConfirmedQuoteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [authRequired, setAuthRequired] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [quoteId, setQuoteId] = useState<string>(currentQuoteId || '');
  const [orderDateDayInput, setOrderDateDayInput] = useState<string>('0');
  const [orderDateDayError, setOrderDateDayError] = useState<string | null>(null);
  const [notes, setNotes] = useState<string>('');

  const uniqueQuotes = React.useMemo(() => {
    const seen = new Set<string>();
    return quotes.filter((q) => {
      if (!q.quote_id || seen.has(q.quote_id)) return false;
      seen.add(q.quote_id);
      return true;
    });
  }, [quotes]);

  useEffect(() => {
    if (currentQuoteId) {
      setQuoteId(currentQuoteId);
    }
  }, [currentQuoteId]);

  const fetchDecisions = async (autoSelectFirst = true) => {
    try {
      setLoading(true);
      setError(null);
      setAuthRequired(false);
      const [decisionList, quoteList] = await Promise.all([
        api.listDecisions(50),
        api.listConfirmedQuotes().catch(() => []),
      ]);
      setDecisions(decisionList);
      setQuotes(quoteList);
      if (!quoteId && quoteList.length > 0) {
        setQuoteId(currentQuoteId || quoteList[0].quote_id);
      }
      if (autoSelectFirst && !selectedDecisionId && decisionList.length > 0) {
        onSelectDecision(decisionList[0].decision_id);
      }
    } catch (err) {
      if (isAuthRequiredError(err)) {
        setAuthRequired(true);
        setError(null);
      } else {
        setError(err instanceof Error ? err.message : 'Không thể tải danh sách quyết định');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchDecisions(true);
  }, []);

  const validateOrderDateDay = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setOrderDateDayError('Vui lòng nhập mốc ngày đặt hàng (từ 0 trở lên).');
      return null;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 0) {
      setOrderDateDayError('Mốc ngày đặt hàng (Day offset) không được nhỏ hơn 0 và phải là số nguyên.');
      return null;
    }
    setOrderDateDayError(null);
    return parsed;
  };

  const handleCreateDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!quoteId.trim()) {
      setError('Vui lòng chọn hoặc nhập mã báo giá');
      return;
    }
    const validOrderDay = validateOrderDateDay(orderDateDayInput);
    if (validOrderDay === null) {
      const message = 'Mốc ngày đặt hàng (Day offset) phải là số nguyên từ 0 trở lên.';
      setError(message);
      showToast(message, 'warning');
      return;
    }

    try {
      setSaving(true);
      setError(null);
      setSuccessMsg(null);

      const created = await api.createDecision({
        quote_id: quoteId.trim(),
        order_date_day: validOrderDay,
        planned_payment_schedule: currentPlan?.payment_schedule || [],
        planned_inflows: currentPlan?.expected_inflows || [],
        morphos_result_snapshot: currentResult ? (currentResult as any) : undefined,
        morphos_status: currentResult?.status || 'NOT_EVALUATED',
        notes: notes.trim(),
      });

      setSuccessMsg(`Đã lưu quyết định: ${created.decision_id}`);
      setNotes('');
      await fetchDecisions(false);
      onSelectDecision(created.decision_id);
    } catch (err) {
      if (isAuthRequiredError(err)) {
        setAuthRequired(true);
        setError('Vui lòng đăng nhập để lưu hồ sơ quyết định.');
      } else {
        setError(err instanceof Error ? err.message : 'Không thể lưu quyết định');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDecision = async (decisionIdToDelete: string) => {
    try {
      setDeletingId(decisionIdToDelete);
      setError(null);
      await api.deleteDecision(decisionIdToDelete);
      const remaining = decisions.filter((d) => d.decision_id !== decisionIdToDelete);
      setDecisions(remaining);
      setConfirmDeleteId(null);
      if (selectedDecisionId === decisionIdToDelete) {
        onSelectDecision(remaining[0]?.decision_id || '');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa hồ sơ quyết định');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="space-y-4">
        <SectionHeader
          title="Ghi nhận quyết định nhập hàng"
          description="Chốt báo giá và mốc ngày đặt hàng thực tế để bắt đầu quy trình đối soát."
          icon={<PlusCircle className="size-4 text-primary" />}
        />

        {authRequired && !error && (
          <p role="note" className="rounded-control border border-border bg-surface-2 p-3 text-xs leading-relaxed text-muted">
            Đăng nhập để lưu và đồng bộ hồ sơ quyết định nhập hàng theo tài khoản của bạn.
          </p>
        )}

        {error && (
          <div role="alert" className="flex items-start gap-3 rounded-control border border-danger/30 bg-danger/10 p-3 text-sm text-danger">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Không thể tải hoặc cập nhật quyết định.</p>
              <p className="mt-1 text-caption break-words">{error}</p>
            </div>
            <Button type="button" variant="secondary" size="sm" onClick={() => void fetchDecisions(false)} isLoading={loading}>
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

        <form noValidate onSubmit={handleCreateDecision} className="space-y-3.5">
          <div>
            <label htmlFor="quote-select" className="mb-1 block text-xs font-semibold text-fg">
              Báo giá đã chọn <span className="text-danger">*</span>
            </label>
            {uniqueQuotes.length > 0 ? (
              <select
                id="quote-select"
                value={quoteId}
                onChange={(e) => setQuoteId(e.target.value)}
                className="focus-ring w-full min-w-0 rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
              >
                <option value="">-- Chọn báo giá đã xác nhận --</option>
                {uniqueQuotes.map((q) => {
                  const productName = q.payload?.product_name || 'Báo giá';
                  const sku = q.payload?.sku ? ` (${q.payload.sku})` : '';
                  const dateLabel = q.confirmed_at
                    ? ` · ${new Date(q.confirmed_at).toLocaleDateString('vi-VN')}`
                    : '';
                  return (
                    <option key={q.quote_id} value={q.quote_id} title={`${productName}${sku}${dateLabel} · ${q.quote_id}`}>
                      {productName}{sku}{dateLabel} · {q.quote_id}
                    </option>
                  );
                })}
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
              step="1"
              value={orderDateDayInput}
              aria-invalid={Boolean(orderDateDayError)}
              onChange={(e) => {
                setOrderDateDayInput(e.target.value);
                validateOrderDateDay(e.target.value);
              }}
              className={`focus-ring w-full rounded-control border bg-surface px-3 py-2 text-sm text-fg ${orderDateDayError ? 'border-danger' : 'border-border'}`}
            />
            {orderDateDayError && (
              <p role="alert" className="mt-1 text-xs font-medium text-danger">
                {orderDateDayError}
              </p>
            )}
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
            className="w-full justify-center disabled:cursor-not-allowed"
            leftIcon={<PlusCircle className="size-4" />}
          >
            {saving ? 'Đang lưu quyết định...' : 'Lưu hồ sơ quyết định'}
          </Button>
        </form>
      </Card>

      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <SectionHeader
            title="Lịch sử quyết định"
            description={`Đã lưu ${decisions.length} quyết định.`}
            icon={<ClipboardList className="size-4 text-primary" />}
          />
          <button
            type="button"
            onClick={() => void fetchDecisions(false)}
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
        ) : authRequired && decisions.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="size-5" />}
            title="Đăng nhập để xem lịch sử quyết định"
            description="Hồ sơ quyết định và các sự kiện đối soát thực tế sẽ hiển thị tại đây sau khi bạn đăng nhập."
          />
        ) : decisions.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="size-5" />}
            title="Chưa có quyết định nào"
            description="Hãy lưu quyết định nhập hàng đầu tiên từ biểu mẫu phía trên."
          />
        ) : (
          <div className="max-h-[500px] space-y-2.5 overflow-y-auto pr-1">
            {decisions.map((item) => {
              const isSelected = item.decision_id === selectedDecisionId;
              const isConfirming = confirmDeleteId === item.decision_id;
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
                        <Hash className="size-3 shrink-0 text-muted" />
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
                    <p className="mt-1 line-clamp-2 rounded bg-surface-2/60 p-1.5 text-xs italic text-fg/80">
                      "{item.notes}"
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    {isConfirming ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={deletingId === item.decision_id}
                          onClick={() => void handleDeleteDecision(item.decision_id)}
                          className="rounded-control bg-danger px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-90 disabled:opacity-50"
                        >
                          {deletingId === item.decision_id ? 'Đang xóa...' : 'Xác nhận xóa'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-control border border-border px-2 py-1 text-[11px] text-muted hover:text-fg"
                        >
                          Hủy
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.decision_id)}
                        title="Xóa hồ sơ quyết định"
                        aria-label={`Xóa hồ sơ ${item.decision_id}`}
                        className="inline-flex items-center gap-1 rounded-control px-2 py-1 text-[11px] text-muted transition hover:bg-danger/10 hover:text-danger"
                      >
                        <Trash2 className="size-3.5" />
                        <span>Xóa</span>
                      </button>
                    )}

                    <Button
                      type="button"
                      variant={isSelected ? 'primary' : 'secondary'}
                      size="sm"
                      onClick={() => onSelectDecision(item.decision_id)}
                      rightIcon={<ArrowRight className="size-3" />}
                    >
                      {isSelected ? 'Đang đối soát' : 'Xem chi tiết'}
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
