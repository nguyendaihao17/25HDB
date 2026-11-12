import React, { useState, useEffect } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { MarketHubView } from './components/step1_market/MarketHubView';
import { NicheSensitivityChart } from './components/step1_market/NicheSensitivityChart';
import { SplitQuoteExtractor } from './components/step2_quote/SplitQuoteExtractor';
import { CashflowStepChart } from './components/step3_morphos/CashflowStepChart';
import { ImplicitCapitalChart } from './components/step3_morphos/ImplicitCapitalChart';
import { InflowFeasibilityChart } from './components/step3_morphos/InflowFeasibilityChart';
import { BarrierDiagnosisPanel } from './components/step3_morphos/BarrierDiagnosisPanel';
import { BenchmarkLab } from './components/validation_lab/BenchmarkLab';
import { AiAdvisorChatbox } from './components/chat/AiAdvisorChatbox';
import { api } from './services/api';
import { SystemHealth, MorphosEvaluationResponse } from './types';
import {
  Sparkles,
  RefreshCw,
  Coins,
  TrendingDown,
  Percent,
  AlertOctagon,
  CheckCircle2,
  AlertTriangle,
  Info,
  ShieldCheck,
  Package,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const MainAppContent: React.FC = () => {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<'step1' | 'step2' | 'step3' | 'benchmark'>('step1');
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);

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
    all_required_fields_confirmed: true,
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
    };
    setMorphosPlan(updatedPlan);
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

  // Tính toán KPI cho Bento Cards
  const totalOrderVnd: number =
    morphosResult?.merchandise_subtotal_vnd != null
      ? morphosResult.merchandise_subtotal_vnd
      : (morphosPlan.quantity * morphosPlan.base_unit_price_vnd) || 0;

  const lowestBalanceVnd: number =
    morphosResult?.cashflow_timeline && morphosResult.cashflow_timeline.length > 0
      ? Math.min(...morphosResult.cashflow_timeline.map((c) => c.closing_balance_vnd))
      : -25000000;
  const isLowestNegative = lowestBalanceVnd < (morphosPlan.min_reserve_vnd || 0);

  const impliedRatePct = morphosResult?.implicit_capital_analysis?.trade_credit_implied_annual_rate_pct ?? 121.67;
  const bankRatePct = morphosResult?.implicit_capital_analysis?.bank_annual_rate_pct ?? 15.0;

  return (
    <div className="min-h-screen flex font-sans transition-colors duration-200 bg-[#F6F9F8] text-slate-900 dark:bg-[#0B1117] dark:text-slate-50">
      {/* Left Sidebar (Desktop Fixed) */}
      <Sidebar currentView="home" />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Global Topbar with Stepper & Quick Actions */}
        <Header
          health={health}
          onVerify={handleVerify}
          isVerifying={isVerifying}
          activeTab={activeTab}
          onSelectTab={(tab) => {
            setActiveTab(tab);
            if (tab === 'step3' && !morphosResult) {
              handleRunMorphos();
            }
          }}
        />

        {/* Main Canvas */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24">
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
              {/* MORPHOS Top Status Banner Card */}
              <div className="p-5 rounded-2xl border transition-colors glass-panel bg-white border-slate-200 dark:bg-[#111922] dark:border-slate-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-sm">
                <div className="space-y-1.5">
                  <div className="flex items-center space-x-2.5">
                    <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                      <Coins className="w-4 h-4" />
                    </span>
                    <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50 uppercase">
                      Động Cơ Dòng Tiền Xác Định MORPHOS
                    </h2>
                    {morphosResult ? (
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                          morphosResult.status === 'CONDITIONAL'
                            ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30'
                            : morphosResult.status === 'REJECTED'
                            ? 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30'
                            : 'bg-slate-500/10 text-slate-700 dark:text-slate-400 border-slate-500/30'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full mr-1.5 ${
                            morphosResult.status === 'CONDITIONAL'
                              ? 'bg-amber-500 animate-pulse'
                              : morphosResult.status === 'REJECTED'
                              ? 'bg-rose-500'
                              : 'bg-slate-400'
                          }`}
                        />
                        {morphosResult.status === 'CONDITIONAL'
                          ? 'CONDITIONAL (Khả thi có điều kiện)'
                          : morphosResult.status === 'REJECTED'
                          ? 'REJECTED (Phương án bị từ chối)'
                          : 'DATA_INCOMPLETE (Thiếu dữ liệu)'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-500/30">
                        Chưa chạy mô phỏng
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    100% phép tính thực hiện trên đơn vị VND nguyên đồng. Quy tắc sống còn: Xử lý toàn bộ các khoản Chi trước các khoản Thu cùng ngày.
                  </p>
                </div>

                <div className="flex items-center space-x-3 shrink-0">
                  <button
                    onClick={() => handleRunMorphos()}
                    disabled={isEvaluating}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-all flex items-center space-x-2 shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isEvaluating ? 'animate-spin' : ''}`} />
                    <span>{isEvaluating ? 'Đang tính toán...' : 'Tính Lại MORPHOS'}</span>
                  </button>
                </div>
              </div>

              {/* 3 Top Bento KPI Cards with prominent text-2xl/text-3xl tabular-nums */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* KPI 1: Tổng Giá Trị Đơn Hàng */}
                <div className="p-5 rounded-2xl border transition-colors glass-panel bg-white border-slate-200 dark:bg-[#111922] dark:border-slate-800 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
                    <span className="flex items-center space-x-1.5 font-medium text-slate-700 dark:text-slate-300">
                      <Package className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Tổng Giá Trị Nhập Hàng</span>
                    </span>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 font-medium">
                      MOQ: {morphosPlan.moq?.toLocaleString()}
                    </span>
                  </div>
                  <div className="my-3">
                    <div className="text-2xl sm:text-3xl font-mono tabular-nums font-bold tracking-tight text-slate-900 dark:text-slate-50">
                      {totalOrderVnd.toLocaleString()} <span className="text-sm font-sans font-normal text-slate-500 dark:text-slate-400">VND</span>
                    </div>
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    Đơn giá: <strong className="font-mono text-slate-900 dark:text-slate-200">{morphosPlan.base_unit_price_vnd?.toLocaleString()} VND</strong> • SL: <strong className="font-mono text-slate-900 dark:text-slate-200">{morphosPlan.quantity?.toLocaleString()} {morphosPlan.unit}</strong>
                  </div>
                </div>

                {/* KPI 2: Số Dư Tiền Mặt Thấp Nhất */}
                <div className="p-5 rounded-2xl border transition-colors glass-panel bg-white border-slate-200 dark:bg-[#111922] dark:border-slate-800 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
                    <span className="flex items-center space-x-1.5 font-medium text-slate-700 dark:text-slate-300">
                      <TrendingDown className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400" />
                      <span>Số Dư Tiền Mặt Thấp Nhất</span>
                    </span>
                    {isLowestNegative ? (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20">
                        Âm Quỹ
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                        An Toàn
                      </span>
                    )}
                  </div>
                  <div className="my-3">
                    <div
                      className={`text-2xl sm:text-3xl font-mono tabular-nums font-bold tracking-tight ${
                        isLowestNegative ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {lowestBalanceVnd.toLocaleString()} <span className="text-sm font-sans font-normal text-slate-500 dark:text-slate-400">VND</span>
                    </div>
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    Hạn mức dự phòng yêu cầu: <strong className="font-mono text-slate-900 dark:text-slate-200">{morphosPlan.min_reserve_vnd?.toLocaleString()} VND</strong>
                  </div>
                </div>

                {/* KPI 3: Chi Phí Vốn Ngầm */}
                <div className="p-5 rounded-2xl border transition-colors glass-panel bg-white border-slate-200 dark:bg-[#111922] dark:border-slate-800 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
                    <span className="flex items-center space-x-1.5 font-medium text-slate-700 dark:text-slate-300">
                      <Percent className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                      <span>Lãi Suất Vốn Ngầm NCC</span>
                    </span>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20 font-medium">
                      So với Bank 15%
                    </span>
                  </div>
                  <div className="my-3">
                    <div className="text-2xl sm:text-3xl font-mono tabular-nums font-bold tracking-tight text-amber-600 dark:text-amber-400">
                      {impliedRatePct.toFixed(1)}% <span className="text-sm font-sans font-normal text-slate-500 dark:text-slate-400">/năm</span>
                    </div>
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    Đắt gấp <strong className="font-mono text-rose-600 dark:text-rose-400">{(impliedRatePct / (bankRatePct || 1)).toFixed(1)} lần</strong> so với vay tín chấp ngân hàng
                  </div>
                </div>
              </div>

              {/* Bento Row 1: 65% Cashflow Chart + 35% Stress Sliders */}
              <CashflowStepChart
                timeline={morphosResult?.cashflow_timeline || []}
                minReserveVnd={morphosPlan.min_reserve_vnd || 0}
                initialCashVnd={morphosPlan.initial_cash_vnd}
                paymentSchedule={morphosPlan.payment_schedule}
                expectedInflows={morphosPlan.expected_inflows}
              />

              {/* Bento Row 2: 50% Implicit Capital + 50% Barrier Diagnosis */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <ImplicitCapitalChart analysis={morphosResult?.implicit_capital_analysis} />
                <BarrierDiagnosisPanel
                  morphosResponse={morphosResult}
                  rawPlanRequest={morphosPlan}
                />
              </div>

              {/* Bento Row 3: Inflow Feasibility Matrix */}
              <InflowFeasibilityChart
                paymentSchedule={morphosPlan.payment_schedule || []}
                expectedInflows={morphosPlan.expected_inflows || []}
                initialCashVnd={morphosPlan.initial_cash_vnd || 0}
                minReserveVnd={morphosPlan.min_reserve_vnd || 0}
              />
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
      </main>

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

        {/* Global Footer (theo mẫu image_6c0d48.jpg) */}
        <footer className="border-t transition-colors duration-200 border-slate-200/90 bg-white dark:border-slate-800 dark:bg-[#111922] py-4">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-3">
            <div className="flex items-center space-x-2">
              <span className="font-bold text-slate-800 dark:text-slate-200">VIETBIZ GENESIS</span>
              <span className="text-slate-300 dark:text-slate-600">|</span>
              <span className="text-slate-600 dark:text-slate-400">Nền tảng hỗ trợ Quyết định Kinh doanh &amp; Đầu tư tiên tiến</span>
            </div>
            <div className="flex items-center space-x-4 text-xs">
              <span className="flex items-center space-x-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Đã sẵn sàng</span>
              </span>
              <span className="text-slate-300 dark:text-slate-600">|</span>
              <span className="flex items-center space-x-1 text-slate-600 dark:text-slate-400 hover:text-emerald-700 cursor-pointer">
                <span>🎧</span>
                <span>Liên hệ hỗ trợ</span>
              </span>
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
