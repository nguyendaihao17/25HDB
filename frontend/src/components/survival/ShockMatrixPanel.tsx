import React from 'react';
import { AlertCircle, Flame, ShieldAlert, Zap } from 'lucide-react';
import { Card } from '../common';
import type { ShockMatrixResponse } from '../../types';

interface ShockMatrixPanelProps {
  matrix: ShockMatrixResponse | null;
  isLoading?: boolean;
}

const shockMeta: Record<string, { title: string; desc: string; icon: any }> = {
  PLATFORM_FEE_INCREASE: {
    title: 'Phí sàn tăng +15%',
    desc: 'Các sàn TMĐT điều chỉnh tăng phí cố định hoặc phí thanh toán.',
    icon: Flame,
  },
  SETTLEMENT_DELAY: {
    title: 'Sàn hoãn đối soát +14 ngày',
    desc: 'Quy trình kiểm tra gian lận hoặc thay đổi chính sách rút tiền từ ví.',
    icon: Zap,
  },
  SALES_DECLINE: {
    title: 'Doanh số sụt giảm 30%',
    desc: 'Mùa thấp điểm hoặc áp lực cạnh tranh giá từ đối thủ.',
    icon: AlertCircle,
  },
  COD_RETURN_SURGE: {
    title: 'Hoàn hàng COD tăng +20%',
    desc: 'Mất phí ship 2 chiều, hư hại bao bì và đọng vốn lưu kho.',
    icon: ShieldAlert,
  },
};

export function ShockMatrixPanel({ matrix, isLoading = false }: ShockMatrixPanelProps) {
  if (isLoading) {
    return (
      <Card className="border-border p-6 text-center">
        <p className="text-sm text-muted animate-pulse">Đang kiểm tra sức chịu đựng của doanh nghiệp…</p>
      </Card>
    );
  }

  if (!matrix || !matrix.shocks.length) {
    return (
      <Card className="border-border p-6 text-center">
        <p className="text-sm text-muted">Chưa có dữ liệu ma trận cú sốc. Vui lòng bấm "Chạy phân tích Runway".</p>
      </Card>
    );
  }

  return (
    <Card className="border-border">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="text-h3 font-semibold text-fg flex items-center gap-2">
            <Flame className="size-5 text-danger" />
            Ma trận cú sốc: Điều gì giết doanh nghiệp trước?
          </h3>
          <p className="text-caption text-muted">
            Kiểm tra sức chịu đựng trước các biến cố thị trường thực tế. Đo lường ngày hết tiền bị đẩy sớm lên bao nhiêu.
          </p>
        </div>
        <span className="text-xs text-muted font-mono">
          Runway cơ sở: <strong>{matrix.base_runway_days} ngày</strong>
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {matrix.shocks.map((s, idx) => {
          const meta = shockMeta[s.shock_type] || {
            title: s.shock_type,
            desc: 'Kịch bản biến động tài chính',
            icon: AlertCircle,
          };
          const Icon = meta.icon;

          const severityStyle =
            s.severity_label === 'CRITICAL'
              ? { card: 'border-danger/25 bg-danger/5', badge: 'border-danger/25 bg-danger/10 text-danger', icon: 'bg-danger/10 text-danger' }
              : s.severity_label === 'SEVERE' || s.severity_label === 'MODERATE'
              ? { card: 'border-warning/25 bg-warning/5', badge: 'border-warning/25 bg-warning/10 text-warning', icon: 'bg-warning/10 text-warning' }
              : s.severity_label === 'MILD'
              ? { card: 'border-success/25 bg-success/5', badge: 'border-success/25 bg-success/10 text-success', icon: 'bg-success/10 text-success' }
              : { card: 'border-border bg-surface-2/50', badge: 'border-border bg-surface text-muted', icon: 'bg-primary/10 text-primary' };

          return (
            <div
              key={idx}
              className={`rounded-panel border p-4 shadow-2xs transition-all duration-200 hover:border-primary/40 hover:bg-surface hover:shadow-card-hover ${severityStyle.card}`}
            >
              <div className="flex min-w-0 items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className={`grid size-9 shrink-0 place-items-center rounded-control ${severityStyle.icon}`}>
                    <Icon className="size-4.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h4 className="text-sm font-semibold leading-tight text-fg">{meta.title}</h4>
                    <p className="mt-1 text-caption leading-relaxed text-muted">{meta.desc}</p>
                  </div>
                </div>

                <span className={`shrink-0 rounded-control border px-2.5 py-1 text-2xs font-bold uppercase tracking-wide ${severityStyle.badge}`}>
                  {s.severity_label}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
                <span className="text-caption font-medium text-muted">Tác động lên Runway</span>
                <div className="flex flex-wrap items-baseline justify-end gap-x-1.5 gap-y-1 text-right">
                  <span
                    className={`rounded-control px-2 py-0.5 font-mono text-base font-bold ${
                      s.days_shifted < 0 ? 'text-danger' : 'text-success'
                    } ${s.days_shifted < 0 ? 'bg-danger/10' : 'bg-success/10'}`}
                  >
                    {s.days_shifted > 0 ? `+${s.days_shifted}` : s.days_shifted} ngày
                  </span>
                  <span className="text-caption text-muted">
                    còn {s.shocked_runway_days} ngày
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
