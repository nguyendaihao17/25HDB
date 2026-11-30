import React, { useState, useEffect } from 'react';
import { Table, AlertTriangle, Scale, Info, RefreshCw, Download } from 'lucide-react';
import { Card, SectionHeader, EmptyState, Skeleton, Button } from '../common';
import { api } from '../../services/api';
import { formatVnd } from '../../utils/formatters';
import {
  getTrackingEventTypeLabel,
  getVarianceAmountClass,
  getVarianceAmountHint,
} from '../../utils/trackingVariance';
import type { VarianceSummaryResponse } from '../../types';

interface VarianceSummaryProps {
  decisionId: string;
  refreshKey?: number;
}

export const VarianceSummary: React.FC<VarianceSummaryProps> = ({
  decisionId,
  refreshKey,
}) => {
  const [data, setData] = useState<VarianceSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchVariance = async () => {
    if (!decisionId) return;
    try {
      setLoading(true);
      setError(null);
      const res = await api.getVarianceSummary(decisionId);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải bảng tổng hợp sai lệch');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchVariance();
  }, [decisionId, refreshKey]);

  const exportCsv = () => {
    if (!data || data.events.length === 0) return;
    const escapeCsv = (value: string | number | null | undefined) => {
      const text = value == null ? '' : String(value);
      return `"${text.replace(/"/g, '""')}"`;
    };
    const rows = [
      [
        'Loại sự kiện',
        'Ngày kế hoạch',
        'Ngày thực tế',
        'Sai lệch ngày',
        'Số tiền kế hoạch (VND)',
        'Số tiền thực tế (VND)',
        'Sai lệch tiền (VND)',
        'Đánh giá',
        'Mô tả',
      ],
      ...data.events.map((event) => {
        const hint = getVarianceAmountHint(event.event_type, event.variance_amount_vnd) ?? '';
        return [
          getTrackingEventTypeLabel(event.event_type),
          event.planned_day ?? '',
          event.actual_day ?? '',
          event.variance_days ?? '',
          event.planned_amount_vnd ?? '',
          event.actual_amount_vnd ?? '',
          event.variance_amount_vnd ?? '',
          hint,
          event.description ?? '',
        ];
      }),
    ];
    const csv = '\ufeff' + rows.map((row) => row.map(escapeCsv).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `vietbiz-variance-${decisionId.slice(0, 8)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const plannedInflow = data?.total_planned_inflow_vnd ?? 0;
  const actualInflow = data?.total_actual_inflow_vnd ?? 0;
  const inflowVar = data?.inflow_variance_vnd ?? actualInflow - plannedInflow;

  const plannedOutflow = data?.total_planned_outflow_vnd ?? 0;
  const actualOutflow = data?.total_actual_outflow_vnd ?? 0;
  const outflowVar = data?.outflow_variance_vnd ?? actualOutflow - plannedOutflow;

  const netPlanned = data?.net_planned_cashflow_vnd ?? plannedInflow - plannedOutflow;
  const netActual = data?.net_actual_cashflow_vnd ?? actualInflow - actualOutflow;
  const netVar = data?.net_cashflow_variance_vnd ?? netActual - netPlanned;

  const avgDeliveryDelay = data?.avg_delivery_delay_days;
  const avgInflowDelay = data?.avg_inflow_delay_days;

  return (
    <Card className="space-y-5">
      <div className="flex items-start justify-between gap-4">
        <SectionHeader
          title="Bảng phân tích sai lệch (Variance Analysis)"
          description="Tách rạch ròi Dòng Thu (Inflow) và Dòng Chi (Outflow) để kiểm soát thâm hụt dòng tiền ròng thực tế."
          icon={<Scale className="size-4 text-primary" />}
        />
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={exportCsv}
            disabled={!data || data.events.length === 0}
            disabledTooltip="Cần có ít nhất một sự kiện thực tế để xuất báo cáo."
            leftIcon={<Download className="size-3.5" />}
          >
            Xuất CSV
          </Button>
          <button
            type="button"
            onClick={() => void fetchVariance()}
            title="Làm mới tổng hợp"
            className="focus-ring rounded-control p-1.5 text-muted hover:bg-surface-2 hover:text-fg"
          >
            <RefreshCw className="size-4" />
          </button>
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-control border border-warning/30 bg-warning/10 p-3 text-xs leading-relaxed text-warning">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" />
        <div>
          <strong className="font-semibold">Nguyên tắc đối soát CFO: </strong>
          <span>
            Khoản Thu thiếu (<span className="font-semibold">−</span>) và Khoản Chi vượt (<span className="font-semibold">+</span>) đều làm giảm Dòng tiền ròng và được cảnh báo đỏ độc lập, không tự bù trừ sai số.
          </span>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      ) : error ? (
        <div role="alert" className="rounded-control bg-danger/10 p-3 text-xs text-danger">
          {error}
        </div>
      ) : !data || data.events.length === 0 ? (
        <EmptyState
          icon={<Table className="size-5" />}
          title="Chưa có dữ liệu sai lệch"
          description="Chưa có sự kiện thực tế nào để tính toán sai lệch. Hãy ghi nhận khoản thu/chi ở bảng trên."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-card border border-border bg-surface-2/40 p-3">
              <p className="text-[11px] font-medium text-muted">Thực thu vs Kế hoạch</p>
              <p className="mt-1 font-mono text-sm font-bold text-fg">{formatVnd(actualInflow)}</p>
              <p className={`mt-0.5 font-mono text-xs font-semibold ${getVarianceAmountClass('inflow', inflowVar)}`}>
                {inflowVar > 0 ? `+${formatVnd(inflowVar)} (Thu vượt)` : inflowVar < 0 ? `${formatVnd(inflowVar)} (Thu hụt)` : 'Khớp 100%'}
              </p>
              <p className="mt-0.5 text-[10px] text-muted">KH đã đối soát: {formatVnd(plannedInflow)}</p>
            </div>

            <div className="rounded-card border border-border bg-surface-2/40 p-3">
              <p className="text-[11px] font-medium text-muted">Thực chi vs Kế hoạch</p>
              <p className="mt-1 font-mono text-sm font-bold text-fg">{formatVnd(actualOutflow)}</p>
              <p className={`mt-0.5 font-mono text-xs font-semibold ${getVarianceAmountClass('payment', outflowVar)}`}>
                {outflowVar > 0 ? `+${formatVnd(outflowVar)} (Chi vượt)` : outflowVar < 0 ? `${formatVnd(outflowVar)} (Tiết kiệm)` : 'Khớp 100%'}
              </p>
              <p className="mt-0.5 text-[10px] text-muted">KH đã đối soát: {formatVnd(plannedOutflow)}</p>
            </div>

            <div className="rounded-card border border-border bg-surface-2/40 p-3">
              <p className="text-[11px] font-medium text-muted">Chênh lệch Dòng tiền Ròng</p>
              <p className={`mt-1 font-mono text-sm font-bold ${netVar > 0 ? 'text-success' : netVar < 0 ? 'text-danger' : 'text-fg'}`}>
                {netVar > 0 ? `+${formatVnd(netVar)}` : formatVnd(netVar)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted">
                {netVar < 0 ? 'Thâm hụt so với kế hoạch' : netVar > 0 ? 'Khả quan hơn kế hoạch' : 'Cân bằng đúng kế hoạch'}
              </p>
              <p className="mt-0.5 text-[10px] text-muted">Ròng thực tế: {formatVnd(netActual)}</p>
            </div>

            <div className="rounded-card border border-border bg-surface-2/40 p-3">
              <p className="text-[11px] font-medium text-muted">Tiến độ & Quy mô đối soát</p>
              <p className="mt-1 font-mono text-sm font-bold text-fg">{data.total_events_count} sự kiện</p>
              <p className="mt-0.5 text-[11px] text-muted">
                Giao hàng TB:{' '}
                <strong className="text-fg">
                  {avgDeliveryDelay == null ? '—' : `${avgDeliveryDelay > 0 ? '+' : ''}${avgDeliveryDelay} ngày`}
                </strong>
              </p>
              <p className="mt-0.5 text-[10px] text-muted">
                Tiền về TB:{' '}
                <strong className="text-fg">
                  {avgInflowDelay == null ? '—' : `${avgInflowDelay > 0 ? '+' : ''}${avgInflowDelay} ngày`}
                </strong>
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-card border border-border">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-surface-2/70 text-muted">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Loại sự kiện</th>
                  <th className="px-3 py-2.5 text-center font-semibold">Ngày kế hoạch</th>
                  <th className="px-3 py-2.5 text-center font-semibold">Ngày thực tế</th>
                  <th className="px-3 py-2.5 text-center font-semibold">Sai lệch ngày</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Tiền kế hoạch</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Tiền thực tế</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Sai lệch tiền (VND)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.events.map((ev) => {
                  const varianceDays = ev.variance_days ?? null;
                  const varianceAmount = ev.variance_amount_vnd ?? null;
                  const amountTone = getVarianceAmountClass(ev.event_type, varianceAmount);
                  const amountHint = getVarianceAmountHint(ev.event_type, varianceAmount);
                  return (
                    <tr key={ev.event_id} className="transition-colors hover:bg-surface-2/40">
                      <td className="px-3 py-2.5 font-medium text-fg">
                        <div>
                          <span>{getTrackingEventTypeLabel(ev.event_type)}</span>
                          {ev.description && (
                            <p className="line-clamp-1 text-[11px] text-muted">{ev.description}</p>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-center tabular-nums text-muted">
                        {ev.planned_day != null ? `Ngày ${ev.planned_day}` : 'Phát sinh'}
                      </td>
                      <td className="px-3 py-2.5 text-center tabular-nums font-medium text-fg">
                        {ev.actual_day != null ? `Ngày ${ev.actual_day}` : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-center tabular-nums">
                        {varianceDays == null ? (
                          <span className="text-muted">—</span>
                        ) : varianceDays === 0 ? (
                          <span className="text-muted">Đúng hạn (0)</span>
                        ) : varianceDays > 0 ? (
                          <span className="font-semibold text-warning">+{varianceDays} ngày (muộn)</span>
                        ) : (
                          <span className="font-semibold text-primary">{varianceDays} ngày (sớm)</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-muted">
                        {ev.planned_amount_vnd != null ? formatVnd(ev.planned_amount_vnd) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums font-semibold text-fg">
                        {ev.actual_amount_vnd != null ? formatVnd(ev.actual_amount_vnd) : '—'}
                      </td>
                      <td className={`px-3 py-2.5 text-right tabular-nums font-semibold ${amountTone}`}>
                        {varianceAmount == null ? (
                          '—'
                        ) : varianceAmount === 0 ? (
                          formatVnd(0)
                        ) : (
                          <span>
                            {varianceAmount > 0 ? '+' : ''}
                            {formatVnd(varianceAmount)}
                            {amountHint ? ` (${amountHint})` : ''}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="border-t-2 border-border bg-surface-2/60 font-semibold text-fg">
                <tr>
                  <td colSpan={4} className="px-3 py-2.5">
                    Dòng tiền Ròng (Thu − Chi · {data.events.length} sự kiện)
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{formatVnd(netPlanned)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{formatVnd(netActual)}</td>
                  <td className={`px-3 py-2.5 text-right tabular-nums ${netVar > 0 ? 'text-success' : netVar < 0 ? 'text-danger' : ''}`}>
                    {netVar > 0 ? `+${formatVnd(netVar)}` : formatVnd(netVar)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="space-y-2 rounded-card border border-primary/20 bg-primary/5 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-primary">
              <Info className="size-4 shrink-0" />
              <span>Tổng hợp đối soát & Hiệu chuẩn dòng tiền</span>
            </div>
            <p className="text-xs leading-relaxed text-fg">{data.ai_summary_note}</p>
          </div>
        </>
      )}
    </Card>
  );
};
