import { useEffect, useRef, useState, lazy, Suspense } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { ArrowDown, Layers, LayoutDashboard, ShieldCheck, TrendingDown, Wallet } from 'lucide-react';
import { Button as AstryxButton } from '@astryxdesign/core/Button';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { Sidebar, workspaceSteps } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { BottomActionBar } from './components/layout/BottomActionBar';
import { AiAdvisorChatbox } from './components/chat/AiAdvisorChatbox';
import { Button, Card, EmptyState, KpiCard, Skeleton, StatusBadge } from './components/common';
import { MorphosInputs } from './components/step3_morphos/MorphosInputs';
import { ProactiveCfoBanner } from './components/common/ProactiveCfoBanner';
import { api } from './services/api';
import type { ConfirmedQuote, MorphosPlan, MorphosEvaluationResponse, MorphosSessionRun, SystemHealth, BusinessContextResponse } from './types';
import type { StepId } from './components/common/Stepper';
import { formatVnd } from './utils/formatters';
import { BusinessContextDrawer } from './components/common/BusinessContextDrawer';
import { DecisionOverview } from './components/overview/DecisionOverview';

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
const TrackingPrototypeCard = lazy(() => import('./components/step4_tracking/TrackingPrototypeCard').then(m => ({ default: m.TrackingPrototypeCard })));
const SurvivalHub = lazy(() => import('./components/survival/SurvivalHub').then(m => ({ default: m.SurvivalHub })));

const stepCopy = {
  overview: ['Tổng quan quyết định nhập hàng', 'Theo dõi bước tiếp theo, báo giá đã xác nhận và kết quả dòng tiền của phiên đang mở.'],
  step1: ['Thị trường & ngách', 'Khảo sát nhu cầu, kiểm tra nguồn và chọn ngách trước khi lấy báo giá.'],
  step2: ['Đối chiếu báo giá', 'Đọc báo giá gốc, xác nhận các điều khoản rồi so sánh chi phí và dòng tiền giữa các nhà cung cấp.'],
  step3: ['Thẩm định dòng tiền (MORPHOS)', 'Kiểm tra số dư sau từng lần thu, chi và thử các phương án nhập hàng.'],
  step4: ['Theo dõi thực tế & biến động', 'Ghi nhận quyết định đặt hàng, theo dõi các mốc thu/chi thực tế và đối chiếu sai lệch so với kế hoạch.'],
  survival: ['Radar Sinh tồn & Dòng tiền Doanh nghiệp', 'Mô phỏng chân trời sống sót (Runway), ma trận 4 cú sốc, đề xuất đòn bẩy AI và bóc tách biên lợi nhuận thực tế.'],
  benchmark: ['Bộ kiểm chứng 20 tình huống', 'Xem hệ thống xử lý từng ca dòng tiền và đối chiếu kết quả với đáp án.'],
};

function MainAppContent() {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<StepId>('overview');
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [isVerifying, setIsVerifying] = useState(true);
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
    shouldFocus.current = true;
    setActiveTab('step3');
  };

  const [title, description] = stepCopy[activeTab];
  const isOverview = activeTab === 'overview';
  const isMarket = activeTab === 'step1';
  const currentStep = workspaceSteps.findIndex(step => step.id === activeTab);
  const PageIcon = isOverview ? LayoutDashboard : workspaceSteps[currentStep].icon;
  const nextStep = currentStep < 0 ? workspaceSteps[0].id : workspaceSteps[(currentStep + 1) % workspaceSteps.length].id;
  const result = simulation?.result;
  const balance = result?.cashflow_timeline.length && simulation
    ? Math.min(simulation.plan.initial_cash_vnd, ...result.cashflow_timeline.map(point => point.closing_balance_vnd))
    : null;

  return (
    <div data-step={activeTab} className={`workspace min-h-screen text-fg lg:grid ${isAdvisorDocked ? 'lg:grid-cols-[224px_minmax(0,1fr)_380px]' : 'lg:grid-cols-[224px_minmax(0,1fr)]'}`}>
      <a href="#workspace-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-control focus:bg-surface focus:px-3 focus:py-2">Đến nội dung chính</a>
      <Sidebar activeStep={activeTab} onSelectStep={selectStep} />
      <div className="flex min-w-0 flex-col">
        <Header health={health} onVerify={handleVerify} isVerifying={isVerifying} step={title} isAdvisorDocked={isAdvisorDocked} onToggleAdvisorDock={toggleAdvisorDock} />
        <main id="workspace-main" className="workspace-width flex-1 pb-12 pt-4 sm:pt-6" tabIndex={-1}>
          <section className={isMarket || isOverview
            ? 'market-page-heading mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 sm:mb-6'
            : 'workspace-hero workspace-hero-tool mb-5 sm:mb-6'}>
            <div className="flex min-w-0 items-start gap-3 sm:gap-4">
              {!isMarket && <span className={isOverview ? 'grid size-9 shrink-0 place-items-center rounded-control border border-primary/20 bg-primary/10 text-primary sm:size-10' : 'workspace-hero-icon'} aria-hidden="true"><PageIcon className="size-5" /></span>}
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
                {isOverview && <DecisionOverview
                  opportunity={opportunity}
                  quote={quote}
                  simulation={simulation}
                  simulationHistory={simulationHistory}
                  businessContext={businessContext}
                  minimumBalanceVnd={balance}
                  onSelectStep={selectStep}
                  onOpenFinance={() => setIsContextDrawerOpen(true)}
                />}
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
                    <ProactiveCfoBanner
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
                    />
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
                  <div className="space-y-6">
                    <TrackingPrototypeCard />
                    <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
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
                    onOpenFinance={() => setIsContextDrawerOpen(true)}
                  />
                )}
                {activeTab === 'benchmark' && <BenchmarkLab />}
              </Suspense>
            </motion.div>
          </AnimatePresence>
        </main>
        <BottomActionBar currentStep={activeTab} onBack={currentStep > 0 ? () => selectStep(workspaceSteps[currentStep - 1].id) : undefined} onNext={isOverview ? undefined : () => selectStep(nextStep)}>
          {!isAdvisorDocked && (
            <AiAdvisorChatbox
              health={health}
              stepLabel={title}
              isDocked={false}
              onToggleDock={toggleAdvisorDock}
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
          )}
        </BottomActionBar>
        <BusinessContextDrawer isOpen={isContextDrawerOpen} onClose={() => setIsContextDrawerOpen(false)} onContextUpdated={ctx => { setBusinessContext(ctx); showToast('Đã lưu bối cảnh tài chính doanh nghiệp!', 'success'); }} />
      </div>
      {isAdvisorDocked && (
        <aside className="hidden lg:flex flex-col border-l border-border bg-surface-2 overflow-hidden">
          <AiAdvisorChatbox
            health={health}
            stepLabel={title}
            isDocked={true}
            onToggleDock={toggleAdvisorDock}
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
        </aside>
      )}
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
