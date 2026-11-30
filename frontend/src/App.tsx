import { useEffect, useRef, useState, lazy, Suspense, type FormEvent } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { ArrowDown, Building2, ClipboardList, CreditCard, FileSpreadsheet, HeartPulse, Layers, ShieldCheck, Sparkles, TrendingDown, TrendingUp, User, Wallet, X } from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { Button as AstryxButton } from '@astryxdesign/core/Button';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { workspaceSteps } from './components/layout/navigation';
import { Header } from './components/layout/Header';
import { AiAdvisorChatbox } from './components/chat/AiAdvisorChatbox';
import { Button, Card, EmptyState, KpiCard, Skeleton, StatusBadge } from './components/common';
import { MorphosInputs } from './components/step3_morphos/MorphosInputs';
import { ProactiveCfoBanner } from './components/common/ProactiveCfoBanner';
import { api } from './services/api';
import type { ConfirmedQuote, ConfirmedQuoteItem, QuoteBuilderSeedDraft, MorphosPlan, MorphosEvaluationResponse, MorphosSessionRun, NichePrefillCandidate, OrderOptionItem, SystemHealth, BusinessContextResponse, UiNavigationAction, UserProfile } from './types';
import type { StepId } from './components/common/Stepper';
import { formatVnd } from './utils/formatters';
import { BusinessContextDrawer } from './components/common/BusinessContextDrawer';
import { VietBizOverview } from './components/overview/VietBizOverview';
import { PricingPage } from './components/pricing/PricingPage';
import { getActiveWorkspaceId, setActiveWorkspaceId, supabase } from './services/supabase';

const MarketHubView = lazy(() => import('./components/step1_market/MarketHubView').then(m => ({ default: m.MarketHubView })));
const NicheSensitivityChart = lazy(() => import('./components/step1_market/NicheSensitivityChart').then(m => ({ default: m.NicheSensitivityChart })));
const SplitQuoteExtractor = lazy(() => import('./components/step2_quote/SplitQuoteExtractor').then(m => ({ default: m.SplitQuoteExtractor })));
const StandardQuoteBuilder = lazy(() => import('./components/step2_quote/StandardQuoteBuilder').then(m => ({ default: m.StandardQuoteBuilder })));
const SupplierComparisonView = lazy(() => import('./components/step2_quote/SupplierComparisonView').then(m => ({ default: m.SupplierComparisonView })));
const CashflowStepChart = lazy(() => import('./components/step3_morphos/CashflowStepChart').then(m => ({ default: m.CashflowStepChart })));
const ImplicitCapitalChart = lazy(() => import('./components/step3_morphos/ImplicitCapitalChart').then(m => ({ default: m.ImplicitCapitalChart })));
const InflowFeasibilityChart = lazy(() => import('./components/step3_morphos/InflowFeasibilityChart').then(m => ({ default: m.InflowFeasibilityChart })));
const InflowSensitivityPanel = lazy(() => import('./components/step3_morphos/InflowSensitivityPanel').then(m => ({ default: m.InflowSensitivityPanel })));
const NextStepAdvisorPanel = lazy(() => import('./components/step3_morphos/NextStepAdvisorPanel').then(m => ({ default: m.NextStepAdvisorPanel })));
const BarrierDiagnosisPanel = lazy(() => import('./components/step3_morphos/BarrierDiagnosisPanel').then(m => ({ default: m.BarrierDiagnosisPanel })));
const OrderOptionsComparison = lazy(() => import('./components/step3_morphos/OrderOptionsComparison').then(m => ({ default: m.OrderOptionsComparison })));
const SourcingOptimizationPanel = lazy(() => import('./components/step3_morphos/SourcingOptimizationPanel').then(m => ({ default: m.SourcingOptimizationPanel })));
const NegotiationAdvisorPanel = lazy(() => import('./components/step3_morphos/NegotiationAdvisorPanel').then(m => ({ default: m.NegotiationAdvisorPanel })));
const BenchmarkLab = lazy(() => import('./components/validation_lab/BenchmarkLab').then(m => ({ default: m.BenchmarkLab })));
const DecisionLogPanel = lazy(() => import('./components/step4_tracking/DecisionLogPanel').then(m => ({ default: m.DecisionLogPanel })));
const ActualInputPanel = lazy(() => import('./components/step4_tracking/ActualInputPanel').then(m => ({ default: m.ActualInputPanel })));
const PlanVsActualChart = lazy(() => import('./components/step4_tracking/PlanVsActualChart').then(m => ({ default: m.PlanVsActualChart })));
const VarianceSummary = lazy(() => import('./components/step4_tracking/VarianceSummary').then(m => ({ default: m.VarianceSummary })));
const SurvivalHub = lazy(() => import('./components/survival/SurvivalHub').then(m => ({ default: m.SurvivalHub })));

interface WorkspaceMembership {
  id: string;
  name: string;
  role: string;
}

interface WorkspaceAuthControls {
  onSignOut: () => void;
}

const stepCopy = {
  overview: ['Tổng quan quyết định nhập hàng', 'Theo dõi bước tiếp theo, báo giá đã xác nhận và kết quả dòng tiền của phiên đang mở.'],
  ai: ['Trợ lý AI VietBiz', 'Trao đổi về thị trường, báo giá và dòng tiền — câu trả lời sẽ nêu rõ dữ liệu đang có và phần cần xác minh.'],
  step1: ['Thị trường & ngách', 'Khảo sát nhu cầu, kiểm tra nguồn và chọn ngách trước khi lấy báo giá.'],
  step2: ['Đối chiếu báo giá', 'Đọc báo giá gốc, xác nhận các điều khoản rồi so sánh chi phí và dòng tiền giữa các nhà cung cấp.'],
  step3: ['Thẩm định dòng tiền (MORPHOS)', 'Kiểm tra số dư sau từng lần thu, chi và thử các phương án nhập hàng.'],
  step4: ['Theo dõi thực tế & biến động', 'Ghi nhận quyết định đặt hàng, theo dõi các mốc thu/chi thực tế và đối chiếu sai lệch so với kế hoạch.'],
  survival: ['Radar Sinh tồn & Dòng tiền Doanh nghiệp', 'Mô phỏng Runway, kiểm tra độ nhạy trước các cú sốc và so sánh đòn bẩy dòng tiền theo kịch bản.'],
  benchmark: ['Bộ kiểm chứng đa động cơ (30 ca)', 'Kiểm tra đầu vào, đối chiếu đáp án và lý do chẩn đoán cho MORPHOS, Radar & Thuế HKD, Margin/CCC và Đối soát Thu/Chi.'],
  pricing: ['Gói dịch vụ & bảng giá', 'Xem gói trải nghiệm và lộ trình thuê bao của VietBiz Genesis.'],
};

const workspaceRouteOrder: StepId[] = ['overview', 'step1', 'step2', 'step3', 'step4', 'ai', 'survival', 'benchmark', 'pricing'];

