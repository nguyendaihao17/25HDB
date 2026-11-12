import React, { useState, useEffect, Suspense, lazy } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { BottomActionBar } from './components/layout/BottomActionBar';
import { AiAdvisorChatbox } from './components/chat/AiAdvisorChatbox';
import { EmptyState } from './components/common/EmptyState';
import { StatusBadge } from './components/common/StatusBadge';
import { KpiCard } from './components/common/KpiCard';
import { Skeleton } from './components/common/Skeleton';
import { api } from './services/api';
import { SystemHealth, MorphosEvaluationResponse } from './types';
import { formatVnd, formatPct } from './utils/formatters';
import {
  Coins,
  TrendingDown,
  Percent,
  RefreshCw,
  Package,
  FileSpreadsheet,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

// Code-split step views using React.lazy for high performance
const MarketHubView = lazy(() =>
  import('./components/step1_market/MarketHubView').then((m) => ({ default: m.MarketHubView }))
);
const NicheSensitivityChart = lazy(() =>
  import('./components/step1_market/NicheSensitivityChart').then((m) => ({ default: m.NicheSensitivityChart }))
);
const SplitQuoteExtractor = lazy(() =>
  import('./components/step2_quote/SplitQuoteExtractor').then((m) => ({ default: m.SplitQuoteExtractor }))
);
const CashflowStepChart = lazy(() =>
  import('./components/step3_morphos/CashflowStepChart').then((m) => ({ default: m.CashflowStepChart }))
);
const ImplicitCapitalChart = lazy(() =>
  import('./components/step3_morphos/ImplicitCapitalChart').then((m) => ({ default: m.ImplicitCapitalChart }))
);
const InflowFeasibilityChart = lazy(() =>
  import('./components/step3_morphos/InflowFeasibilityChart').then((m) => ({ default: m.InflowFeasibilityChart }))
);
const BarrierDiagnosisPanel = lazy(() =>
  import('./components/step3_morphos/BarrierDiagnosisPanel').then((m) => ({ default: m.BarrierDiagnosisPanel }))
);
const OrderOptionsComparison = lazy(() =>
  import('./components/step3_morphos/OrderOptionsComparison').then((m) => ({ default: m.OrderOptionsComparison }))
);
const BenchmarkLab = lazy(() =>
  import('./components/validation_lab/BenchmarkLab').then((m) => ({ default: m.BenchmarkLab }))
);

const StepLoadingFallback: React.FC = () => (
  <div className="space-y-4 py-4 animate-pulse">
    <Skeleton className="h-16 w-full" />
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-32 w-full" />
    </div>
    <Skeleton className="h-64 w-full" />
  </div>
);

const MainAppContent: React.FC = () => {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<'step1' | 'step2' | 'step3' | 'benchmark'>('step1');
  const [currentSidebarView, setCurrentSidebarView] = useState<string>('home');
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [isQuoteConfirmed, setIsQuoteConfirmed] = useState<boolean>(false);

  // Kế hoạch MORPHOS được chia sẻ giữa các bước
  const [morphosPlan, setMorphosPlan] = useState<any>({
    sku: 'BOX-CARTON-01',
    product_name: 'Hộp bao bì carton sóng E đóng gói TMĐT',
    quantity: 1000,
    unit: 'hộp',
    moq: 1000,
    base_unit_price_vnd: 65000,
    quote_valid_until_day: 7,
    acceptance_day: 0,
    initial_cash_vnd: 40000000,
    min_reserve_vnd: 0,
    payment_schedule: [
      { day: 0, amount_vnd: 35000000, label: 'Thanh toán đợt 1 (Ngày 0)' },
      { day: 14, amount_vnd: 30000000, label: 'Thanh toán đợt 2 (Ngày 14)' },
    ],
    expected_inflows: [
      { day: 10, amount_vnd: 35000000, label: 'Thu tiền sàn TMĐT đơn hàng cũ', is_uncertain: true },
    ],
    inflow_realization_rate: 1.0,
    inflow_delay_days: 0,
    all_required_fields_confirmed: false,
    unconfirmed_field_names: [],
    spot_total_price_vnd: 60000000,
    short_term_loan_rate_annual: 0.15,
  });

  const [morphosResult, setMorphosResult] = useState<MorphosEvaluationResponse | null>(null);
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);

  useEffect(() => {
    async function loadHealth() {
      try {
        const h = await api.getAiHealth(false);
        setHealth(h);
      } catch (err) {
        console.warn('Lỗi kiểm tra AI ban đầu:', err);
      }
    }
    loadHealth();
  }, []);

  const handleVerify = async () => {
    setIsVerifying(true);
    try {
      const h = await api.getAiHealth(true);
      setHealth(h);
      showToast(h.message_vi || h.message || 'Xác nhận kết nối AI thành công!', 'success');
    } catch (err: any) {
      showToast(`Xác minh AI thất bại: ${err.message}`, 'error');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleRunMorphos = async (customPlan?: any) => {
    setIsEvaluating(true);
    const planToRun = customPlan || morphosPlan;
    try {
      const res = await api.evaluateMorphos(planToRun);
      setMorphosResult(res);
      showToast('Đã cập nhật kết quả tính toán dòng tiền MORPHOS!', 'success');
    } catch (err: any) {
      showToast(`Lỗi chạy MORPHOS: ${err.message}`, 'error');
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleQuoteConfirmed = (confirmedData: any) => {
    const updatedPlan = {
      ...morphosPlan,
      ...confirmedData,
      all_required_fields_confirmed: true,
    };
    setMorphosPlan(updatedPlan);
    setIsQuoteConfirmed(true);
    setActiveTab('step3');
    handleRunMorphos(updatedPlan);
    showToast('Đã xác nhận báo giá và nạp thành công vào Động cơ MORPHOS!', 'success');
  };

  const handleSelectOpportunity = (sku: string, name: string) => {
    setMorphosPlan((prev: any) => ({
      ...prev,
      sku,
      product_name: name,
    }));
    setActiveTab('step2');
    showToast(`Đã chọn cơ hội "${name}" (${sku}). Chuyển sang Bước 2 để đối chiếu báo giá.`, 'info');
  };

  const handleSelectSidebarView = (view: string) => {
    setCurrentSidebarView(view);
    if (view === 'home' || view === 'knowledge') {
      setActiveTab('step1');
    } else if (view === 'reports') {
      if (isQuoteConfirmed) {
        setActiveTab('step3');
        if (!morphosResult) {
          handleRunMorphos();
        }
      } else {
        setActiveTab('step2');
        showToast('Cần xác nhận báo giá ở Bước 2 trước khi vào xem Báo cáo & Phân tích.', 'warning');
      }
    } else if (view === 'settings') {
      setActiveTab('benchmark');
    }
  };

  // Bottom action bar navigation handlers
  const handleActionBarBack = () => {
    if (activeTab === 'step2') setActiveTab('step1');
    else if (activeTab === 'step3') setActiveTab('step2');
    else if (activeTab === 'benchmark') setActiveTab('step3');
  };

  const handleActionBarNext = () => {
    if (activeTab === 'step1') {
      setActiveTab('step2');
    } else if (activeTab === 'step2') {
      if (isQuoteConfirmed) {
        setActiveTab('step3');
        if (!morphosResult) handleRunMorphos();
      }
    } else if (activeTab === 'step3') {
      setActiveTab('benchmark');
    } else if (activeTab === 'benchmark') {
      setActiveTab('step1');
    }
  };

  // Tính toán KPI cho Bento Cards (chỉ khi có kết quả MORPHOS thực sự)
  const totalOrderVnd = morphosResult?.merchandise_subtotal_vnd ?? null;
  const lowestBalanceVnd =
    morphosResult?.cashflow_timeline && morphosResult.cashflow_timeline.length > 0
      ? Math.min(...morphosResult.cashflow_timeline.map((c) => c.closing_balance_vnd))
      : null;
  const isLowestNegative = lowestBalanceVnd !== null && lowestBalanceVnd < (morphosPlan.min_reserve_vnd || 0);
  const impliedRatePct = morphosResult?.implicit_capital_analysis?.trade_credit_implied_annual_rate_pct ?? null;
  const bankRatePct = morphosResult?.implicit_capital_analysis?.bank_annual_rate_pct ?? null;

  return (
    <div className="min-h-screen flex font-sans transition-colors duration-200 bg-bg text-fg">
      {/* Left Sidebar (Desktop Fixed w-64) */}
      <Sidebar currentView={currentSidebarView} onSelectView={handleSelectSidebarView} />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Global Topbar with Stepper & Quick Actions */}
        <Header
          health={health}
          onVerify={handleVerify}
          isVerifying={isVerifying}
          activeTab={activeTab}
          onSelectTab={(tab) => {
            if (tab === 'step3' && !isQuoteConfirmed) {
              showToast('Cần xác nhận báo giá ở Bước 2 trước khi mở Bước 3', 'warning');
              return;
            }
            setActiveTab(tab);
            if (tab === 'step3' && !morphosResult) {
              handleRunMorphos();
            }
          }}
          isStep3Locked={!isQuoteConfirmed}
          currentSidebarView={currentSidebarView}
          onSelectSidebarView={handleSelectSidebarView}
        />

        {/* Main Canvas */}
        <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-6 pb-24 overflow-x-hidden">
          <Suspense fallback={<StepLoadingFallback />}>
            <AnimatePresence mode="wait">
            {activeTab === 'step1' && (
              <motion.div
                key="step1"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <MarketHubView />
                <NicheSensitivityChart onSelectOpportunity={handleSelectOpportunity} />
              </motion.div>
            )}

            {activeTab === 'step2' && (
              <motion.div
                key="step2"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.2 }}
              >
                <SplitQuoteExtractor onQuoteConfirmed={handleQuoteConfirmed} />
              </motion.div>
            )}

            {activeTab === 'step3' && (
              <motion.div
                key="step3"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                {!isQuoteConfirmed && !morphosResult ? (
                  <div className="p-8 bg-surface rounded-card border border-border shadow-sm text-center">
                    <EmptyState
                      icon={<FileSpreadsheet className="w-6 h-6" />}
                      title="Chưa có báo giá đã xác nhận"
                      description="Vui lòng thực hiện trích xuất và xác nhận thông tin báo giá ở Bước 2 trước khi chạy mô phỏng dòng tiền MORPHOS."
                      actionLabel="Về Bước 2: Đối Chiếu Báo Giá"
                      onAction={() => setActiveTab('step2')}
                    />
                  </div>
                ) : (
                  <>
                    {/* MORPHOS Top Status Banner Card */}
                    <div className="p-5 rounded-card border transition-colors bg-surface border-border shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center space-x-2.5 flex-wrap gap-y-1">
                          <span className="p-1.5 rounded-lg bg-primary/10 text-primary border border-primary/20">
                            <Coins className="w-4 h-4" />
                          </span>
                          <h2 className="text-body font-semibold tracking-tight text-fg uppercase">
                            Động Cơ Dòng Tiền Xác Định MORPHOS
                          </h2>
                          {morphosResult && (
                            <StatusBadge status={morphosResult.status as any} />
                          )}
                        </div>
                        <p className="text-caption text-muted">
                          100% phép tính thực hiện trên đơn vị VND nguyên đồng. Quy tắc sống còn: Xử lý toàn bộ các khoản Chi trước các khoản Thu cùng ngày.
                        </p>
                      </div>

                      <div className="flex items-center space-x-3 shrink-0">
                        <button
                          onClick={() => handleRunMorphos()}
                          disabled={isEvaluating}
                          className="px-4 py-2 rounded-button bg-primary hover:opacity-90 text-white text-caption font-semibold transition-all flex items-center space-x-2 shadow-sm cursor-pointer disabled:opacity-50 focus-ring"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isEvaluating ? 'animate-spin' : ''}`} />
                          <span>{isEvaluating ? 'Đang tính toán...' : 'Tính Lại MORPHOS'}</span>
                        </button>
                      </div>
                    </div>

                    {/* 3 Top Bento KPI Cards with standard KpiCard component */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                      {/* KPI 1: Tổng Giá Trị Đơn Hàng */}
                      <KpiCard
                        label="Tổng Giá Trị Nhập Hàng"
                        value={totalOrderVnd !== null ? formatVnd(totalOrderVnd) : '—'}
                        badge={
                          morphosPlan.moq ? (
                            <span className="text-caption font-mono px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                              MOQ: {morphosPlan.moq.toLocaleString()}
                            </span>
                          ) : undefined
                        }
                        caption={
                          morphosPlan.base_unit_price_vnd && morphosPlan.quantity
                            ? `Đơn giá: ${formatVnd(morphosPlan.base_unit_price_vnd)} • SL: ${morphosPlan.quantity.toLocaleString()} ${morphosPlan.unit || ''}`
                            : undefined
                        }
                        icon={<Package className="w-4 h-4" />}
                      />

                      {/* KPI 2: Số Dư Tiền Mặt Thấp Nhất */}
                      <KpiCard
                        label="Số Dư Tiền Mặt Thấp Nhất"
                        value={lowestBalanceVnd !== null ? formatVnd(lowestBalanceVnd) : '—'}
                        isNegative={Boolean(isLowestNegative)}
                        badge={
                          isLowestNegative ? (
                            <span className="text-caption px-2 py-0.5 rounded-full bg-danger/10 text-danger border border-danger/30 font-semibold">
                              Âm Quỹ
                            </span>
                          ) : (
                            <span className="text-caption px-2 py-0.5 rounded-full bg-success/10 text-success border border-success/30 font-semibold">
                              An Toàn
                            </span>
                          )
                        }
                        caption={`Hạn mức dự phòng yêu cầu: ${formatVnd(morphosPlan.min_reserve_vnd || 0)}`}
                        icon={<TrendingDown className="w-4 h-4" />}
                      />

                      {/* KPI 3: Chi Phí Vốn Ngầm */}
                      <KpiCard
                        label="Lãi Suất Vốn Ngầm NCC"
                        value={impliedRatePct !== null ? `${formatPct(impliedRatePct)}/năm` : '—'}
                        badge={
                          bankRatePct !== null ? (
                            <span className="text-caption px-2 py-0.5 rounded-full bg-warning/10 text-warning border border-warning/30 font-medium font-mono">
                              So với Bank {bankRatePct}%
                            </span>
                          ) : undefined
                        }
                        caption={
                          impliedRatePct !== null && bankRatePct
                            ? `Đắt gấp ${(impliedRatePct / bankRatePct).toFixed(1)} lần vay tín chấp ngân hàng`
                            : undefined
                        }
                        icon={<Percent className="w-4 h-4" />}
                      />
                    </div>

                    {/* Hàng giữa 1: Biểu đồ dòng tiền Step-after Chart */}
                    <CashflowStepChart
                      timeline={morphosResult?.cashflow_timeline || []}
                      minReserveVnd={morphosPlan.min_reserve_vnd || 0}
                      initialCashVnd={morphosPlan.initial_cash_vnd}
                      paymentSchedule={morphosPlan.payment_schedule}
                      expectedInflows={morphosPlan.expected_inflows}
                    />

                    {/* So sánh 4 Phương Án Nhập Hàng Tối Ưu */}
                    <OrderOptionsComparison
                      baseTotalVnd={totalOrderVnd ?? (morphosPlan.quantity * morphosPlan.base_unit_price_vnd)}
                      baseQuantity={morphosPlan.quantity ?? 1000}
                      moq={morphosPlan.moq ?? 1000}
                      rawPlanRequest={morphosPlan}
                    />

                    {/* Hàng giữa 2: 50% Chi phí vốn ngầm vs Vay ngắn hạn + 50% Rào cản & Đòn bẩy */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      <ImplicitCapitalChart analysis={morphosResult?.implicit_capital_analysis} />
                      <BarrierDiagnosisPanel
                        morphosResponse={morphosResult}
                        rawPlanRequest={morphosPlan}
                      />
                    </div>

                    {/* Hàng dưới: Ma trận độ nhạy khả thi thu tiền */}
                    <InflowFeasibilityChart
                      paymentSchedule={morphosPlan.payment_schedule || []}
                      expectedInflows={morphosPlan.expected_inflows || []}
                      initialCashVnd={morphosPlan.initial_cash_vnd || 0}
                      minReserveVnd={morphosPlan.min_reserve_vnd || 0}
                      rawPlanRequest={morphosPlan}
                    />
                  </>
                )}
              </motion.div>
            )}

            {activeTab === 'benchmark' && (
              <motion.div
                key="benchmark"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.2 }}
              >
                <BenchmarkLab />
              </motion.div>
            )}
          </AnimatePresence>
          </Suspense>
        </main>

        {/* Sticky Bottom Action Bar for 4-step wizard */}
        <BottomActionBar
          currentStep={activeTab}
          onBack={activeTab !== 'step1' ? handleActionBarBack : undefined}
          onNext={handleActionBarNext}
          isNextDisabled={activeTab === 'step2' && !isQuoteConfirmed}
          nextTooltip={
            activeTab === 'step2' && !isQuoteConfirmed
              ? 'Cần xác nhận báo giá ở Bước 2 trước khi mở Bước 3'
              : undefined
          }
        />

        {/* Floating AI Advisor Chatbox */}
        <AiAdvisorChatbox
          health={health}
          onRefreshHealth={async () => {
            try {
              const h = await api.getAiHealth(false);
              setHealth(h);
            } catch (e) {
              console.warn('Lỗi refresh health:', e);
            }
          }}
          currentContext={{
            sku: morphosPlan?.sku,
            product_name: morphosPlan?.product_name,
            status: morphosResult?.status,
            current_step: activeTab,
          }}
        />

        {/* Global Footer */}
        <footer className="border-t transition-colors duration-200 border-border bg-surface py-3">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between text-caption text-muted gap-2">
            <div className="flex items-center space-x-2">
              <span className="font-semibold text-fg">VIETBIZ GENESIS</span>
              <span>·</span>
              <span>Nền tảng hỗ trợ Quyết định Kinh doanh &amp; Đầu tư</span>
            </div>
            <div className="flex items-center space-x-3 text-caption">
              <span className="flex items-center space-x-1.5 text-success font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
                <span>Sẵn sàng</span>
              </span>
              <span>·</span>
              <span>100% VND nguyên đồng</span>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <ToastProvider>
        <MainAppContent />
      </ToastProvider>
    </ThemeProvider>
  );
};

export default App;
