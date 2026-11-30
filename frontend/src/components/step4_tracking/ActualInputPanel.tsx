import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  ListFilter,
  CheckCircle,
  Clock,
  AlertCircle,
  RefreshCw,
  Trash2,
  ClipboardCheck,
  CalendarCheck,
} from 'lucide-react';
import { Card, Button, EmptyState, SectionHeader, Skeleton } from '../common';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { formatVnd } from '../../utils/formatters';
import {
  getTrackingEventTypeLabel,
  getVarianceAmountClass,
  getVarianceAmountHint,
} from '../../utils/trackingVariance';
import type { ActualEvent, ActualEventType, DecisionRecord } from '../../types';

interface ActualInputPanelProps {
  decisionId: string;
  onEventAdded?: () => void;
}

interface PlannedMilestoneItem {
  key: string;
  eventType: ActualEventType;
  day: number;
  amountVnd: number;
  description: string;
  matchedEvent?: ActualEvent;
}

const EVENT_TYPE_OPTIONS: Array<{ value: ActualEventType; label: string }> = [
  { value: 'payment', label: 'Chi thanh toán đợt hàng (Outflow)' },
  { value: 'inflow', label: 'Thu tiền hàng / Tiền sàn (Inflow)' },
  { value: 'delivery', label: 'Giao hàng / Nhận hàng (Tiến độ)' },
  { value: 'other', label: 'Chi phí phát sinh khác (Outflow)' },
];

