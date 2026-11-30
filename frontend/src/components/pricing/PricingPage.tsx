import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Check,
  CircleDollarSign,
  Coins,
  Cpu,
  Crown,
  Gauge,
  Layers,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { Button, Card } from '../common';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import type { BillingCatalog, BillingPlan, WorkspaceBillingUsage } from '../../types';

interface PricingPageProps {
  onStartTrial: () => void;
}

interface PlanPresentation {
  tierName: string;
  modelBadge: string;
  modelsIncluded: string[];
  badge: string;
  ctaLabel: string;
  subtitle: string;
}

const numberFormat = new Intl.NumberFormat('vi-VN');

const PLAN_PRESENTATION: Record<BillingPlan['id'], PlanPresentation> = {
  free: {
    tierName: 'Gói Free · Khởi nghiệp',
    modelBadge: 'VietBiz G1',
    modelsIncluded: ['Engine Tất định 0đ', 'VietBiz G1'],
    badge: 'MIỄN PHÍ VĨNH VIỄN',
    ctaLabel: 'Dùng gói Free · 25 Credits',
    subtitle: 'Phễu trải nghiệm 0đ chi phí API biên cho chủ shop mới',
  },
  pro_monthly: {
    tierName: 'Gói Pro Shop',
    modelBadge: 'VietBiz G1 + G2.1',
    modelsIncluded: ['VietBiz G1', 'VietBiz G2.1', 'Multimodal OCR'],
    badge: 'PHỔ BIẾN · PLUS',
    ctaLabel: 'Kích hoạt Pro Shop · 499k/tháng',
    subtitle: 'OCR báo giá, Auto-Project 365 ngày, so sánh NCC và theo dõi sai lệch',
  },
  pro_quarterly: {
    tierName: 'Gói Pro · Scale Seller',
    modelBadge: 'VietBiz G3 Pro',
    modelsIncluded: ['VietBiz G1', 'G2.1', 'VietBiz G3 Pro', 'Search Live'],
    badge: 'TIẾT KIỆM 25% · PRO',
    ctaLabel: 'Kích hoạt Pro · 449k/3 tháng',
    subtitle: 'Multi-step Copilot, Search Grounding & 5 ghế đội ngũ',
  },
  enterprise: {
    tierName: 'Gói Enterprise · Chuỗi & SME',
    modelBadge: 'VietBiz G3 Ultra',
    modelsIncluded: ['VietBiz G1–G3', 'G3 Ultra Dedicated', 'Private RAG & API'],
    badge: 'SLA 99.9% · DOANH NGHIỆP',
    ctaLabel: 'Đăng ký tư vấn Enterprise',
    subtitle: 'Triển khai riêng tư, đồng bộ ERP/POS & hạn mức 2.500+ Credits',
  },
};

