import React, { useState, useEffect } from 'react';
import { Plus, ListFilter, CheckCircle, Clock, AlertCircle, RefreshCw } from 'lucide-react';
import { Card, Button, EmptyState, SectionHeader, Skeleton } from '../common';
import { api } from '../../services/api';
import { formatVnd } from '../../utils/formatters';
import type { ActualEvent, ActualEventType } from '../../types';

interface ActualInputPanelProps {
  decisionId: string;
  onEventAdded?: () => void;
}

const EVENT_TYPE_OPTIONS: Array<{ value: ActualEventType; label: string }> = [
  { value: 'payment', label: 'Thanh toán đợt hàng' },
  { value: 'delivery', label: 'Giao hàng / Nhận hàng' },
  { value: 'inflow', label: 'Khoản thu tiền hàng' },
  { value: 'other', label: 'Chi phí phát sinh khác' },
];

export const ActualInputPanel: React.FC<ActualInputPanelProps> = ({
  decisionId,
  onEventAdded,
}) => {
  const [events, setEvents] = useState<ActualEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Form inputs
  const [eventType, setEventType] = useState<ActualEventType>('payment');
  const [plannedDay, setPlannedDay] = useState<string>('0');
  const [actualDay, setActualDay] = useState<string>('0');
  const [plannedAmountVnd, setPlannedAmountVnd] = useState<string>('0');
  const [actualAmountVnd, setActualAmountVnd] = useState<string>('0');
  const [description, setDescription] = useState<string>('');
  const dayVariance = plannedDay !== '' && actualDay !== '' ? Number(actualDay) - Number(plannedDay) : null;
  const amountVariance = plannedAmountVnd !== '' && actualAmountVnd !== '' ? Number(actualAmountVnd) - Number(plannedAmountVnd) : null;

  const fetchEvents = async () => {
    if (!decisionId) return;
    try {
      setLoading(true);
      setError(null);
      const list = await api.listActualEvents(decisionId);
      setEvents(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải sự kiện thực tế');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchEvents();
  }, [decisionId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionId) return;

    try {
      setSubmitting(true);
      setError(null);
      setSuccessMsg(null);

      await api.addActualEvent(decisionId, {
        event_type: eventType,
        planned_day: plannedDay !== '' ? parseInt(plannedDay, 10) : undefined,
        actual_day: actualDay !== '' ? parseInt(actualDay, 10) : undefined,
        planned_amount_vnd: plannedAmountVnd !== '' ? parseInt(plannedAmountVnd, 10) : undefined,
        actual_amount_vnd: actualAmountVnd !== '' ? parseInt(actualAmountVnd, 10) : undefined,
        description: description.trim(),
      });

      setSuccessMsg('Đã ghi nhận sự kiện thực tế thành công');
      setDescription('');
      await fetchEvents();
      onEventAdded?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể ghi nhận sự kiện');
    } finally {
      setSubmitting(false);
    }
  };

  const getEventTypeBadge = (type: ActualEventType) => {
    switch (type) {
      case 'payment':
        return <span className="rounded bg-danger/10 px-2 py-0.5 text-[11px] font-semibold text-danger">Thanh toán</span>;
      case 'delivery':
        return <span className="rounded bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">Giao hàng</span>;
      case 'inflow':
        return <span className="rounded bg-success/10 px-2 py-0.5 text-[11px] font-semibold text-success">Khoản thu</span>;
      case 'other':
      default:
        return <span className="rounded bg-muted/15 px-2 py-0.5 text-[11px] font-semibold text-muted">Khác</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Form Nhập Sự Kiện Thực Tế */}
      <Card className="tracking-event-form space-y-4">
        <SectionHeader
          title="Ghi nhận sự kiện thực tế"
          description={`Quyết định: ${decisionId} — Cập nhật ngày thực tế và số tiền thực thu/chi.`}
          icon={<Plus className="size-4 text-primary" />}
        />

        {error && (
          <div role="alert" className="flex items-center gap-2 rounded-control border border-danger/30 bg-danger/10 p-3 text-xs text-danger">
            <AlertCircle className="size-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div role="status" className="flex items-center gap-2 rounded-control border border-success/30 bg-success/10 p-3 text-xs text-success">
            <CheckCircle className="size-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="event-type" className="mb-1 block text-xs font-semibold text-fg">
                Loại sự kiện <span className="text-danger">*</span>
              </label>
              <select
                id="event-type"
                value={eventType}
                onChange={(e) => setEventType(e.target.value as ActualEventType)}
                className="focus-ring w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
              >
                {EVENT_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="event-desc" className="mb-1 block text-xs font-semibold text-fg">
                Mô tả chi tiết
              </label>
              <input
                id="event-desc"
                type="text"
                placeholder="VD: Cọc đợt 1 chuyển khoản VCB, Nhận hàng kho Tân Bình..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="focus-ring w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="planned-day" className="mb-1 block text-xs font-semibold text-fg">
                Ngày dự kiến (Planned Day)
              </label>
              <input
                id="planned-day"
                type="number"
                min={0}
                value={plannedDay}
                onChange={(e) => setPlannedDay(e.target.value)}
                className="focus-ring w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
              />
            </div>

            <div>
              <label htmlFor="actual-day" className="mb-1 block text-xs font-semibold text-fg">
                Ngày thực tế (Actual Day)
              </label>
              <input
                id="actual-day"
                type="number"
                min={0}
                value={actualDay}
                onChange={(e) => setActualDay(e.target.value)}
                className="focus-ring w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="planned-amount" className="mb-1 block text-xs font-semibold text-fg">
                Số tiền dự kiến (VND)
              </label>
              <input
                id="planned-amount"
                type="number"
                min={0}
                step="1000"
                value={plannedAmountVnd}
                onChange={(e) => setPlannedAmountVnd(e.target.value)}
                className="focus-ring w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
              />
              <p className="mt-1 text-[11px] text-muted">
                Dự kiến: <span className="font-semibold text-fg">{formatVnd(parseInt(plannedAmountVnd, 10) || 0)}</span>
              </p>
            </div>

            <div>
              <label htmlFor="actual-amount" className="mb-1 block text-xs font-semibold text-fg">
                Số tiền thực tế (VND)
              </label>
              <input
                id="actual-amount"
                type="number"
                min={0}
                step="1000"
                value={actualAmountVnd}
                onChange={(e) => setActualAmountVnd(e.target.value)}
                className="focus-ring w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
              />
              <p className="mt-1 text-[11px] text-muted">
                Thực tế: <span className="font-semibold text-fg">{formatVnd(parseInt(actualAmountVnd, 10) || 0)}</span>
              </p>
            </div>
          </div>

          <div className="tracking-live-variance" role="status" aria-live="polite">
            <p className="text-caption font-semibold uppercase tracking-[.1em] text-muted">Đối chiếu nhanh</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <div className="tracking-variance-metric">
                <span>Sai lệch thời gian</span>
                <strong>{dayVariance == null ? 'Chưa đủ dữ liệu' : dayVariance === 0 ? 'Đúng ngày kế hoạch' : `${dayVariance > 0 ? '+' : ''}${dayVariance} ngày`}</strong>
              </div>
              <div className="tracking-variance-metric">
                <span>Sai lệch số tiền</span>
                <strong>{amountVariance == null ? 'Chưa đủ dữ liệu' : `${amountVariance > 0 ? '+' : ''}${formatVnd(amountVariance)}`}</strong>
              </div>
            </div>
            <p className="mt-2 text-caption text-muted">Số dương nghĩa là thực tế cao hơn hoặc muộn hơn kế hoạch; số âm nghĩa là thấp hơn hoặc sớm hơn.</p>
          </div>

          <div className="flex justify-end pt-2">
            <Button
              type="submit"
              variant="primary"
              disabled={submitting}
              leftIcon={<Plus className="size-4" />}
            >
              {submitting ? 'Đang ghi nhận...' : 'Lưu sự kiện thực tế'}
            </Button>
          </div>
        </form>
      </Card>

      {/* Danh Sách Sự Kiện Đã Ghi Nhận */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <SectionHeader
            title="Các sự kiện đã ghi nhận"
            description={`${events.length} sự kiện thực tế trong hồ sơ này.`}
            icon={<ListFilter className="size-4 text-primary" />}
          />
          <button
            type="button"
            onClick={fetchEvents}
            title="Làm mới sự kiện"
            className="focus-ring rounded-control p-1.5 text-muted hover:bg-surface-2 hover:text-fg"
          >
            <RefreshCw className="size-4" />
          </button>
        </div>

        {loading ? (
          <div className="space-y-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : events.length === 0 ? (
          <EmptyState
            icon={<Clock className="size-5" />}
            title="Chưa có sự kiện thực tế"
            description="Hãy ghi nhận các lần thanh toán, nhận hàng hoặc thu tiền đầu tiên bằng form ở trên."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-surface-2/60 text-muted">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">Loại sự kiện</th>
                  <th className="py-2.5 px-3 font-semibold">Mô tả</th>
                  <th className="py-2.5 px-3 font-semibold text-center">Ngày (Kế hoạch / Thực tế)</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Số tiền kế hoạch</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Số tiền thực tế</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {events.map((ev) => (
                  <tr key={ev.event_id} className="hover:bg-surface-2/40 transition-colors">
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {getEventTypeBadge(ev.event_type)}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-fg">
                      {ev.description || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap tabular-nums">
                      Ngày {ev.planned_day ?? '—'} → Ngày {ev.actual_day ?? '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-muted">
                      {formatVnd(ev.planned_amount_vnd ?? 0)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-fg">
                      {formatVnd(ev.actual_amount_vnd ?? 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};
