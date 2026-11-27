import { useEffect, useState } from 'react';
import { ArrowRight, Check, CircleDollarSign, Sparkles } from 'lucide-react';
import { Button, Card } from '../common';
import { api } from '../../services/api';
import type { BillingCatalog, BillingPlan } from '../../types';

interface PricingPageProps {
  onStartTrial: () => void;
}

const numberFormat = new Intl.NumberFormat('vi-VN');

const planBadges: Record<BillingPlan['id'], string> = {
  free: 'MIỄN PHÍ PILOT',
  pro_monthly: 'TRẢ THEO THÁNG',
  pro_quarterly: 'TIẾT KIỆM KHOẢNG 25%',
  enterprise: 'DOANH NGHIỆP',
};

function formatVnd(amount: number): string {
  return amount === 0 ? '0 VNĐ' : `${numberFormat.format(amount)}đ`;
}

function getBillingLabel(plan: BillingPlan): string {
  if (plan.billing_interval === 'month') return '/ tháng';
  if (plan.billing_interval === 'quarter') return '/ 3 tháng';
  return '';
}

function getStatusLabel(plan: BillingPlan): string {
  if (plan.status === 'pilot') return 'Đang dùng thử';
  if (plan.status === 'custom') return 'Đang hoàn thiện';
  return 'Giá đề xuất';
}

function formatPlanPrice(plan: BillingPlan): string {
  if (plan.price_amount === null) return 'Báo giá riêng';
  return formatVnd(plan.price_amount);
}