const MODEL_MATRIX = [
  {
    id: 'G1',
    name: 'VietBiz G1',
    planLabel: 'Gói Free (25 Credits)',
    speed: 'Rất nhanh (< 2s)',
    reasoning: '1 Credit/lượt — hỏi đáp chiến thuật & giải thích chỉ số cơ bản',
    quoteOcr: 'Văn bản thuần & bóc tách trường cơ bản (0đ tất định)',
    morphos: 'Thẩm định dòng tiền MORPHOS & Radar Sinh tồn đầy đủ',
    ragQuota: '1 Workspace + Kho tri thức TMĐT chuẩn',
    highlight: false,
  },
  {
    id: 'G2.1',
    name: 'VietBiz G2.1',
    planLabel: 'Gói Pro Shop (200 Credits)',
    speed: 'Nhanh (~ 2–4s)',
    reasoning: '2 Credits/AI Brief — phân tích đa chiều & Roleplay True Margin',
    quoteOcr: '4 Credits/lần — OCR đa ảnh/PDF 1688 (CNY/USD, Incoterms, MOQ)',
    morphos: 'MORPHOS + Auto-Project 365 ngày & Độ nhạy khoản thu',
    ragQuota: '2 Workspaces + 2 thành viên + Top-up Credits linh hoạt',
    highlight: false,
  },
  {
    id: 'G3',
    name: 'VietBiz G3 Pro',
    planLabel: 'Gói Pro (600 Credits)',
    speed: 'Chuyên sâu (~ 4–6s)',
    reasoning: '3 Credits/Copilot — tự chạy 2-3 tool liên hoàn & Search Live',
    quoteOcr: 'Đa chứng từ + Đối chiếu chéo báo giá & lịch sử giá',
    morphos: 'MORPHOS Pro + Ma trận Đa Cú Sốc Kết Hợp & P10–P90',
    ragQuota: '5 Workspaces + 5 ghế RBAC + Ưu tiên embedding RAG',
    highlight: true,
  },
  {
    id: 'G3_ULTRA',
    name: 'VietBiz G3 Ultra',
    planLabel: 'Gói Enterprise (2.500+ Credits)',
    speed: 'Dedicated SLA 99.9%',
    reasoning: 'Mô hình chuyên biệt theo dữ liệu tài chính & quy trình duyệt đa cấp',
    quoteOcr: 'Xử lý lô lớn + Webhook / API đồng bộ ERP, POS & Kế toán',
    morphos: 'Hợp nhất dòng tiền đa chi nhánh & xuất Audit Log kiểm toán',
    ragQuota: 'Tới 25+ Workspaces, Private RAG riêng tư & Cố vấn triển khai',
    highlight: false,
  },
] as const;

function formatVnd(amount: number): string {
  return amount === 0 ? '0 VNĐ' : `${numberFormat.format(amount)}đ`;
}

function getBillingLabel(plan: BillingPlan): string {
  if (plan.billing_interval === 'month') return '/ tháng';
  if (plan.billing_interval === 'quarter') return '/ 3 tháng';
  return '';
}

function getStatusLabel(plan: BillingPlan): string {
  if (plan.status === 'pilot') return 'Đang mở Pilot';
  if (plan.status === 'custom') return 'Hợp đồng SLA';
  return 'Thương mại';
}

function formatPlanPrice(plan: BillingPlan): string {
  if (plan.price_amount === null) return 'Từ 1.990.000đ';
  return formatVnd(plan.price_amount);
}

