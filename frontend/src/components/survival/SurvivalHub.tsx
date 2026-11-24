import React, { useState, useEffect } from 'react';
import {
  Activity,
  AlertTriangle,
  Compass,
  FileSpreadsheet,
  Flame,
  HeartPulse,
  PieChart,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { Card, Button } from '../common';
import { RunwayGauge } from './RunwayGauge';
import { ShockMatrixPanel } from './ShockMatrixPanel';
import { SurvivalLeversPanel } from './SurvivalLeversPanel';
import { SettlementImportPanel } from './SettlementImportPanel';
import { CccCalculatorPanel } from './CccCalculatorPanel';
import { RemindersCalendarPanel } from './RemindersCalendarPanel';
import { TrueMarginPanel } from './TrueMarginPanel';
import { ProactiveCfoBanner } from '../common/ProactiveCfoBanner';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { formatVnd } from '../../utils/formatters';
import type { RunwayResult, ShockMatrixResponse, SurvivalLeversResponse, BusinessContextResponse } from '../../types';

interface SurvivalHubProps {
  businessContext?: BusinessContextResponse | null;
  onOpenFinance?: () => void;
}

type SurvivalSubTab = 'runway' | 'settlement' | 'ccc' | 'margin';

export function SurvivalHub({ businessContext, onOpenFinance }: SurvivalHubProps) {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<SurvivalSubTab>('runway');
  const [isLoading, setIsLoading] = useState(false);

  const [runwayResult, setRunwayResult] = useState<RunwayResult | null>(null);
  const [shockMatrix, setShockMatrix] = useState<ShockMatrixResponse | null>(null);
  const [leversData, setLeversData] = useState<SurvivalLeversResponse | null>(null);

  // Auto load or run simulation on mount
  useEffect(() => {
    void handleRunSimulation();
  }, [businessContext]);

  const handleRunSimulation = async () => {
    setIsLoading(true);
    try {
      const initialCash = businessContext?.initial_cash_vnd ?? 65000000;
      const minReserve = businessContext?.min_reserve_vnd ?? 15000000;

      // Extract existing inflows and fixed costs
      let fixedCosts: any[] = [];
      let inflows: any[] = [];
      if (businessContext?.expected_inflows && businessContext.expected_inflows.length > 0) {
        inflows = businessContext.expected_inflows.map(inf => ({
          day: inf.day,
          amount_vnd: inf.amount_vnd,
          label: (inf as any).label || inf.description || 'Khoản thu dự kiến',
        }));
      }

      // Default sample if empty
      if (!fixedCosts.length) {
        fixedCosts = [
          { day: 5, amount_vnd: 8000000, label: 'Lương nhân viên đóng gói', recurs_monthly: true },
          { day: 15, amount_vnd: 5000000, label: 'Thuê kho bãi', recurs_monthly: true },
          { day: 25, amount_vnd: 2000000, label: 'Phần mềm & viễn thông', recurs_monthly: true },
        ];
      }

      if (!inflows.length) {
        inflows = [
          { day: 7, amount_vnd: 22000000, label: 'Đối soát Shopee đợt 1' },
          { day: 14, amount_vnd: 18000000, label: 'Đối soát Shopee đợt 2' },
          { day: 21, amount_vnd: 25000000, label: 'Đối soát TikTok Shop' },
          { day: 28, amount_vnd: 20000000, label: 'Đối soát Shopee đợt 3' },
        ];
      }

      const purchaseOutflows = [
        { day: 10, amount_vnd: 35000000, label: 'Thanh toán đợt 1 đơn hàng xưởng' },
        { day: 40, amount_vnd: 40000000, label: 'Thanh toán đợt 2 đơn hàng xưởng' },
      ];

      const req = {
        initial_cash_vnd: initialCash,
        min_reserve_vnd: minReserve,
        fixed_costs: fixedCosts,
        purchase_outflows: purchaseOutflows,
        settlement_inflows: inflows,
        simulation_days: 365,
      };

      const [runway, shocks, levers] = await Promise.all([
        api.computeRunway(req),
        api.runShockMatrix(req),
        api.evaluateSurvivalLevers(req),
      ]);

      setRunwayResult(runway);
      setShockMatrix(shocks);
      setLeversData(levers);
      showToast('Đã cập nhật mô phỏng Radar Sinh tồn!', 'success');
    } catch (err: any) {
      showToast('Lỗi chạy mô phỏng sinh tồn', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Header Banner */}
      <div className="flex flex-col gap-4 rounded-2xl border border-primary/25 bg-gradient-to-r from-primary/10 via-surface-2/80 to-surface p-6 shadow-card sm:flex-row sm:items-center sm:justify-between transition-all duration-200">
        <div className="flex items-center gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-gradient-to-tr from-primary to-primary-hover text-white shadow-md">
            <HeartPulse className="size-6" />
          </span>
          <div>
            <h2 className="text-h2 font-bold text-fg">Radar Sinh tồn & Dòng tiền Doanh nghiệp</h2>
            <p className="text-sm text-muted mt-0.5">
              Đồng hành cùng SME/TMĐT: Trả lời 3 câu hỏi sinh tồn tối thượng bằng toán học MORPHOS thực tế.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onOpenFinance && (
            <Button variant="secondary" onClick={onOpenFinance}>
              Bối cảnh tài chính
            </Button>
          )}
          <Button
            variant="primary"
            onClick={handleRunSimulation}
            disabled={isLoading}
            leftIcon={<RefreshCw className={`size-4 ${isLoading ? 'animate-spin' : ''}`} />}
          >
            {isLoading ? 'Đang mô phỏng…' : 'Chạy lại Radar Sinh tồn'}
          </Button>
        </div>
      </div>

      {/* 2. Sub-tabs Navigation */}
      <div className="flex flex-wrap gap-2 rounded-xl border border-border bg-surface-2/50 p-1.5 text-xs font-semibold">
        <button
          type="button"
          onClick={() => setActiveTab('runway')}
          className={`flex items-center gap-2 rounded-control px-3.5 py-2 transition-all duration-150 active:scale-95 ${
            activeTab === 'runway'
              ? 'bg-primary text-white shadow-xs'
              : 'text-muted hover:bg-surface hover:text-fg'
          }`}
        >
          <Activity className="size-4" />
          Runway, Cú sốc & Đòn bẩy
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('settlement')}
          className={`flex items-center gap-2 rounded-control px-3.5 py-2 transition-all duration-150 active:scale-95 ${
            activeTab === 'settlement'
              ? 'bg-primary text-white shadow-xs'
              : 'text-muted hover:bg-surface hover:text-fg'
          }`}
        >
          <FileSpreadsheet className="size-4" />
          Đối soát sàn & Ngoại tệ
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('ccc')}
          className={`flex items-center gap-2 rounded-control px-3.5 py-2 transition-all duration-150 active:scale-95 ${
            activeTab === 'ccc'
              ? 'bg-primary text-white shadow-xs'
              : 'text-muted hover:bg-surface hover:text-fg'
          }`}
        >
          <RefreshCw className="size-4" />
          Vòng quay tiền (CCC) & Lịch nhắc
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('margin')}
          className={`flex items-center gap-2 rounded-control px-3.5 py-2 transition-all duration-150 active:scale-95 ${
            activeTab === 'margin'
              ? 'bg-primary text-white shadow-xs'
              : 'text-muted hover:bg-surface hover:text-fg'
          }`}
        >
          <PieChart className="size-4" />
          Biên lợi nhuận thực tế (True Margin)
        </button>
      </div>

      {/* 3. Sub-tab Content */}
      {activeTab === 'runway' && (
        <div className="space-y-6">
          <ProactiveCfoBanner
            initialCashVnd={businessContext?.initial_cash_vnd}
            minReserveVnd={businessContext?.min_reserve_vnd}
            endingCashBalanceVnd={runwayResult?.min_balance_vnd}
          />
          <RunwayGauge result={runwayResult} isLoading={isLoading} />
          <ShockMatrixPanel matrix={shockMatrix} isLoading={isLoading} />
          <SurvivalLeversPanel leversData={leversData} isLoading={isLoading} />
        </div>
      )}

      {activeTab === 'settlement' && (
        <SettlementImportPanel
          onImportSuccess={() => {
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

      {activeTab === 'margin' && <TrueMarginPanel />}
    </div>
  );
}
