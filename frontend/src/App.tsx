import { useEffect, useRef, useState, lazy, Suspense, type FormEvent } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { ArrowDown, CreditCard, Layers, ShieldCheck, Sparkles, TrendingDown, Wallet } from 'lucide-react';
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
import type { ConfirmedQuote, MorphosPlan, MorphosEvaluationResponse, MorphosSessionRun, SystemHealth, BusinessContextResponse } from './types';
import type { StepId } from './components/common/Stepper';
import { formatVnd } from './utils/formatters';
import { BusinessContextDrawer } from './components/common/BusinessContextDrawer';
import { VietBizOverview } from './components/overview/VietBizOverview';
import { PricingPage } from './components/pricing/PricingPage';
import { setActiveWorkspaceId, supabase } from './services/supabase';

const MarketHubView = lazy(() => import('./components/step1_market/MarketHubView').then(m => ({ default: m.MarketHubView })));
const NicheSensitivityChart = lazy(() => import('./components/step1_market/NicheSensitivityChart').then(m => ({ default: m.NicheSensitivityChart })));
const SplitQuoteExtractor = lazy(() => import('./components/step2_quote/SplitQuoteExtractor').then(m => ({ default: m.SplitQuoteExtractor })));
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
  benchmark: ['Bộ kiểm chứng 20 tình huống', 'Xem hệ thống xử lý từng ca dòng tiền và đối chiếu kết quả với đáp án.'],
  pricing: ['Gói dịch vụ & bảng giá', 'Xem gói trải nghiệm và lộ trình thuê bao của VietBiz Genesis.'],
};

const workspaceRouteOrder: StepId[] = ['overview', 'step1', 'step2', 'step3', 'step4', 'ai', 'survival', 'benchmark', 'pricing'];

