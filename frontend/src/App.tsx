import React, { useState, useEffect } from 'react';
import { Header } from './components/layout/Header';
import { MarketHubView } from './components/step1_market/MarketHubView';
import { NicheSensitivityChart } from './components/step1_market/NicheSensitivityChart';
import { SplitQuoteExtractor } from './components/step2_quote/SplitQuoteExtractor';
import { CashflowStepChart } from './components/step3_morphos/CashflowStepChart';
import { ImplicitCapitalChart } from './components/step3_morphos/ImplicitCapitalChart';
import { InflowFeasibilityChart } from './components/step3_morphos/InflowFeasibilityChart';
import { BarrierDiagnosisPanel } from './components/step3_morphos/BarrierDiagnosisPanel';
import { BenchmarkLab } from './components/validation_lab/BenchmarkLab';
import { api } from './services/api';
import { SystemHealth, MorphosEvaluationResponse } from './types';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'step1' | 'step2' | 'step3' | 'benchmark'>('step1');
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);

  // Kế hoạch MORPHOS được chia sẻ giữa các bước
  const [morphosPlan, setMorphosPlan] = useState<any>({
    sku: 'BOX-CARTON-01',
    product_name: 'Hộp bao bì carton đóng gói TMĐT',
    quantity: 1000,
    unit: 'hộp',
    moq: 1000,
    base_unit_price_vnd: 65000,
    quote_valid_until_day: 7,
    acceptance_day: 0,
    initial_cash_vnd: 40000000,
    min_reserve_vnd: 0,
    payment_schedule: [
      { day: 0, amount_vnd: 35000000, label: 'Thanh toán đợt 1' },
      { day: 14, amount_vnd: 30000000, label: 'Thanh toán đợt 2' },
    ],
    expected_inflows: [
      { day: 10, amount_vnd: 35000000, label: 'Nhận tiền đơn hàng cũ', is_uncertain: true },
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
      alert(h.message_vi || h.message || 'Xác nhận hoàn tất.');
    } catch (err: any) {
      alert(`Xác minh thất bại: ${err.message}`);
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
    } catch (err: any) {
      alert(`Lỗi chạy MORPHOS: ${err.message}`);
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleQuoteConfirmed = (confirmedData: any) => {
    setMorphosPlan((prev: any) => ({
      ...prev,
      ...confirmedData,
    }));
    setActiveTab('step3');
    handleRunMorphos({
      ...morphosPlan,
      ...confirmedData,
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-900">
      {/* Header */}
      <Header health={health} onVerify={handleVerify} isVerifying={isVerifying} />

      {/* Workflow Navigation */}
      <nav className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex space-x-8">
          <button
            onClick={() => setActiveTab('step1')}
            className={`py-3.5 px-1 border-b-2 font-semibold text-xs transition-colors cursor-pointer flex items-center space-x-2 ${
              activeTab === 'step1'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <span>1️⃣</span>
            <span>Bước 1: Thị Trường & Sàng Lọc Ngách</span>
          </button>

          <button
            onClick={() => setActiveTab('step2')}
            className={`py-3.5 px-1 border-b-2 font-semibold text-xs transition-colors cursor-pointer flex items-center space-x-2 ${
              activeTab === 'step2'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <span>2️⃣</span>
            <span>Bước 2: Trích Xuất & Xác Nhận Báo Giá</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('step3');
              if (!morphosResult) handleRunMorphos();
            }}
            className={`py-3.5 px-1 border-b-2 font-semibold text-xs transition-colors cursor-pointer flex items-center space-x-2 ${
              activeTab === 'step3'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <span>3️⃣</span>
            <span>Bước 3: Động Cơ MORPHOS & Dòng Tiền</span>
          </button>

          <button
            onClick={() => setActiveTab('benchmark')}
            className={`py-3.5 px-1 border-b-2 font-semibold text-xs transition-colors cursor-pointer flex items-center space-x-2 ${
              activeTab === 'benchmark'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <span>🧪</span>
            <span>Phòng Thử Nghiệm: 20 Ca Đối Chứng</span>
          </button>
        </div>
      </nav>

      {/* Main Tab Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {activeTab === 'step1' && (
          <div className="space-y-6">
            <MarketHubView />
            <NicheSensitivityChart />
          </div>
        )}

        {activeTab === 'step2' && (
          <SplitQuoteExtractor onQuoteConfirmed={handleQuoteConfirmed} />
        )}

        {activeTab === 'step3' && (
          <div className="space-y-6">
            {/* Morphos Control Banner */}
            <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-2">
                  <span>💰</span>
                  <span>Động Cơ Tài Chính Xác Định MORPHOS (Single Source of Financial Truth)</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  100% phép tính thực hiện trên VND nguyên đồng. Quy tắc sống còn: Xử lý toàn bộ các khoản Chi trước các khoản Thu cùng ngày.
                </p>
              </div>

              <div className="flex items-center space-x-3">
                <button
                  onClick={() => handleRunMorphos()}
                  disabled={isEvaluating}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-md shadow-xs transition-colors"
                >
                  {isEvaluating ? 'Đang tính toán...' : 'Chạy Lại Mô Phỏng'}
                </button>
              </div>
            </div>

            {/* Status Summary Banner */}
            {morphosResult && (
              <div
                className={`p-4 rounded-lg border flex items-center justify-between text-xs ${
                  morphosResult.status === 'CONDITIONAL'
                    ? 'bg-amber-50 border-amber-300 text-amber-800'
                    : morphosResult.status === 'REJECTED'
                    ? 'bg-rose-50 border-rose-300 text-rose-800'
                    : 'bg-slate-100 border-slate-300 text-slate-800'
                }`}
              >
                <div>
                  <div className="font-bold text-sm flex items-center space-x-2">
                    <span>
                      {morphosResult.status === 'CONDITIONAL'
                        ? '🟡 KẾT LUẬN: CONDITIONAL (Khả thi có điều kiện)'
                        : morphosResult.status === 'REJECTED'
                        ? '🔴 KẾT LUẬN: REJECTED (Phương án bị từ chối)'
                        : '⚪ KẾT LUẬN: DATA_INCOMPLETE (Thiếu dữ liệu)'}
                    </span>
                  </div>
                  <div className="text-[11px] mt-1 text-slate-600">
                    Sản phẩm: <strong>{morphosResult.product_name}</strong> ({morphosResult.sku}) •
                    Tiền hàng: <strong>{morphosResult.merchandise_subtotal_vnd?.toLocaleString()} VND</strong> •
                    Tổng lịch trả: <strong>{morphosResult.total_scheduled_payment_vnd?.toLocaleString()} VND</strong>
                  </div>
                </div>

                <div className="text-right text-[11px] text-slate-500 max-w-xs">
                  {morphosResult.disclaimer}
                </div>
              </div>
            )}

            {/* Step Chart */}
            <CashflowStepChart
              timeline={morphosResult?.cashflow_timeline || []}
              minReserveVnd={morphosPlan.min_reserve_vnd || 0}
            />

            {/* Inflow Feasibility Matrix Chart */}
            <InflowFeasibilityChart
              paymentSchedule={morphosPlan.payment_schedule || []}
              expectedInflows={morphosPlan.expected_inflows || []}
              initialCashVnd={morphosPlan.initial_cash_vnd || 0}
              minReserveVnd={morphosPlan.min_reserve_vnd || 0}
            />

            {/* Implicit Capital Chart */}
            <ImplicitCapitalChart analysis={morphosResult?.implicit_capital_analysis} />

            {/* Barrier Diagnosis & Counterfactual Levers */}
            <BarrierDiagnosisPanel
              morphosResponse={morphosResult}
              rawPlanRequest={morphosPlan}
            />
          </div>
        )}

        {activeTab === 'benchmark' && <BenchmarkLab />}
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 py-4 text-center text-xs text-slate-400">
        <p>VIETBIZ GENESIS — Nền tảng Hỗ trợ Quyết định Kinh doanh TMĐT Việt Nam • Bản quyền © 2026</p>
        <p className="text-[11px] mt-0.5 text-slate-400">
          AI chỉ đóng vai trò phân tích và giải thích; không tự động phê duyệt, chuyển khoản hay đặt hàng.
        </p>
      </footer>
    </div>
  );
};

export default App;
