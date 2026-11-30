import { useState, useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';
import { chartAxis, chartGrid, ChartTooltip } from '../common/ChartTooltip';
import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { Layers, ArrowUpDown, ShieldAlert, Sparkles } from 'lucide-react';
import { Card } from '../common/Card';
import { formatVnd, formatCompactVnd } from '../../utils/formatters';
import { api } from '../../services/api';
import { MorphosPlan, MorphosEvaluationResponse, StressMatrixResponse } from '../../types';

export function InflowFeasibilityChart({ rawPlanRequest }: { rawPlanRequest: MorphosPlan }) {
  const reduced = useReducedMotion();
  const animation = { isAnimationActive: !reduced, animationDuration: 600, animationEasing: 'ease-out' as const };

  const [realizationRate, setRealizationRate] = useState<number>(100);
  const [delayDays, setDelayDays] = useState<number>(0);
  const [stressData, setStressData] = useState<StressMatrixResponse | null>(null);
  const [isLoadingStress, setIsLoadingStress] = useState<boolean>(false);
  const [matrixError, setMatrixError] = useState(false);
  const stressRequestIdRef = useRef(0);
  const stressRequestRef = useRef<{ key: string; id: number } | null>(null);

  useEffect(() => {
    const requestKey = JSON.stringify(rawPlanRequest);
    if (stressRequestRef.current?.key === requestKey) return;
    const requestId = ++stressRequestIdRef.current;
    stressRequestRef.current = { key: requestKey, id: requestId };
    const fetchMatrix = async () => {
      if (!rawPlanRequest) return;
      setIsLoadingStress(true);
      setMatrixError(false);
      try {
        const res = await api.getStressMatrix(rawPlanRequest);
        if (stressRequestRef.current?.id === requestId) setStressData(res);
      } catch (err) {
        if (stressRequestRef.current?.id === requestId) setMatrixError(true);
      } finally {
        if (stressRequestRef.current?.id === requestId) {
          stressRequestRef.current = null;
          setIsLoadingStress(false);
        }
      }
    };
    void fetchMatrix();
  }, [rawPlanRequest]);

  const [scenario, setScenario] = useState<MorphosEvaluationResponse | null>(null);
  const [scenarioError, setScenarioError] = useState(false);
  const [isEvaluatingScenario, setIsEvaluatingScenario] = useState(false);
  const scenarioRequestIdRef = useRef(0);
  const scenarioRequestRef = useRef<{ key: string; id: number } | null>(null);

  useEffect(() => {
    const scenarioPlan = { ...rawPlanRequest, inflow_realization_rate: realizationRate / 100, inflow_delay_days: delayDays };
    const requestKey = JSON.stringify(scenarioPlan);
    if (scenarioRequestRef.current?.key === requestKey) return;
    const requestId = ++scenarioRequestIdRef.current;
    scenarioRequestRef.current = { key: requestKey, id: requestId };
    setIsEvaluatingScenario(true);
    setScenario(null);
    setScenarioError(false);
    api.evaluateMorphos(scenarioPlan)
      .then(result => { if (scenarioRequestRef.current?.id === requestId) setScenario(result); })
      .catch(() => { if (scenarioRequestRef.current?.id === requestId) setScenarioError(true); })
      .finally(() => {
        if (scenarioRequestRef.current?.id === requestId) {
          scenarioRequestRef.current = null;
          setIsEvaluatingScenario(false);
        }
      });
  }, [rawPlanRequest, realizationRate, delayDays]);

  const chartData = (scenario?.cashflow_timeline ?? []).map(point => ({
    name: 'Ngày ' + point.day + (point.total_outflow_vnd ? ' · Chi' : point.total_inflow_vnd ? ' · Thu' : ''),
    outflowVnd: point.total_outflow_vnd,
    inflowVnd: point.total_inflow_vnd,
    netBalanceVnd: point.closing_balance_vnd,
  }));

  // Ma trận độ nhạy khả thi từ Server (Inflow Realization vs Inflow Delay)
  const rateOptions = [100, 80, 60, 40];
  const delayOptions = [0, 7, 14];

  const selectedScenario = stressData?.grid.find(cell => cell.realization_pct === realizationRate && cell.delay_days === delayDays);

  const getCellData = (r: number, d: number) => {
    if (!stressData) return null;
    return stressData.grid.find((c) => c.realization_pct === r && c.delay_days === d);
  };

  return (
    <Card className="space-y-4">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
        <div>
          <div className="flex items-center space-x-2">
            <span className="p-1.5 rounded-lg bg-primary/10 text-primary">
              <Layers className="w-4 h-4" />
            </span>
            <h2 className="text-h3 font-semibold tracking-tight text-fg">
              Bảng thử tải: thu chậm, thu thiếu
            </h2>
          </div>
          <p className="text-caption text-muted mt-1 leading-relaxed">
            Chọn tỷ lệ và số ngày trễ để xem tiền mặt thay đổi thế nào.
          </p>
        </div>

        {/* Dynamic Sliders Quick Controls */}
        <div className="flex flex-wrap items-center gap-2 text-caption">
          <div className="flex items-center space-x-1.5 bg-bg px-3 py-1.5 rounded-card border border-border">
            <label htmlFor="feasibility-rate-select" className="text-caption text-muted font-medium cursor-pointer">
              Tỷ lệ thu:
            </label>
            <select
              id="feasibility-rate-select"
              aria-label="Chọn tỷ lệ thu hồi tiền hàng"
              value={realizationRate}
              disabled={isEvaluatingScenario}
              onChange={(e) => setRealizationRate(Number(e.target.value))}
              className="bg-transparent font-semibold text-primary focus-ring text-caption cursor-pointer rounded"
            >
              <option value={100} className="bg-surface text-fg">100%</option>
              <option value={80} className="bg-surface text-fg">80%</option>
              <option value={60} className="bg-surface text-fg">60%</option>
              <option value={40} className="bg-surface text-fg">40%</option>
            </select>
          </div>

          <div className="flex items-center space-x-1.5 bg-bg px-3 py-1.5 rounded-card border border-border">
            <label htmlFor="feasibility-delay-select" className="text-caption text-muted font-medium cursor-pointer">
              Trễ ngày:
            </label>
            <select
              id="feasibility-delay-select"
              aria-label="Chọn số ngày chậm trễ thanh toán"
              value={delayDays}
              disabled={isEvaluatingScenario}
              onChange={(e) => setDelayDays(Number(e.target.value))}
              className="bg-transparent font-semibold text-primary text-caption cursor-pointer rounded"
            >
              <option value={0} className="bg-surface text-fg">0 ngày (Đúng hạn)</option>
              <option value={7} className="bg-surface text-fg">7 ngày</option>
              <option value={14} className="bg-surface text-fg">14 ngày</option>
            </select>
          </div>
        </div>
      </div>

      {/* Composed Chart */}
      {selectedScenario && <p className="text-sm text-muted">Kịch bản đang xem · Số dư cuối <strong className="tabular-nums text-fg">{formatVnd(selectedScenario.ending_balance_vnd)}</strong></p>}
      {chartData.length > 0 ? <div className="finance-chart w-full h-[300px]">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 10, right: 10, left: 10, bottom: 5 }}>
            <CartesianGrid {...chartGrid} />
            <XAxis {...chartAxis} dataKey="name" minTickGap={20} />
            <YAxis {...chartAxis} yAxisId="left" width={68} tickFormatter={formatCompactVnd} />
            <YAxis {...chartAxis} yAxisId="right" orientation="right" width={68} tickFormatter={formatCompactVnd} />
            <Tooltip content={({ active, payload, label }) => <ChartTooltip active={active} title={label} rows={(payload ?? []).map(entry => ({ label: String(entry.name), color: entry.color ?? 'rgb(var(--primary))', value: formatVnd(Number(entry.value)) }))} />} />
            <Legend formatter={label => <span className="text-caption text-muted">{label}</span>} />
            <Bar {...animation} yAxisId="left" name="Chi trả" dataKey="outflowVnd" fill="var(--chart-slate)" radius={[6, 6, 0, 0]} maxBarSize={28} />
            <Bar {...animation} yAxisId="left" name="Thu dự kiến" dataKey="inflowVnd" fill="var(--chart-blue)" radius={[6, 6, 0, 0]} maxBarSize={28} />
            <Line {...animation} yAxisId="right" name="Số dư" type="stepAfter" dataKey="netBalanceVnd" stroke="rgb(var(--primary))" strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} />
          </ComposedChart>
        </ResponsiveContainer>
      </div> : <p role="status" className="rounded-control bg-bg p-4 text-sm text-muted">{scenarioError ? "Không tải được kịch bản. Hãy chọn lại tỷ lệ thu hoặc số ngày trễ." : scenario ? "Kịch bản chưa có mốc dòng tiền." : "Đang tính kịch bản…"}</p>}

      {/* Stress Test Matrix */}
      <div className="pt-2">
        <div className="text-caption font-semibold text-fg mb-2 flex items-center space-x-1.5">
          <ArrowUpDown className="w-3.5 h-3.5 text-primary" />
          <span>Số dư cuối kỳ theo kịch bản</span>
        </div>

        {matrixError && <p role="alert" className="mb-2 text-sm text-danger">Không tải được bảng thử tải. Hãy chạy lại mô phỏng.</p>}
        <div className="overflow-x-auto rounded-card border border-border" tabIndex={0} role="region" aria-label="Bảng ma trận ứng suất">
          <table className="finance-table text-center">
            <thead>
              <tr className="bg-bg text-muted border-b border-border tabular-nums text-caption">
                <th className="py-2.5 px-3 text-left">Tỷ lệ thu</th>
                {delayOptions.map((d) => (
                  <th key={d} className="numeric">
                    {d === 0 ? 'Đúng hạn' : `Trễ ${d} ngày`}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border tabular-nums text-caption">
              {rateOptions.map((r) => (
                <tr key={r} className="hover:bg-bg/60 transition-colors">
                  <td className="py-2.5 px-3 text-left font-semibold text-fg">
                    Thu {r}%
                  </td>
                  {delayOptions.map((d) => {
                    const cell = getCellData(r, d);
                    const amount = cell?.ending_balance_vnd;
                    const tone = amount == null || amount === 0 ? 'neutral' : amount < 0 ? 'danger' : 'success';
                    const isSelected = r === realizationRate && d === delayDays;
                    return (
                      <td key={d} className="numeric">
                        {cell ? (
                          <button type="button" aria-pressed={isSelected} onClick={() => { setRealizationRate(r); setDelayDays(d); }}
                            className={'heatmap-cell focus-ring status-' + tone + (isSelected ? ' ring-2 ring-primary' : '')}
                            title={formatVnd(amount)}
                            aria-label={`Thu ${r}%, trễ ${d} ngày. ${cell.is_safe ? 'Khả thi' : 'Không khả thi'}. Số dư cuối ${formatVnd(amount)}`}>
                            {amount != null && amount > 0 ? '+' : ''}{formatCompactVnd(amount)}
                          </button>
                        ) : <span className="text-muted">{isLoadingStress ? '…' : '—'}</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-3 flex flex-wrap gap-2 text-caption" aria-label="Chú giải số dư cuối kỳ">
          <span className="status-pill status-danger">Âm</span><span className="status-pill status-neutral">Bằng 0</span><span className="status-pill status-success">Dương</span><span className="inline-flex items-center gap-2 px-2 text-muted"><i aria-hidden="true" className="size-3 rounded border-2 border-primary" /> Đang chọn</span>
        </div>
        <p className="mt-2 text-caption text-muted">Chọn một ô để xem dòng tiền. Số dư cuối dương vẫn có thể thiếu tiền giữa kỳ.</p>

        {/* Breaking Point Diagnostics */}
        {stressData?.breaking_point && (
          <div className="p-3.5 rounded-card bg-bg border border-border text-caption space-y-2.5 mt-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/50 pb-2">
              <div className="flex items-center space-x-2">
                <ShieldAlert className="w-4 h-4 text-warning shrink-0" />
                <span className="font-semibold text-fg">Ngưỡng an toàn dòng tiền</span>
              </div>
              {stressData.breaking_point.max_safe_delay_days_at_100 !== null && stressData.breaking_point.max_safe_delay_days_at_100 !== undefined && (
                <span className="px-2 py-0.5 rounded text-caption tabular-nums font-semibold bg-primary/10 text-primary border border-primary/20 shrink-0">
                  Mức trễ an toàn theo kết quả: {stressData.breaking_point.max_safe_delay_days_at_100} ngày khi thu đủ
                </span>
              )}
            </div>

            <p className="text-fg leading-relaxed text-caption">{stressData.breaking_point.summary_vi}</p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 tabular-nums text-caption">
              <div className="p-2 rounded bg-surface border border-border flex flex-wrap justify-between items-center gap-x-2">
                <span className="text-muted">Đúng hạn</span>
                <span className="font-semibold text-fg">
                  {stressData.breaking_point.min_safe_realization_pct_by_delay?.delay_0 !== null && stressData.breaking_point.min_safe_realization_pct_by_delay?.delay_0 !== undefined
                    ? `≥ ${stressData.breaking_point.min_safe_realization_pct_by_delay.delay_0}%`
                    : 'Không an toàn'}
                </span>
              </div>
              <div className="p-2 rounded bg-surface border border-border flex flex-wrap justify-between items-center gap-x-2">
                <span className="text-muted">Trễ 7 ngày:</span>
                <span className="font-semibold text-fg">
                  {stressData.breaking_point.min_safe_realization_pct_by_delay?.delay_7 !== null && stressData.breaking_point.min_safe_realization_pct_by_delay?.delay_7 !== undefined
                    ? `≥ ${stressData.breaking_point.min_safe_realization_pct_by_delay.delay_7}%`
                    : 'Thiếu tiền mặt'}
                </span>
              </div>
              <div className="p-2 rounded bg-surface border border-border flex flex-wrap justify-between items-center gap-x-2">
                <span className="text-muted">Trễ 14 ngày:</span>
                <span className="font-semibold text-fg">
                  {stressData.breaking_point.min_safe_realization_pct_by_delay?.delay_14 !== null && stressData.breaking_point.min_safe_realization_pct_by_delay?.delay_14 !== undefined
                    ? `≥ ${stressData.breaking_point.min_safe_realization_pct_by_delay.delay_14}%`
                    : 'Thiếu tiền mặt'}
                </span>
              </div>
            </div>
          </div>
        )}


      </div>
    </Card>
  );
}