export const ActualInputPanel: React.FC<ActualInputPanelProps> = ({
  decisionId,
  onEventAdded,
}) => {
  const { showToast } = useToast();
  const [decision, setDecision] = useState<DecisionRecord | null>(null);
  const [events, setEvents] = useState<ActualEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deletingEventId, setDeletingEventId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Chế độ nhập: 'planned' (đối soát theo kế hoạch) | 'unplanned' (phát sinh ngoài kế hoạch)
  const [entryMode, setEntryMode] = useState<'planned' | 'unplanned'>('planned');
  const [eventType, setEventType] = useState<ActualEventType>('payment');
  const [plannedDay, setPlannedDay] = useState<string>('0');
  const [actualDay, setActualDay] = useState<string>('0');
  const [plannedAmountVnd, setPlannedAmountVnd] = useState<string>('0');
  const [actualAmountVnd, setActualAmountVnd] = useState<string>('0');
  const [description, setDescription] = useState<string>('');

  const parsedPlannedDay = entryMode === 'planned' && plannedDay !== '' ? Number(plannedDay) : null;
  const parsedActualDay = actualDay !== '' ? Number(actualDay) : null;
  const parsedPlannedAmount =
    entryMode === 'planned' && plannedAmountVnd !== '' ? Number(plannedAmountVnd) : null;
  const parsedActualAmount = actualAmountVnd !== '' ? Number(actualAmountVnd) : null;

  const isActualDayNegative = parsedActualDay != null && (!Number.isFinite(parsedActualDay) || parsedActualDay < 0);
  const isPlannedDayNegative = parsedPlannedDay != null && (!Number.isFinite(parsedPlannedDay) || parsedPlannedDay < 0);
  const isActualAmountNegative = parsedActualAmount != null && (!Number.isFinite(parsedActualAmount) || parsedActualAmount < 0);
  const isPlannedAmountNegative = parsedPlannedAmount != null && (!Number.isFinite(parsedPlannedAmount) || parsedPlannedAmount < 0);

  const dayVariance =
    parsedPlannedDay != null &&
    parsedActualDay != null &&
    !isPlannedDayNegative &&
    !isActualDayNegative &&
    Number.isFinite(parsedPlannedDay) &&
    Number.isFinite(parsedActualDay)
      ? parsedActualDay - parsedPlannedDay
      : null;
  const amountVariance =
    parsedPlannedAmount != null &&
    parsedActualAmount != null &&
    !isPlannedAmountNegative &&
    !isActualAmountNegative &&
    Number.isFinite(parsedPlannedAmount) &&
    Number.isFinite(parsedActualAmount)
      ? parsedActualAmount - parsedPlannedAmount
      : null;

  const fetchData = async () => {
    if (!decisionId) return;
    try {
      setLoading(true);
      setError(null);
      const [dec, list] = await Promise.all([
        api.getDecision(decisionId).catch(() => null),
        api.listActualEvents(decisionId),
      ]);
      setDecision(dec);
      setEvents(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải sự kiện thực tế');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Reset form mỗi khi chuyển sang quyết định khác
    setEntryMode('planned');
    setEventType('payment');
    setPlannedDay('0');
    setActualDay('0');
    setPlannedAmountVnd('0');
    setActualAmountVnd('0');
    setDescription('');
    setError(null);
    setSuccessMsg(null);
    void fetchData();
  }, [decisionId]);

  const plannedMilestones = useMemo<PlannedMilestoneItem[]>(() => {
    if (!decision) return [];
    const items: PlannedMilestoneItem[] = [];

    (decision.planned_payment_schedule || []).forEach((p: any, idx: number) => {
      if (!p || typeof p !== 'object') return;
      const day = Number(p.day ?? p.day_offset ?? 0);
      const amt = Number(p.amount_vnd ?? 0);
      const label = String(p.label || `Đợt thanh toán #${idx + 1}`);
      const matched = events.find(
        (ev) =>
          ev.event_type === 'payment' &&
          (ev.planned_day === day || ev.description === label),
      );
      items.push({
        key: `pay-${idx}`,
        eventType: 'payment',
        day,
        amountVnd: amt,
        description: label,
        matchedEvent: matched,
      });
    });

    (decision.planned_inflows || []).forEach((inf: any, idx: number) => {
      if (!inf || typeof inf !== 'object') return;
      const day = Number(inf.day ?? 0);
      const amt = Number(inf.amount_vnd ?? 0);
      const label = String(inf.description || `Khoản thu dự kiến #${idx + 1}`);
      const matched = events.find(
        (ev) =>
          ev.event_type === 'inflow' &&
          (ev.planned_day === day || ev.description === label),
      );
      items.push({
        key: `in-${idx}`,
        eventType: 'inflow',
        day,
        amountVnd: amt,
        description: label,
        matchedEvent: matched,
      });
    });

    return items.sort((a, b) => a.day - b.day);
  }, [decision, events]);

  const handleLoadMilestone = (milestone: PlannedMilestoneItem) => {
    setEntryMode('planned');
    setEventType(milestone.eventType);
    setPlannedDay(String(milestone.day));
    setActualDay(String(milestone.day));
    setPlannedAmountVnd(String(milestone.amountVnd));
    setActualAmountVnd(String(milestone.amountVnd));
    setDescription(milestone.description);
    setSuccessMsg(`Đã nạp mốc kế hoạch "${milestone.description}" — điều chỉnh số thực tế rồi lưu.`);
  };

  const handleModeSwitch = (nextMode: 'planned' | 'unplanned') => {
    setEntryMode(nextMode);
    if (nextMode === 'unplanned') {
      setPlannedDay('');
      setPlannedAmountVnd('');
    } else {
      if (plannedDay === '') setPlannedDay(actualDay || '0');
      if (plannedAmountVnd === '') setPlannedAmountVnd('0');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionId || submitting) return;

    const rejectSubmission = (message: string) => {
      setError(message);
      showToast(message, 'warning');
    };

    if (isPlannedDayNegative || (entryMode === 'planned' && parsedPlannedDay != null && !Number.isInteger(parsedPlannedDay))) {
      rejectSubmission('Ngày dự kiến (Planned Day) phải là số nguyên từ 0 trở lên.');
      return;
    }
    if (isActualDayNegative || (parsedActualDay != null && !Number.isInteger(parsedActualDay))) {
      rejectSubmission('Ngày thực tế (Actual Day) phải là số nguyên từ 0 trở lên.');
      return;
    }
    if (isPlannedAmountNegative) {
      rejectSubmission('Số tiền dự kiến (VND) không được nhỏ hơn 0.');
      return;
    }
    if (isActualAmountNegative) {
      rejectSubmission('Số tiền thực tế (VND) không được nhỏ hơn 0.');
      return;
    }

    try {
      setSubmitting(true);
      setError(null);
      setSuccessMsg(null);

      await api.addActualEvent(decisionId, {
        event_type: eventType,
        planned_day: entryMode === 'planned' && parsedPlannedDay != null ? Math.trunc(parsedPlannedDay) : undefined,
        actual_day: parsedActualDay != null ? Math.trunc(parsedActualDay) : undefined,
        planned_amount_vnd:
          entryMode === 'planned' && parsedPlannedAmount != null ? Math.round(parsedPlannedAmount) : undefined,
        actual_amount_vnd: parsedActualAmount != null ? Math.round(parsedActualAmount) : undefined,
        description: description.trim(),
      });

      setSuccessMsg('Đã ghi nhận sự kiện thực tế thành công');
      setDescription('');
      await fetchData();
      onEventAdded?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể ghi nhận sự kiện');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteEvent = async (eventId: string) => {
    try {
      setDeletingEventId(eventId);
      setError(null);
      await api.deleteActualEvent(decisionId, eventId);
      await fetchData();
      onEventAdded?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa sự kiện');
    } finally {
      setDeletingEventId(null);
    }
  };

  const getEventTypeBadge = (type: ActualEventType) => {
    switch (type) {
      case 'payment':
        return <span className="rounded bg-danger/10 px-2 py-0.5 text-[11px] font-semibold text-danger">Chi thanh toán</span>;
      case 'delivery':
        return <span className="rounded bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">Giao hàng</span>;
      case 'inflow':
        return <span className="rounded bg-success/10 px-2 py-0.5 text-[11px] font-semibold text-success">Thu tiền</span>;
      case 'other':
      default:
        return <span className="rounded bg-warning/15 px-2 py-0.5 text-[11px] font-semibold text-warning">Chi phát sinh</span>;
    }
  };

  return (
    <div className="space-y-6">
      {plannedMilestones.length > 0 && (
        <Card className="space-y-3 border-primary/25 bg-primary/[0.03]">
          <SectionHeader
            title="Mốc kế hoạch đã chốt từ MORPHOS / Báo giá"
            description="Bấm 'Đối soát mốc này' để đổ sẵn Ngày dự kiến & Số tiền dự kiến xuống biểu mẫu bên dưới."
            icon={<ClipboardCheck className="size-4 text-primary" />}
          />
          <div className="grid gap-2.5 sm:grid-cols-2">
            {plannedMilestones.map((m) => (
              <div
                key={m.key}
                className="flex flex-col justify-between gap-2.5 rounded-control border border-border bg-surface p-3.5 text-xs sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {getEventTypeBadge(m.eventType)}
                    <span className="break-words font-semibold leading-snug text-fg">{m.description}</span>
                  </div>
                  <p className="text-[11px] text-muted tabular-nums">
                    Ngày {m.day} · {formatVnd(m.amountVnd)}
                  </p>
                </div>
                {m.matchedEvent ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-success/30 bg-success/10 px-2.5 py-1 text-[11px] font-semibold text-success">
                    <CalendarCheck className="size-3.5" /> Đã đối soát
                  </span>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => handleLoadMilestone(m)}
                  >
                    Đối soát mốc này
                  </Button>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card className="tracking-event-form space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <SectionHeader
            title="Ghi nhận sự kiện thực tế"
            description={`Quyết định: ${decisionId} — Cập nhật ngày thực tế và số tiền thực thu/chi.`}
            icon={<Plus className="size-4 text-primary" />}
          />
          <div className="inline-flex rounded-full border border-border bg-surface-2 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => handleModeSwitch('planned')}
              className={`rounded-full px-3 py-1 font-semibold transition ${
                entryMode === 'planned' ? 'bg-primary text-white shadow-2xs' : 'text-muted hover:text-fg'
              }`}
            >
              Theo kế hoạch
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('unplanned')}
              className={`rounded-full px-3 py-1 font-semibold transition ${
                entryMode === 'unplanned' ? 'bg-primary text-white shadow-2xs' : 'text-muted hover:text-fg'
              }`}
            >
              Phát sinh mới
            </button>
          </div>
        </div>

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

        <form noValidate onSubmit={handleSubmit} className="space-y-4">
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
                placeholder="VD: Cọc đợt 1 chuyển khoản VCB, Tiền sàn Shopee đối soát..."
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
                disabled={entryMode === 'unplanned'}
                placeholder={entryMode === 'unplanned' ? 'Không áp dụng (phát sinh)' : '0'}
                value={entryMode === 'unplanned' ? '' : plannedDay}
                aria-invalid={isPlannedDayNegative}
                onChange={(e) => setPlannedDay(e.target.value)}
                className={`focus-ring w-full rounded-control border bg-surface px-3 py-2 text-sm text-fg disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-muted ${isPlannedDayNegative ? 'border-danger' : 'border-border'}`}
              />
              {isPlannedDayNegative && (
                <p role="alert" className="mt-1 text-xs font-medium text-danger">
                  Ngày dự kiến không được nhỏ hơn 0.
                </p>
              )}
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
                aria-invalid={isActualDayNegative}
                onChange={(e) => setActualDay(e.target.value)}
                className={`focus-ring w-full rounded-control border bg-surface px-3 py-2 text-sm text-fg ${isActualDayNegative ? 'border-danger' : 'border-border'}`}
              />
              {isActualDayNegative && (
                <p role="alert" className="mt-1 text-xs font-medium text-danger">
                  Ngày thực tế không được nhỏ hơn 0.
                </p>
              )}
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
                disabled={entryMode === 'unplanned'}
                placeholder={entryMode === 'unplanned' ? 'Không áp dụng (phát sinh)' : '0'}
                value={entryMode === 'unplanned' ? '' : plannedAmountVnd}
                aria-invalid={isPlannedAmountNegative}
                onChange={(e) => setPlannedAmountVnd(e.target.value)}
                className={`focus-ring w-full rounded-control border bg-surface px-3 py-2 text-sm text-fg disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-muted ${isPlannedAmountNegative ? 'border-danger' : 'border-border'}`}
              />
              {isPlannedAmountNegative ? (
                <p role="alert" className="mt-1 text-xs font-medium text-danger">
                  Số tiền dự kiến (VND) không được nhỏ hơn 0.
                </p>
              ) : (
                <p className="mt-1 text-[11px] text-muted">
                  {entryMode === 'unplanned'
                    ? 'Khoản phát sinh mới: không tính sai lệch ngày/tiền giả với mốc 0.'
                    : <>Dự kiến: <span className="font-semibold text-fg">{formatVnd(parsedPlannedAmount ?? 0)}</span></>}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="actual-amount" className="mb-1 block text-xs font-semibold text-fg">
                {eventType === 'delivery' ? 'Giá trị lô hàng (tùy chọn, VND)' : 'Số tiền thực tế (VND)'}
              </label>
              <input
                id="actual-amount"
                type="number"
                min={0}
                step="1000"
                value={actualAmountVnd}
                aria-invalid={isActualAmountNegative}
                onChange={(e) => setActualAmountVnd(e.target.value)}
                className={`focus-ring w-full rounded-control border bg-surface px-3 py-2 text-sm text-fg ${isActualAmountNegative ? 'border-danger' : 'border-border'}`}
              />
              {isActualAmountNegative ? (
                <p role="alert" className="mt-1 text-xs font-medium text-danger">
                  Số tiền thực tế (VND) không được nhỏ hơn 0.
                </p>
              ) : (
                <p className="mt-1 text-[11px] text-muted">
                  Thực tế: <span className="font-semibold text-fg">{formatVnd(parsedActualAmount ?? 0)}</span>
                </p>
              )}
            </div>
          </div>

          <div className="tracking-live-variance" role="status" aria-live="polite">
            <p className="text-caption font-semibold uppercase tracking-[.1em] text-muted">
              Đối chiếu nhanh ({getTrackingEventTypeLabel(eventType)})
            </p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <div className="tracking-variance-metric">
                <span>Sai lệch thời gian</span>
                <strong>
                  {isActualDayNegative || isPlannedDayNegative
                    ? 'Số ngày không hợp lệ (< 0)'
                    : dayVariance == null
                    ? 'Phát sinh mới (không so ngày dự kiến)'
                    : dayVariance === 0
                    ? 'Đúng ngày kế hoạch'
                    : `${dayVariance > 0 ? '+' : ''}${dayVariance} ngày (${dayVariance > 0 ? 'muộn hơn' : 'sớm hơn'})`}
                </strong>
              </div>
              <div className="tracking-variance-metric">
                <span>Sai lệch số tiền</span>
                <strong className={isActualAmountNegative || isPlannedAmountNegative ? 'text-danger' : getVarianceAmountClass(eventType, amountVariance)}>
                  {isActualAmountNegative || isPlannedAmountNegative
                    ? 'Số tiền không hợp lệ (< 0)'
                    : amountVariance == null
                    ? 'Phát sinh mới'
                    : `${amountVariance > 0 ? '+' : ''}${formatVnd(amountVariance)}${
                        getVarianceAmountHint(eventType, amountVariance)
                          ? ` (${getVarianceAmountHint(eventType, amountVariance)})`
                          : ''
                      }`}
                </strong>
              </div>
            </div>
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

      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <SectionHeader
            title="Các sự kiện đã ghi nhận"
            description={`${events.length} sự kiện thực tế trong hồ sơ này.`}
            icon={<ListFilter className="size-4 text-primary" />}
          />
          <button
            type="button"
            onClick={() => void fetchData()}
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
            description="Hãy chọn mốc kế hoạch ở trên hoặc tự thêm các lần thanh toán, nhận hàng, thu tiền."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-surface-2/60 text-muted">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Loại sự kiện</th>
                  <th className="px-3 py-2.5 font-semibold">Mô tả</th>
                  <th className="px-3 py-2.5 text-center font-semibold">Ngày (KH → TT)</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Kế hoạch</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Thực tế</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {events.map((ev) => (
                  <tr key={ev.event_id} className="transition-colors hover:bg-surface-2/40">
                    <td className="whitespace-nowrap px-3 py-2.5">{getEventTypeBadge(ev.event_type)}</td>
                    <td className="px-3 py-2.5 font-medium text-fg">{ev.description || '—'}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-center tabular-nums">
                      {ev.planned_day != null ? `Ngày ${ev.planned_day}` : 'Phát sinh'} →{' '}
                      {ev.actual_day != null ? `Ngày ${ev.actual_day}` : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-muted">
                      {ev.planned_amount_vnd != null ? formatVnd(ev.planned_amount_vnd) : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums font-semibold text-fg">
                      {ev.actual_amount_vnd != null ? formatVnd(ev.actual_amount_vnd) : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        disabled={deletingEventId === ev.event_id}
                        onClick={() => void handleDeleteEvent(ev.event_id)}
                        title="Xóa sự kiện này"
                        aria-label={`Xóa sự kiện ${ev.description || ev.event_id}`}
                        className="inline-flex items-center justify-center rounded-control p-1 text-muted transition hover:bg-danger/10 hover:text-danger disabled:opacity-40"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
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