export function PricingPage({ onStartTrial }: PricingPageProps) {
  const { showToast } = useToast();
  const [catalog, setCatalog] = useState<BillingCatalog | null>(null);
  const [usage, setUsage] = useState<WorkspaceBillingUsage | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [switchingPlanId, setSwitchingPlanId] = useState<BillingPlan['id'] | null>(null);
  const [toppingUpPackId, setToppingUpPackId] = useState<string | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState<BillingPlan['id']>(() => {
    try {
      const saved = localStorage.getItem('vietbiz_selected_plan');
      if (saved === 'free' || saved === 'pro_monthly' || saved === 'pro_quarterly' || saved === 'enterprise') {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'free';
  });
  const [activeModelFilter, setActiveModelFilter] = useState<'ALL' | 'G1' | 'G2.1' | 'G3' | 'G3_ULTRA'>('ALL');
  const [enterpriseContactOpen, setEnterpriseContactOpen] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [teamSize, setTeamSize] = useState('5-20 nhân sự');
  const [monthlyGmvTier, setMonthlyGmvTier] = useState('500 triệu – 2 tỷ/tháng');
  const [enterpriseNote, setEnterpriseNote] = useState('');
  const [submittingLead, setSubmittingLead] = useState(false);
  const [lastLeadReceipt, setLastLeadReceipt] = useState<string | null>(null);

  const loadUsage = async () => {
    try {
      const u = await api.getBillingUsage();
      setUsage(u);
      setSelectedPlanId(u.plan_id);
      try {
        localStorage.setItem('vietbiz_selected_plan', u.plan_id);
      } catch {
        // ignore storage errors
      }
    } catch {
      // ignore usage error on unauthenticated/public view
    }
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    Promise.all([api.getBillingPlans(), api.getBillingUsage().catch(() => null)])
      .then(([catalogData, usageData]) => {
        if (!active) return;
        setCatalog(catalogData);
        if (usageData) {
          setUsage(usageData);
          setSelectedPlanId(usageData.plan_id);
          try {
            localStorage.setItem('vietbiz_selected_plan', usageData.plan_id);
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {
        if (active) setLoadFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const handleSelectPlan = async (plan: BillingPlan) => {
    const meta = PLAN_PRESENTATION[plan.id];
    if (plan.id === 'enterprise') {
      setEnterpriseContactOpen(true);
      showToast('Đã mở biểu mẫu đăng ký tư vấn Enterprise SLA (VietBiz G3 Ultra).', 'info');
      return;
    }

    setSwitchingPlanId(plan.id);
    try {
      const updatedUsage = await api.selectBillingPlan(plan.id);
      setUsage(updatedUsage);
      setSelectedPlanId(updatedUsage.plan_id);
      try {
        localStorage.setItem('vietbiz_selected_plan', updatedUsage.plan_id);
      } catch {
        // ignore storage errors
      }
      window.dispatchEvent(new CustomEvent('vietbiz:billing-updated'));
      showToast(
        `Đã kích hoạt ${meta.tierName} — Hạn mức ${updatedUsage.total_credits_available} AI Credits/tháng.`,
        'success'
      );
      if (plan.id === 'free') {
        onStartTrial();
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể chuyển đổi gói dịch vụ.', 'error');
    } finally {
      setSwitchingPlanId(null);
    }
  };

  const handleTopupPack = async (packId: 'PACK_200' | 'PACK_500', packName: string, credits: number) => {
    setToppingUpPackId(packId);
    try {
      const updatedUsage = await api.topupBillingCredits(packId);
      setUsage(updatedUsage);
      window.dispatchEvent(new CustomEvent('vietbiz:billing-updated'));
      showToast(
        `Đã nạp +${credits} AI Credits (${packName}). Số dư hiện tại: ${updatedUsage.credits_remaining} Credits.`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể nạp thêm AI Credits.', 'error');
    } finally {
      setToppingUpPackId(null);
    }
  };

  const handleSubmitEnterprise = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmittingLead(true);
    try {
      const res = await api.submitEnterpriseLead({
        company_name: companyName.trim() || 'Doanh nghiệp TMĐT',
        contact_note: enterpriseNote.trim(),
        team_size: teamSize,
        monthly_gmv_tier: monthlyGmvTier,
      });
      setLastLeadReceipt(`${res.lead_id} · ${res.company_name}`);
      showToast(res.message, 'success');
      setCompanyName('');
      setEnterpriseNote('');
      setEnterpriseContactOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể gửi yêu cầu tư vấn.', 'error');
    } finally {
      setSubmittingLead(false);
    }
  };

  const monthlyPrice = catalog?.plans.find((plan) => plan.id === 'pro_monthly')?.price_amount;
  const quarterlyPlan = catalog?.plans.find((plan) => plan.id === 'pro_quarterly');
  const referenceQuarterPrice =
    monthlyPrice !== null && monthlyPrice !== undefined ? monthlyPrice * 3 : null;
  const quarterlySavings =
    referenceQuarterPrice !== null &&
    quarterlyPlan?.price_amount !== null &&
    quarterlyPlan?.price_amount !== undefined
      ? referenceQuarterPrice - quarterlyPlan.price_amount
      : null;
  const savingsPercent =
    referenceQuarterPrice && quarterlySavings !== null
      ? Math.round((quarterlySavings / referenceQuarterPrice) * 100)
      : null;

  const selectedMeta = PLAN_PRESENTATION[selectedPlanId];
  const visibleModels =
    activeModelFilter === 'ALL'
      ? MODEL_MATRIX
      : MODEL_MATRIX.filter((model) => model.id === activeModelFilter);
  const unitEcon = catalog?.unit_economics;
  const creditCosts = catalog?.credit_costs ?? [];
  const topupPacks = catalog?.topup_packs ?? [];

  return (
    <div className="space-y-6">
      <Card className="rounded-3xl border-primary/20 bg-gradient-to-br from-surface/95 via-primary/[0.04] to-primary/[0.1] p-5 backdrop-blur-md shadow-[0_18px_42px_-26px_rgba(105,53,211,0.3)] sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="max-w-3xl">
            <p className="text-caption font-bold tracking-wider text-primary">
              VIETBIZ GENESIS · MÔ HÌNH KINH DOANH HYBRID & AI UNIT ECONOMICS
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-fg sm:text-3xl">
              Thuê bao SaaS +{' '}
              <span className="bg-gradient-to-r from-[#6935D3] to-[#8B5CF6] bg-clip-text text-transparent dark:from-[#E9E2FF] dark:to-[#C4B5FD]">
                Định mức AI Credits có kiểm soát biên lãi
              </span>
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted sm:text-base">
              Toàn bộ công cụ tính dòng tiền & Radar Sinh tồn chạy tất định tại 0đ token; chỉ các tác vụ Gemini AI chuyên sâu (Chat Copilot, OCR đa ảnh 1688, Search Grounding) tiêu thụ AI Credits theo bảng giá minh bạch.
            </p>
          </div>
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-surface/85 px-3.5 py-1.5 text-caption font-semibold text-primary shadow-xs">
              <Crown className="size-3.5" aria-hidden="true" />
              Gói đang dùng: {selectedMeta.tierName}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-3 py-1 text-[11px] font-semibold text-success">
              <TrendingUp className="size-3.5" aria-hidden="true" />
              Biên lãi gộp AI mục tiêu ≥ {unitEcon?.gross_margin_target_pct ?? 78}%
            </span>
          </div>
        </div>

        {/* Live Workspace Subscription & AI Credit Meter */}
        {usage && (
          <div className="mt-5 rounded-2xl border border-border bg-surface/90 p-4 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="grid size-9 place-items-center rounded-control bg-primary/10 text-primary">
                  <Gauge className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-fg">
                    Hạn mức AI Credits · Kỳ {usage.billing_period_ym} ({usage.plan_name})
                  </p>
                  <p className="text-[11px] text-muted">
                    Model khả dụng: <span className="font-medium text-fg">{usage.model_tier_access}</span> ·{' '}
                    Tối đa {usage.max_workspaces} workspace / {usage.max_seats} ghế
                    {usage.bonus_credits > 0 ? ` · Đã nạp thêm +${usage.bonus_credits} Credits` : ''}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="font-display text-lg font-bold text-primary">
                  {numberFormat.format(usage.credits_remaining)} / {numberFormat.format(usage.total_credits_available)} Credits
                </p>
                <p className="text-[11px] text-muted">
                  Đã dùng {usage.credits_used_this_month} Credits ({usage.usage_pct}%) · Chi phí API ước tính{' '}
                  {formatVnd(usage.estimated_api_cost_vnd)}
                </p>
              </div>
            </div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-surface-2">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#6935D3] to-[#8B5CF6] transition-all"
                style={{ width: `${Math.min(100, Math.max(4, 100 - usage.usage_pct))}%` }}
              />
            </div>
          </div>
        )}
      </Card>

      {/* ROI & Economist Proof Strip */}
      {unitEcon && (
        <section aria-label="Phân tích kinh tế đơn vị & ROI khách hàng" className="grid gap-3 md:grid-cols-3">
          <Card className="rounded-2xl border-border bg-surface/90 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wide text-primary">1. ROI Cho Chủ Shop</p>
            <p className="mt-1.5 text-sm font-semibold text-fg">Hoàn vốn gấp 15x–50x chỉ sau 1 lô nhập</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">{unitEcon.customer_roi_multiple_note}</p>
          </Card>
          <Card className="rounded-2xl border-border bg-surface/90 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wide text-success">2. Kiểm Soát Giá Vốn API</p>
            <p className="mt-1.5 text-sm font-semibold text-fg">
              Chi phí Token TB ~{formatVnd(unitEcon.avg_active_user_api_cost_vnd)} / user hoạt động
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted">{unitEcon.cost_guardrail_mechanism}</p>
          </Card>
          <Card className="rounded-2xl border-border bg-surface/90 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wide text-warning">3. Phễu Tăng Trưởng 0đ</p>
            <p className="mt-1.5 text-sm font-semibold text-fg">CAC thấp nhờ bộ tính tất định miễn phí</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Người dùng dùng 2 kịch bản/tháng trên Free, nâng cấp Pro Shop 499k/tháng khi cần OCR 1688, dự báo 365 ngày, so sánh NCC hoặc lưu Plan vs Actual.
            </p>
          </Card>
        </section>
      )}

      {loadFailed && (
        <Card role="alert" className="border-danger/30 bg-danger/10 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-fg">Không tải được bảng giá từ máy chủ</h3>
              <p className="mt-1 text-xs text-muted">Kiểm tra kết nối backend để xem đầy đủ các gói dịch vụ.</p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
              Thử lại
            </Button>
          </div>
        </Card>
      )}

      <section aria-labelledby="pricing-plans-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-caption font-semibold tracking-wide text-primary">PHÂN TẦNG GIÁ TRỊ & QUOTA</p>
            <h2 id="pricing-plans-heading" className="mt-1 text-h2">
              4 gói dịch vụ theo quy mô dòng tiền & nhu cầu AI
            </h2>
          </div>
          {quarterlySavings !== null && savingsPercent !== null && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-3 py-1.5 text-xs font-semibold text-success">
              <Sparkles className="size-3.5" aria-hidden="true" />
              Gói Pro 3 tháng tiết kiệm {formatVnd(quarterlySavings)} (~{savingsPercent}%)
            </span>
          )}
        </div>

        {loading && !catalog && (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4" aria-busy="true">
            {Array.from({ length: 4 }).map((_, index) => (
              <Card key={index} className="space-y-4 p-5">
                <div className="skeleton h-4 w-24" />
                <div className="skeleton h-7 w-44" />
                <div className="skeleton h-9 w-36" />
                <div className="skeleton h-24 w-full" />
              </Card>
            ))}
          </div>
        )}

        {catalog && catalog.plans.length > 0 && (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {catalog.plans.map((plan) => {
              const meta = PLAN_PRESENTATION[plan.id];
              const isSelected = selectedPlanId === plan.id;
              const isFeatured = plan.id === 'pro_quarterly';
              const isEnterprise = plan.id === 'enterprise';
              const isFree = plan.id === 'free';
              const monthlyEquivalent =
                plan.id === 'pro_quarterly' && plan.price_amount
                  ? Math.round(plan.price_amount / 3)
                  : null;

              return (
                <Card
                  key={plan.id}
                  className={`relative flex flex-col gap-4 rounded-2xl p-5 backdrop-blur-md transition ${
                    isFeatured
                      ? 'border-primary/60 bg-gradient-to-b from-surface via-surface to-primary/[0.06] shadow-[0_22px_48px_-24px_rgba(105,53,211,0.38)]'
                      : isSelected
                      ? 'border-primary/45 bg-surface shadow-[0_14px_30px_-20px_rgba(105,53,211,0.28)]'
                      : 'border-border bg-surface/90 hover:border-primary/35'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${
                        isFeatured
                          ? 'bg-primary text-white'
                          : isEnterprise
                          ? 'border border-primary/30 bg-primary/10 text-primary'
                          : 'border border-border bg-surface-2 text-muted'
                      }`}
                    >
                      {plan.highlight_badge || meta.badge}
                    </span>
                    <span className="rounded-full border border-border bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted">
                      {getStatusLabel(plan)}
                    </span>
                  </div>

                  <div>
                    <div className="flex items-center gap-2">
                      <span className="grid size-8 place-items-center rounded-control bg-primary/10 text-primary">
                        {isEnterprise ? (
                          <Cpu className="size-4" aria-hidden="true" />
                        ) : (
                          <Bot className="size-4" aria-hidden="true" />
                        )}
                      </span>
                      <div>
                        <p className="text-xs font-bold text-primary">{meta.modelBadge}</p>
                        <h3 className="font-display text-lg font-bold text-fg">{plan.name}</h3>
                      </div>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-muted">{plan.description}</p>
                    {plan.recommended_audience && (
                      <p className="mt-1.5 text-[11px] font-medium text-fg/80">
                        Phù hợp: {plan.recommended_audience}
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border border-border/80 bg-surface-2/75 p-3.5">
                    <div className="flex flex-wrap items-baseline gap-1.5">
                      <span className="font-display text-2xl font-bold tabular-nums text-fg">
                        {formatPlanPrice(plan)}
                      </span>
                      {getBillingLabel(plan) && (
                        <span className="text-xs font-medium text-muted">{getBillingLabel(plan)}</span>
                      )}
                      {isEnterprise && <span className="text-xs font-medium text-muted">/ tháng</span>}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1 font-bold text-primary">
                        <Coins className="size-3.5" aria-hidden="true" />
                        {numberFormat.format(plan.monthly_credits ?? 25)} AI Credits / tháng
                      </span>
                      {plan.target_gross_margin_pct ? (
                        <span className="text-[11px] font-medium text-success">
                          Biên lãi gộp ~{plan.target_gross_margin_pct}%
                        </span>
                      ) : null}
                    </div>
                    {monthlyEquivalent && (
                      <p className="mt-1 text-[11px] font-medium text-success">
                        Chỉ ~{formatVnd(monthlyEquivalent)} / tháng (tiết kiệm 25% so với trả lẻ)
                      </p>
                    )}
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {meta.modelsIncluded.map((modelName) => (
                        <span
                          key={modelName}
                          className="rounded-md border border-border bg-surface px-2 py-0.5 text-[10px] font-medium text-fg"
                        >
                          {modelName}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex-1">
                    <p className="text-caption font-semibold tracking-wide text-muted">
                      {isEnterprise ? 'ĐẶC QUYỀN TRIỂN KHAI' : 'QUYỀN LỢI & ĐỊNH MỨC'}
                    </p>
                    <ul className="mt-3 space-y-2.5">
                      {plan.features.map((feature) => (
                        <li
                          key={feature}
                          className="flex items-start gap-2 text-xs leading-relaxed text-fg sm:text-sm"
                        >
                          <Check
                            className={`mt-0.5 size-4 shrink-0 ${
                              isEnterprise ? 'text-primary' : 'text-success'
                            }`}
                            aria-hidden="true"
                          />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-auto pt-2">
                    <Button
                      variant={isSelected || isFeatured ? 'primary' : 'secondary'}
                      className="w-full"
                      disabled={switchingPlanId === plan.id}
                      onClick={() => void handleSelectPlan(plan)}
                      rightIcon={<ArrowRight className="size-4" />}
                    >
                      {switchingPlanId === plan.id
                        ? 'Đang kích hoạt...'
                        : isSelected && !isFree && !isEnterprise
                        ? `Đang sử dụng (${meta.modelBadge})`
                        : meta.ctaLabel}
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {enterpriseContactOpen && (
        <Card className="rounded-2xl border-primary/35 bg-primary/[0.05] p-5 backdrop-blur-md">
          <form onSubmit={handleSubmitEnterprise} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-fg">
                  Đăng ký tư vấn gói Enterprise SLA (VietBiz G3 Ultra)
                </h3>
                <p className="text-xs text-muted">
                  Lưu thông tin trực tiếp vào hệ thống để đội ngũ VietBiz thiết kế gói Credits, Private RAG & API ERP phù hợp.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEnterpriseContactOpen(false)}
                className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-muted hover:text-fg"
              >
                Đóng
              </button>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-3">
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Tên doanh nghiệp / Chuỗi shop..."
                className="workspace-input"
              />
              <select
                value={teamSize}
                onChange={(e) => setTeamSize(e.target.value)}
                aria-label="Quy mô nhân sự"
                className="workspace-input"
              >
                <option value="5-20 nhân sự">5–20 nhân sự</option>
                <option value="20-50 nhân sự">20–50 nhân sự</option>
                <option value="50+ nhân sự">Trên 50 nhân sự</option>
              </select>
              <select
                value={monthlyGmvTier}
                onChange={(e) => setMonthlyGmvTier(e.target.value)}
                aria-label="Quy mô GMV tháng"
                className="workspace-input"
              >
                <option value="500 triệu – 2 tỷ/tháng">GMV 500 triệu – 2 tỷ/tháng</option>
                <option value="2–10 tỷ/tháng">GMV 2–10 tỷ/tháng</option>
                <option value="Trên 10 tỷ/tháng">GMV trên 10 tỷ/tháng</option>
              </select>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                required
                value={enterpriseNote}
                onChange={(e) => setEnterpriseNote(e.target.value)}
                placeholder="Nhu cầu cụ thể: số gian hàng, kết nối ERP/POS, phân quyền RBAC hoặc số liên hệ..."
                className="workspace-input min-w-0 flex-1"
              />
              <Button type="submit" variant="primary" disabled={submittingLead}>
                {submittingLead ? 'Đang gửi...' : 'Gửi yêu cầu Enterprise'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {lastLeadReceipt && (
        <Card role="status" className="rounded-2xl border-success/35 bg-success/10 p-4 text-xs text-fg">
          Đã ghi nhận hồ sơ tư vấn Enterprise: <span className="font-bold">{lastLeadReceipt}</span>. Đội ngũ triển khai sẽ phản hồi theo SLA trong 24h.
        </Card>
      )}

      {/* Credit Costs & Top-up Expansion Layer */}
      {(creditCosts.length > 0 || topupPacks.length > 0) && (
        <section aria-label="Bảng quy đổi AI Credits và Gói nạp bổ sung" className="grid gap-4 lg:grid-cols-12">
          <Card className="rounded-2xl border-border bg-surface/90 p-5 lg:col-span-7">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-caption font-semibold tracking-wide text-primary">CƠ CHẾ KHẤU TRỪ TOKEN MINH BẠCH</p>
                <h3 className="mt-0.5 font-display text-base font-bold text-fg">
                  Bảng quy đổi chi phí theo tác vụ AI (Credit Matrix)
                </h3>
              </div>
              <span className="rounded-full border border-success/30 bg-success/10 px-2.5 py-0.5 text-[11px] font-semibold text-success">
                Tính toán tất định: 0 Credit
              </span>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted">
                    <th className="py-2 pr-3 font-semibold">Tác vụ AI</th>
                    <th className="py-2 pr-3 font-semibold">Model</th>
                    <th className="py-2 pr-3 font-semibold">Định mức</th>
                    <th className="py-2 font-semibold">Giá trị mang lại</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {creditCosts.map((item) => (
                    <tr key={item.action_type}>
                      <td className="py-2.5 pr-3 font-medium text-fg">{item.label}</td>
                      <td className="py-2.5 pr-3 text-muted">{item.model_tier}</td>
                      <td className="py-2.5 pr-3 font-bold text-primary">{item.credits_cost} Credits</td>
                      <td className="py-2.5 text-muted">{item.value_note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="flex flex-col justify-between rounded-2xl border-border bg-surface/90 p-5 lg:col-span-5">
            <div>
              <p className="text-caption font-semibold tracking-wide text-primary">DOANH THU MỞ RỘNG MÙA CAO ĐIỂM</p>
              <h3 className="mt-0.5 font-display text-base font-bold text-fg">
                Nạp thêm AI Credits (Add-on Top-up)
              </h3>
              <p className="mt-1 text-xs text-muted">
                Dùng hết hạn mức tháng trong dịp 11.11 / 12.12? Shop nạp thêm gói lẻ ngay lập tức mà không cần đổi gói nền.
              </p>
            </div>
            <div className="mt-4 space-y-2.5">
              {topupPacks.map((pack) => (
                <div
                  key={pack.pack_id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface-2/80 p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-fg">{pack.name}</span>
                      {pack.badge && (
                        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                          {pack.badge}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {formatVnd(pack.price_amount)} · ~{pack.unit_price_vnd}đ/Credit
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={toppingUpPackId === pack.pack_id}
                    onClick={() => void handleTopupPack(pack.pack_id as 'PACK_200' | 'PACK_500', pack.name, pack.credits)}
                  >
                    {toppingUpPackId === pack.pack_id ? 'Đang nạp...' : `Nạp +${pack.credits} Credits`}
                  </Button>
                </div>
              ))}
            </div>
          </Card>
        </section>
      )}

      <section id="model-comparison-matrix" aria-labelledby="model-matrix-title" className="scroll-mt-24 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-caption font-semibold tracking-wide text-primary">PHÂN LOẠI MODEL AI</p>
            <h2 id="model-matrix-title" className="mt-1 flex items-center gap-2 text-h2">
              <Layers className="size-5 text-primary" aria-hidden="true" />
              So sánh VietBiz G1 · G2.1 · G3 Pro · G3 Ultra
            </h2>
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lọc theo model VietBiz">
            {[
              { key: 'ALL', label: 'Tất cả model' },
              { key: 'G1', label: 'VietBiz G1' },
              { key: 'G2.1', label: 'VietBiz G2.1' },
              { key: 'G3', label: 'VietBiz G3 Pro' },
              { key: 'G3_ULTRA', label: 'G3 Ultra' },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                aria-pressed={activeModelFilter === item.key}
                onClick={() =>
                  setActiveModelFilter(item.key as 'ALL' | 'G1' | 'G2.1' | 'G3' | 'G3_ULTRA')
                }
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                  activeModelFilter === item.key
                    ? 'border-primary bg-primary text-white shadow-xs'
                    : 'border-border bg-surface text-muted hover:border-primary/40 hover:text-fg'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {visibleModels.map((model) => (
            <Card
              key={model.id}
              className={`space-y-3 rounded-2xl p-4 backdrop-blur-md ${
                model.highlight
                  ? 'border-primary/45 bg-primary/[0.045] shadow-[0_14px_30px_-22px_rgba(105,53,211,0.3)]'
                  : 'border-border bg-surface/90'
              }`}
            >
              <div className="flex items-start justify-between gap-2 border-b border-border pb-2.5">
                <div>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-primary">
                    <Zap className="size-3.5" aria-hidden="true" /> {model.planLabel}
                  </span>
                  <h3 className="mt-0.5 font-display text-base font-bold text-fg">{model.name}</h3>
                </div>
                <span className="rounded-full border border-border bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted">
                  {model.speed}
                </span>
              </div>
              <dl className="space-y-2 text-xs">
                <div>
                  <dt className="font-semibold text-muted">Năng lực suy luận</dt>
                  <dd className="mt-0.5 text-fg">{model.reasoning}</dd>
                </div>
                <div>
                  <dt className="font-semibold text-muted">Bóc tách báo giá</dt>
                  <dd className="mt-0.5 text-fg">{model.quoteOcr}</dd>
                </div>
                <div>
                  <dt className="font-semibold text-muted">Dòng tiền MORPHOS</dt>
                  <dd className="mt-0.5 text-fg">{model.morphos}</dd>
                </div>
                <div>
                  <dt className="font-semibold text-muted">RAG & Workspace</dt>
                  <dd className="mt-0.5 text-fg">{model.ragQuota}</dd>
                </div>
              </dl>
            </Card>
          ))}
        </div>
      </section>

      <Card role="note" className="flex items-start gap-3 rounded-2xl border-primary/20 bg-surface/85 p-4 backdrop-blur-md">
        <span className="grid size-9 shrink-0 place-items-center rounded-control bg-primary/10 text-primary">
          <ShieldCheck className="size-4" aria-hidden="true" />
        </span>
        <p className="text-xs leading-relaxed text-muted">
          Mô hình thu phí kết hợp Subscription + AI Credits bảo vệ biên lợi nhuận gộp SaaS ≥ 78% ngay cả khi người dùng OCR hàng trăm báo giá hoặc chạy Copilot liên hoàn, đồng thời giúp chủ shop mới dùng 100% engine tính toán dòng tiền miễn phí với 0đ chi phí API biên.
        </p>
      </Card>
    </div>
  );
}
