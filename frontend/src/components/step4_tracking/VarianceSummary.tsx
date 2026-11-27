import React, { useState, useEffect } from 'react';
import { Table, AlertTriangle, Scale, Info, RefreshCw, Download } from 'lucide-react';
import { Card, SectionHeader, EmptyState, Skeleton, Button } from '../common';
import { api } from '../../services/api';
import { formatVnd } from '../../utils/formatters';
import type { VarianceSummaryResponse, ActualEventType } from '../../types';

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

  const getEventTypeLabel = (type: ActualEventType) => {
    switch (type) {
      case 'payment':
        return 'Thanh toán';
      case 'delivery':
        return 'Giao hàng';
      case 'inflow':
        return 'Khoản thu';
      case 'other':
      default:
        return 'Khác';
    }
  };

  const exportCsv = () => {
    if (!data || data.events.length === 0) return;
    const escapeCsv = (value: string | number | null | undefined) => {
      const text = value == null ? '' : String(value);
      return `"${text.replace(/"/g, '""')}"`;
    };
    const rows = [
      ['Loại sự kiện', 'Ngày kế hoạch', 'Ngày thực tế', 'Sai lệch ngày', 'Số tiền kế hoạch', 'Số tiền thực tế', 'Sai lệch tiền', 'Mô tả'],
      ...data.events.map(event => [
        getEventTypeLabel(event.event_type),
        event.planned_day ?? '',
        event.actual_day ?? '',
        event.variance_days ?? ((event.actual_day ?? 0) - (event.planned_day ?? 0)),
        event.planned_amount_vnd ?? 0,
        event.actual_amount_vnd ?? 0,
        event.variance_amount_vnd ?? ((event.actual_amount_vnd ?? 0) - (event.planned_amount_vnd ?? 0)),
        event.description ?? '',
      ]),
    ];
    const csv = '\ufeff' + rows.map(row => row.map(escapeCsv).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `vietbiz-variance-${decisionId.slice(0, 8)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <Card className="space-y-5">
      <div className="flex items-start justify-between gap-4">
        <SectionHeader
          title="Bảng phân tích sai lệch (Variance Analysis)"
          description="Đánh giá chi tiết sự chênh lệch về thời gian (tiến độ) và dòng tiền (ngân sách) giữa kế hoạch và thực tế."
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
            onClick={fetchVariance}
            title="Làm mới tổng hợp"
            className="focus-ring rounded-control p-1.5 text-muted hover:bg-surface-2 hover:text-fg"
          >
            <RefreshCw className="size-4" />
          </button>
        </div>
      </div>

      {/* Tuyên bố miễn trừ trách nhiệm chuẩn */}
      <div className="flex items-start gap-2.5 rounded-control border border-warning/30 bg-warning/10 p-3 text-xs text-warning leading-relaxed">
        <AlertTriangle className="size-4 shrink-0 mt-0.5" />
        <div>
          <strong className="font-semibold">Lưu ý mô phỏng: </strong>
          <span>Theo dõi và mô phỏng dòng tiền theo dữ liệu cập nhật — chưa phải "AI dự đoán". Doanh nghiệp hoàn toàn kiểm soát số liệu đầu vào.</span>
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
          description="Chưa có sự kiện thực tế nào để tính toán sai lệch. Hãy thêm các khoản thu/chi thực tế ở bảng trên."
        />
      ) : (
        <>
          {/* KPI Tóm Tắt */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-card border border-border bg-surface-2/40 p-3">
              <p className="text-[11px] font-medium text-muted">Số sự kiện</p>
              <p className="mt-1 font-mono text-lg font-bold text-fg">{data.total_events_count}</p>
            </div>
            <div className="rounded-card border border-border bg-surface-2/40 p-3">
              <p className="text-[11px] font-medium text-muted">Tổng kế hoạch</p>
              <p className="mt-1 font-mono text-sm font-semibold text-fg">
                {formatVnd(data.total_planned_amount_vnd)}
              </p>
            </div>
            <div className="rounded-card border border-border bg-surface-2/40 p-3">
              <p className="text-[11px] font-medium text-muted">Tổng thực tế</p>
              <p className="mt-1 font-mono text-sm font-semibold text-fg">
                {formatVnd(data.total_actual_amount_vnd)}
              </p>
            </div>
            <div className="rounded-card border border-border bg-surface-2/40 p-3">
              <p className="text-[11px] font-medium text-muted">Tổng sai lệch dòng tiền</p>
              <p className={`mt-1 font-mono text-sm font-bold ${
                data.total_variance_amount_vnd > 0 ? 'text-danger' : data.total_variance_amount_vnd < 0 ? 'text-success' : 'text-fg'
              }`}>
                {data.total_variance_amount_vnd > 0 ? `+${formatVnd(data.total_variance_amount_vnd)}` : formatVnd(data.total_variance_amount_vnd)}
              </p>
            </div>
          </div>

          {/* Bảng Chi Tiết Sai Lệch */}
          <div className="overflow-x-auto rounded-card border border-border">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-surface-2/70 text-muted">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">Loại sự kiện</th>
                  <th className="py-2.5 px-3 font-semibold text-center">Ngày kế hoạch</th>
                  <th className="py-2.5 px-3 font-semibold text-center">Ngày thực tế</th>
                  <th className="py-2.5 px-3 font-semibold text-center">Sai lệch ngày</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Số tiền kế hoạch</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Số tiền thực tế</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Sai lệch tiền (VND)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.events.map((ev) => {
                  const varianceDays = ev.variance_days ?? ((ev.actual_day ?? 0) - (ev.planned_day ?? 0));
                  const varianceAmount = ev.variance_amount_vnd ?? ((ev.actual_amount_vnd ?? 0) - (ev.planned_amount_vnd ?? 0));
                  return (
                    <tr key={ev.event_id} className="hover:bg-surface-2/40 transition-colors">
                      <td className="py-2.5 px-3 font-medium text-fg">
                        <div>
                          <span>{getEventTypeLabel(ev.event_type)}</span>
                          {ev.description && (
                            <p className="text-[11px] text-muted line-clamp-1">{ev.description}</p>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center tabular-nums text-muted">
                        Ngày {ev.planned_day ?? '—'}
                      </td>
                      <td className="py-2.5 px-3 text-center tabular-nums font-medium text-fg">
                        Ngày {ev.actual_day ?? '—'}
                      </td>
                      <td className="py-2.5 px-3 text-center tabular-nums">
                        {varianceDays === 0 ? (
                          <span className="text-muted">Đúng hạn (0)</span>
                        ) : varianceDays > 0 ? (
                          <span className="font-semibold text-warning">+{varianceDays} ngày (chậm)</span>
                        ) : (
                          <span className="font-semibold text-primary">{varianceDays} ngày (sớm)</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-muted">
                        {formatVnd(ev.planned_amount_vnd ?? 0)}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-fg">
                        {formatVnd(ev.actual_amount_vnd ?? 0)}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-semibold">
                        {varianceAmount === 0 ? (
                          <span className="text-muted">0 ₫</span>
                        ) : varianceAmount > 0 ? (
                          <span className="text-danger">+{formatVnd(varianceAmount)}</span>
                        ) : (
                          <span className="text-success">{formatVnd(varianceAmount)}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {/* Dòng Tổng Cộng (Totals row) */}
              <tfoot className="border-t-2 border-border bg-surface-2/60 font-semibold text-fg">
                <tr>
                  <td colSpan={4} className="py-2.5 px-3">
                    Tổng cộng ({data.events.length} sự kiện)
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums">
                    {formatVnd(data.total_planned_amount_vnd)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums">
                    {formatVnd(data.total_actual_amount_vnd)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums">
                    <span className={data.total_variance_amount_vnd > 0 ? 'text-danger' : data.total_variance_amount_vnd < 0 ? 'text-success' : ''}>
                      {data.total_variance_amount_vnd > 0 ? `+${formatVnd(data.total_variance_amount_vnd)}` : formatVnd(data.total_variance_amount_vnd)}
                    </span>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* AI Summary Note */}
          <div className="rounded-card border border-primary/20 bg-primary/5 p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-primary">
              <Info className="size-4 shrink-0" />
              <span>Ghi chú phân tích & kiểm soát dòng tiền</span>
            </div>
            <p className="text-xs text-fg leading-relaxed">
              {data.ai_summary_note || 'Tóm tắt: Xem sai lệch bên dưới. Đây là theo dõi và mô phỏng dòng tiền theo dữ liệu cập nhật — không phải dự báo AI.'}
            </p>
          </div>
        </>
      )}
    </Card>
  );
};
