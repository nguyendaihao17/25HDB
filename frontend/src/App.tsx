import { useEffect, useRef, useState, lazy, Suspense } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { ArrowDown, Layers, ShieldCheck, TrendingDown, Wallet } from 'lucide-react';
import { Button as AstryxButton } from '@astryxdesign/core/Button';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { Sidebar, workspaceSteps } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { BottomActionBar } from './components/layout/BottomActionBar';
import { AiAdvisorChatbox } from './components/chat/AiAdvisorChatbox';
import { Button, Card, EmptyState, KpiCard, Skeleton, StatusBadge } from './components/common';
import { MorphosInputs } from './components/step3_morphos/MorphosInputs';
import { api } from './services/api';
import type { ConfirmedQuote, MorphosPlan, MorphosEvaluationResponse, SystemHealth, BusinessContextResponse } from './types';
import type { StepId } from './components/common/Stepper';
import { formatVnd } from './utils/formatters';
import { BusinessContextDrawer } from './components/common/BusinessContextDrawer';

const MarketHubView = lazy(() => import('./components/step1_market/MarketHubView').then(m => ({ default: m.MarketHubView })));
const NicheSensitivityChart = lazy(() => import('./components/step1_market/NicheSensitivityChart').then(m => ({ default: m.NicheSensitivityChart })));
const SplitQuoteExtractor = lazy(() => import('./components/step2_quote/SplitQuoteExtractor').then(m => ({ default: m.SplitQuoteExtractor })));
const SupplierComparisonView = lazy(() => import('./components/step2_quote/SupplierComparisonView').then(m => ({ default: m.SupplierComparisonView })));
const CashflowStepChart = lazy(() => import('./components/step3_morphos/CashflowStepChart').then(m => ({ default: m.CashflowStepChart })));
const ImplicitCapitalChart = lazy(() => import('./components/step3_morphos/ImplicitCapitalChart').then(m => ({ default: m.ImplicitCapitalChart })));
const InflowFeasibilityChart = lazy(() => import('./components/step3_morphos/InflowFeasibilityChart').then(m => ({ default: m.InflowFeasibilityChart })));
const BarrierDiagnosisPanel = lazy(() => import('./components/step3_morphos/BarrierDiagnosisPanel').then(m => ({ default: m.BarrierDiagnosisPanel })));
const OrderOptionsComparison = lazy(() => import('./components/step3_morphos/OrderOptionsComparison').then(m => ({ default: m.OrderOptionsComparison })));
const SourcingOptimizationPanel = lazy(() => import('./components/step3_morphos/SourcingOptimizationPanel').then(m => ({ default: m.SourcingOptimizationPanel })));
const BenchmarkLab = lazy(() => import('./components/validation_lab/BenchmarkLab').then(m => ({ default: m.BenchmarkLab })));

const stepCopy = {
  step1: ['Thị trường & ngách', 'Khảo sát nhu cầu, kiểm tra nguồn và chọn ngách trước khi lấy báo giá.'],
  step2: ['Đối chiếu báo giá', 'Đọc báo giá gốc, xác nhận các điều khoản rồi so sánh chi phí và dòng tiền giữa các nhà cung cấp.'],
  step3: ['Thẩm định dòng tiền (MORPHOS)', 'Kiểm tra số dư sau từng lần thu, chi và thử các phương án nhập hàng.'],
  benchmark: ['Bộ kiểm chứng 20 tình huống', 'Xem hệ thống xử lý từng ca dòng tiền và đối chiếu kết quả với đáp án.'],
};