function MainAppContent({
  authControls,
  isGuest = false,
  onRequestSignIn,
}: {
  authControls?: WorkspaceAuthControls;
  isGuest?: boolean;
  onRequestSignIn?: () => void;
} = {}) {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<StepId>('overview');
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [isVerifying, setIsVerifying] = useState(!isGuest);
  const [opportunity, setOpportunity] = useState<{ sku: string; name: string }>();
  const [quote, setQuote] = useState<ConfirmedQuote>();
  const [businessContext, setBusinessContext] = useState<BusinessContextResponse | null>(null);
  const [isContextDrawerOpen, setIsContextDrawerOpen] = useState(false);
  const [simulation, setSimulation] = useState<{ plan: MorphosPlan; result: MorphosEvaluationResponse }>();
  const [simulationHistory, setSimulationHistory] = useState<MorphosSessionRun[]>([]);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [simulationError, setSimulationError] = useState('');
  const [selectedDecisionId, setSelectedDecisionId] = useState<string | null>(null);
  const [trackingRefreshKey, setTrackingRefreshKey] = useState(0);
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
    try {
      const ctx = await api.getBusinessContext();
      if (ctx) {
        setBusinessContext(ctx);
      }
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    if (isGuest) {
      setIsVerifying(false);
      return;
    }
    void refreshHealth(true);
    void loadBusinessContext();
  }, [isGuest]);
  useEffect(() => {
    if (!shouldFocus.current) return;
    shouldFocus.current = false;
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    pageHeading.current?.focus({ preventScroll: true });
  }, [activeTab]);

  const selectStep = (step: StepId) => {
    if (step !== activeTab) {
      pageDirection.current = workspaceRouteOrder.indexOf(step) > workspaceRouteOrder.indexOf(activeTab) ? 1 : -1;
      shouldFocus.current = true;
      setActiveTab(step);
    }
  };

  const handleVerify = async () => {
    setIsVerifying(true);
    try {
      const status = await api.getAiHealth(true);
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
    const id = ++requestId.current;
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
      if (requestId.current === id) setIsEvaluating(false);
    }
  };

  const applyNextStepScenario = (plan: MorphosPlan, result: MorphosEvaluationResponse) => {
    requestId.current++;
    setIsEvaluating(false);
    setSimulationError('');
    setSimulation({ plan, result });
    setSimulationHistory(history => [{ plan, result, completed_at: Date.now() }, ...history].slice(0, 5));
  };

  const confirmQuote = (confirmed: ConfirmedQuote) => {
    requestId.current++;
    setIsEvaluating(false);
    setSimulation(undefined);
    setSimulationError('');
    setQuote(confirmed);
    selectStep('step3');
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
          onOpenFinance={() => setIsContextDrawerOpen(true)}
          isGuest={isGuest}
          onRequestSignIn={onRequestSignIn}
          onSignOut={authControls?.onSignOut}
          pageHeadingRef={pageHeading}
        />
        <AiAdvisorChatbox
          health={health}
          stepLabel={stepCopy.overview[0]}
          isGuest={isGuest}
          currentContext={advisorContext}
        />
        <BusinessContextDrawer
          isOpen={isContextDrawerOpen}
          onClose={() => setIsContextDrawerOpen(false)}
          onContextUpdated={ctx => { setBusinessContext(ctx); showToast('Đã lưu bối cảnh tài chính doanh nghiệp!', 'success'); }}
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
    <div data-step={activeTab} className={`workspace min-h-screen text-fg ${isAiPage ? 'lg:h-dvh lg:overflow-hidden' : ''} ${showAdvisorDock ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_380px]' : ''}`}>
      <a href="#workspace-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-control focus:bg-surface focus:px-3 focus:py-2">Đến nội dung chính</a>
      <div className={`flex min-w-0 flex-col ${isAiPage ? 'lg:h-full lg:min-h-0' : ''}`}>
        <Header
          activeStep={activeTab}
          onSelectStep={selectStep}
          health={health}
          onVerify={handleVerify}
          isVerifying={isVerifying}
          isGuest={isGuest}
          onSignIn={onRequestSignIn}
          isAdvisorDocked={isAdvisorDocked}
          onToggleAdvisorDock={isAiPage || !isWideViewport ? undefined : toggleAdvisorDock}
          onSignOut={authControls?.onSignOut}
        />
        <main
          id="workspace-main"
          className={isAiPage
            ? 'workspace-width flex min-h-0 flex-1 flex-col py-3 sm:py-4 lg:overflow-hidden'
            : 'workspace-width flex-1 pb-12 pt-4 sm:pt-6'}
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
                {activeTab === 'step2' && <AstryxButton href="#supplier-comparison" label="So sánh nhà cung cấp" variant="secondary" icon={<Layers className="size-4" />} className="workspace-hero-secondary" />}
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
                      currentContext={advisorContext}
                      pageHeadingRef={pageHeading}
                    />
                  </div>
                )}
                {activeTab === 'step1' && (
                  <>
                    <MarketHubView initialCashVnd={businessContext?.initial_cash_vnd} onOpenFinance={() => setIsContextDrawerOpen(true)} />
                    <NicheSensitivityChart
                      onSelectOpportunity={(sku, name) => { setOpportunity({ sku, name }); selectStep('step2'); }}
                      initialCashVnd={businessContext?.initial_cash_vnd}
                    />
                  </>
                )}
                {activeTab === 'step2' && (
                  <div className="space-y-8">
                    <SplitQuoteExtractor initialSku={opportunity?.sku} initialProductName={opportunity?.name} onQuoteConfirmed={confirmQuote} />
                    <SupplierComparisonView currentQuoteId={quote?.quote_id} />
                  </div>
                )}
                {activeTab === 'step3' && (
                  <>
                    {result && result.status !== 'DATA_INCOMPLETE' && <ProactiveCfoBanner
                      quoteId={quote?.quote_id}
                      sku={quote?.sku}
                      initialCashVnd={simulation?.plan.initial_cash_vnd ?? businessContext?.initial_cash_vnd}
                      minReserveVnd={simulation?.plan.min_reserve_vnd ?? businessContext?.min_reserve_vnd}
                      morphosStatus={result?.status}
                      negativeMilestones={result?.negative_milestones}
                      endingCashBalanceVnd={result?.ending_cash_balance_vnd ?? undefined}
                      tradeCreditImpliedAnnualRatePct={result?.implicit_capital_analysis?.trade_credit_implied_annual_rate_pct ?? undefined}
                      onAskAdvisor={() => {
                        setIsAdvisorDocked(true);
                      }}
                    />}
                    {!quote && <Card className="border-warning/40 bg-warning-tint/40">
                      <p className="text-sm font-semibold text-fg">Đang chạy kịch bản tự nhập</p>
                      <p className="mt-1 text-sm text-muted">Bạn có thể thẩm định ngay bằng dữ liệu giả định do mình nhập. Kết quả chưa được đối chiếu với chứng từ nhà cung cấp; hãy xác nhận báo giá ở bước 2 khi cần gắn kết quả với báo giá thật.</p>
                    </Card>}
                    <MorphosInputs
                      key={quote?.quote_id ?? 'manual-morphos'}
                      quote={quote}
                      plan={simulation?.plan}
                      defaultContext={businessContext}
                      onEvaluate={runSimulation}
                      evaluating={isEvaluating}
                    />
                    {simulationError && <p role="alert" className="rounded-control border border-danger/30 bg-danger/10 p-4 text-sm text-danger">{simulationError}</p>}
                    {isEvaluating && <div role="status" className="text-sm text-muted"><Skeleton className="mb-3 h-28 w-full" /> Đang tính toán dòng tiền…</div>}
                      {!result && !isEvaluating && (
                      <EmptyState icon={<Wallet className="size-5" />} title="Chưa có kết quả dòng tiền" description="Nhập dữ liệu báo giá đã xác nhận hoặc tự tạo một kịch bản, cùng số dư đầu kỳ và các khoản thu dự kiến để chạy mô phỏng." />
                    )}
                    {result?.status === 'DATA_INCOMPLETE' && (
                      <Card role="status"><StatusBadge status={result.status} /><ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted">{result.missing_fields.map(field => <li key={field}>{field}</li>)}</ul></Card>
                    )}
                    {simulation && result && result.status !== 'DATA_INCOMPLETE' && (
                      <>
                        <section aria-labelledby="simulation-heading" className="space-y-4">
                          <div className="workspace-result-heading flex flex-wrap items-center justify-between gap-2">
                            <h2 id="simulation-heading">Kết quả mô phỏng</h2><StatusBadge status={result.status} />
                          </div>
                          <div className="grid gap-3 md:grid-cols-[1.2fr_1fr_1fr]">
                            <KpiCard className="hero-metric" label="Số dư tiền mặt thấp nhất" value={balance} unit="VND" isNegative={balance != null && balance < simulation.plan.min_reserve_vnd} icon={<TrendingDown className="size-4" />} caption={<>Mức dự phòng <span className="tabular-nums">{formatVnd(simulation.plan.min_reserve_vnd)}</span></>} />
                            <KpiCard label="Số dư cuối kỳ" value={result.ending_cash_balance_vnd ?? null} unit="VND" isNegative={(result.ending_cash_balance_vnd ?? 0) < 0} icon={<Wallet className="size-4" />} />
                            <KpiCard label="Tổng giá trị nhập hàng" value={result.merchandise_subtotal_vnd ?? null} unit="VND" icon={<Layers className="size-4" />} caption={<span className="tabular-nums">MOQ {simulation.plan.moq.toLocaleString('vi-VN')}</span>} />
                          </div>
                          <CashflowStepChart timeline={result.cashflow_timeline} minReserveVnd={simulation.plan.min_reserve_vnd} initialCashVnd={simulation.plan.initial_cash_vnd} />
                        </section>
                        <OrderOptionsComparison baseTotalVnd={result.merchandise_subtotal_vnd} baseQuantity={simulation.plan.quantity} moq={simulation.plan.moq} rawPlanRequest={simulation.plan} />
                        <div className="grid gap-4 xl:grid-cols-[5fr_6fr]">
                          <ImplicitCapitalChart analysis={result.implicit_capital_analysis} />
                          <BarrierDiagnosisPanel morphosResponse={result} rawPlanRequest={simulation.plan} />
                        </div>
                        <NextStepAdvisorPanel rawPlanRequest={simulation.plan} onApplyScenario={applyNextStepScenario} />
                        <InflowSensitivityPanel rawPlanRequest={simulation.plan} />
                        <InflowFeasibilityChart rawPlanRequest={simulation.plan} />
                        {quote
                          ? <SourcingOptimizationPanel quoteId={quote.quote_id} />
                          : <Card><p className="text-sm font-semibold text-fg">Tối ưu hiệu quả kinh doanh</p><p className="mt-1 text-sm text-muted">Phân tích lượng nhập theo báo giá đã lưu sẽ khả dụng sau khi xác nhận báo giá ở bước 2. Kịch bản MORPHOS hiện tại vẫn chạy đầy đủ.</p></Card>}
                        <NegotiationAdvisorPanel quoteId={quote?.quote_id} rawPlanRequest={simulation.plan} />
                      </>
                    )}
                  </>
                )}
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
                              icon={<Wallet className="size-6 text-muted" />}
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
                  />
                )}
                {activeTab === 'benchmark' && <BenchmarkLab />}
              </Suspense>
            </motion.div>
          </AnimatePresence>
        </main>
        <BusinessContextDrawer isOpen={isContextDrawerOpen} onClose={() => setIsContextDrawerOpen(false)} onContextUpdated={ctx => { setBusinessContext(ctx); showToast('Đã lưu bối cảnh tài chính doanh nghiệp!', 'success'); }} />
      </div>
      {showAdvisorDock && (
        <aside className="hidden lg:flex flex-col border-l border-border bg-surface-2 overflow-hidden">
          <AiAdvisorChatbox
            health={health}
            stepLabel={title}
            isDocked={true}
            isGuest={isGuest}
            onToggleDock={isWideViewport ? toggleAdvisorDock : undefined}
            currentContext={advisorContext}
          />
        </aside>
      )}
      {!isAiPage && !showAdvisorDock && (
        <AiAdvisorChatbox
          health={health}
          stepLabel={title}
          isGuest={isGuest}
          onToggleDock={toggleAdvisorDock}
          currentContext={advisorContext}
        />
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

function AuthenticationScreen({
  onSignedIn,
  onCancel,
}: {
  onSignedIn: (session: Session | null) => void;
  onCancel: () => void;
}) {
  const { theme } = useTheme();
  const client = supabase;
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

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
    <main className="fixed inset-0 z-[100] flex min-h-screen items-center justify-center overflow-y-auto bg-fg/40 px-4 py-10 text-fg backdrop-blur-sm sm:px-6">
      <div className="relative w-full max-w-5xl">
        <button
          type="button"
          onClick={onCancel}
          className="absolute -top-9 right-0 min-h-8 rounded-lg px-2 text-sm font-medium text-white hover:bg-white/10"
        >
          Đóng
        </button>
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-dialog-title"
          className="grid overflow-hidden rounded-[28px] border border-border/70 bg-surface shadow-sm md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]"
        >
          <div className="flex flex-col p-7 sm:p-10 md:p-12">
            <div className="flex items-center gap-3">
              <img src={theme === 'dark' ? '/vietbiz-genesis-logo-dark.webp' : '/vietbiz-genesis-logo.webp'} alt="VietBiz Genesis" width={184} height={72} className="auth-brand-logo" />
            </div>
            <div className="mt-10 sm:mt-14">
              <h1 id="auth-dialog-title" className="text-3xl font-semibold tracking-tight sm:text-[2rem]">
                {mode === 'sign-in' ? 'Đăng nhập' : 'Tạo tài khoản'}
              </h1>
              <p className="mt-3 max-w-sm text-sm leading-6 text-muted">
                {mode === 'sign-in'
                  ? 'Tiếp tục đến không gian làm việc để xem dữ liệu và phân tích kinh doanh của bạn.'
                  : 'Tạo tài khoản để bắt đầu. Không gian làm việc cá nhân sẽ được thiết lập tự động.'}
              </p>
            </div>
            <p className="mt-auto hidden pt-12 text-xs leading-5 text-muted md:block">
              Mỗi tài khoản có không gian làm việc riêng; bạn không cần chọn hoặc chuyển workspace.
            </p>
          </div>

          <div className="border-t border-border/70 p-7 sm:p-10 md:border-l md:border-t-0 md:p-12">
            <form className="space-y-5" onSubmit={submit}>
              <label className="block text-sm font-medium">
                Email
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={event => setEmail(event.target.value)}
                  className="mt-2 min-h-12 w-full rounded-lg border border-border bg-surface px-3.5 text-fg outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                />
              </label>
              <label className="block text-sm font-medium">
                Mật khẩu
                <input
                  type="password"
                  autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
                  minLength={8}
                  required
                  value={password}
                  onChange={event => setPassword(event.target.value)}
                  className="mt-2 min-h-12 w-full rounded-lg border border-border bg-surface px-3.5 text-fg outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                />
              </label>
              {error && <p role="alert" className="text-sm text-danger">{error}</p>}
              {message && <p role="status" className="text-sm text-success">{message}</p>}
              <div className="flex flex-col-reverse items-start justify-between gap-3 pt-2 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={() => { setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in'); setError(''); setMessage(''); }}
                  className="min-h-10 text-sm font-semibold text-primary hover:underline"
                >
                  {mode === 'sign-in' ? 'Tạo tài khoản mới' : 'Đã có tài khoản? Đăng nhập'}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="min-h-11 min-w-28 rounded-lg bg-primary px-6 font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
                >
                  {isSubmitting ? (mode === 'sign-in' ? 'Đang đăng nhập…' : 'Đang tạo tài khoản…') : mode === 'sign-in' ? 'Đăng nhập' : 'Tạo tài khoản'}
                </button>
              </div>
            </form>
          </div>
        </section>
        <p className="mt-5 px-2 text-center text-xs text-muted md:text-right">
          Đăng nhập bảo mật cho không gian làm việc VietBiz Genesis
        </p>
      </div>
    </main>
  );
}

function SupabaseSessionGate() {
  const client = supabase;
  const [session, setSession] = useState<Session | null>(null);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState('');
  const [authError, setAuthError] = useState('');
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [appGeneration, setAppGeneration] = useState(0);
  const previousSession = useRef<Session | null>(null);

  useEffect(() => {
    const requestSignIn = () => {
      if (!session) setIsAuthModalOpen(true);
    };
    window.addEventListener('vietbiz:auth-required', requestSignIn);
    return () => window.removeEventListener('vietbiz:auth-required', requestSignIn);
  }, [session]);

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
        if (nextSession) setIsAuthModalOpen(false);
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
      setSelectedWorkspaceId('');
      setActiveWorkspaceId(null);
      return;
    }
    const selected = memberships[0];
    setSelectedWorkspaceId(selected?.id ?? '');
    setActiveWorkspaceId(selected?.id ?? null);
  }, [session?.access_token]);

  if (!client) return <MainAppContent />;
  if (session && !memberships.length) {
    return (
      <main className="grid min-h-screen place-items-center bg-surface px-5 text-fg">
        <section className="max-w-md rounded-2xl border border-border bg-surface p-7">
          <h1 className="text-lg font-bold">Chưa thể mở không gian làm việc cá nhân</h1>
          <p className="mt-2 text-sm leading-6 text-muted">
            Phiên đăng nhập chưa có workspace. Hãy đảm bảo migration workspace và Custom Access Token hook đã được bật trong Supabase, sau đó đăng xuất rồi đăng nhập lại. Migration có thể chạy lại để tạo workspace cho tài khoản cũ.
          </p>
          <button type="button" onClick={() => void client.auth.signOut()} className="mt-4 rounded-lg border border-border px-4 py-2 text-sm font-semibold">
            Đăng xuất
          </button>
        </section>
      </main>
    );
  }
  if (session && !selectedWorkspaceId) {
    return <div className="grid min-h-screen place-items-center bg-surface text-sm text-muted">Đang mở workspace…</div>;
  }

  const onSignOut = async () => {
    const { error } = await client.auth.signOut();
    if (error) setAuthError(error.message);
  };

  return (
    <>
      <MainAppContent
        key={`${appGeneration}:${selectedWorkspaceId}`}
        isGuest={!session}
        onRequestSignIn={() => setIsAuthModalOpen(true)}
        authControls={session ? { onSignOut: () => { void onSignOut(); } } : undefined}
      />
      {isAuthModalOpen && !session && (
        <AuthenticationScreen
          onSignedIn={nextSession => {
            setSession(nextSession);
            setIsAuthModalOpen(false);
            setAuthError('');
          }}
          onCancel={() => setIsAuthModalOpen(false)}
        />
      )}
      {authError && !session && (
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
