import React from 'react';
import { AlertCircle, Flame, ShieldAlert, Zap } from 'lucide-react';
import { Card } from '../common';
import { formatCompactVnd } from '../../utils/formatters';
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
  SUPPLIER_PRICE_HIKE: {
    title: 'NCC tăng giá nhập +20%',
    desc: 'Biến động giá nguyên vật liệu hoặc tỷ giá CNY đội vốn nhập hàng.',
    icon: Flame,
  },
  COMPOUND_RETURN_FREEZE_SLUMP: {
    title: 'Đa cú sốc: Bão hoàn +15% · Giam ví +14d · Tụt đơn -25%',
    desc: 'Kịch bản cộng hưởng khi tỷ lệ hoàn tăng mạnh đồng thời sàn tạm giữ ví đối soát và doanh số sụt.',
    icon: ShieldAlert,
  },
  BORDER_STOCKOUT_DELAY: {
    title: 'Đa cú sốc: Tắc biên 14 ngày · Giá nhập +5%',
    desc: 'Hàng nhập về trễ gây đứt stock hụt dòng thu tạm thời kết hợp đội giá vốn.',
    icon: Flame,
  },
  PAYOUT_FREEZE: {
    title: 'Khóa ví / Tạm giữ thanh toán sàn 21 ngày',
    desc: 'Sàn tạm giữ đối soát để rà soát đơn hàng hoặc khiếu nại.',
    icon: Zap,
  },
};

function renderShockCard(s: ShockMatrixResponse['shocks'][number], isCompound = false) {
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
      : { card: 'border-border bg-surface-2/50', badge: 'border-border bg-surface text-muted', icon: 'bg-primary/10 text-primary' };
  const severityLabel = {
    CRITICAL: 'NGHIÊM TRỌNG',
    SEVERE: 'CAO',
    MODERATE: 'TRUNG BÌNH',
    MILD: 'THẤP',
  }[s.severity_label] ?? s.severity_label;
  const impactStyle = s.days_shifted < 0
    ? 'text-danger bg-danger/10'
    : s.days_shifted > 0
      ? 'text-success bg-success/10'
      : 'text-muted bg-surface-2';

  return (
    <div
      key={s.shock_type}
      className={`rounded-panel border p-4 shadow-2xs transition-all duration-200 hover:border-primary/40 hover:bg-surface hover:shadow-card-hover ${severityStyle.card}`}
    >
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className={`grid size-9 shrink-0 place-items-center rounded-control ${severityStyle.icon}`}>
            <Icon className="size-4.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h4 className="text-sm font-semibold leading-tight text-fg">{meta.title}</h4>
              {isCompound && (
                <span className="rounded-full border border-danger/30 bg-danger/10 px-2 py-0.5 text-[10px] font-bold text-danger">
                  Đa cú sốc
                </span>
              )}
            </div>
            <p className="mt-1 text-caption leading-relaxed text-muted">{meta.desc}</p>
          </div>
        </div>

        <span className={`shrink-0 rounded-control border px-2.5 py-1 text-2xs font-bold uppercase tracking-wide ${severityStyle.badge}`}>
          {severityLabel}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
        <span className="text-caption font-medium text-muted">Tác động lên Runway &amp; Đáy tiền</span>
        <div className="flex flex-wrap items-baseline justify-end gap-x-2 gap-y-1 text-right">
          <span className={`rounded-control px-2 py-0.5 font-mono text-sm font-bold ${impactStyle}`}>
            {s.days_shifted === 0 ? 'Không đổi' : `${s.days_shifted > 0 ? '+' : ''}${s.days_shifted} ngày`}
          </span>
          <span className="text-caption text-muted">
            còn {s.shocked_runway_days} ngày
          </span>
          {s.delta_min_balance_vnd != null && s.delta_min_balance_vnd < 0 && (
            <span className="w-full text-[11px] font-medium text-danger tabular-nums">
              Đáy tiền sụt thêm {formatCompactVnd(s.delta_min_balance_vnd)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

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
        <p className="text-sm text-muted">Chưa có dữ liệu cú sốc. Hãy cập nhật mô phỏng runway để so sánh các kịch bản.</p>
      </Card>
    );
  }

  return (
    <Card className="survival-analysis-card border-border">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-h3 font-semibold text-fg">
            <Flame className="size-5 text-danger" aria-hidden="true" />
            Tác động của các cú sốc
          </h3>
          <p className="mt-1 text-caption text-muted">
            Kịch bản mô phỏng so với runway cơ sở, theo lịch thu chi hiện tại.
          </p>
        </div>
        <span className="text-xs text-muted font-mono">
          Runway cơ sở: <strong>{matrix.base_runway_days} ngày</strong>
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {matrix.shocks.map((s) => renderShockCard(s, s.shock_type.startsWith('COMPOUND_') || s.shock_type === 'BORDER_STOCKOUT_DELAY'))}
      </div>

      {matrix.compound_shocks && matrix.compound_shocks.length > 0 && (
        <div className="mt-5 space-y-3 border-t border-border pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-sm font-bold text-danger">
              <ShieldAlert className="size-4" aria-hidden="true" />
              Đa cú sốc kết hợp (Compound Shocks)
            </h4>
            <span className="text-[11px] text-muted">Mô phỏng các rủi ro xảy ra đồng thời</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {matrix.compound_shocks.map((cs) => renderShockCard(cs, true))}
          </div>
        </div>
      )}
      <p className="mt-3 text-caption leading-relaxed text-muted">
        Đây là kịch bản giả định để so sánh độ nhạy, không phải dự báo chắc chắn về biến động thị trường.
      </p>
    </Card>
  );
}