function MainAppContent() {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<StepId>('step1');
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [isVerifying, setIsVerifying] = useState(true);
  const [opportunity, setOpportunity] = useState<{ sku: string; name: string }>();
  const [quote, setQuote] = useState<ConfirmedQuote>();
  const [businessContext, setBusinessContext] = useState<BusinessContextResponse | null>(null);
  const [isContextDrawerOpen, setIsContextDrawerOpen] = useState(false);
  const [simulation, setSimulation] = useState<{ plan: MorphosPlan; result: MorphosEvaluationResponse }>();
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [simulationError, setSimulationError] = useState('');
  const requestId = useRef(0);
  const pageHeading = useRef<HTMLHeadingElement>(null);
  const shouldFocus = useRef(false);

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
    void refreshHealth(true);
    void loadBusinessContext();
  }, []);
  useEffect(() => {
    if (shouldFocus.current) {
      window.scrollTo(0, 0);
      pageHeading.current?.focus({ preventScroll: true });
    }
  }, [activeTab]);

  const selectStep = (step: StepId) => {
    if (step === 'step3' && !quote) {
      showToast('Xác nhận báo giá ở bước 2 để mở MORPHOS.', 'warning');
      if (activeTab === 'step2') return;
      step = 'step2';
    }
    if (step !== activeTab) {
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
      if (requestId.current === id) setSimulation({ plan, result });
    } catch (error) {
      if (requestId.current === id) setSimulationError(error instanceof Error ? error.message : 'Không thể chạy MORPHOS.');
    } finally {
      if (requestId.current === id) setIsEvaluating(false);
    }
  };

  const confirmQuote = (confirmed: ConfirmedQuote) => {
    requestId.current++;
    setIsEvaluating(false);
    setSimulation(undefined);
    setSimulationError('');
    setQuote(confirmed);
    shouldFocus.current = true;
    setActiveTab('step3');
  };

  const [title, description] = stepCopy[activeTab];
  const isMarket = activeTab === 'step1';
  const currentStep = workspaceSteps.findIndex(step => step.id === activeTab);
  const PageIcon = workspaceSteps[currentStep].icon;
  const nextStep = workspaceSteps[(currentStep + 1) % workspaceSteps.length].id;
  const result = simulation?.result;
  const balance = result?.cashflow_timeline.length && simulation
    ? Math.min(simulation.plan.initial_cash_vnd, ...result.cashflow_timeline.map(point => point.closing_balance_vnd))
    : null;

  return (
    <div data-step={activeTab} className="workspace min-h-screen text-fg lg:grid lg:grid-cols-[224px_minmax(0,1fr)]">
      <a href="#workspace-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-control focus:bg-surface focus:px-3 focus:py-2">Đến nội dung chính</a>
      <Sidebar activeStep={activeTab} onSelectStep={selectStep} morphosLocked={!quote} />
      <div className="flex min-w-0 flex-col">
        <Header health={health} onVerify={handleVerify} isVerifying={isVerifying} step={title} />
        <main id="workspace-main" className="workspace-width flex-1 pb-12 pt-4 sm:pt-6" tabIndex={-1}>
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
              {!isMarket && <Button variant="secondary" className="workspace-hero-finance" onClick={() => setIsContextDrawerOpen(true)} leftIcon={<Wallet className="size-4" />}>
                Bối cảnh tài chính{businessContext && <span className="hidden tabular-nums sm:inline"> · {formatVnd(businessContext.initial_cash_vnd)}</span>}
              </Button>}
            </div>
          </section>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={activeTab} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18, ease: 'easeOut' }} className="space-y-6">
              <Suspense fallback={<div role="status" aria-label="Đang tải nội dung" className="space-y-4"><Skeleton className="h-24 w-full" /><Skeleton className="h-64 w-full" /></div>}>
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
                {activeTab === 'step3' && quote && (
                  <>
                    <MorphosInputs
                      key={quote.quote_id}
                      quote={quote}
                      plan={simulation?.plan}
                      defaultContext={businessContext}
                      onEvaluate={runSimulation}
                      evaluating={isEvaluating}
                    />
                    {simulationError && <p role="alert" className="rounded-control border border-danger/30 bg-danger/10 p-4 text-sm text-danger">{simulationError}</p>}
                    {isEvaluating && <div role="status" className="text-sm text-muted"><Skeleton className="mb-3 h-28 w-full" /> Đang tính toán dòng tiền…</div>}
                    {!result && !isEvaluating && (
                      <EmptyState icon={<Wallet className="size-5" />} title="Chưa có kết quả dòng tiền" description="Nhập số dư đầu kỳ và các khoản thu dự kiến để chạy mô phỏng trên báo giá đã xác nhận." />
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
                        <InflowFeasibilityChart rawPlanRequest={simulation.plan} />
                        <SourcingOptimizationPanel quoteId={quote.quote_id} />
                      </>
                    )}
                  </>
                )}
                {activeTab === 'benchmark' && <BenchmarkLab />}
              </Suspense>
            </motion.div>
          </AnimatePresence>
        </main>
        <BottomActionBar currentStep={activeTab} onBack={currentStep > 0 ? () => selectStep(workspaceSteps[currentStep - 1].id) : undefined} onNext={() => selectStep(nextStep)} isNextDisabled={activeTab === 'step2' && !quote}>
          <AiAdvisorChatbox
            health={health}
            stepLabel={title}
            currentContext={{
              sku: quote?.sku ?? opportunity?.sku,
              product_name: quote?.product_name ?? opportunity?.name,
              status: result?.status,
              quote_id: quote?.quote_id,
              current_step: activeTab,
              initial_cash_vnd: businessContext?.initial_cash_vnd,
              min_reserve_vnd: businessContext?.min_reserve_vnd,
              cashflow_timeline: result?.cashflow_timeline,
              negative_milestones: result?.negative_milestones,
            }}
          />
        </BottomActionBar>
        <BusinessContextDrawer isOpen={isContextDrawerOpen} onClose={() => setIsContextDrawerOpen(false)} onContextUpdated={ctx => { setBusinessContext(ctx); showToast('Đã lưu bối cảnh tài chính doanh nghiệp!', 'success'); }} />
      </div>
    </div>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <MotionConfig reducedMotion="user">
        <ToastProvider>
          <MainAppContent />
        </ToastProvider>
      </MotionConfig>
    </ThemeProvider>
  );
}

export default App;
