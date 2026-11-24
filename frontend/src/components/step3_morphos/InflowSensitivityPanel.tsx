import { useEffect, useState } from 'react';
import { AlertTriangle, Clock3, RefreshCw, ShieldCheck } from 'lucide-react';
import { Button, Card, SectionHeader, Skeleton } from '../common';
import { api } from '../../services/api';
import { formatVnd } from '../../utils/formatters';
import type { InflowSensitivityResponse, MorphosPlan } from '../../types';

interface InflowSensitivityPanelProps {
  rawPlanRequest: MorphosPlan;
}

export function InflowSensitivityPanel({ rawPlanRequest }: InflowSensitivityPanelProps) {
  const [data, setData] = useState<InflowSensitivityResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const analyze = async () => {
    setLoading(true);
    setError('');
    try {
      setData(await api.getInflowSensitivity(rawPlanRequest));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể phân tích độ trễ từng khoản thu.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setData(null);
    void analyze();
  }, [rawPlanRequest]);

  return (
    <Card className="space-y-4">
      <SectionHeader
        title="Độ nhạy theo từng khoản thu"
        description="Mỗi lần chỉ dịch một khoản thu; các đầu vào khác giữ nguyên. MORPHOS tìm số ngày trễ tối đa mà mọi mốc vẫn đạt mức dự phòng."
        icon={<Clock3 className="size-4" />}
        action={<Button size="sm" variant="secondary" onClick={() => void analyze()} isLoading={loading} leftIcon={<RefreshCw className="size-3.5" />}>Tính lại</Button>}
      />
      {loading ? (
        <div role="status" className="space-y-2"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>
      ) : error ? (
        <p role="alert" className="rounded-control border border-danger/20 bg-danger/10 p-3 text-sm text-danger">{error}</p>
      ) : data && !data.can_analyze ? (
        <div role="status" className="flex items-start gap-2 rounded-control border border-warning/30 bg-warning/10 p-3 text-sm text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{data.message || 'Chưa thể phân tích vì dữ liệu thiếu hoặc phương án gốc đã xuống dưới mức dự phòng.'}</span>
        </div>
      ) : data?.items.length ? (
        <>
          <p className="flex items-center gap-2 text-xs text-muted"><ShieldCheck className="size-4 text-success" aria-hidden="true" /> Phương án gốc đang đạt mức dự phòng. Xếp hạng từ khoản ít chịu trễ nhất.</p>
          <ul className="divide-y divide-border rounded-card border border-border">
            {data.items.map(item => (
              <li key={`${item.inflow_index}-${item.label}`} className="flex flex-wrap items-center justify-between gap-3 p-3 sm:px-4">
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold text-fg">{item.label || `Khoản thu ${item.inflow_index + 1}`}</p>
                  <p className="mt-1 text-xs text-muted">Dự kiến Ngày {item.planned_day} · {formatVnd(item.amount_vnd)}</p>
                  {item.first_failing_delay_days != null && (
                    <p className="mt-1 text-xs text-warning">Nếu trễ thêm {item.first_failing_delay_days} ngày: mốc Ngày {item.first_failure_day} thiếu {formatVnd(item.shortfall_vnd ?? 0)} so với dự phòng.</p>
                  )}
                </div>
                <div className="rounded-control bg-surface-2 px-3 py-2 text-right">
                  <p className="font-mono text-sm font-bold tabular-nums text-fg">
                    {item.limit_reached ? `≥ ${item.max_safe_delay_days} ngày` : `${item.max_safe_delay_days} ngày`}
                  </p>
                  <p className="text-[11px] text-muted">trễ tối đa còn an toàn</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="text-[11px] leading-relaxed text-muted">Phạm vi quét tối đa {data.max_delay_days_scanned} ngày. Nhãn “≥” nghĩa là chưa tìm thấy điểm gãy trong phạm vi này; không khẳng định an toàn vô hạn. Đây là kịch bản tính toán, không phải dự báo ngày thu.</p>
        </>
      ) : (
        <p className="text-sm text-muted">Chưa có khoản thu dự kiến để phân tích độ nhạy.</p>
      )}
    </Card>
  );
}
