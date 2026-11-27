import React, { useState, useEffect } from 'react';
import {
  Activity,
  FileSpreadsheet,
  HeartPulse,
  PieChart,
  RefreshCw,
} from 'lucide-react';
import { Button } from '../common';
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
import type { RunwayResult, ShockMatrixResponse, SurvivalLeversResponse, BusinessContextResponse } from '../../types';

interface SurvivalHubProps {
  businessContext?: BusinessContextResponse | null;
}

type SurvivalSubTab = 'runway' | 'settlement' | 'ccc' | 'margin';

export function SurvivalHub({ businessContext }: SurvivalHubProps) {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<SurvivalSubTab>('runway');
  const [isLoading, setIsLoading] = useState(false);

  const [runwayResult, setRunwayResult] = useState<RunwayResult | null>(null);
  const [shockMatrix, setShockMatrix] = useState<ShockMatrixResponse | null>(null);
  const [leversData, setLeversData] = useState<SurvivalLeversResponse | null>(null);
  const fixedCosts = businessContext?.fixed_costs ?? [];
  const purchaseOutflows = businessContext?.purchase_outflows ?? [];
  const hasOutflowAssumptions = Boolean(
    businessContext &&
    (fixedCosts.length > 0 || purchaseOutflows.length > 0),
  );
  const canRunSimulation = Boolean(
    businessContext &&
    businessContext.expected_inflows.length > 0 &&
    hasOutflowAssumptions,
  );

  // Run only when the user has configured cash and at least one expected inflow.
  useEffect(() => {
    if (canRunSimulation) {
      void handleRunSimulation();
    } else {
      setRunwayResult(null);
      setShockMatrix(null);
      setLeversData(null);
    }
  }, [businessContext]);

  const handleRunSimulation = async () => {
    if (!canRunSimulation || !businessContext) {
      showToast('Hãy thiết lập bối cảnh tài chính và thêm khoản thu dự kiến trước.', 'error');
      return;
    }

    setIsLoading(true);
    try {
      const initialCash = businessContext.initial_cash_vnd;
      const minReserve = businessContext.min_reserve_vnd;

      const inflows = businessContext.expected_inflows.map(inflow => ({
        day: inflow.day,
        amount_vnd: inflow.amount_vnd,
        label: inflow.description || 'Khoản thu dự kiến',
      }));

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
      showToast(
        err instanceof Error ? `Không chạy được mô phỏng: ${err.message}` : 'Không chạy được mô phỏng sinh tồn.',
        'error',
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Keep the page title in the global workspace header; use this row for status and action. */}
      <div className={`survival-assumptions flex flex-col gap-3 rounded-card border p-4 sm:flex-row sm:items-start sm:justify-between ${
        canRunSimulation ? 'border-primary/20 bg-primary/5' : 'border-warning/25 bg-warning/5'
      }`}>
        <div className="flex min-w-0 items-start gap-3">
          <span className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-control border ${
            canRunSimulation ? 'border-primary/20 bg-primary/10 text-primary' : 'border-warning/20 bg-warning/10 text-warning'
          }`}>
            <HeartPulse className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-1.5">
            <p className="text-sm font-semibold text-fg">
              {canRunSimulation ? 'Mô phỏng từ dữ liệu của doanh nghiệp' : 'Cần hoàn thiện dữ liệu thu và chi'}
            </p>
            <p className="text-sm leading-relaxed text-muted">
              Không tự chèn số liệu chi mẫu. Khai báo khoản thu, chi phí vận hành và các đợt thanh toán trong Bối cảnh tài chính trước khi chạy để kết quả có ý nghĩa.
            </p>
            {businessContext && (
              <p className="text-caption text-muted">
                {businessContext.expected_inflows.length} khoản thu · {fixedCosts.length} chi phí vận hành · {purchaseOutflows.length} đợt thanh toán
              </p>
            )}
          </div>
        </div>
        <Button
          variant="primary"
          onClick={handleRunSimulation}
          disabled={isLoading || !canRunSimulation}
          disabledTooltip={!businessContext
            ? 'Thiết lập bối cảnh tài chính trước khi chạy mô phỏng.'
            : !businessContext.expected_inflows.length
              ? 'Thêm ít nhất một khoản thu dự kiến vào bối cảnh tài chính.'
              : 'Thêm ít nhất một chi phí vận hành hoặc đợt thanh toán nhà cung cấp.'}
          leftIcon={<RefreshCw className={`size-4 ${isLoading ? 'animate-spin' : ''}`} />}
          className="shrink-0 self-start sm:self-center"
        >
          {isLoading ? 'Đang mô phỏng…' : canRunSimulation ? 'Cập nhật mô phỏng' : 'Bổ sung dữ liệu'}
        </Button>
      </div>

      {/* 2. Sub-tabs Navigation */}
      <div role="group" aria-label="Công cụ quản lý dòng tiền" className="survival-tabs flex min-w-0 gap-1 overflow-x-auto rounded-card border border-border bg-surface-2/60 p-1.5 text-xs font-semibold">
        <button
          type="button"
          onClick={() => setActiveTab('runway')}
          aria-pressed={activeTab === 'runway'}
          className={`flex min-h-10 min-w-max shrink-0 items-center gap-2 rounded-control px-3 transition-colors duration-150 ${
            activeTab === 'runway'
              ? 'bg-surface text-primary shadow-sm ring-1 ring-border'
              : 'text-muted hover:bg-surface hover:text-fg'
          }`}
        >
          <Activity className="size-4" aria-hidden="true" />
          Runway, Cú sốc & Đòn bẩy
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('settlement')}
          aria-pressed={activeTab === 'settlement'}
          className={`flex min-h-10 min-w-max shrink-0 items-center gap-2 rounded-control px-3 transition-colors duration-150 ${
            activeTab === 'settlement'
              ? 'bg-surface text-primary shadow-sm ring-1 ring-border'
              : 'text-muted hover:bg-surface hover:text-fg'
          }`}
        >
          <FileSpreadsheet className="size-4" aria-hidden="true" />
          Đối soát sàn & Ngoại tệ
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('ccc')}
          aria-pressed={activeTab === 'ccc'}
          className={`flex min-h-10 min-w-max shrink-0 items-center gap-2 rounded-control px-3 transition-colors duration-150 ${
            activeTab === 'ccc'
              ? 'bg-surface text-primary shadow-sm ring-1 ring-border'
              : 'text-muted hover:bg-surface hover:text-fg'
          }`}
        >
          <RefreshCw className="size-4" aria-hidden="true" />
          Vòng quay tiền (CCC) & Lịch nhắc
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('margin')}
          aria-pressed={activeTab === 'margin'}
          className={`flex min-h-10 min-w-max shrink-0 items-center gap-2 rounded-control px-3 transition-colors duration-150 ${
            activeTab === 'margin'
              ? 'bg-surface text-primary shadow-sm ring-1 ring-border'
              : 'text-muted hover:bg-surface hover:text-fg'
          }`}
        >
          <PieChart className="size-4" aria-hidden="true" />
          Biên lợi nhuận thực tế (True Margin)
        </button>
      </div>

      {/* 3. Sub-tab Content */}
      {activeTab === 'runway' && (
        <div className="survival-runway-content space-y-5">
          {runwayResult && (
            <ProactiveCfoBanner
              initialCashVnd={businessContext?.initial_cash_vnd}
              minReserveVnd={businessContext?.min_reserve_vnd}
              endingCashBalanceVnd={runwayResult.monthly_snapshots[runwayResult.monthly_snapshots.length - 1]?.closing_balance_vnd}
            />
          )}
          <RunwayGauge result={runwayResult} isLoading={isLoading} minReserveVnd={businessContext?.min_reserve_vnd} />
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            <ShockMatrixPanel matrix={shockMatrix} isLoading={isLoading} />
            <SurvivalLeversPanel leversData={leversData} isLoading={isLoading} />
          </div>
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
