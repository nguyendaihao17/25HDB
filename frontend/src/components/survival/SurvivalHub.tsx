import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  HeartPulse,
  PieChart,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { Button, Card } from '../common';
import { RunwayGauge } from './RunwayGauge';
import { ShockMatrixPanel } from './ShockMatrixPanel';
import { SurvivalLeversPanel } from './SurvivalLeversPanel';
import { SettlementImportPanel } from './SettlementImportPanel';
import { CccCalculatorPanel } from './CccCalculatorPanel';
import { RemindersCalendarPanel } from './RemindersCalendarPanel';
import { TrueMarginPanel } from './TrueMarginPanel';
import { AnalysisText } from '../common/AnalysisText';
import { ProactiveCfoBanner } from '../common/ProactiveCfoBanner';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { formatCompactVnd, formatVnd } from '../../utils/formatters';
import type {
  ConfirmedQuote,
  RunwayComputeRequest,
  RunwayResult,
  ShockMatrixResponse,
  SurvivalAiBriefResponse,
  SurvivalLever,
  SurvivalLeversResponse,
  BusinessContextResponse,
} from '../../types';

interface SurvivalHubProps {
  businessContext?: BusinessContextResponse | null;
  activeQuote?: ConfirmedQuote;
  savedQuotes?: ConfirmedQuote[];
  onContextUpdated?: (ctx: BusinessContextResponse) => void;
  onOpenFinance?: () => void;
  externalSubTab?: { tab: SurvivalSubTab; nonce: number; autoRun?: boolean } | null;
}

type SurvivalSubTab = 'runway' | 'settlement' | 'ccc' | 'margin';

const SAMPLE_SURVIVAL_REQUEST: RunwayComputeRequest = {
  initial_cash_vnd: 120_000_000,
  min_reserve_vnd: 25_000_000,
  fixed_costs: [
    { day: 1, amount_vnd: 18_000_000, label: 'Thuê kho & vận hành cố định', recurs_monthly: true },
    { day: 15, amount_vnd: 16_000_000, label: 'Nhân sự đóng gói, CSKH & Ads nền', recurs_monthly: true },
  ],
  purchase_outflows: [
    { day: 5, amount_vnd: 45_000_000, label: 'Đặt cọc lô hàng mới (đợt 1)' },
    { day: 25, amount_vnd: 35_000_000, label: 'Tất toán lô hàng (đợt 2)' },
    { day: 65, amount_vnd: 40_000_000, label: 'Nhập hàng bổ sung tháng 3' },
  ],
  settlement_inflows: [
    { day: 10, amount_vnd: 42_000_000, label: 'Đối soát sàn Shopee kỳ 1' },
    { day: 24, amount_vnd: 48_000_000, label: 'Đối soát TikTok Shop kỳ 2' },
    { day: 45, amount_vnd: 55_000_000, label: 'Doanh thu đợt mở bán tháng 2' },
    { day: 75, amount_vnd: 36_000_000, label: 'Doanh thu tháng 3' },
  ],
  simulation_days: 365,
};