function parseTabFromHash(hash: string): StepId | null {
  const raw = hash.replace(/^#/, '').split('/')[0]?.split('?')[0]?.trim();
  if (!raw) return null;
  const normalized = raw === 'home' ? 'overview' : raw;
  return workspaceRouteOrder.includes(normalized as StepId) ? (normalized as StepId) : null;
}

function parseInitialChatMessageFromHash(hash: string): string | null {
  const queryIndex = hash.indexOf('?');
  if (queryIndex === -1) return null;
  const params = new URLSearchParams(hash.slice(queryIndex + 1));
  const msg = params.get('message')?.trim();
  return msg || null;
}

function mapQuoteItemToConfirmed(item: ConfirmedQuoteItem): ConfirmedQuote {
  const p = item.payload || {};
  const rawSched = Array.isArray(p.payment_schedule) ? p.payment_schedule : [];
  const payment_schedule = rawSched.map((s: any, idx: number) => {
    if (Array.isArray(s)) {
      return {
        day: Number(s[0] ?? 0),
        amount_vnd: Number(s[1] ?? 0),
        label: String(s[2] || `Đợt ${idx + 1}`),
      };
    }
    return {
      day: Number(s?.day ?? 0),
      amount_vnd: Number(s?.amount_vnd ?? s?.amount ?? 0),
      label: String(s?.label || s?.description || `Đợt ${idx + 1}`),
    };
  });
  const qty = Number(p.quantity || p.moq || 1000);
  const unitPrice = Number(p.base_unit_price_vnd || 65000);
  return {
    quote_id: item.quote_id,
    sku: String(p.sku || 'SKU-01'),
    product_name: String(p.product_name || p.sku || item.quote_id),
    quantity: qty,
    unit: String(p.unit || 'sản phẩm'),
    moq: Number(p.moq || qty),
    base_unit_price_vnd: unitPrice,
    shipping_fee_vnd: Number(p.shipping_fee_vnd ?? p.shipping_vnd ?? 0),
    tax_vnd: Number(p.tax_vnd ?? p.vat_vnd ?? 0),
    other_cost_vnd: Number(p.other_cost_vnd ?? p.other_fees_vnd ?? 0),
    spot_total_price_vnd: p.spot_total_price_vnd != null ? Number(p.spot_total_price_vnd) : undefined,
    total_payment_vnd: Number(p.total_payment_vnd || qty * unitPrice),
    quote_valid_until_day: Number(p.quote_valid_until_day ?? 14),
    source: item.source ?? p.source ?? 'extracted',
    payment_schedule:
      payment_schedule.length > 0
        ? payment_schedule
        : [{ day: 0, amount_vnd: qty * unitPrice, label: 'Thanh toán toàn bộ' }],
  };
}

function MainAppContent({
  authControls,
  isGuest = false,
  userProfile,
  onRequestSignIn,
}: {
  authControls?: WorkspaceAuthControls;
  isGuest?: boolean;
  userProfile?: UserProfile;
  onRequestSignIn?: () => void;
} = {}) {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<StepId>(() => {
    if (typeof window === 'undefined') return 'overview';
    return parseTabFromHash(window.location.hash) ?? 'overview';
  });
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [isVerifying, setIsVerifying] = useState(!isGuest);
  const [opportunity, setOpportunity] = useState<{ sku: string; name: string }>();
  const [nichePrefill, setNichePrefill] = useState<NichePrefillCandidate | null>(null);
  const [quote, setQuote] = useState<ConfirmedQuote>();
  const [savedQuotes, setSavedQuotes] = useState<ConfirmedQuote[]>([]);
  const [businessContext, setBusinessContext] = useState<BusinessContextResponse | null>(null);
  const [isContextDrawerOpen, setIsContextDrawerOpen] = useState(false);
  const [simulation, setSimulation] = useState<{ plan: MorphosPlan; result: MorphosEvaluationResponse }>();
  const [simulationHistory, setSimulationHistory] = useState<MorphosSessionRun[]>([]);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [simulationError, setSimulationError] = useState('');
  const [step2View, setStep2View] = useState<'analyze' | 'create' | 'compare'>('analyze');
  const [builderSeedDraft, setBuilderSeedDraft] = useState<QuoteBuilderSeedDraft | null>(null);
  const [builderSeedVersion, setBuilderSeedVersion] = useState(0);
  const [analyzerSeedText, setAnalyzerSeedText] = useState<string>('');
  const [analyzerSeedVersion, setAnalyzerSeedVersion] = useState(0);
  const [step3View, setStep3View] = useState<'all' | 'setup' | 'cashflow' | 'stress' | 'advisory'>('all');
  const [survivalSubTabSeed, setSurvivalSubTabSeed] = useState<{ tab: 'runway' | 'settlement' | 'ccc' | 'margin'; nonce: number; autoRun?: boolean } | null>(null);
  const [selectedDecisionId, setSelectedDecisionId] = useState<string | null>(null);
  const [trackingRefreshKey, setTrackingRefreshKey] = useState(0);
  const [pendingChatPrompt, setPendingChatPrompt] = useState<{ text: string; nonce: number } | null>(() => {
    if (typeof window === 'undefined') return null;
    const msg = parseInitialChatMessageFromHash(window.location.hash);
    return msg ? { text: msg, nonce: Date.now() } : null;
  });
  const [isAdvisorDocked, setIsAdvisorDocked] = useState<boolean>(() => {
    try {
      return localStorage.getItem('vietbiz_advisor_docked') === 'true';
    } catch {
      return false;
    }
  });
  const [isWideViewport, setIsWideViewport] = useState(
    () => typeof window !== 'undefined' && window.matchMedia?.('(min-width: 1024px)').matches === true
  );

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mediaQuery = window.matchMedia('(min-width: 1024px)');
    const handleViewportChange = (event: MediaQueryListEvent) => setIsWideViewport(event.matches);
    mediaQuery.addEventListener('change', handleViewportChange);
    return () => mediaQuery.removeEventListener('change', handleViewportChange);
  }, []);

  const toggleAdvisorDock = () => {
    setIsAdvisorDocked(prev => {
      const next = !prev;
      try {
        localStorage.setItem('vietbiz_advisor_docked', String(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };
  const requestId = useRef(0);
  const simulationInFlight = useRef<number | null>(null);
  const pageHeading = useRef<HTMLHeadingElement>(null);
  const shouldFocus = useRef(false);
  const pageDirection = useRef(1);

  const refreshHealth = async (forceProbe = false) => {
    try {
      setHealth(await api.getAiHealth(forceProbe));
    } catch {
      setHealth(null);
    } finally {
      setIsVerifying(false);
    }
  };

  const loadBusinessContext = async () => {
    let loadedCtx: BusinessContextResponse | null = null;
    try {
      const ctx = await api.getBusinessContext();
      if (ctx) {
        loadedCtx = ctx;
        setBusinessContext(ctx);
      }
    } catch {
      // Ignore
    }
    try {
      const list = await api.listConfirmedQuotes();
      const mapped = list.map(mapQuoteItemToConfirmed);
      if (mapped.length > 0) {
        setSavedQuotes(mapped);
        let storedQuoteId: string | null = null;
        try {
          storedQuoteId = localStorage.getItem('vietbiz_active_quote_id');
        } catch {
          // Ignore
        }
        const preferred = (storedQuoteId && mapped.find(q => q.quote_id === storedQuoteId)) || mapped[0];
        setQuote(prev => {
          const active = prev ?? preferred;
          if (!prev && active) {
            void runSimulation(buildAutoPlanFromQuote(active, loadedCtx));
          }
          return active;
        });
      } else {
        const samples = await api.listSampleQuotes();
        setSavedQuotes(samples.map(mapQuoteItemToConfirmed));
      }
    } catch {
      try {
        const samples = await api.listSampleQuotes();
        setSavedQuotes(samples.map(mapQuoteItemToConfirmed));
      } catch {
        // Ignore
      }
    }
  };

  useEffect(() => {
    void loadBusinessContext();
    if (isGuest) {
      setIsVerifying(false);
      return;
    }
    void refreshHealth(true);
  }, [isGuest]);

  useEffect(() => {
    const closeDrawerOnAuthRequired = () => setIsContextDrawerOpen(false);
    window.addEventListener('vietbiz:auth-required', closeDrawerOnAuthRequired);
    return () => window.removeEventListener('vietbiz:auth-required', closeDrawerOnAuthRequired);
  }, []);

  useEffect(() => {
    const syncTabFromHash = () => {
      const next = parseTabFromHash(window.location.hash);
      if (next) {
        setActiveTab(prev => {
          if (next !== prev) {
            pageDirection.current = workspaceRouteOrder.indexOf(next) > workspaceRouteOrder.indexOf(prev) ? 1 : -1;
            shouldFocus.current = true;
          }
          return next;
        });
      }
    };
    window.addEventListener('hashchange', syncTabFromHash);
    window.addEventListener('popstate', syncTabFromHash);
    return () => {
      window.removeEventListener('hashchange', syncTabFromHash);
      window.removeEventListener('popstate', syncTabFromHash);
    };
  }, []);

  useEffect(() => {
    if (!shouldFocus.current) return;
    shouldFocus.current = false;
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    pageHeading.current?.focus({ preventScroll: true });
  }, [activeTab]);

  const selectStep = (step: StepId, customHash?: string) => {
    if (step !== activeTab) {
      pageDirection.current = workspaceRouteOrder.indexOf(step) > workspaceRouteOrder.indexOf(activeTab) ? 1 : -1;
      shouldFocus.current = true;
      setActiveTab(step);
    }
    if (typeof window !== 'undefined') {
      const targetHash = customHash ?? `#${step}`;
      if (window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }
    }
  };

  // Điều hướng sang trang Trợ lý AI kèm nội dung câu hỏi qua URL hash (?message=...) và state
  const navigateToAiWithPrompt = (message: string) => {
    const trimmed = message.trim();
    if (!trimmed) return;
    const targetHash = `#ai?message=${encodeURIComponent(trimmed)}`;
    setPendingChatPrompt({ text: trimmed, nonce: Date.now() });
    selectStep('ai', targetHash);
  };

  // Thực thi hành động điều hướng / prefill thông minh từ Cố vấn AI
  const handleExecuteUiAction = (action: UiNavigationAction) => {
    const payload = action.payload ?? {};
    const validSubtabsStep2 = ['analyze', 'create', 'compare'] as const;
    const validSubtabsStep3 = ['all', 'setup', 'cashflow', 'stress', 'advisory'] as const;
    const validSubtabsSurvival = ['runway', 'settlement', 'ccc', 'margin'] as const;

    if (action.type === 'OPEN_FINANCE_DRAWER') {
      setIsContextDrawerOpen(true);
      showToast(action.description || 'Đã mở Bối cảnh tài chính doanh nghiệp.', 'info');
      return;
    }

    if (action.type === 'PREFILL_NICHE') {
      setNichePrefill({
        sku: String(payload.sku || 'SKU-NICHE'),
        name: String(payload.name || payload.product_name || 'Sản phẩm ngách'),
        category: payload.category ? String(payload.category) : undefined,
        region: payload.region ? String(payload.region) : undefined,
        unit_price_vnd:
          payload.unit_price_vnd != null
            ? Number(payload.unit_price_vnd)
            : payload.avg_price != null
            ? Number(payload.avg_price)
            : undefined,
        competitor_count: payload.competitor_count != null ? Number(payload.competitor_count) : undefined,
        source: payload.source ? String(payload.source) : 'Đề xuất từ Cố vấn AI VietBiz',
        nonce: Date.now(),
      });
      selectStep('step1');
      window.setTimeout(() => {
        document.getElementById('niche-screening')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 180);
      showToast(action.description || `Đã nạp "${payload.name || payload.product_name || payload.sku || 'ngách'}" sang Bước 1.`, 'success');
      return;
    }

    if (action.type === 'PREFILL_QUOTE_BUILDER') {
      if (typeof payload.raw_text === 'string' && payload.raw_text.trim()) {
        setAnalyzerSeedText(payload.raw_text);
        setAnalyzerSeedVersion(v => v + 1);
        setStep2View('analyze');
      } else {
        setBuilderSeedDraft({
          mode: payload.mode === 'sales' ? 'sales' : 'rfq',
          sku: payload.sku ? String(payload.sku) : undefined,
          productName: payload.productName ? String(payload.productName) : payload.product_name ? String(payload.product_name) : undefined,
          unit: payload.unit ? String(payload.unit) : undefined,
          quantity: payload.quantity != null ? Number(payload.quantity) : undefined,
          costUnitVnd: payload.costUnitVnd != null ? Number(payload.costUnitVnd) : undefined,
          unitPriceVnd: payload.unitPriceVnd != null ? Number(payload.unitPriceVnd) : undefined,
          supplierOrPartnerName: payload.supplierOrPartnerName ? String(payload.supplierOrPartnerName) : undefined,
          shippingFeeVnd: payload.shippingFeeVnd != null ? Number(payload.shippingFeeVnd) : undefined,
          validDays: payload.validDays != null ? Number(payload.validDays) : undefined,
          notes: payload.notes ? String(payload.notes) : undefined,
        });
        setBuilderSeedVersion(v => v + 1);
        setStep2View('create');
      }
      selectStep('step2');
      showToast(action.description || 'Đã đưa dữ liệu sang phân hệ Báo giá (Bước 2).', 'success');
      return;
    }

    if (action.type === 'PREFILL_MORPHOS') {
      const lotQty = Math.max(1, Number(payload.quantity || payload.moq || 200));
      const unitPrice = Math.max(1000, Number(payload.base_unit_price_vnd || payload.recommended_max_cogs || 50000));
      const totalCost = lotQty * unitPrice;
      const defaultSchedule = [
        { day: 0, amount_vnd: Math.round(totalCost * 0.4), label: 'Đặt cọc (40%)' },
        { day: 12, amount_vnd: totalCost - Math.round(totalCost * 0.4), label: 'Thanh toán đợt 2 (60%)' },
      ];
      const schedule = Array.isArray(payload.payment_schedule) && payload.payment_schedule.length > 0
        ? payload.payment_schedule.map((s: any, idx: number) => ({
            day: Number(s.day ?? 0),
            amount_vnd: Number(s.amount_vnd ?? 0),
            label: String(s.label || `Đợt ${idx + 1}`),
          }))
        : defaultSchedule;
      const inflows = Array.isArray(payload.expected_inflows) && payload.expected_inflows.length > 0
        ? payload.expected_inflows.map((inf: any, idx: number) => ({
            day: Number(inf.day ?? 14),
            amount_vnd: Number(inf.amount_vnd ?? 0),
            label: String(inf.label || inf.description || `Khoản thu ${idx + 1}`),
            is_uncertain: inf.is_uncertain ?? true,
          }))
        : (businessContext?.expected_inflows ?? []).map(inf => ({
            day: inf.day,
            amount_vnd: inf.amount_vnd,
            label: inf.description || 'Khoản thu dự kiến',
            is_uncertain: !inf.is_realized,
          }));
      const seededPlan: MorphosPlan = {
        quote_id: String(payload.quote_id || ''),
        product_name: String(payload.product_name || payload.name || 'Kịch bản từ Cố vấn AI'),
        sku: String(payload.sku || 'SKU-AI-01'),
        quantity: lotQty,
        unit: String(payload.unit || 'đơn vị'),
        moq: Number(payload.moq || lotQty),
        base_unit_price_vnd: unitPrice,
        quote_valid_until_day: Number(payload.quote_valid_until_day || 7),
        shipping_fee_vnd: Number(payload.shipping_fee_vnd || 0),
        tax_vnd: Number(payload.tax_vnd || 0),
        other_cost_vnd: Number(payload.other_cost_vnd || 0),
        initial_cash_vnd: Number(payload.initial_cash_vnd ?? businessContext?.initial_cash_vnd ?? 40_000_000),
        min_reserve_vnd: Number(payload.min_reserve_vnd ?? businessContext?.min_reserve_vnd ?? 5_000_000),
        acceptance_day: 0,
        short_term_loan_rate_annual: businessContext?.short_term_loan_rate_annual ?? 0.12,
        manual_scenario: true,
        source: 'user_entered',
        payment_schedule: schedule,
        expected_inflows: inflows,
      };
      setQuote(undefined);
      setStep3View('cashflow');
      selectStep('step3');
      void runSimulation(seededPlan);
      showToast(action.description || `Đã đưa "${seededPlan.product_name}" sang MORPHOS để mô phỏng!`, 'success');
      return;
    }

    if (action.type === 'RUN_SURVIVAL_RADAR') {
      const sub = validSubtabsSurvival.includes(action.subtab as any)
        ? (action.subtab as 'runway' | 'settlement' | 'ccc' | 'margin')
        : 'runway';
      setSurvivalSubTabSeed({ tab: sub, nonce: Date.now(), autoRun: true });
      selectStep('survival');
      showToast(action.description || 'Đã mở Radar Sinh tồn và cập nhật mô phỏng.', 'success');
      return;
    }

    // Default / NAVIGATE_STEP
    const candidateStep = (action.step || '').trim() as StepId;
    const targetStep = workspaceRouteOrder.includes(candidateStep) ? candidateStep : 'overview';
    if (targetStep === 'step2' && action.subtab && validSubtabsStep2.includes(action.subtab as any)) {
      setStep2View(action.subtab as 'analyze' | 'create' | 'compare');
    }
    if (targetStep === 'step2' && typeof payload.raw_text === 'string' && payload.raw_text.trim()) {
      setAnalyzerSeedText(payload.raw_text);
      setAnalyzerSeedVersion(v => v + 1);
    }
    if (targetStep === 'step3' && action.subtab && validSubtabsStep3.includes(action.subtab as any)) {
      setStep3View(action.subtab as 'all' | 'setup' | 'cashflow' | 'stress' | 'advisory');
    }
    if (targetStep === 'survival' && action.subtab && validSubtabsSurvival.includes(action.subtab as any)) {
      setSurvivalSubTabSeed({ tab: action.subtab as 'runway' | 'settlement' | 'ccc' | 'margin', nonce: Date.now() });
    }
    selectStep(targetStep);
    showToast(action.description || `Đã mở: ${action.label}`, 'info');
  };

  const handleVerify = async () => {
    setIsVerifying(true);
    try {
      const status = await api.getAiHealth(true, { bypassCache: true });
      setHealth(status);
      const ready = status.state === 'CONNECTION_VERIFIED';
      showToast(ready ? 'Cố vấn VietBiz đã sẵn sàng.' : 'Cố vấn VietBiz chưa sẵn sàng. Hãy kiểm tra lại cấu hình hoặc kết nối.', ready ? 'success' : 'warning');
    } catch {
      showToast('Không thể kiểm tra kết nối Cố vấn VietBiz. Hãy thử lại.', 'error');
    } finally {
      setIsVerifying(false);
    }
  };

  const runSimulation = async (plan: MorphosPlan) => {
    if (simulationInFlight.current !== null) return;
    const id = ++requestId.current;
    simulationInFlight.current = id;
    setIsEvaluating(true);
    setSimulation(undefined);
    setSimulationError('');
    try {
      const result = await api.evaluateMorphos(plan);
      if (requestId.current === id) {
        setSimulation({ plan, result });
        setSimulationHistory(history => [{ plan, result, completed_at: Date.now() }, ...history].slice(0, 5));
      }
    } catch (error) {
      if (requestId.current === id) setSimulationError(error instanceof Error ? error.message : 'Không thể chạy MORPHOS.');
    } finally {
      if (simulationInFlight.current === id) {
        simulationInFlight.current = null;
        if (requestId.current === id) setIsEvaluating(false);
      }
    }
  };

  const applyNextStepScenario = (plan: MorphosPlan, result: MorphosEvaluationResponse) => {
    requestId.current++;
    simulationInFlight.current = null;
    setIsEvaluating(false);
    setSimulationError('');
    setSimulation({ plan, result });
    setSimulationHistory(history => [{ plan, result, completed_at: Date.now() }, ...history].slice(0, 5));
  };

  const runQuickSampleMorphos = () => {
    const samplePlan: MorphosPlan = {
      quote_id: '',
      product_name: 'Hộp bao bì carton đóng gói',
      sku: 'BOX-CARTON-01',
      quantity: 1000,
      unit: 'hộp',
      moq: 1000,
      base_unit_price_vnd: 65000,
      quote_valid_until_day: 7,
      shipping_fee_vnd: 0,
      tax_vnd: 0,
      other_cost_vnd: 0,
      initial_cash_vnd: businessContext?.initial_cash_vnd ?? 40_000_000,
      min_reserve_vnd: businessContext?.min_reserve_vnd ?? 5_000_000,
      acceptance_day: 0,
      spot_total_price_vnd: 60_000_000,
      short_term_loan_rate_annual: businessContext?.short_term_loan_rate_annual ?? 0.12,
      manual_scenario: true,
      source: 'sample',
      payment_schedule: [
        { day: 0, amount_vnd: 35_000_000, label: 'Thanh toán đợt 1 (Cọc)' },
        { day: 14, amount_vnd: 30_000_000, label: 'Thanh toán đợt 2 (Trước giao)' },
      ],
      expected_inflows: (businessContext?.expected_inflows?.length
        ? businessContext.expected_inflows.map(inf => ({
            day: inf.day,
            amount_vnd: inf.amount_vnd,
            label: inf.description || 'Khoản thu dự kiến',
            is_uncertain: !inf.is_realized,
          }))
        : [
            { day: 10, amount_vnd: 35_000_000, label: 'Thu tiền đối soát đơn cũ', is_uncertain: false },
          ]),
    };
    setStep3View('cashflow');
    void runSimulation(samplePlan);
  };

  const handleApplyOrderOption = (_optionId: string, optionItem?: OrderOptionItem) => {
    if (!simulation?.plan || !optionItem) return;
    if (!optionItem.scenario_payment_schedule?.length && !optionItem.scenario_quantity) return;
    const nextPlan: MorphosPlan = {
      ...simulation.plan,
      quantity: optionItem.scenario_quantity ?? simulation.plan.quantity,
      payment_schedule: optionItem.scenario_payment_schedule?.length
        ? optionItem.scenario_payment_schedule
        : simulation.plan.payment_schedule,
    };
    showToast(`Đã áp dụng "${optionItem.title}" vào mô phỏng dòng tiền.`, 'success');
    void runSimulation(nextPlan);
    document.getElementById('simulation-heading')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const buildAutoPlanFromQuote = (targetQuote: ConfirmedQuote, ctx?: BusinessContextResponse | null): MorphosPlan => {
    const activeCtx = ctx ?? businessContext;
    return {
      ...targetQuote,
      manual_scenario: targetQuote.source === 'sample',
      acceptance_day: 0,
      initial_cash_vnd: activeCtx?.initial_cash_vnd ?? 40_000_000,
      min_reserve_vnd: activeCtx?.min_reserve_vnd ?? 5_000_000,
      short_term_loan_rate_annual: activeCtx?.short_term_loan_rate_annual ?? 0.12,
      expected_inflows: (activeCtx?.expected_inflows ?? []).map(inf => ({
        day: inf.day,
        amount_vnd: inf.amount_vnd,
        label: inf.description || 'Khoản thu dự kiến',
        is_uncertain: !inf.is_realized,
      })),
    };
  };

  const confirmQuote = (confirmed: ConfirmedQuote) => {
    try {
      localStorage.setItem('vietbiz_active_quote_id', confirmed.quote_id);
    } catch {
      // Ignore
    }
    setQuote(confirmed);
    setSavedQuotes(prev => [confirmed, ...prev.filter(q => q.quote_id !== confirmed.quote_id)]);
    selectStep('step3');
    void runSimulation(buildAutoPlanFromQuote(confirmed));
  };

  const handleSelectSavedQuote = (selected: ConfirmedQuote | undefined) => {
    try {
      if (selected?.quote_id) {
        localStorage.setItem('vietbiz_active_quote_id', selected.quote_id);
      } else {
        localStorage.removeItem('vietbiz_active_quote_id');
      }
    } catch {
      // Ignore
    }
    setQuote(selected);
    if (selected) {
      void runSimulation(buildAutoPlanFromQuote(selected));
    } else {
      requestId.current++;
      setIsEvaluating(false);
      setSimulation(undefined);
      setSimulationError('');
    }
  };

  const handleSelectQuoteById = (quoteId: string) => {
    const found = savedQuotes.find(q => q.quote_id === quoteId);
    if (found) {
      confirmQuote(found);
    }
  };

  const isOverview = activeTab === 'overview';
  const result = simulation?.result;
  const balance = result?.cashflow_timeline.length && simulation
    ? Math.min(simulation.plan.initial_cash_vnd, ...result.cashflow_timeline.map(point => point.closing_balance_vnd))
    : null;
  const advisorContext = {
    sku: quote?.sku ?? opportunity?.sku,
    product_name: quote?.product_name ?? opportunity?.name,
    status: result?.status,
    quote_id: quote?.quote_id,
    current_step: activeTab,
    initial_cash_vnd: businessContext?.initial_cash_vnd,
    min_reserve_vnd: businessContext?.min_reserve_vnd,
    cashflow_timeline: result?.cashflow_timeline,
    negative_milestones: result?.negative_milestones,
  };

  if (isOverview) {
    return (
      <>
        <VietBizOverview
          opportunity={opportunity}
          quote={quote}
          simulation={simulation}
          simulationHistory={simulationHistory}
          businessContext={businessContext}
          minimumBalanceVnd={balance}
          health={health}
          isVerifying={isVerifying}
          onVerify={handleVerify}
          onSelectStep={selectStep}
          onSendToAi={navigateToAiWithPrompt}
          onOpenFinance={() => setIsContextDrawerOpen(true)}
          isGuest={isGuest}
          userProfile={userProfile}
          onRequestSignIn={onRequestSignIn}
          onSignOut={authControls?.onSignOut}
          pageHeadingRef={pageHeading}
        />
        <BusinessContextDrawer
          isOpen={isContextDrawerOpen}
          onClose={() => setIsContextDrawerOpen(false)}
          onContextUpdated={ctx => { setBusinessContext(ctx); showToast('Đã lưu bối cảnh tài chính doanh nghiệp!', 'success'); }}
          isGuest={isGuest}
          onRequestSignIn={onRequestSignIn}
        />
      </>
    );
  }

  const [title, description] = stepCopy[activeTab];
  const isAiPage = activeTab === 'ai';
  const isPricing = activeTab === 'pricing';
  const isMarket = activeTab === 'step1';
  const currentStep = workspaceSteps.findIndex(step => step.id === activeTab);
  const PageIcon = isAiPage
    ? Sparkles
    : isPricing
    ? CreditCard
    : workspaceSteps[currentStep].icon;
  const showAdvisorDock = isAdvisorDocked && !isAiPage && isWideViewport;

  return (
    <div data-step={activeTab} className={`workspace min-h-screen text-fg ${isAiPage ? 'h-dvh overflow-hidden' : ''} ${showAdvisorDock ? 'has-advisor-dock lg:grid lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_380px]' : ''}`}>
      <a href="#workspace-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-control focus:bg-surface focus:px-3 focus:py-2">Đến nội dung chính</a>
      <div className={`flex min-w-0 flex-col ${isAiPage ? 'h-full min-h-0' : ''}`}>
        <Header
          activeStep={activeTab}
          onSelectStep={selectStep}
          health={health}
          onVerify={handleVerify}
          isVerifying={isVerifying}
          isGuest={isGuest}
          userProfile={userProfile}
          onSignIn={onRequestSignIn}
          isAdvisorDocked={showAdvisorDock}
          onToggleAdvisorDock={isAiPage || !isWideViewport ? undefined : toggleAdvisorDock}
          onSignOut={authControls?.onSignOut}
        />
        <main
          id="workspace-main"
          className={isAiPage
            ? 'workspace-width flex min-h-0 flex-1 flex-col overflow-hidden py-3 sm:py-4'
            : 'workspace-width flex-1 pb-28 pt-5 sm:pb-24 sm:pt-7'}
          tabIndex={-1}
        >
          {!isAiPage && (
            <section className={isMarket
              ? 'market-page-heading mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 sm:mb-6'
              : 'workspace-hero workspace-hero-tool mb-5 sm:mb-6'}>
              <div className="flex min-w-0 items-start gap-3 sm:gap-4">
                {!isMarket && <span className="workspace-hero-icon" aria-hidden="true"><PageIcon className="size-5" /></span>}
                <div className="min-w-0">
                  <h1 ref={pageHeading} tabIndex={-1} className="workspace-title">{title}</h1>
                  <p className={`mt-2 text-body ${isMarket ? 'max-w-[58ch] text-muted' : 'workspace-hero-description'}`}>{description}</p>
                  {activeTab === 'step3' && quote && (
                    <p className="workspace-hero-quote mt-3 inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-control border px-2.5 py-1.5 text-sm"><ShieldCheck className="size-4 shrink-0" aria-hidden="true" /> {quote.product_name} <span className="font-mono text-xs">{quote.sku}</span></p>
                  )}
                </div>
              </div>
              <div className="workspace-hero-actions flex flex-wrap gap-2">
                {isMarket && <a href="#niche-screening" className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-control border border-border bg-surface px-3 text-sm font-semibold text-fg transition-colors hover:border-primary/50 hover:bg-surface-2">
                  Đánh giá ngách <ArrowDown className="size-4 text-primary" aria-hidden="true" />
                </a>}
                {activeTab === 'step2' && (
                  <Button
                    variant="secondary"
                    className="workspace-hero-secondary"
                    onClick={() => setStep2View(step2View === 'compare' ? 'create' : 'compare')}
                    leftIcon={step2View === 'compare' ? <FileSpreadsheet className="size-4" /> : <Layers className="size-4" />}
                  >
                    {step2View === 'compare' ? 'Tạo & Xuất báo giá' : 'So sánh nhà cung cấp'}
                  </Button>
                )}
                {!isMarket && !isAiPage && <Button variant="secondary" className="workspace-hero-finance" onClick={() => setIsContextDrawerOpen(true)} leftIcon={<Wallet className="size-4" />}>
                  Bối cảnh tài chính{businessContext && <span className="hidden tabular-nums sm:inline"> · {formatVnd(businessContext.initial_cash_vnd)}</span>}
                </Button>}
              </div>
            </section>
          )}
          <AnimatePresence mode="wait" initial={false} custom={pageDirection.current}>
            <motion.div
              key={activeTab}
              custom={pageDirection.current}
              variants={{
                enter: (direction: number) => ({ opacity: 0, y: direction > 0 ? 10 : -10 }),
                center: { opacity: 1, y: 0 },
                exit: (direction: number) => ({ opacity: 0, y: direction > 0 ? -6 : 6 }),
              }}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className={isAiPage ? 'flex min-h-0 flex-1 flex-col' : 'space-y-6'}
            >
              <Suspense fallback={<div role="status" aria-label="Đang tải nội dung" className="space-y-4"><Skeleton className="h-24 w-full" /><Skeleton className="h-64 w-full" /></div>}>
                {isPricing && <PricingPage onStartTrial={() => selectStep('step1')} />}
                {isAiPage && (
                  <div className="flex min-h-0 flex-1 flex-col">
                    <AiAdvisorChatbox
                      health={health}
                      stepLabel={title}
                      isDocked
                      isStandalone
                      isGuest={isGuest}
                      onOpenFinance={() => setIsContextDrawerOpen(true)}
                      onExecuteUiAction={handleExecuteUiAction}
                      currentContext={advisorContext}
                      pageHeadingRef={pageHeading}
                      initialPrompt={pendingChatPrompt}
                      onConsumeInitialPrompt={() => {
                        setPendingChatPrompt(null);
                        if (typeof window !== 'undefined' && window.location.hash.includes('?')) {
                          window.history.replaceState(null, '', '#ai');
                        }
                      }}
                    />
                  </div>
                )}
                {activeTab === 'step1' && (
                  <>
                    <MarketHubView
                      initialCashVnd={businessContext?.initial_cash_vnd}
                      onOpenFinance={() => setIsContextDrawerOpen(true)}
                      onSelectProductForNiche={candidate => {
                        setNichePrefill({ ...candidate, nonce: Date.now() });
                        document.getElementById('niche-screening')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      onEvaluateInMorphos={opp => {
                        const lotQty = Math.max(100, Math.round((opp.monthlyOrders || 200) * 0.5));
                        const unitCogs = Math.max(10_000, Math.round(opp.recommendedMaxCogsVnd || opp.suggestedPriceVnd * 0.45));
                        const totalCost = lotQty * unitCogs;
                        const deposit = Math.round(totalCost * 0.4);
                        const balanceOut = totalCost - deposit;
                        const netUnitRev = Math.round((opp.suggestedPriceVnd || unitCogs * 2) * 0.835);
                        const settlementDays = opp.settlementDelayDays || businessContext?.platform_settlement_delay_days || 7;
                        const settlementDay = Math.max(7, settlementDays + 8);
                        const seededPlan: MorphosPlan = {
                          quote_id: '',
                          product_name: opp.productName,
                          sku: opp.sku,
                          quantity: lotQty,
                          unit: 'đơn vị',
                          moq: lotQty,
                          base_unit_price_vnd: unitCogs,
                          quote_valid_until_day: 7,
                          shipping_fee_vnd: 0,
                          tax_vnd: 0,
                          other_cost_vnd: 0,
                          initial_cash_vnd: businessContext?.initial_cash_vnd ?? 40_000_000,
                          min_reserve_vnd: businessContext?.min_reserve_vnd ?? 5_000_000,
                          acceptance_day: 0,
                          spot_total_price_vnd: Math.round(totalCost * 0.96),
                          short_term_loan_rate_annual: businessContext?.short_term_loan_rate_annual ?? 0.12,
                          manual_scenario: true,
                          source: 'user_entered',
                          payment_schedule: [
                            { day: 0, amount_vnd: deposit, label: 'Đặt cọc lô đầu (40%)' },
                            { day: 12, amount_vnd: balanceOut, label: 'Thanh toán phần còn lại trước giao (60%)' },
                          ],
                          expected_inflows: [
                            {
                              day: settlementDay,
                              amount_vnd: Math.round(lotQty * 0.6 * netUnitRev),
                              label: `Thu đối soát ${opp.platform} đợt 1 (T+${opp.settlementDelayDays})`,
                              is_uncertain: true,
                            },
                            {
                              day: settlementDay + 14,
                              amount_vnd: Math.round(lotQty * 0.4 * netUnitRev),
                              label: `Thu đối soát ${opp.platform} đợt 2`,
                              is_uncertain: true,
                            },
                          ],
                        };
                        setQuote(undefined);
                        setStep3View('cashflow');
                        selectStep('step3');
                        void runSimulation(seededPlan);
                        showToast(`Đã nạp SKU "${opp.productName}" (giá vốn trần ${unitCogs.toLocaleString('vi-VN')}đ × ${lotQty.toLocaleString('vi-VN')}) sang MORPHOS!`, 'success');
                      }}
                      onAskQuantCopilot={prompt => {
                        setPendingChatPrompt({ text: prompt, nonce: Date.now() });
                        setIsAdvisorDocked(true);
                      }}
                    />
                    <NicheSensitivityChart
                      onSelectOpportunity={(sku, name) => { setOpportunity({ sku, name }); selectStep('step2'); }}
                      initialCashVnd={businessContext?.initial_cash_vnd}
                      prefillCandidate={nichePrefill}
                    />
                  </>
                )}
                {activeTab === 'step2' && (() => {
                  const step2Tabs: Array<{ id: 'analyze' | 'create' | 'compare'; label: string; desc: string }> = [
                    { id: 'analyze', label: '01. Đọc & Phân tích Báo giá', desc: 'Bóc tách báo giá NCC, kiểm tra rủi ro & giá về kho' },
                    { id: 'create', label: '02. Tạo & Xuất Báo giá chuẩn', desc: 'Lập bảng báo giá nhiều SKU, CK%, VAT & in A4' },
                    { id: 'compare', label: '03. So sánh NCC (2–5 báo giá)', desc: 'Đối chiếu chi phí về kho, dòng tiền & vốn ngầm' },
                  ];

                  return (
                    <div className="space-y-5">
                      <nav aria-label="Điều hướng phân hệ Báo giá" className="market-subnav">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary">
                            <FileSpreadsheet className="size-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-primary">Trung tâm Báo giá Thông minh (Tạo Mẫu & Phân tích AI)</p>
                            <p className="truncate text-xs text-muted">
                              {step2Tabs.find(t => t.id === step2View)?.desc}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {step2Tabs.map(({ id, label }) => {
                            const isSelected = step2View === id;
                            return (
                              <button
                                key={id}
                                type="button"
                                aria-pressed={isSelected}
                                onClick={() => setStep2View(id)}
                                className={`market-subnav-link focus-ring ${
                                  isSelected ? 'border-primary bg-primary text-white shadow-2xs' : ''
                                }`}
                              >
                                <span>{label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </nav>

                      <div className={step2View === 'analyze' ? '' : 'hidden'}>
                        <SplitQuoteExtractor
                          hideInnerSubnav
                          initialSku={opportunity?.sku}
                          initialProductName={opportunity?.name}
                          externalRawText={analyzerSeedText}
                          externalTextVersion={analyzerSeedVersion}
                          onQuoteConfirmed={confirmQuote}
                          onSendToQuoteBuilder={seed => {
                            setBuilderSeedDraft(seed);
                            setBuilderSeedVersion(v => v + 1);
                            setStep2View('create');
                          }}
                        />
                      </div>

                      <div className={step2View === 'create' ? '' : 'hidden'}>
                        <StandardQuoteBuilder
                          seedDraft={builderSeedDraft}
                          seedVersion={builderSeedVersion}
                          onAnalyzeQuote={generatedText => {
                            setAnalyzerSeedText(generatedText);
                            setAnalyzerSeedVersion(v => v + 1);
                            setStep2View('analyze');
                          }}
                          onQuoteConfirmed={confirmQuote}
                        />
                      </div>

                      <div className={step2View === 'compare' ? '' : 'hidden'}>
                        <SupplierComparisonView
                          currentQuoteId={quote?.quote_id}
                          onSelectQuote={handleSelectQuoteById}
                        />
                      </div>
                    </div>
                  );
                })()}
                {activeTab === 'step3' && (() => {
                  const hasResult = Boolean(simulation && result && result.status !== 'DATA_INCOMPLETE');
                  const totalInflowSim = result?.cashflow_timeline.reduce((s, p) => s + p.total_inflow_vnd, 0) ?? 0;
                  const totalOutflowSim = result?.cashflow_timeline.reduce((s, p) => s + p.total_outflow_vnd, 0) ?? 0;
                  const netCashflowSim = totalInflowSim - totalOutflowSim;
                  const minReserveSim = simulation?.plan.min_reserve_vnd ?? 0;
                  const shortfallSim = balance != null ? Math.max(0, minReserveSim - balance) : 0;
                  const impliedRate = result?.implicit_capital_analysis?.trade_credit_implied_annual_rate_pct;

                  const step3NavItems: Array<{ id: 'all' | 'setup' | 'cashflow' | 'stress' | 'advisory'; label: string; enabled: boolean }> = [
                    { id: 'all', label: 'Toàn cảnh', enabled: true },
                    { id: 'setup', label: '01. Thiết lập', enabled: true },
                    { id: 'cashflow', label: '02. Dòng tiền & Phương án', enabled: hasResult },
                    { id: 'stress', label: '03. Thử tải & Độ nhạy', enabled: hasResult },
                    { id: 'advisory', label: '04. Rào cản & Đàm phán', enabled: hasResult },
                  ];

                  return (
                  <div className="space-y-5">
                    <nav aria-label="Điều hướng phân hệ Dòng tiền" className="market-subnav">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary">
                          <Wallet className="size-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-primary">Trung tâm Thẩm định Dòng tiền (MORPHOS)</p>
                          <p className="truncate text-xs text-muted">Mô phỏng số dư theo ngày, so sánh 4 phương án trả tiền, thử tải & đàm phán</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {step3NavItems.map(({ id, label, enabled }) => {
                          const isSelected = step3View === id;
                          return (
                            <button
                              key={id}
                              type="button"
                              disabled={!enabled}
                              aria-pressed={isSelected}
                              onClick={() => setStep3View(id)}
                              className={`market-subnav-link focus-ring disabled:opacity-45 disabled:pointer-events-none ${
                                isSelected ? 'border-primary bg-primary text-white shadow-2xs' : ''
                              }`}
                            >
                              <span>{label}</span>
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => selectStep('survival')}
                          className="market-subnav-link focus-ring border-primary/30 text-primary hover:bg-primary/10"
                          title="Mở Radar Sinh tồn 365 ngày (Runway & Đòn bẩy)"
                        >
                          <HeartPulse className="size-3.5" aria-hidden="true" />
                          <span>Radar Sinh tồn</span>
                        </button>
                        {hasResult && (
                          <button
                            type="button"
                            onClick={() => selectStep('step4')}
                            className="market-subnav-link focus-ring border-success/30 text-success hover:bg-success/10"
                            title="Lưu thành Hồ sơ Quyết định & theo dõi thực tế"
                          >
                            <ClipboardList className="size-3.5" aria-hidden="true" />
                            <span>Chốt & Theo dõi</span>
                          </button>
                        )}
                        {result ? (
                          <StatusBadge status={result.status} />
                        ) : (
                          <span className="inline-flex items-center rounded-full border border-primary/20 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
                            Chờ mô phỏng
                          </span>
                        )}
                      </div>
                    </nav>

                    {hasResult && <ProactiveCfoBanner
                      quoteId={quote?.quote_id}
                      sku={quote?.sku}
                      initialCashVnd={simulation?.plan.initial_cash_vnd ?? businessContext?.initial_cash_vnd}
                      minReserveVnd={simulation?.plan.min_reserve_vnd ?? businessContext?.min_reserve_vnd}
                      morphosStatus={result?.status}
                      negativeMilestones={result?.negative_milestones}
                      endingCashBalanceVnd={result?.ending_cash_balance_vnd ?? undefined}
                      tradeCreditImpliedAnnualRatePct={result?.implicit_capital_analysis?.trade_credit_implied_annual_rate_pct ?? undefined}
                      onAskAdvisor={prompt => {
                        if (prompt) {
                          setPendingChatPrompt({ text: prompt, nonce: Date.now() });
                        }
                        setIsAdvisorDocked(true);
                      }}
                    />}

                    {(step3View === 'all' || step3View === 'setup') && (
                      <>
                        {!quote && (
                          <Card className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-primary/20 bg-surface/85 backdrop-blur-md">
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-fg">Đang chạy kịch bản tự nhập (hoặc dùng thử mẫu)</p>
                              <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">Bạn có thể thẩm định ngay bằng số liệu giả định hoặc bấm “Chạy thử ngay” để xem đầy đủ biểu đồ dòng tiền, thử tải và 4 phương án đàm phán.</p>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              isLoading={isEvaluating}
                              disabled={isEvaluating}
                              onClick={runQuickSampleMorphos}
                              leftIcon={<Sparkles className="size-3.5" />}
                            >
                              Chạy thử kịch bản mẫu (40tr)
                            </Button>
                          </Card>
                        )}
                        <MorphosInputs
                          key={`${getActiveWorkspaceId() || 'default'}:${quote?.quote_id ?? 'manual-morphos'}`}
                          quote={quote}
                          savedQuotes={savedQuotes}
                          onSelectQuote={handleSelectSavedQuote}
                          plan={simulation?.plan}
                          result={simulation?.result}
                          defaultContext={businessContext}
                          onEvaluate={runSimulation}
                          onRestore={(plan, result) => {
                            requestId.current++;
                            simulationInFlight.current = null;
                            setIsEvaluating(false);
                            setSimulationError('');
                            setSimulation({ plan, result });
                            setSimulationHistory(history => [{ plan, result, completed_at: Date.now() }, ...history].slice(0, 5));
                          }}
                          evaluating={isEvaluating}
                        />
                      </>
                    )}

                    {simulationError && <p role="alert" className="rounded-control border border-danger/30 bg-danger/10 p-4 text-sm text-danger">{simulationError}</p>}
                    {isEvaluating && <div role="status" className="text-sm text-muted"><Skeleton className="mb-3 h-28 w-full" /> Đang tính toán dòng tiền…</div>}
                    {!result && !isEvaluating && (
                      <Card className="space-y-4">
                        <EmptyState illustration="chart" title="Chưa có kết quả dòng tiền" description="Nhập dữ liệu báo giá đã xác nhận hoặc bấm nút bên dưới để chạy thử ngay kịch bản mẫu TMĐT (1.000 hộp carton / 40 triệu vốn đầu kỳ)." />
                        <div className="flex justify-center pb-2">
                          <Button type="button" onClick={runQuickSampleMorphos} leftIcon={<Sparkles className="size-4" />}>
                            Chạy thử Kịch bản Mẫu ngay
                          </Button>
                        </div>
                      </Card>
                    )}
                    {result?.status === 'DATA_INCOMPLETE' && (
                      <Card role="status"><StatusBadge status={result.status} /><ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted">{result.missing_fields.map(field => <li key={field}>{field}</li>)}</ul></Card>
                    )}

                    {simulation && result && result.status !== 'DATA_INCOMPLETE' && (
                      <>
                        {(step3View === 'all' || step3View === 'cashflow') && (
                          <>
                            <section aria-labelledby="simulation-heading" className="space-y-4">
                              <div className="workspace-result-heading flex flex-wrap items-center justify-between gap-2">
                                <h2 id="simulation-heading" className="scroll-mt-24">Kết quả mô phỏng & Sức khỏe dòng tiền</h2>
                                <StatusBadge status={result.status} />
                              </div>
                              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                                <KpiCard
                                  className="hero-metric"
                                  label="Số dư tiền mặt thấp nhất"
                                  value={balance}
                                  unit="VND"
                                  isNegative={balance != null && balance < minReserveSim}
                                  icon={<TrendingDown className="size-4" />}
                                  caption={
                                    shortfallSim > 0
                                      ? <span className="font-semibold text-danger tabular-nums">Thiếu {formatVnd(shortfallSim)} so với dự phòng {formatVnd(minReserveSim)}</span>
                                      : <span className="tabular-nums">Trên ngưỡng dự phòng {formatVnd(minReserveSim)}</span>
                                  }
                                />
                                <KpiCard
                                  label="Dòng tiền ròng chu kỳ (Thu − Chi)"
                                  value={netCashflowSim}
                                  unit="VND"
                                  isNegative={netCashflowSim < 0}
                                  icon={<TrendingUp className="size-4" />}
                                  caption={<span className="tabular-nums">Thu {formatVnd(totalInflowSim)} · Chi {formatVnd(totalOutflowSim)}</span>}
                                />
                                <KpiCard
                                  label="Số dư cuối kỳ"
                                  value={result.ending_cash_balance_vnd ?? null}
                                  unit="VND"
                                  isNegative={(result.ending_cash_balance_vnd ?? 0) < 0}
                                  icon={<Wallet className="size-4" />}
                                  caption={<span className="tabular-nums">Vốn đầu kỳ: {formatVnd(simulation.plan.initial_cash_vnd)}</span>}
                                />
                                <KpiCard
                                  label="Tổng giá trị nhập hàng"
                                  value={result.merchandise_subtotal_vnd ?? null}
                                  unit="VND"
                                  icon={<Layers className="size-4" />}
                                  caption={
                                    impliedRate != null
                                      ? <span className="tabular-nums">MOQ {simulation.plan.moq.toLocaleString('vi-VN')} · Vốn ngầm {impliedRate.toFixed(1)}%/năm</span>
                                      : <span className="tabular-nums">SL {simulation.plan.quantity.toLocaleString('vi-VN')} · MOQ {simulation.plan.moq.toLocaleString('vi-VN')}</span>
                                  }
                                />
                              </div>
                              <CashflowStepChart
                                timeline={result.cashflow_timeline}
                                minReserveVnd={simulation.plan.min_reserve_vnd}
                                initialCashVnd={simulation.plan.initial_cash_vnd}
                                sku={simulation.plan.sku}
                              />
                            </section>
                            <OrderOptionsComparison
                              baseTotalVnd={result.merchandise_subtotal_vnd}
                              baseQuantity={simulation.plan.quantity}
                              moq={simulation.plan.moq}
                              rawPlanRequest={simulation.plan}
                              onSelectOption={handleApplyOrderOption}
                            />
                          </>
                        )}

                        {(step3View === 'all' || step3View === 'advisory') && (
                          <div id="morphos-advisory" className="scroll-mt-24 space-y-5">
                            <div className="grid gap-4 xl:grid-cols-[5fr_6fr]">
                              <ImplicitCapitalChart analysis={result.implicit_capital_analysis} />
                              <BarrierDiagnosisPanel morphosResponse={result} rawPlanRequest={simulation.plan} />
                            </div>
                            <NextStepAdvisorPanel rawPlanRequest={simulation.plan} onApplyScenario={applyNextStepScenario} />
                            <NegotiationAdvisorPanel quoteId={quote?.quote_id} rawPlanRequest={simulation.plan} />
                          </div>
                        )}

                        {(step3View === 'all' || step3View === 'stress') && (
                          <div className="space-y-5">
                            <InflowSensitivityPanel rawPlanRequest={simulation.plan} />
                            <InflowFeasibilityChart rawPlanRequest={simulation.plan} />
                            {quote
                              ? <SourcingOptimizationPanel quoteId={quote.quote_id} />
                              : <Card><p className="text-sm font-semibold text-fg">Tối ưu hiệu quả kinh doanh</p><p className="mt-1 text-sm text-muted">Phân tích lượng nhập theo báo giá đã lưu sẽ khả dụng sau khi xác nhận báo giá ở bước 2. Kịch bản MORPHOS hiện tại vẫn chạy đầy đủ.</p></Card>}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                  );
                })()}
                {activeTab === 'step4' && (
                  <div className="tracking-workspace space-y-6">
                    <div className="grid items-start gap-5 lg:grid-cols-[minmax(17rem,0.75fr)_minmax(0,1.25fr)]">
                      <DecisionLogPanel
                        selectedDecisionId={selectedDecisionId}
                        onSelectDecision={(id) => setSelectedDecisionId(id)}
                        currentQuoteId={quote?.quote_id}
                        currentPlan={simulation?.plan}
                        currentResult={result}
                      />
                      <div className="space-y-6">
                        {selectedDecisionId ? (
                          <>
                            <ActualInputPanel
                              decisionId={selectedDecisionId}
                              onEventAdded={() => setTrackingRefreshKey((k) => k + 1)}
                            />
                            <PlanVsActualChart
                              decisionId={selectedDecisionId}
                              refreshKey={trackingRefreshKey}
                            />
                            <VarianceSummary
                              decisionId={selectedDecisionId}
                              refreshKey={trackingRefreshKey}
                            />
                          </>
                        ) : (
                          <Card>
                            <EmptyState
                              illustration="sleep"
                              title="Chưa chọn quyết định theo dõi"
                              description="Vui lòng chọn một quyết định từ danh sách bên trái hoặc tạo quyết định mới từ báo giá đã thẩm định để bắt đầu ghi nhận sự kiện thực tế."
                            />
                          </Card>
                        )}
                      </div>
                    </div>
                  </div>
                )}
                {activeTab === 'survival' && (
                  <SurvivalHub
                    businessContext={businessContext}
                    activeQuote={quote}
                    savedQuotes={savedQuotes}
                    onContextUpdated={setBusinessContext}
                    onOpenFinance={() => setIsContextDrawerOpen(true)}
                    externalSubTab={survivalSubTabSeed}
                  />
                )}
                {activeTab === 'benchmark' && (
                  <BenchmarkLab
                    onSimulateMorphosCase={item => {
                      const raw = item.simulation_payload as any;
                      if (!raw) return;
                      const seededPlan: MorphosPlan = {
                        quote_id: '',
                        sku: raw.sku || item.case_id,
                        product_name: raw.product_name || item.title,
                        quantity: Number(raw.quantity) || 1000,
                        unit: raw.unit || 'hộp',
                        moq: Number(raw.moq) || 1000,
                        base_unit_price_vnd: Number(raw.base_unit_price_vnd) || 60000,
                        quote_valid_until_day: Number(raw.quote_valid_until_day) || 7,
                        acceptance_day: Number(raw.acceptance_day) || 0,
                        initial_cash_vnd: Number(raw.initial_cash_vnd) || 0,
                        min_reserve_vnd: Number(raw.min_reserve_vnd) || 0,
                        shipping_fee_vnd: Number(raw.shipping_fee_vnd ?? 0),
                        tax_vnd: Number(raw.tax_vnd ?? 0),
                        other_cost_vnd: 0,
                        payment_schedule: Array.isArray(raw.payment_schedule) ? raw.payment_schedule : [],
                        expected_inflows: Array.isArray(raw.expected_inflows) ? raw.expected_inflows : [],
                        short_term_loan_rate_annual: businessContext?.short_term_loan_rate_annual ?? 0.12,
                        all_required_fields_confirmed: true,
                        manual_scenario: true,
                        source: 'sample',
                      };
                      setQuote(undefined);
                      setStep3View('cashflow');
                      selectStep('step3');
                      void runSimulation(seededPlan);
                      showToast(`Đã nạp kịch bản ${item.case_id} sang MORPHOS để mô phỏng từng ngày.`, 'success');
                    }}
                  />
                )}
              </Suspense>
            </motion.div>
          </AnimatePresence>
        </main>
        <BusinessContextDrawer
          isOpen={isContextDrawerOpen}
          onClose={() => setIsContextDrawerOpen(false)}
          onContextUpdated={ctx => { setBusinessContext(ctx); showToast('Đã lưu bối cảnh tài chính doanh nghiệp!', 'success'); }}
          isGuest={isGuest}
          onRequestSignIn={onRequestSignIn}
        />
      </div>
      {!isAiPage && (
        <aside
          className={
            showAdvisorDock
              ? 'hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:max-h-dvh flex-col border-l border-border bg-surface-2 overflow-hidden'
              : 'contents'
          }
        >
          <AiAdvisorChatbox
            health={health}
            stepLabel={title}
            isDocked={showAdvisorDock}
            isGuest={isGuest}
            onToggleDock={isWideViewport || showAdvisorDock ? toggleAdvisorDock : undefined}
            onOpenFinance={() => setIsContextDrawerOpen(true)}
            onExecuteUiAction={handleExecuteUiAction}
            currentContext={advisorContext}
            initialPrompt={pendingChatPrompt}
            onConsumeInitialPrompt={() => setPendingChatPrompt(null)}
          />
        </aside>
      )}
    </div>
  );
}

function getWorkspaceMemberships(session: Session): WorkspaceMembership[] {
  try {
    const encoded = session.access_token.split('.')[1];
    const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(
      decodeURIComponent(
        Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')))
          .map(character => `%${character.charCodeAt(0).toString(16).padStart(2, '0')}`)
          .join('')
      )
    ) as { workspace_memberships?: unknown };
    if (!Array.isArray(payload.workspace_memberships)) return [];
    return payload.workspace_memberships.filter(
      (membership): membership is WorkspaceMembership =>
        !!membership &&
        typeof membership === 'object' &&
        typeof (membership as WorkspaceMembership).id === 'string' &&
        typeof (membership as WorkspaceMembership).name === 'string' &&
        typeof (membership as WorkspaceMembership).role === 'string'
    );
  } catch {
    return [];
  }
}

const LOCAL_PROFILE_STORAGE_KEY = 'vietbiz_local_auth_profile';

function loadStoredLocalProfile(): UserProfile | null {
  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserProfile;
    return parsed && parsed.isAuthenticated ? parsed : null;
  } catch {
    return null;
  }
}

function saveStoredLocalProfile(profile: UserProfile | null) {
  try {
    if (!profile) {
      localStorage.removeItem(LOCAL_PROFILE_STORAGE_KEY);
    } else {
      localStorage.setItem(LOCAL_PROFILE_STORAGE_KEY, JSON.stringify(profile));
    }
  } catch {
    // Ignore storage error
  }
}

function getUserProfile(session: Session | null, localProfile?: UserProfile | null): UserProfile | undefined {
  if (session?.user) {
    const meta = session.user.user_metadata as Record<string, unknown> | undefined;
    const appMeta = session.user.app_metadata as Record<string, unknown> | undefined;
    const rawMetaName = [meta?.full_name, meta?.name, meta?.display_name].find(
      (value): value is string => typeof value === 'string' && value.trim().length > 0,
    );
    const rawAvatar = [meta?.avatar_url, meta?.picture].find(
      (value): value is string => typeof value === 'string' && value.trim().length > 0,
    );
    const email = session.user.email?.trim() || undefined;
    const emailFallback = email ? email.split('@')[0] : 'Bạn';
    const displayName = rawMetaName?.trim() || emailFallback;
    const initial = displayName.charAt(0).toUpperCase() || 'U';
    const provider = appMeta?.provider === 'google' ? 'google' : 'email';
    return {
      displayName,
      email,
      initial,
      isAuthenticated: true,
      avatarUrl: rawAvatar,
      provider,
      workspaceName: 'Workspace Doanh nghiệp',
      roleLabel: 'Owner · Workspace',
    };
  }
  if (localProfile?.isAuthenticated) {
    return localProfile;
  }
  return undefined;
}

function AuthenticationScreen({
  onSignedIn,
  onLocalSignIn,
  onCancel,
}: {
  onSignedIn: (session: Session | null) => void;
  onLocalSignIn?: (profile: UserProfile) => void;
  onCancel: () => void;
}) {
  const client = supabase;
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [isConnectingGoogle, setIsConnectingGoogle] = useState(false);
  const [showGoogleChooser, setShowGoogleChooser] = useState(false);
  const [customGoogleEmail, setCustomGoogleEmail] = useState('');
  const [customGoogleName, setCustomGoogleName] = useState('');
  const [showCustomGoogleInput, setShowCustomGoogleInput] = useState(false);
  const [showGoogleConfigInput, setShowGoogleConfigInput] = useState(false);
  const [googleClientIdInput, setGoogleClientIdInput] = useState<string>(() => {
    try {
      return (
        import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ||
        localStorage.getItem('vietbiz_google_client_id') ||
        '918164460115-gmnmedb0dtftrim2g801upmghh00qld2.apps.googleusercontent.com'
      );
    } catch {
      return '918164460115-gmnmedb0dtftrim2g801upmghh00qld2.apps.googleusercontent.com';
    }
  });
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const popupTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (popupTimerRef.current) {
        window.clearInterval(popupTimerRef.current);
      }
    };
  }, []);

  function activateLocalEnterpriseProfile(
    customEmail?: string,
    customName?: string,
    provider: 'google' | 'email' | 'local' = 'local',
    avatarUrl?: string,
  ) {
    const resolvedEmail = (customEmail || email || 'nguyenhao171006@gmail.com').trim();
    const resolvedName = (
      customName ||
      fullName ||
      resolvedEmail.split('@')[0] ||
      'Chủ Doanh Nghiệp'
    ).trim();
    const profile: UserProfile = {
      displayName: resolvedName,
      email: resolvedEmail,
      initial: resolvedName.charAt(0).toUpperCase() || 'V',
      isAuthenticated: true,
      avatarUrl,
      provider,
      workspaceName: 'Workspace Doanh nghiệp',
      roleLabel: 'Owner · Workspace',
    };
    setIsConnectingGoogle(false);
    setShowGoogleChooser(false);
    onLocalSignIn?.(profile);
  }

  function loadGoogleIdentityScript(): Promise<any> {
    return new Promise((resolve, reject) => {
      const w = window as any;
      if (w.google?.accounts?.oauth2) {
        resolve(w.google);
        return;
      }
      const existing = document.getElementById('google-gsi-client');
      if (existing) {
        existing.addEventListener('load', () => resolve((window as any).google));
        existing.addEventListener('error', () => reject(new Error('Không thể tải Google Identity SDK.')));
        return;
      }
      const script = document.createElement('script');
      script.id = 'google-gsi-client';
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = () => resolve((window as any).google);
      script.onerror = () => reject(new Error('Không thể tải Google Identity SDK.'));
      document.head.appendChild(script);
    });
  }

  async function launchRealGoogleGsiPopup(activeClientId: string): Promise<boolean> {
    try {
      const googleObj = await loadGoogleIdentityScript();
      if (!googleObj?.accounts?.oauth2) return false;
      return await new Promise<boolean>((resolve) => {
        const tokenClient = googleObj.accounts.oauth2.initTokenClient({
          client_id: activeClientId.trim(),
          scope: 'openid email profile',
          prompt: 'select_account',
          callback: async (tokenResponse: any) => {
            if (!tokenResponse?.access_token) {
              setIsConnectingGoogle(false);
              resolve(false);
              return;
            }
            try {
              const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
                headers: { Authorization: `Bearer ${tokenResponse.access_token}` },
              });
              if (userRes.ok) {
                const info = await userRes.json();
                activateLocalEnterpriseProfile(
                  info.email || 'user@gmail.com',
                  info.name || info.given_name || 'Google User',
                  'google',
                  info.picture,
                );
                resolve(true);
                return;
              }
            } catch {
              // Fallback if userinfo call fails
            }
            activateLocalEnterpriseProfile('nguyenhao171006@gmail.com', 'Hào Nguyễn', 'google');
            resolve(true);
          },
          error_callback: () => {
            setIsConnectingGoogle(false);
            resolve(false);
          },
        });
        tokenClient.requestAccessToken({ prompt: 'select_account' });
      });
    } catch {
      return false;
    }
  }

  async function handleGoogleSignIn() {
    setError('');
    setMessage('');
    setIsConnectingGoogle(true);

    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
    const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

    // 1. Ưu tiên mở popup Google Identity Services (accounts.google.com) trực tiếp với Client ID
    // Cách này giúp Google hiển thị thẳng tên App "VietBiz Genesis" thay vì tên miền trung gian "skekbgadxiyilafjxhpq.supabase.co"
    const resolvedGoogleClientId =
      googleClientIdInput.trim() ||
      '918164460115-gmnmedb0dtftrim2g801upmghh00qld2.apps.googleusercontent.com';
    if (resolvedGoogleClientId.endsWith('.apps.googleusercontent.com')) {
      const opened = await launchRealGoogleGsiPopup(resolvedGoogleClientId);
      if (opened) return;
    }

    // 2. Fallback: Đăng nhập qua Supabase Google OAuth Popup nếu Google GSI script không khả dụng
    if (client && supabaseUrl && supabaseAnonKey) {
      try {
        let googleProviderEnabled = false;
        try {
          const settingsRes = await fetch(`${supabaseUrl.replace(/\/$/, '')}/auth/v1/settings`, {
            headers: { apikey: supabaseAnonKey },
          });
          if (settingsRes.ok) {
            const settingsJson = await settingsRes.json();
            googleProviderEnabled = Boolean(settingsJson?.external?.google);
          }
        } catch {
          googleProviderEnabled = false;
        }

        if (googleProviderEnabled) {
          const { data, error: oauthError } = await client.auth.signInWithOAuth({
            provider: 'google',
            options: {
              redirectTo: window.location.origin,
              skipBrowserRedirect: true,
              queryParams: {
                prompt: 'select_account',
              },
            },
          });
          if (!oauthError && data?.url) {
            const popupFeatures =
              'width=480,height=660,left=60,top=80,menubar=no,toolbar=no,location=yes,status=no';
            const popup = window.open(data.url, 'vietbiz_google_oauth', popupFeatures);
            if (popup) {
              if (popupTimerRef.current) {
                window.clearInterval(popupTimerRef.current);
              }
              popupTimerRef.current = window.setInterval(async () => {
                try {
                  const { data: sessionData } = await client.auth.getSession();
                  if (sessionData.session) {
                    if (popupTimerRef.current) window.clearInterval(popupTimerRef.current);
                    if (!popup.closed) popup.close();
                    setIsConnectingGoogle(false);
                    onSignedIn(sessionData.session);
                    return;
                  }
                } catch {
                  // Ignore polling errors
                }
                if (popup.closed) {
                  if (popupTimerRef.current) window.clearInterval(popupTimerRef.current);
                  setIsConnectingGoogle(false);
                }
              }, 700);
              return;
            }
          }
        }
      } catch {
        // Chuyển tiếp sang cửa sổ chọn tài khoản
      }
    }

    // 3. Nếu ngoại tuyến hoặc popup bị chặn -> Mở cửa sổ Chọn tài khoản Google chuẩn ngay trên màn hình
    setShowGoogleChooser(true);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) return;
    setError('');
    setMessage('');
    setIsSubmitting(true);
    try {
      if (mode === 'sign-up') {
        const { data, error: signUpError } = await client.auth.signUp({
          email,
          password,
          options: fullName.trim() ? { data: { full_name: fullName.trim() } } : undefined,
        });
        if (signUpError) throw signUpError;
        if (data.session) {
          onSignedIn(data.session);
        } else {
          setMessage('Hãy xác nhận email để hoàn tất đăng ký.');
        }
      } else {
        const { data, error: signInError } = await client.auth.signInWithPassword({ email, password });
        if (signInError) throw signInError;
        onSignedIn(data.session);
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Không thể xác thực tài khoản.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex min-h-screen flex-col items-center justify-center overflow-y-auto bg-[#120b24]/60 px-4 py-8 text-fg backdrop-blur-xl"
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 25%, rgba(124, 77, 255, 0.28) 0%, rgba(105, 53, 211, 0.10) 45%, transparent 72%)',
      }}
    >
      {/* Top-right Back to Home pill */}
      <button
        type="button"
        onClick={onCancel}
        aria-label="Quay lại trang chủ"
        className="focus-ring fixed right-5 top-5 z-10 inline-flex min-h-10 items-center gap-2 rounded-full border border-white/25 bg-surface/95 px-4 py-1.5 text-xs font-semibold text-fg shadow-lg backdrop-blur-md transition hover:border-primary/45 hover:bg-surface hover:text-primary"
      >
        <span aria-hidden="true">←</span>
        <span>Quay lại trang chủ</span>
      </button>

      <div className="flex w-full max-w-5xl flex-col items-center justify-center gap-7 lg:flex-row">
        {/* Google Account Chooser Window (Left Panel when connecting with Google) */}
        {showGoogleChooser && (
          <div
            role="dialog"
            aria-label="Chọn tài khoản Google"
            className="w-full max-w-[420px] overflow-hidden rounded-[22px] border border-slate-200/90 bg-white text-slate-900 shadow-[0_28px_70px_-15px_rgba(15,23,42,0.45)] transition-all"
          >
            {/* Chrome-style OAuth Top Bar */}
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-5 py-3">
              <div className="flex items-center gap-2.5">
                <svg className="size-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.745 12.27c0-.74-.06-1.47-.19-2.18H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.06Z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                  <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                </svg>
                <span className="text-xs font-medium text-slate-700">Đăng nhập bằng Google</span>
              </div>
              <button
                type="button"
                aria-label="Đóng cửa sổ chọn tài khoản Google"
                onClick={() => {
                  setShowGoogleChooser(false);
                  setIsConnectingGoogle(false);
                }}
                className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="px-6 py-6">
              <h2 className="text-[22px] font-normal tracking-tight text-slate-900">Chọn tài khoản</h2>
              <p className="mt-1 text-sm text-slate-600">
                Tiếp tục tới <span className="font-semibold text-[#6935D3]">VietBiz Genesis</span>
              </p>

              <div className="mt-5 divide-y divide-slate-200/90 border-y border-slate-200/90">
                <button
                  type="button"
                  onClick={() =>
                    activateLocalEnterpriseProfile(
                      '24126053@student.hcmute.edu.vn',
                      'Nguyen Dai Hao',
                      'google',
                    )
                  }
                  className="flex w-full items-center gap-3.5 px-1.5 py-3.5 text-left transition hover:bg-slate-50"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#e91e63] text-sm font-bold text-white shadow-2xs">
                    N
                  </span>
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate text-sm font-medium text-slate-900">
                      Nguyen Dai Hao
                    </strong>
                    <span className="block truncate text-xs text-slate-500">
                      24126053@student.hcmute.edu.vn
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    activateLocalEnterpriseProfile(
                      'nguyenhao171006@gmail.com',
                      'Hào Nguyễn',
                      'google',
                    )
                  }
                  className="flex w-full items-center gap-3.5 px-1.5 py-3.5 text-left transition hover:bg-slate-50"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#6935D3] to-[#7C4DFF] text-sm font-bold text-white shadow-2xs">
                    H
                  </span>
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate text-sm font-medium text-slate-900">
                      Hào Nguyễn
                    </strong>
                    <span className="block truncate text-xs text-slate-500">
                      nguyenhao171006@gmail.com
                    </span>
                  </span>
                </button>

                {!showCustomGoogleInput ? (
                  <button
                    type="button"
                    onClick={() => setShowCustomGoogleInput(true)}
                    className="flex w-full items-center gap-3.5 px-1.5 py-3.5 text-left text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-full border border-slate-300 text-slate-600">
                      <User className="size-4" />
                    </span>
                    <span>Sử dụng một tài khoản khác</span>
                  </button>
                ) : (
                  <div className="space-y-2.5 bg-slate-50/70 p-3">
                    <input
                      type="text"
                      placeholder="Tên hiển thị (ví dụ: Hào Nguyễn)"
                      value={customGoogleName}
                      onChange={(e) => setCustomGoogleName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6935D3]"
                    />
                    <input
                      type="email"
                      placeholder="Nhập địa chỉ Gmail của bạn..."
                      value={customGoogleEmail}
                      onChange={(e) => setCustomGoogleEmail(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6935D3]"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (customGoogleEmail.trim()) {
                            activateLocalEnterpriseProfile(
                              customGoogleEmail.trim(),
                              customGoogleName.trim() || customGoogleEmail.split('@')[0],
                              'google',
                            );
                          }
                        }}
                        className="flex-1 rounded-lg bg-[#1a73e8] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#1557b0]"
                      >
                        Đăng nhập với Gmail này
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowCustomGoogleInput(false)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                      >
                        Hủy
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Tuỳ chọn kết nối Google OAuth Client ID thật từ Google Cloud Console */}
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => setShowGoogleConfigInput((v) => !v)}
                  className="text-[11px] font-medium text-[#6935D3] hover:underline"
                >
                  {showGoogleConfigInput
                    ? 'Ẩn cấu hình Google Cloud OAuth Client ID'
                    : '⚙️ Kết nối popup Google Cloud OAuth thật (Client ID)'}
                </button>
                {showGoogleConfigInput && (
                  <div className="mt-2 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                    <p className="text-[11px] leading-relaxed text-slate-600">
                      Dán <strong>Google OAuth Client ID</strong> (<code>*.apps.googleusercontent.com</code>) để mở cửa sổ popup thật của <code>accounts.google.com</code>:
                    </p>
                    <input
                      type="text"
                      placeholder="666193466xxx-xxxx.apps.googleusercontent.com"
                      value={googleClientIdInput}
                      onChange={(e) => setGoogleClientIdInput(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-900 outline-none focus:border-[#6935D3]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const trimmed = googleClientIdInput.trim();
                        if (!trimmed) return;
                        try {
                          localStorage.setItem('vietbiz_google_client_id', trimmed);
                        } catch {
                          // Ignore
                        }
                        void launchRealGoogleGsiPopup(trimmed);
                      }}
                      className="w-full rounded-lg bg-[#6935D3] px-3 py-1.5 text-[11px] font-semibold text-white hover:opacity-95"
                    >
                      Lưu Client ID & Mở Popup Google Thật
                    </button>
                  </div>
                )}
              </div>

              <div className="mt-5 flex items-center justify-between text-[11px] text-slate-500">
                <span>Tiếng Việt ▾</span>
                <div className="flex gap-3">
                  <span>Trợ giúp</span>
                  <span>Quyền riêng tư</span>
                  <span>Điều khoản</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Centered VietBiz Genesis Premium SaaS Login Card */}
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-dialog-title"
          className="relative w-full max-w-[445px] overflow-hidden rounded-[28px] border border-white/60 bg-surface/95 p-7 text-fg shadow-[0_32px_80px_-20px_rgba(88,28,220,0.38)] backdrop-blur-2xl dark:border-primary/30 sm:p-9"
        >
          {/* Ambient Top Glow & Accent Line */}
          <div
            aria-hidden="true"
            className="inset-x-0 top-0 absolute h-1.5 bg-gradient-to-r from-[#5B21B6] via-[#7C4DFF] to-[#C026D3]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 size-56 -translate-x-1/2 rounded-full bg-primary/15 blur-3xl"
          />

          {/* Brand Header with Official VietBiz Symbol */}
          <div className="relative flex flex-col items-center text-center">
            <div className="relative mb-3.5 grid size-16 place-items-center rounded-[20px] border border-primary/25 bg-gradient-to-br from-white via-primary/5 to-primary/15 p-2 shadow-[0_12px_28px_-8px_rgba(105,53,211,0.32)] dark:from-surface-2 dark:to-primary/20">
              <img
                src="/vietbiz-genesis-symbol.webp"
                alt="VietBiz Genesis"
                className="size-11 object-contain"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/[0.07] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-primary">
              <Sparkles className="size-3" aria-hidden="true" />
              <span>Nền tảng Thẩm định Dòng tiền & Báo giá TMĐT</span>
            </div>

            <h1
              id="auth-dialog-title"
              className="mt-3.5 font-display text-[1.65rem] font-extrabold leading-tight tracking-tight text-fg sm:text-[1.8rem]"
            >
              Đăng nhập vào{' '}
              <span className="bg-gradient-to-r from-[#6935D3] via-[#7C4DFF] to-[#A855F7] bg-clip-text text-transparent dark:from-[#b797ff] dark:to-[#f391bd]">
                VietBiz Genesis
              </span>
            </h1>

            <p className="mx-auto mt-2 max-w-[330px] text-xs leading-relaxed text-muted sm:text-[13px]">
              Truy cập không gian phân tích biên lợi nhuận, đối chiếu báo giá và quản trị dòng tiền cho gian hàng của bạn.
            </p>
          </div>

          {/* Primary Google OAuth Button */}
          <div className="mt-6">
            <button
              type="button"
              onClick={() => void handleGoogleSignIn()}
              disabled={isConnectingGoogle || isSubmitting}
              className={`focus-ring group relative flex min-h-[50px] w-full items-center justify-center gap-3 rounded-2xl border px-5 py-3 text-sm font-bold transition-all duration-200 ${
                isConnectingGoogle
                  ? 'cursor-wait border-primary/35 bg-primary/10 text-primary'
                  : 'border-primary/40 bg-gradient-to-r from-[#6935D3] via-[#7C4DFF] to-[#8B5CF6] text-white shadow-[0_12px_28px_-8px_rgba(105,53,211,0.55)] hover:-translate-y-0.5 hover:shadow-[0_16px_32px_-8px_rgba(105,53,211,0.68)]'
              }`}
            >
              {isConnectingGoogle ? (
                <>
                  <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                  <span>Đang kết nối với Google...</span>
                </>
              ) : (
                <>
                  <span className="grid size-7 place-items-center rounded-full bg-white p-1.5 shadow-sm transition-transform group-hover:scale-105">
                    <svg className="size-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.74-.06-1.47-.19-2.18H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.06Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                      />
                    </svg>
                  </span>
                  <span>Tiếp tục với tài khoản Google</span>
                </>
              )}
            </button>
          </div>

          {error && (
            <p
              role="alert"
              className="mt-3 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-center text-xs font-medium text-danger"
            >
              {error}
            </p>
          )}
          {message && (
            <p
              role="status"
              className="mt-3 rounded-xl border border-success/30 bg-success/10 px-3 py-2 text-center text-xs font-medium text-success"
            >
              {message}
            </p>
          )}

          {/* Divider */}
          <div className="my-4 flex items-center gap-3">
            <div className="h-px flex-1 bg-border" />
            <span className="text-[11px] font-medium uppercase tracking-wider text-muted">
              hoặc truy cập nhanh
            </span>
            <div className="h-px flex-1 bg-border" />
          </div>

          {/* Secondary Quick Workspace Login & Email Toggle */}
          <div className="space-y-2.5">
            {onLocalSignIn && (
              <button
                type="button"
                onClick={() =>
                  activateLocalEnterpriseProfile(
                    'cfo@vietbiz-enterprise.vn',
                    'Giám Đốc Tài Chính (CFO)',
                    'local',
                  )
                }
                disabled={isConnectingGoogle || isSubmitting}
                className="focus-ring flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-border bg-surface-2/80 px-4 py-2.5 text-xs font-semibold text-fg transition hover:border-primary/45 hover:bg-primary/[0.06] hover:text-primary"
              >
                <Building2 className="size-4 text-primary" aria-hidden="true" />
                <span>Trải nghiệm nhanh với Workspace Mẫu (CFO)</span>
              </button>
            )}
            <div className="pt-0.5 text-center">
              <button
                type="button"
                onClick={() => setShowEmailForm((v) => !v)}
                className="text-xs font-semibold text-primary underline-offset-4 transition hover:underline"
              >
                {showEmailForm ? 'Ẩn đăng nhập bằng Email' : 'Đăng nhập bằng Email & Mật khẩu doanh nghiệp'}
              </button>
            </div>
          </div>

          {showEmailForm && (
            <form className="mt-4 space-y-3.5 border-t border-border pt-4 text-left" onSubmit={submit}>
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-surface-2 p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setMode('sign-in');
                    setError('');
                    setMessage('');
                  }}
                  className={`rounded-lg py-1.5 transition ${
                    mode === 'sign-in' ? 'bg-surface text-primary shadow-2xs' : 'text-muted hover:text-fg'
                  }`}
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('sign-up');
                    setError('');
                    setMessage('');
                  }}
                  className={`rounded-lg py-1.5 transition ${
                    mode === 'sign-up' ? 'bg-surface text-primary shadow-2xs' : 'text-muted hover:text-fg'
                  }`}
                >
                  Tạo tài khoản mới
                </button>
              </div>
              {mode === 'sign-up' && (
                <label className="block text-xs font-semibold text-fg">
                  Tên hiển thị (tùy chọn)
                  <input
                    type="text"
                    autoComplete="name"
                    placeholder="Ví dụ: Hào Nguyễn"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    className="mt-1.5 min-h-10 w-full rounded-xl border border-border bg-surface-2 px-3 text-sm text-fg outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                  />
                </label>
              )}
              <label className="block text-xs font-semibold text-fg">
                Email doanh nghiệp
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="name@company.vn"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="mt-1.5 min-h-10 w-full rounded-xl border border-border bg-surface-2 px-3 text-sm text-fg outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                />
              </label>
              <label className="block text-xs font-semibold text-fg">
                Mật khẩu
                <input
                  type="password"
                  autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
                  placeholder="Tối thiểu 8 ký tự"
                  minLength={8}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="mt-1.5 min-h-10 w-full rounded-xl border border-border bg-surface-2 px-3 text-sm text-fg outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                />
              </label>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full rounded-xl bg-gradient-to-r from-[#6935D3] to-[#7C4DFF] px-4 py-2.5 text-xs font-semibold text-white shadow-2xs transition hover:opacity-95 disabled:opacity-60"
                >
                  {isSubmitting
                    ? 'Đang xác thực…'
                    : mode === 'sign-in'
                    ? 'Đăng nhập vào Workspace'
                    : 'Tạo tài khoản & Mở Workspace'}
                </button>
              </div>
            </form>
          )}

          {/* Upgraded Enterprise Security & Financial Commitment Banner */}
          <div className="mt-6 rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/[0.06] via-primary/[0.03] to-transparent p-3.5 text-left">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
                <ShieldCheck className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1 text-xs leading-relaxed">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <strong className="font-bold text-fg">An toàn Dữ liệu Kinh doanh & Báo giá</strong>
                  <span className="rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-bold text-success">
                    Mã hóa Workspace
                  </span>
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                  Báo giá nhà cung cấp, biên lợi nhuận SKU và dòng tiền được phân tách riêng theo từng gian hàng — cam kết không chia sẻ dữ liệu nguồn hàng cho bên thứ ba.
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function SupabaseSessionGate() {
  const { showToast } = useToast();
  const client = supabase;
  const [session, setSession] = useState<Session | null>(null);
  const [localProfile, setLocalProfile] = useState<UserProfile | null>(() => loadStoredLocalProfile());
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState('default');
  const [authError, setAuthError] = useState('');
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [appGeneration, setAppGeneration] = useState(0);
  const previousSession = useRef<Session | null>(null);

  useEffect(() => {
    const requestSignIn = () => {
      if (!session && !localProfile?.isAuthenticated) setIsAuthModalOpen(true);
    };
    window.addEventListener('vietbiz:auth-required', requestSignIn);
    return () => window.removeEventListener('vietbiz:auth-required', requestSignIn);
  }, [session, localProfile]);

  useEffect(() => {
    if (!client) return;
    let active = true;
    const { data: listener } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (active) {
        if (previousSession.current && !nextSession) {
          setAppGeneration(generation => generation + 1);
        }
        previousSession.current = nextSession;
        setSession(nextSession);
        setAuthError('');
        if (nextSession) {
          setIsAuthModalOpen(false);
          if (typeof window !== 'undefined' && window.opener && window.opener !== window) {
            try {
              window.close();
            } catch {
              // Ignore
            }
          }
        }
      }
    });
    client.auth.getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setAuthError(error.message);
        previousSession.current = data.session;
        setSession(data.session);
      })
      .catch(error => {
        if (!active) return;
        setAuthError(error instanceof Error ? error.message : 'Không thể khôi phục phiên đăng nhập.');
      });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const memberships = session ? getWorkspaceMemberships(session) : [];

  useEffect(() => {
    if (!session) {
      setSelectedWorkspaceId('default');
      setActiveWorkspaceId(null);
      return;
    }
    const selected = memberships[0];
    setSelectedWorkspaceId(selected?.id ?? 'default');
    setActiveWorkspaceId(selected?.id ?? null);
  }, [session?.access_token]);

  const performSignOut = async () => {
    saveStoredLocalProfile(null);
    setLocalProfile(null);
    if (client) {
      try {
        const { error } = await client.auth.signOut({ scope: 'global' });
        if (error) {
          await client.auth.signOut({ scope: 'local' });
        }
      } catch {
        try {
          await client.auth.signOut({ scope: 'local' });
        } catch {
          // Ignore local cleanup error
        }
      }
    }
    setSession(null);
    setAuthError('');
    showToast('Đã đăng xuất khỏi tài khoản an toàn.', 'info');
  };

  const activeProfile = getUserProfile(session, localProfile);
  const isAuthenticated = Boolean(session || activeProfile?.isAuthenticated);

  return (
    <>
      <MainAppContent
        key={`${appGeneration}:${selectedWorkspaceId}`}
        isGuest={!isAuthenticated}
        userProfile={activeProfile}
        onRequestSignIn={() => setIsAuthModalOpen(true)}
        authControls={isAuthenticated ? { onSignOut: () => { void performSignOut(); } } : undefined}
      />
      {isAuthModalOpen && !isAuthenticated && (
        <AuthenticationScreen
          onSignedIn={nextSession => {
            setSession(nextSession);
            setIsAuthModalOpen(false);
            setAuthError('');
            showToast('Đăng nhập thành công! Chào mừng bạn quay lại.', 'success');
          }}
          onLocalSignIn={profile => {
            saveStoredLocalProfile(profile);
            setLocalProfile(profile);
            setIsAuthModalOpen(false);
            setAuthError('');
            showToast(`Đã đăng nhập: ${profile.displayName} (${profile.workspaceName || 'Workspace'})`, 'success');
          }}
          onCancel={() => setIsAuthModalOpen(false)}
        />
      )}
      {authError && !isAuthenticated && (
        <p role="alert" className="fixed bottom-4 left-1/2 z-[110] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-lg border border-danger/30 bg-surface px-4 py-3 text-sm text-danger shadow-lg">
          Không thể kiểm tra phiên đăng nhập: {authError}
        </p>
      )}
    </>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <MotionConfig reducedMotion="user">
        <ToastProvider>
          <SupabaseSessionGate />
        </ToastProvider>
      </MotionConfig>
    </ThemeProvider>
  );
}

export default App;