export function PricingPage({ onStartTrial }: PricingPageProps) {
  const [catalog, setCatalog] = useState<BillingCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    api.getBillingPlans()
      .then(data => { if (active) setCatalog(data); })
      .catch(() => { if (active) setLoadFailed(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reloadKey]);

  const monthlyPrice = catalog?.plans.find(plan => plan.id === 'pro_monthly')?.price_amount;
  const quarterlyPlan = catalog?.plans.find(plan => plan.id === 'pro_quarterly');
  const referenceQuarterPrice = monthlyPrice !== null && monthlyPrice !== undefined ? monthlyPrice * 3 : null;
  const quarterlySavings = referenceQuarterPrice !== null && quarterlyPlan?.price_amount !== null && quarterlyPlan?.price_amount !== undefined
    ? referenceQuarterPrice - quarterlyPlan.price_amount
    : null;
  const savingsPercent = referenceQuarterPrice && quarterlySavings !== null
    ? Math.round((quarterlySavings / referenceQuarterPrice) * 100)
    : null;

  return (
    <div className="space-y-6">
      <Card className="border-primary/25 bg-primary/[0.035] p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="max-w-3xl">
            <p className="text-caption font-semibold tracking-wide text-primary">VIETBIZ GENESIS · GÓI DỊCH VỤ</p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-fg sm:text-3xl">Chọn cách bắt đầu phù hợp</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted sm:text-base">
              Từ pilot miễn phí đến các phương án thuê bao dành cho người bán cần thẩm định quyết định nhập hàng thường xuyên.
            </p>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border border-warning/30 bg-warning/10 px-3 py-1.5 text-caption font-semibold text-warning">
            <CircleDollarSign className="size-3.5" aria-hidden="true" /> Giá đang đề xuất
          </span>
        </div>
      </Card>

      <Card role="note" className="flex items-start gap-3 border-warning/25 bg-warning/[0.045] p-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-control bg-warning/10 text-warning">
          <CircleDollarSign className="size-4" aria-hidden="true" />
        </span>
        <p className="text-sm leading-relaxed text-muted">
          Giá Pro là phương án đề xuất để thiết kế gói, chưa phải giá đang bán. App hiện chưa thu tiền hoặc phân quyền tính năng theo gói; các công cụ hiện có đang dùng chung trong giai đoạn pilot. Quyền lợi Enterprise cũng chưa được chốt.
        </p>
      </Card>

      <section aria-labelledby="pricing-plans-title" className="space-y-4">
        <div>
          <p className="text-caption font-semibold tracking-wide text-muted">BẢNG GIÁ DỰ KIẾN</p>
          <h2 id="pricing-plans-title" className="mt-1 text-h2">Bắt đầu miễn phí, chọn kỳ hạn khi sẵn sàng</h2>
          <p className="mt-1 text-sm text-muted">Phương án 3 tháng tiết kiệm so với ba kỳ thanh toán tháng theo mức giá đề xuất.</p>
        </div>

        {loading && <Card role="status" className="p-5 text-sm text-muted">Đang tải bảng gói dịch vụ…</Card>}
        {loadFailed && (
          <Card role="alert" className="flex flex-wrap items-center justify-between gap-3 border-warning/30 bg-warning/5 p-4">
            <p className="text-sm text-muted">Không tải được bảng gói dịch vụ. Hãy thử kết nối lại.</p>
            <Button variant="secondary" size="sm" onClick={() => setReloadKey(key => key + 1)}>Tải lại</Button>
          </Card>
        )}

        {catalog && catalog.plans.length > 0 && (
          <div className="grid items-stretch gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {catalog.plans.map(plan => {
              const isFree = plan.id === 'free';
              const isFeatured = plan.id === 'pro_quarterly';
              const isQuarterly = plan.id === 'pro_quarterly';
              const isEnterprise = plan.id === 'enterprise';

              return (
                <Card
                  key={plan.id}
                  className={`relative flex min-h-full flex-col gap-4 p-5 ${isFeatured ? 'border-primary/55 bg-primary/[0.035] shadow-card' : ''}`}
                  aria-label={`${plan.name} — ${getStatusLabel(plan)}`}
                >
                  {isFeatured && (
                    <span className="absolute -top-2.5 right-4 inline-flex items-center gap-1 rounded-full border border-primary/30 bg-surface px-2.5 py-1 text-[10px] font-bold tracking-wide text-primary shadow-xs">
                      <Sparkles className="size-3" aria-hidden="true" /> {planBadges[plan.id]}
                    </span>
                  )}

                  <div className="min-h-[110px]">
                    {!isFeatured && (
                      <span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-bold tracking-wide ${isFree ? 'border-success/25 bg-success/10 text-success' : plan.id === 'enterprise' ? 'border-border bg-surface-2 text-muted' : 'border-primary/25 bg-primary/10 text-primary'}`}>
                        {planBadges[plan.id]}
                      </span>
                    )}
                    <h3 className="mt-3 font-display text-lg font-bold text-fg">{plan.name}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted">{plan.description}</p>
                  </div>

                  <div className="min-h-[108px] border-y border-border py-3">
                    {isQuarterly && referenceQuarterPrice !== null && quarterlySavings !== null && savingsPercent !== null && (
                      <p className="text-xs text-muted">
                        <span className="sr-only">Giá tháng nhân ba: </span>
                        <s>{formatVnd(referenceQuarterPrice)}</s>
                      </p>
                    )}
                    <p className={`font-display text-2xl font-bold leading-tight tabular-nums ${plan.id === 'enterprise' ? 'text-primary' : 'text-fg'}`}>
                      {formatPlanPrice(plan)}
                      {plan.price_amount !== null && getBillingLabel(plan) && (
                        <span className="font-sans text-xs font-medium text-muted"> {getBillingLabel(plan)}</span>
                      )}
                    </p>
                    {isQuarterly && plan.price_amount !== null && (
                      <>
                        <p className="mt-1 text-xs text-muted">≈ {formatVnd(Math.round(plan.price_amount / 3))} / tháng</p>
                        {quarterlySavings !== null && savingsPercent !== null && (
                          <p className="mt-2 inline-flex rounded-full border border-success/25 bg-success/10 px-2 py-0.5 text-[10px] font-semibold text-success">
                            Tiết kiệm {formatVnd(quarterlySavings)} (~{savingsPercent}%) nếu chốt giá đề xuất
                          </p>
                        )}
                      </>
                    )}
                    {isFree && <p className="mt-1 text-xs text-muted">Miễn phí trong giai đoạn pilot</p>}
                  </div>

                  <div>
                    <p className="text-caption font-semibold tracking-wide text-muted">{isEnterprise ? 'TRẠNG THÁI GÓI' : 'TÍNH NĂNG HIỆN CÓ'}</p>
                    {isEnterprise ? (
                      <p className="mt-3 text-sm leading-relaxed text-muted">Quyền lợi Enterprise chưa được chốt trong phiên bản hiện tại.</p>
                    ) : (
                      <ul className="mt-3 space-y-2.5">
                        {plan.features.map(feature => (
                          <li key={feature} className="flex items-start gap-2 text-sm leading-relaxed text-fg">
                            <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
                            <span>{feature}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="mt-auto pt-1">
                    {isFree ? (
                      <Button variant="secondary" className="w-full" onClick={onStartTrial} rightIcon={<ArrowRight className="size-4" />}>
                        Dùng thử miễn phí
                      </Button>
                    ) : (
                      <Button
                        className="w-full"
                        disabled
                        disabledTooltip={plan.id === 'enterprise'
                          ? 'Gói Enterprise và kênh tư vấn chưa được hoàn thiện.'
                          : 'Giá đang là phương án đề xuất; thanh toán chưa được tích hợp.'}
                      >
                        {plan.id === 'enterprise' ? 'Đang hoàn thiện' : 'Chưa mở bán'}
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        {catalog && catalog.plans.length === 0 && (
          <Card role="status" className="p-5 text-sm text-muted">Chưa có gói dịch vụ nào được cấu hình.</Card>
        )}
      </section>

      <p className="text-xs leading-relaxed text-muted">
        * Mức tiết kiệm được tính từ 3 × 199.000đ so với 449.000đ; chỉ có hiệu lực nếu các mức giá đề xuất được thông qua.
      </p>
    </div>
  );
}