export function SurvivalHub({
  businessContext,
  activeQuote,
  savedQuotes = [],
  onContextUpdated,
  onOpenFinance,
  externalSubTab,
}: SurvivalHubProps) {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<SurvivalSubTab>('runway');
  const [isLoading, setIsLoading] = useState(false);
  const [isSampleMode, setIsSampleMode] = useState(false);
  const [selectedQuoteId, setSelectedQuoteId] = useState<string>(() => activeQuote?.quote_id ?? savedQuotes[0]?.quote_id ?? '');

  const [runwayResult, setRunwayResult] = useState<RunwayResult | null>(null);
  const [shockMatrix, setShockMatrix] = useState<ShockMatrixResponse | null>(null);
  const [leversData, setLeversData] = useState<SurvivalLeversResponse | null>(null);
  const [survivalBrief, setSurvivalBrief] = useState<SurvivalAiBriefResponse | null>(null);
  const [lastRequest, setLastRequest] = useState<RunwayComputeRequest | null>(null);
  const [appliedLeverId, setAppliedLeverId] = useState<string | null>(null);
  const [isApplyingScenario, setIsApplyingScenario] = useState(false);
  const uniqueSavedQuotes = useMemo(() => {
    const seen = new Set<string>();
    return savedQuotes.filter((quote) => {
      if (!quote.quote_id || seen.has(quote.quote_id)) return false;
      seen.add(quote.quote_id);
      return true;
    });
  }, [savedQuotes]);

  // Interactive What-If Sliders
  const [whatIfSalesDropPct, setWhatIfSalesDropPct] = useState<number>(0);
  const [whatIfSettlementDelay, setWhatIfSettlementDelay] = useState<number>(0);
  const [whatIfFixedCutPct, setWhatIfFixedCutPct] = useState<number>(0);
  const [whatIfDeferDays, setWhatIfDeferDays] = useState<number>(0);
  const [whatIfActiveLabel, setWhatIfActiveLabel] = useState<string | null>(null);

  useEffect(() => {
    if (activeQuote?.quote_id) {
      setSelectedQuoteId(activeQuote.quote_id);
    } else if (!selectedQuoteId && savedQuotes[0]?.quote_id) {
      setSelectedQuoteId(savedQuotes[0].quote_id);
    }
  }, [activeQuote?.quote_id, savedQuotes]);

  const linkedQuote =
    savedQuotes.find((q) => q.quote_id === selectedQuoteId) ??
    (activeQuote?.quote_id === selectedQuoteId ? activeQuote : undefined) ??
    activeQuote;

  const quoteOutflows = linkedQuote
    ? linkedQuote.payment_schedule
        .map((p, idx) => ({
          day: Math.max(1, Number(p.day || 1)),
          amount_vnd: Number(p.amount_vnd || 0),
          label: `${linkedQuote.product_name} (${p.label || `Đợt ${idx + 1}`})`,
        }))
        .filter((p) => p.amount_vnd > 0)
    : [];

  const fixedCosts = businessContext?.fixed_costs ?? [];
  const rawPurchaseOutflows = businessContext?.purchase_outflows ?? [];
  const purchaseOutflows = rawPurchaseOutflows.length > 0 ? rawPurchaseOutflows : quoteOutflows;
  const hasOutflowAssumptions = Boolean(
    fixedCosts.length > 0 || purchaseOutflows.length > 0,
  );
  const canRunSimulation = Boolean(
    businessContext && businessContext.expected_inflows.length > 0 && hasOutflowAssumptions,
  );

  useEffect(() => {
    if (canRunSimulation) {
      setIsSampleMode(false);
      void handleRunSimulation();
    } else if (!isSampleMode) {
      setRunwayResult(null);
      setShockMatrix(null);
      setLeversData(null);
      setSurvivalBrief(null);
      setLastRequest(null);
      setAppliedLeverId(null);
      setWhatIfActiveLabel(null);
    }
  }, [businessContext]);

  useEffect(() => {
    if (!externalSubTab) return;
    setActiveTab(externalSubTab.tab);
    if (externalSubTab.autoRun) {
      if (canRunSimulation) {
        void handleRunSimulation();
      } else {
        void handleRunSampleSimulation();
      }
    }
  }, [externalSubTab?.nonce]);

  const executeSimulation = async (
    req: RunwayComputeRequest,
    sampleMode: boolean,
  ) => {
    setIsLoading(true);
    setAppliedLeverId(null);
    setWhatIfActiveLabel(null);
    try {
      const [runway, shocks, levers, brief] = await Promise.all([
        api.computeRunway(req),
        api.runShockMatrix(req),
        api.evaluateSurvivalLevers(req),
        api.getSurvivalAiBrief(req).catch(() => null),
      ]);

      setLastRequest(req);
      setRunwayResult(runway);
      setShockMatrix(shocks);
      setLeversData(levers);
      setSurvivalBrief(brief);
      setIsSampleMode(sampleMode);
      showToast(
        sampleMode
          ? 'Đã chạy thử mô phỏng Radar Sinh tồn trên kịch bản mẫu (120tr vốn đầu kỳ).'
          : 'Đã cập nhật mô phỏng Radar Sinh tồn!',
        'success',
      );
    } catch (err: any) {
      showToast(
        err instanceof Error
          ? `Không chạy được mô phỏng: ${err.message}`
          : 'Không chạy được mô phỏng sinh tồn.',
        'error',
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleApplyLever = async (leverOrId: SurvivalLever | string) => {
    if (!lastRequest || isApplyingScenario) return;
    const leverId = typeof leverOrId === 'string' ? leverOrId : leverOrId.lever_id;
    const leverTitle = typeof leverOrId === 'string'
      ? leversData?.levers.find((l) => l.lever_id === leverOrId)?.action_title || leverOrId
      : leverOrId.action_title;
    setIsApplyingScenario(true);
    try {
      const updatedRunway = await api.applySurvivalLever(lastRequest, leverId);
      setRunwayResult(updatedRunway);
      setAppliedLeverId(leverId);
      setWhatIfActiveLabel(null);
      showToast(`Đã áp dụng đòn bẩy "${leverTitle}": Runway đạt ${updatedRunway.runway_days} ngày.`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Chưa áp dụng được đòn bẩy vào mô phỏng.', 'error');
    } finally {
      setIsApplyingScenario(false);
    }
  };

  const handleRunWhatIf = async () => {
    if (!lastRequest || isApplyingScenario) return;
    setIsApplyingScenario(true);
    try {
      const salesFactor = Math.max(0.2, 1 - whatIfSalesDropPct / 100);
      const fixedFactor = Math.max(0.2, 1 - whatIfFixedCutPct / 100);
      const whatIfReq: RunwayComputeRequest = {
        ...lastRequest,
        fixed_costs: (lastRequest.fixed_costs ?? []).map((fc) => ({
          ...fc,
          amount_vnd: Math.max(1, Math.round(fc.amount_vnd * fixedFactor)),
        })),
        purchase_outflows: (lastRequest.purchase_outflows ?? []).map((po) => ({
          ...po,
          day: Math.min(730, Math.max(1, po.day + whatIfDeferDays)),
        })),
        settlement_inflows: (lastRequest.settlement_inflows ?? []).map((inf) => ({
          ...inf,
          day: Math.min(730, Math.max(0, inf.day + whatIfSettlementDelay)),
          amount_vnd: Math.max(0, Math.round(inf.amount_vnd * salesFactor)),
        })),
      };
      const updated = await api.computeRunway(whatIfReq);
      setRunwayResult(updated);
      setAppliedLeverId(null);
      setWhatIfActiveLabel(
        `What-If: Doanh số -${whatIfSalesDropPct}% · Sàn trễ +${whatIfSettlementDelay}d · Lùi NCC +${whatIfDeferDays}d · Cắt định phí -${whatIfFixedCutPct}%`
      );
      showToast(`Kịch bản What-If: Runway mới là ${updated.runway_days} ngày.`, 'info');
    } catch (err: any) {
      showToast(err?.message || 'Lỗi khi chạy mô phỏng What-If.', 'error');
    } finally {
      setIsApplyingScenario(false);
    }
  };

  const handleResetBaseline = async () => {
    if (!lastRequest || isApplyingScenario) return;
    setWhatIfSalesDropPct(0);
    setWhatIfSettlementDelay(0);
    setWhatIfFixedCutPct(0);
    setWhatIfDeferDays(0);
    setIsApplyingScenario(true);
    try {
      const base = await api.computeRunway(lastRequest);
      setRunwayResult(base);
      setAppliedLeverId(null);
      setWhatIfActiveLabel(null);
      showToast('Đã khôi phục biểu đồ về kịch bản cơ sở.', 'info');
    } catch (err: any) {
      showToast(err?.message || 'Không thể khôi phục kịch bản cơ sở.', 'error');
    } finally {
      setIsApplyingScenario(false);
    }
  };

  const handleRunSimulation = async () => {
    if (!canRunSimulation || !businessContext) {
      showToast('Hãy thiết lập bối cảnh tài chính hoặc bấm "Chạy thử kịch bản mẫu".', 'warning');
      return;
    }

    const req: RunwayComputeRequest = {
      initial_cash_vnd: businessContext.initial_cash_vnd,
      min_reserve_vnd: businessContext.min_reserve_vnd,
      fixed_costs: fixedCosts,
      purchase_outflows: purchaseOutflows,
      settlement_inflows: businessContext.expected_inflows.map((inflow) => ({
        day: inflow.day,
        amount_vnd: inflow.amount_vnd,
        label: inflow.description || 'Khoản thu dự kiến',
        recurs_monthly: inflow.recurs_monthly,
      })),
      platform_settlement_delay_days: businessContext.platform_settlement_delay_days,
      simulation_days: 365,
    };

    await executeSimulation(req, false);
  };

  const handleRunSampleSimulation = async () => {
    setActiveTab('runway');
    await executeSimulation(SAMPLE_SURVIVAL_REQUEST, true);
  };

  const handleSyncQuoteToCashflow = async (quoteIdToSync?: string) => {
    const targetId = quoteIdToSync ?? selectedQuoteId;
    const targetQuote =
      savedQuotes.find((q) => q.quote_id === targetId) ??
      (activeQuote?.quote_id === targetId ? activeQuote : undefined) ??
      linkedQuote;
    if (!targetQuote) {
      showToast('Chưa tìm thấy báo giá để đồng bộ vào dòng tiền.', 'warning');
      return;
    }

    const mappedOutflows = targetQuote.payment_schedule
      .map((p, idx) => ({
        day: Math.max(1, Number(p.day || 1)),
        amount_vnd: Number(p.amount_vnd || 0),
        label: `${targetQuote.product_name} [${targetQuote.sku}] (${p.label || `Đợt ${idx + 1}`})`,
        quote_id: targetQuote.quote_id,
        cost_category: 'inventory',
      }))
      .filter((p) => p.amount_vnd > 0);

    // Upsert by quote_id / SKU so existing supplier outflows from other quotes are preserved
    const existingOutflows = businessContext?.purchase_outflows ?? [];
    const preservedOutflows = existingOutflows.filter((po) => {
      if (po.quote_id && po.quote_id === targetQuote.quote_id) return false;
      if (!po.quote_id && po.label) {
        if (po.label.startsWith(`${targetQuote.product_name} (`) || po.label.includes(`[${targetQuote.sku}]`)) {
          return false;
        }
      }
      return true;
    });
    const mergedOutflows = [...preservedOutflows, ...mappedOutflows];

    const initCash = businessContext?.initial_cash_vnd ?? SAMPLE_SURVIVAL_REQUEST.initial_cash_vnd;
    const minRes = businessContext?.min_reserve_vnd ?? SAMPLE_SURVIVAL_REQUEST.min_reserve_vnd;
    const activeFixed = fixedCosts.length > 0 ? fixedCosts : SAMPLE_SURVIVAL_REQUEST.fixed_costs ?? [];
    const activeInflows =
      businessContext && businessContext.expected_inflows.length > 0
        ? businessContext.expected_inflows.map((inf) => ({
            day: inf.day,
            amount_vnd: inf.amount_vnd,
            label: inf.description || 'Khoản thu dự kiến',
            recurs_monthly: inf.recurs_monthly,
          }))
        : SAMPLE_SURVIVAL_REQUEST.settlement_inflows ?? [];

    try {
      const updatedCtx = await api.saveBusinessContext({
        initial_cash_vnd: initCash,
        min_reserve_vnd: minRes,
        fixed_costs: activeFixed,
        purchase_outflows: mergedOutflows,
        expected_inflows: activeInflows.map((inf) => ({
          day: inf.day,
          amount_vnd: inf.amount_vnd,
          description: inf.label,
          is_realized: true,
          recurs_monthly: inf.recurs_monthly,
        })),
        short_term_loan_rate_annual: businessContext?.short_term_loan_rate_annual ?? 0.12,
        platform_settlement_delay_days: businessContext?.platform_settlement_delay_days ?? 7,
        target_retail_price_vnd: businessContext?.target_retail_price_vnd,
      });
      onContextUpdated?.(updatedCtx);
      showToast(`Đã cập nhật lịch chi "${targetQuote.sku}" vào Runway (giữ nguyên ${preservedOutflows.length} khoản chi NCC khác).`, 'success');
    } catch {
      // Nếu chế độ khách chưa lưu được DB thì vẫn chạy mô phỏng trực tiếp trên UI
    }

    setActiveTab('runway');
    await executeSimulation(
      {
        initial_cash_vnd: initCash,
        min_reserve_vnd: minRes,
        fixed_costs: activeFixed,
        purchase_outflows: mergedOutflows,
        settlement_inflows: activeInflows,
        platform_settlement_delay_days: businessContext?.platform_settlement_delay_days ?? 7,
        simulation_days: 365,
      },
      false,
    );
  };

  const handlePushMarginToRunway = async (payload: {
    sku: string;
    productName: string;
    dailyUnits: number;
    netInflowPerUnitVnd: number;
  }) => {
    const settlementDelay = Math.max(1, businessContext?.platform_settlement_delay_days ?? 7);
    const weeklyAmount = Math.max(1, Math.round(payload.dailyUnits * 7 * payload.netInflowPerUnitVnd));
    const inflowTag = `Thu thuần ${payload.sku} (${payload.dailyUnits} đơn/ngày)`;
    const existingInflows = (businessContext?.expected_inflows ?? []).filter(
      (inf) => !inf.description?.startsWith(`Thu thuần ${payload.sku} (`),
    );
    const generatedInflows = [0, 7, 14, 21].map((offset, idx) => ({
      day: Math.min(365, settlementDelay + offset),
      amount_vnd: weeklyAmount,
      description: `${inflowTag} · Tuần ${idx + 1}`,
      is_realized: false,
      recurs_monthly: idx === 0,
    }));
    const mergedInflows = [...existingInflows, ...generatedInflows].slice(0, 100);

    const initCash = businessContext?.initial_cash_vnd ?? SAMPLE_SURVIVAL_REQUEST.initial_cash_vnd;
    const minRes = businessContext?.min_reserve_vnd ?? SAMPLE_SURVIVAL_REQUEST.min_reserve_vnd;
    const activeFixed = fixedCosts.length > 0 ? fixedCosts : SAMPLE_SURVIVAL_REQUEST.fixed_costs ?? [];
    const activeOutflows = purchaseOutflows.length > 0 ? purchaseOutflows : SAMPLE_SURVIVAL_REQUEST.purchase_outflows ?? [];

    try {
      const updatedCtx = await api.saveBusinessContext({
        initial_cash_vnd: initCash,
        min_reserve_vnd: minRes,
        fixed_costs: activeFixed,
        purchase_outflows: activeOutflows,
        expected_inflows: mergedInflows,
        short_term_loan_rate_annual: businessContext?.short_term_loan_rate_annual ?? 0.12,
        platform_settlement_delay_days: settlementDelay,
        target_retail_price_vnd: businessContext?.target_retail_price_vnd,
      });
      onContextUpdated?.(updatedCtx);
      showToast(`Đã đẩy dòng thu thuần ${formatVnd(weeklyAmount)}/tuần từ "${payload.sku}" sang Runway!`, 'success');
    } catch {
      showToast(`Đã tạo mô phỏng dòng thu thuần từ "${payload.sku}" trên Runway.`, 'info');
    }

    setActiveTab('runway');
    await executeSimulation(
      {
        initial_cash_vnd: initCash,
        min_reserve_vnd: minRes,
        fixed_costs: activeFixed,
        purchase_outflows: activeOutflows,
        settlement_inflows: mergedInflows.map((inf) => ({
          day: inf.day,
          amount_vnd: inf.amount_vnd,
          label: inf.description || 'Khoản thu dự kiến',
          recurs_monthly: inf.recurs_monthly,
        })),
        platform_settlement_delay_days: settlementDelay,
        simulation_days: 365,
      },
      false,
    );
  };

  const activeReserve = isSampleMode
    ? SAMPLE_SURVIVAL_REQUEST.min_reserve_vnd
    : businessContext?.min_reserve_vnd;
  const activeInitialCash = isSampleMode
    ? SAMPLE_SURVIVAL_REQUEST.initial_cash_vnd
    : businessContext?.initial_cash_vnd;

  const subTabs: Array<{
    id: SurvivalSubTab;
    label: string;
    icon: typeof Activity;
  }> = [
    { id: 'runway', label: '01. Runway & Cú sốc', icon: Activity },
    { id: 'settlement', label: '02. Đối soát sàn & CNY', icon: FileSpreadsheet },
    { id: 'ccc', label: '03. Vòng quay CCC & Lịch', icon: RefreshCw },
    { id: 'margin', label: '04. Biên thực (True Margin)', icon: PieChart },
  ];

  return (
    <div className="min-w-0 max-w-full space-y-5 overflow-x-hidden">
      {/* 1. Header & Quick Survival KPI Strip */}
      <div className="survival-assumptions min-w-0 max-w-full space-y-4 overflow-hidden border p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span
              className={`mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl border ${
                canRunSimulation || isSampleMode
                  ? 'border-primary/25 bg-primary/10 text-primary'
                  : 'border-warning/25 bg-warning/10 text-warning'
              }`}
            >
              <HeartPulse className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
                  RADAR SINH TỒN · CẢNH BÁO THANH KHOẢN
                </p>
                {isSampleMode && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-warning/30 bg-warning/10 px-2.5 py-0.5 text-[11px] font-semibold text-warning">
                    Đang xem kịch bản mẫu giả định
                  </span>
                )}
              </div>
              <h2 className="text-base font-bold text-fg sm:text-lg">
                {canRunSimulation
                  ? 'Mô phỏng từ dữ liệu tài chính thực tế của doanh nghiệp'
                  : isSampleMode
                  ? 'Mô phỏng thử nghiệm trên kịch bản mẫu TMĐT (120 triệu VND)'
                  : 'Thiết lập dữ liệu thu/chi hoặc chạy thử ngay trên kịch bản mẫu'}
              </h2>
              <p className="text-xs leading-relaxed text-muted sm:text-sm">
                {canRunSimulation
                  ? 'Hệ thống tự động đo Runway, thử tải cú sốc doanh thu và đề xuất đòn bẩy giữ tiền mặt an toàn.'
                  : 'Bạn có thể mở Bối cảnh tài chính để nhập số liệu thật, hoặc bấm "Chạy thử kịch bản mẫu" để trải nghiệm toàn bộ biểu đồ ngay.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenFinance && (
              <Button
                variant="secondary"
                size="sm"
                onClick={onOpenFinance}
                leftIcon={<Wallet className="size-4" />}
              >
                Bối cảnh tài chính
              </Button>
            )}
            {canRunSimulation ? (
              <Button
                variant="primary"
                size="sm"
                onClick={handleRunSimulation}
                isLoading={isLoading}
                leftIcon={<RefreshCw className={`size-4 ${isLoading ? 'animate-spin' : ''}`} />}
              >
                {isLoading ? 'Đang mô phỏng…' : 'Cập nhật mô phỏng'}
              </Button>
            ) : (
              <Button
                variant="primary"
                size="sm"
                onClick={handleRunSampleSimulation}
                isLoading={isLoading}
                leftIcon={<Sparkles className="size-4" />}
              >
                {isLoading ? 'Đang chạy mẫu…' : isSampleMode ? 'Chạy lại kịch bản mẫu' : 'Chạy thử kịch bản mẫu'}
              </Button>
            )}
          </div>
        </div>

        {/* 4 Summary KPI Tiles */}
        {(uniqueSavedQuotes.length > 0 || linkedQuote) && (
          <div className="flex min-w-0 max-w-full flex-col gap-2.5 rounded-xl border border-primary/25 bg-primary/5 px-3.5 py-2.5 text-xs sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="flex min-w-0 max-w-full flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2">
              <span className="shrink-0 font-semibold text-primary">Liên kết Báo giá vào Dòng tiền:</span>
              {uniqueSavedQuotes.length > 0 ? (
                <select
                  aria-label="Chọn báo giá để đồng bộ vào dòng tiền sinh tồn"
                  value={selectedQuoteId}
                  onChange={(e) => {
                    setSelectedQuoteId(e.target.value);
                    void handleSyncQuoteToCashflow(e.target.value);
                  }}
                  className="w-full max-w-full min-w-0 rounded-control border border-primary/30 bg-surface px-2.5 py-1 text-xs font-medium text-fg sm:w-auto sm:min-w-[34rem] sm:max-w-[44rem]"
                >
                  {uniqueSavedQuotes.map((sq) => {
                    const label = `${sq.product_name} (${sq.sku}) · ${formatVnd(sq.total_payment_vnd ?? sq.quantity * sq.base_unit_price_vnd)} (${sq.payment_schedule.length} đợt)`;
                    return (
                      <option key={sq.quote_id} value={sq.quote_id} title={`${label} · ${sq.quote_id}`}>
                        {label} · {sq.quote_id}
                      </option>
                    );
                  })}
                </select>
              ) : (
                <span className="truncate font-medium text-fg">
                  {linkedQuote?.product_name} ({linkedQuote?.sku})
                </span>
              )}
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleSyncQuoteToCashflow()}
              disabled={isLoading}
            >
              Đồng bộ lịch thanh toán Báo giá vào Runway
            </Button>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2.5 border-t border-border/70 pt-3.5 lg:grid-cols-4">
          <div className="rounded-xl border border-border/80 bg-surface/85 px-3 py-2.5">
            <span className="block text-[11px] font-medium text-muted">Tiền mặt đầu kỳ</span>
            <strong className="mt-0.5 block font-display text-sm font-bold tabular-nums text-fg sm:text-base">
              {activeInitialCash != null ? formatCompactVnd(activeInitialCash) : 'Chưa thiết lập'}
            </strong>
          </div>
          <div className="rounded-xl border border-border/80 bg-surface/85 px-3 py-2.5">
            <span className="block text-[11px] font-medium text-muted">Ngưỡng dự phòng</span>
            <strong className="mt-0.5 block font-display text-sm font-bold tabular-nums text-fg sm:text-base">
              {activeReserve != null ? formatCompactVnd(activeReserve) : 'Chưa thiết lập'}
            </strong>
          </div>
          <div className="rounded-xl border border-border/80 bg-surface/85 px-3 py-2.5">
            <span className="block text-[11px] font-medium text-muted">Luồng thu / chi</span>
            <strong className="mt-0.5 block text-sm font-semibold text-fg">
              {isSampleMode
                ? '3 thu · 2 cố định · 2 đợt chi'
                : businessContext
                ? `${businessContext.expected_inflows.length} thu · ${fixedCosts.length} cố định · ${purchaseOutflows.length} chi`
                : '0 khoản đã nhập'}
            </strong>
          </div>
          <div className="rounded-xl border border-border/80 bg-surface/85 px-3 py-2.5">
            <span className="block text-[11px] font-medium text-muted">Độ dài sống sót (Runway)</span>
            <strong
              className={`mt-0.5 flex items-center gap-1.5 font-display text-sm font-bold tabular-nums sm:text-base ${
                !runwayResult
                  ? 'text-muted'
                  : runwayResult.runway_days < 30
                  ? 'text-danger'
                  : runwayResult.runway_days < 90
                  ? 'text-warning'
                  : 'text-success'
              }`}
            >
              {runwayResult ? (
                <>
                  <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
                  <span>{runwayResult.runway_days} ngày ({runwayResult.runway_months.toFixed(1)} tháng)</span>
                </>
              ) : (
                'Chờ mô phỏng'
              )}
            </strong>
          </div>
        </div>
      </div>

      {/* 2. Sub-tabs Navigation */}
      <div
        role="group"
        aria-label="Công cụ quản lý dòng tiền"
        className="survival-tabs grid min-w-0 max-w-full grid-cols-1 gap-1.5 border border-border p-1.5 text-xs font-semibold sm:grid-cols-2 xl:grid-cols-4"
      >
        {subTabs.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              aria-pressed={isActive}
              className={`flex min-h-10 min-w-0 items-center gap-2 rounded-xl px-3 py-1.5 text-left transition-all duration-150 ${
                isActive
                  ? 'bg-gradient-to-r from-[#6935D3] to-[#7C4DFF] text-white shadow-sm'
                  : 'text-muted hover:bg-primary/10 hover:text-fg'
              }`}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </div>

      {/* 3. Sub-tab Content */}
      {activeTab === 'runway' && (
        <div className="survival-runway-content space-y-5">
          {runwayResult && (
            <ProactiveCfoBanner
              initialCashVnd={activeInitialCash}
              minReserveVnd={activeReserve}
              morphosStatus={
                runwayResult.runway_days < 45
                  ? 'REJECTED'
                  : !runwayResult.survived_full_period
                  ? 'CONDITIONAL'
                  : undefined
              }
              endingCashBalanceVnd={
                runwayResult.monthly_snapshots[runwayResult.monthly_snapshots.length - 1]
                  ?.closing_balance_vnd
              }
            />
          )}

          {/* AI Survival Triage & Priority Action Plan */}
          {survivalBrief && (
            <Card
              className={`border ${
                survivalBrief.risk_level === 'CRITICAL'
                  ? 'border-danger/35 bg-danger/[0.04]'
                  : survivalBrief.risk_level === 'WARNING'
                  ? 'border-warning/35 bg-warning/[0.04]'
                  : 'border-success/35 bg-success/[0.04]'
              } space-y-3`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border/70 pb-3">
                <div className="flex items-start gap-2.5">
                  <span
                    className={`grid size-9 shrink-0 place-items-center rounded-xl ${
                      survivalBrief.risk_level === 'CRITICAL'
                        ? 'bg-danger/15 text-danger'
                        : survivalBrief.risk_level === 'WARNING'
                        ? 'bg-warning/15 text-warning'
                        : 'bg-success/15 text-success'
                    }`}
                  >
                    {survivalBrief.risk_level === 'HEALTHY' ? (
                      <CheckCircle2 className="size-5" />
                    ) : (
                      <AlertTriangle className="size-5" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                        Chẩn đoán AI Radar Sinh tồn
                      </span>
                      <span className="rounded-full border border-border bg-surface px-2 py-0.5 text-[10px] font-semibold text-muted">
                        {survivalBrief.mode === 'gemini_live' ? 'Gemini Live + Engine' : 'Engine Tất định'}
                      </span>
                    </div>
                    <h3 className="mt-0.5 text-sm font-bold text-fg">{survivalBrief.headline}</h3>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(appliedLeverId || whatIfActiveLabel) && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={isApplyingScenario}
                      onClick={() => void handleResetBaseline()}
                    >
                      Khôi phục Cơ sở
                    </Button>
                  )}
                  {survivalBrief.recommended_lever_id && appliedLeverId !== survivalBrief.recommended_lever_id && (
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={isApplyingScenario}
                      onClick={() => void handleApplyLever(survivalBrief.recommended_lever_id!)}
                      leftIcon={<Sparkles className="size-3.5" />}
                    >
                      Áp dụng Đòn bẩy #1 ngay
                    </Button>
                  )}
                </div>
              </div>

              {(appliedLeverId || whatIfActiveLabel) && (
                <div className="rounded-xl border border-primary/30 bg-primary/10 px-3 py-2 text-xs font-medium text-primary">
                  Đang xem kịch bản thử nghiệm: <strong>{whatIfActiveLabel || appliedLeverId}</strong>
                </div>
              )}

              <div className="text-sm leading-relaxed text-fg">
                <AnalysisText text={survivalBrief.executive_summary} />
              </div>

              {survivalBrief.priority_actions.length > 0 && (
                <ul className={`grid gap-2 text-xs ${survivalBrief.priority_actions.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
                  {survivalBrief.priority_actions.map((act, idx) => (
                    <li key={idx} className="rounded-xl border border-border bg-surface/90 p-2.5 leading-relaxed text-fg">
                      {act}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}

          {/* Interactive Multi-Variable What-If Stress Lab */}
          {lastRequest && (
            <Card className="border-border bg-surface space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="size-4 text-primary" />
                  <h3 className="text-sm font-semibold text-fg">Phòng Thử tải What-If Đa Biến</h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={isApplyingScenario}
                    onClick={() => void handleResetBaseline()}
                  >
                    Đặt lại 0
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    isLoading={isApplyingScenario}
                    onClick={() => void handleRunWhatIf()}
                  >
                    Chạy thử What-If
                  </Button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                <label className="grid gap-1 rounded-xl border border-border bg-surface-2 p-2.5">
                  <span className="flex justify-between text-muted">
                    <span>Giảm doanh số</span>
                    <strong className="font-mono text-danger">-{whatIfSalesDropPct}%</strong>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={50}
                    step={5}
                    value={whatIfSalesDropPct}
                    onChange={(e) => setWhatIfSalesDropPct(Number(e.target.value))}
                    className="accent-primary"
                  />
                </label>

                <label className="grid gap-1 rounded-xl border border-border bg-surface-2 p-2.5">
                  <span className="flex justify-between text-muted">
                    <span>Sàn giam tiền thêm</span>
                    <strong className="font-mono text-warning">+{whatIfSettlementDelay} ngày</strong>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={30}
                    step={3}
                    value={whatIfSettlementDelay}
                    onChange={(e) => setWhatIfSettlementDelay(Number(e.target.value))}
                    className="accent-primary"
                  />
                </label>

                <label className="grid gap-1 rounded-xl border border-border bg-surface-2 p-2.5">
                  <span className="flex justify-between text-muted">
                    <span>Lùi hạn trả NCC</span>
                    <strong className="font-mono text-success">+{whatIfDeferDays} ngày</strong>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={30}
                    step={5}
                    value={whatIfDeferDays}
                    onChange={(e) => setWhatIfDeferDays(Number(e.target.value))}
                    className="accent-primary"
                  />
                </label>

                <label className="grid gap-1 rounded-xl border border-border bg-surface-2 p-2.5">
                  <span className="flex justify-between text-muted">
                    <span>Cắt định phí vận hành</span>
                    <strong className="font-mono text-success">-{whatIfFixedCutPct}%</strong>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    step={5}
                    value={whatIfFixedCutPct}
                    onChange={(e) => setWhatIfFixedCutPct(Number(e.target.value))}
                    className="accent-primary"
                  />
                </label>
              </div>
            </Card>
          )}

          <RunwayGauge
            result={runwayResult}
            isLoading={isLoading}
            minReserveVnd={activeReserve}
            shocks={shockMatrix?.shocks}
            levers={leversData?.levers}
          />
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            <ShockMatrixPanel matrix={shockMatrix} isLoading={isLoading} />
            <SurvivalLeversPanel
              leversData={leversData}
              isLoading={isLoading}
              onApplyLever={(lv) => void handleApplyLever(lv)}
              appliedLeverId={appliedLeverId}
            />
          </div>
          {!runwayResult && !isLoading && (
            <Card className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-primary/20 bg-primary/[0.04] p-4">
              <p className="text-sm text-muted">
                Muốn xem ngay biểu đồ Runway, Ma trận cú sốc và Đòn bẩy dòng tiền hoạt động ra sao?
              </p>
              <Button
                variant="primary"
                size="sm"
                onClick={handleRunSampleSimulation}
                leftIcon={<Sparkles className="size-4" />}
              >
                Chạy thử kịch bản mẫu ({formatVnd(SAMPLE_SURVIVAL_REQUEST.initial_cash_vnd)})
              </Button>
            </Card>
          )}
        </div>
      )}

      {activeTab === 'settlement' && (
        <SettlementImportPanel
          onImportSuccess={() => {
            api.getBusinessContext().then((ctx) => {
              if (ctx) onContextUpdated?.(ctx);
            }).catch(() => {});
            void handleRunSimulation();
          }}
        />
      )}

      {activeTab === 'ccc' && (
        <div className="space-y-6">
          <CccCalculatorPanel />
          <RemindersCalendarPanel />
        </div>
      )}

      {activeTab === 'margin' && (
        <TrueMarginPanel onSendNetInflowToRunway={(payload) => void handlePushMarginToRunway(payload)} />
      )}
    </div>
  );
}
