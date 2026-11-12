import React, { useState, useEffect } from 'react';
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
import { Layers, ShieldCheck, AlertTriangle, ArrowUpDown, ShieldAlert, Sparkles } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { Card } from '../common/Card';
import { formatVnd, formatCompactVnd } from '../../utils/formatters';
import { api } from '../../services/api';
import { StressMatrixResponse } from '../../types';

interface InflowFeasibilityChartProps {
  paymentSchedule: Array<{ day: number; amount_vnd: number; label: string }>;
  expectedInflows: Array<{ day: number; amount_vnd: number; label: string; is_uncertain?: boolean }>;
  initialCashVnd: number;
  minReserveVnd: number;
  rawPlanRequest?: any;
}

export const InflowFeasibilityChart: React.FC<InflowFeasibilityChartProps> = ({
  paymentSchedule,
  expectedInflows,
  initialCashVnd,
  minReserveVnd,
  rawPlanRequest,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [realizationRate, setRealizationRate] = useState<number>(100);
  const [delayDays, setDelayDays] = useState<number>(0);
  const [stressData, setStressData] = useState<StressMatrixResponse | null>(null);
  const [isLoadingStress, setIsLoadingStress] = useState<boolean>(false);

  useEffect(() => {
    let isMounted = true;
    const fetchMatrix = async () => {
      if (!rawPlanRequest) return;
      setIsLoadingStress(true);
      try {
        const res = await api.getStressMatrix(rawPlanRequest);
        if (isMounted) setStressData(res);
      } catch (err) {
        console.error('Stress matrix fetch error:', err);
      } finally {
        if (isMounted) setIsLoadingStress(false);
      }
    };
    fetchMatrix();
    return () => {
      isMounted = false;
    };
  }, [rawPlanRequest]);

  // Tập hợp tất cả các mốc ngày xuất hiện
  const daySet = new Set<number>([0]);
  paymentSchedule.forEach((p) => daySet.add(p.day));
  expectedInflows.forEach((inf) => daySet.add(inf.day + delayDays));
  const sortedDays = Array.from(daySet).sort((a, b) => a - b);

  let runningBalance = initialCashVnd;
  const chartData = sortedDays.map((d) => {
    const outflow = paymentSchedule
      .filter((p) => p.day === d)
      .reduce((sum, p) => sum + p.amount_vnd, 0);

    const inflow = expectedInflows
      .filter((inf) => inf.day + delayDays === d)
      .reduce((sum, inf) => sum + Math.round(inf.amount_vnd * (realizationRate / 100)), 0);

    // Quy tắc: Chi trước, Thu sau cùng ngày
    const balanceAfterOutflow = runningBalance - outflow;
    runningBalance = balanceAfterOutflow + inflow;

    return {
      name: `Ngày ${d}`,
      day: d,
      outflowVnd: outflow,
      inflowVnd: inflow,
      netBalanceVnd: runningBalance,
      isDeficit: balanceAfterOutflow < minReserveVnd || runningBalance < minReserveVnd,
    };
  });

  // Ma trận độ nhạy khả thi từ Server (Inflow Realization vs Inflow Delay)
  const rateOptions = [100, 80, 60, 40];
  const delayOptions = [0, 7, 14];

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
            <h3 className="text-body font-semibold tracking-tight text-fg uppercase">
              Ma Trận Khả Thi Dòng Tiền Thu Về (Cash Inflow Feasibility)
            </h3>
          </div>
          <p className="text-caption text-muted mt-1 leading-relaxed">
            Kiểm tra mức độ nhạy cảm của phương án mua hàng trước hai rủi ro thực tế: Khoản thu bị trễ ngày và Tỷ lệ thu hồi không trọn vẹn.
          </p>
        </div>

        {/* Dynamic Sliders Quick Controls */}
        <div className="flex items-center space-x-3 shrink-0 text-caption">
          <div className="flex items-center space-x-1.5 bg-bg px-3 py-1.5 rounded-card border border-border">
            <label htmlFor="feasibility-rate-select" className="text-caption text-muted font-medium cursor-pointer">
              Tỷ lệ thu:
            </label>
            <select
              id="feasibility-rate-select"
              aria-label="Chọn tỷ lệ thu hồi tiền hàng"
              value={realizationRate}
              onChange={(e) => setRealizationRate(Number(e.target.value))}
              className="bg-transparent font-semibold text-primary outline-none text-caption cursor-pointer rounded"
            >
              <option value={100} className="bg-surface text-fg">100% (Chuẩn)</option>
              <option value={80} className="bg-surface text-fg">80% (TC-03)</option>
              <option value={60} className="bg-surface text-fg">60% (Căng thẳng)</option>
              <option value={40} className="bg-surface text-fg">40% (Bi quan)</option>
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
              onChange={(e) => setDelayDays(Number(e.target.value))}
              className="bg-transparent font-semibold text-warning outline-none text-caption cursor-pointer rounded"
            >
              <option value={0} className="bg-surface text-fg">0 ngày (Đúng hạn)</option>
              <option value={7} className="bg-surface text-fg">+7 ngày (Trễ 1 tuần)</option>
              <option value={14} className="bg-surface text-fg">+14 ngày (Trễ 2 tuần)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Composed Chart */}
      <div className="w-full h-[280px] min-h-[280px]">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 10, right: 10, left: 10, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'} vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 11, fill: isDark ? '#9AA7B5' : '#475569' }} axisLine={{ stroke: isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)' }} />
            <YAxis
              yAxisId="left"
              tick={{ fontSize: 11, fill: isDark ? '#9AA7B5' : '#475569' }}
              tickFormatter={(v) => formatCompactVnd(v)}
              axisLine={{ stroke: isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)' }}
            />
            <YAxis
              yAxisId="right"
              orientation="right"
              tick={{ fontSize: 11, fill: isDark ? '#9AA7B5' : '#475569' }}
              tickFormatter={(v) => formatCompactVnd(v)}
              axisLine={{ stroke: isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)' }}
            />
            <Tooltip
              content={({ active, payload, label }) => {
                if (!active || !payload || !payload.length) return null;
                return (
                  <div className="p-3 bg-surface border border-border rounded-card shadow-lg text-caption space-y-1.5">
                    <p className="font-semibold text-fg border-b border-border pb-1">{label}</p>
                    {payload.map((entry, idx) => (
                      <div key={idx} className="flex items-center justify-between space-x-3">
                        <span className="text-muted text-caption flex items-center space-x-1.5">
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
                          <span>{entry.name === 'outflowVnd' ? 'Chi trả NCC' : entry.name === 'inflowVnd' ? 'Thu dự kiến' : 'Số dư tích lũy'}</span>
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-fg">
                          {formatVnd(Number(entry.value))}
                        </span>
                      </div>
                    ))}
                  </div>
                );
              }}
            />
            <Legend
              formatter={(value) =>
                value === 'outflowVnd'
                  ? 'Tiền Chi Trả Xưởng (Khoản Chi)'
                  : value === 'inflowVnd'
                  ? 'Tiền Thu Dự Kiến Về Tài Khoản'
                  : 'Số Dư Tiền Mặt Sau Cùng'
              }
              wrapperStyle={{ fontSize: 12, paddingTop: 10 }}
            />
            <Bar yAxisId="left" dataKey="outflowVnd" fill="#EF4444" radius={[4, 4, 0, 0]} maxBarSize={28} />
            <Bar yAxisId="left" dataKey="inflowVnd" fill="#047857" radius={[4, 4, 0, 0]} maxBarSize={28} />
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="netBalanceVnd"
              stroke="#047857"
              strokeWidth={2.5}
              dot={{ r: 3.5, fill: '#047857' }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Stress Test Matrix */}
      <div className="pt-2">
        <div className="text-caption font-semibold text-fg uppercase tracking-wide mb-2 flex items-center space-x-1.5">
          <ArrowUpDown className="w-3.5 h-3.5 text-primary" />
          <span>Ma Trận Độ Nhạy Thử Tải (Stress Test Matrix):</span>
        </div>

        <div className="overflow-x-auto rounded-card border border-border">
          <table className="w-full text-caption text-center border-collapse">
            <thead>
              <tr className="bg-bg text-muted border-b border-border font-mono text-caption">
                <th className="py-2.5 px-3 text-left">Tỷ lệ thu \ Trễ hạn</th>
                {delayOptions.map((d) => (
                  <th key={d} className="py-2.5 px-3">
                    {d === 0 ? 'Đúng hạn (0d)' : `Trễ ${d} ngày`}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-mono text-caption">
              {rateOptions.map((r) => (
                <tr key={r} className="hover:bg-bg/60 transition-colors">
                  <td className="py-2.5 px-3 text-left font-semibold text-fg">
                    Thu {r}%
                  </td>
                  {delayOptions.map((d) => {
                    const cell = getCellData(r, d);
                    const isSelected = r === realizationRate && d === delayDays;
                    const isFeasible = cell ? cell.is_safe : false;
                    const endBal = cell ? cell.ending_balance_vnd : 0;
                    const isPositive = endBal >= 0;

                    return (
                      <td
                        key={d}
                        role="button"
                        tabIndex={0}
                        aria-label={`Kịch bản: Thu ${r}%, Trễ ${d} ngày. Kết quả: ${isFeasible ? 'An toàn' : 'Âm quỹ'}`}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setRealizationRate(r);
                            setDelayDays(d);
                          }
                        }}
                        onClick={() => {
                          setRealizationRate(r);
                          setDelayDays(d);
                        }}
                        className={`py-2 px-3 cursor-pointer transition-all ${
                          isSelected ? 'ring-2 ring-primary bg-primary/10' : ''
                        }`}
                      >
                        <span
                          className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-caption font-semibold border transition-transform hover:scale-105 ${
                            isFeasible
                              ? 'bg-success/15 text-success border-success/30'
                              : 'bg-danger/15 text-danger border-danger/30'
                          }`}
                        >
                          {isFeasible ? (
                            <>
                              <ShieldCheck className="w-3.5 h-3.5 text-success shrink-0" />
                              <span>{isPositive ? '+' : ''}{formatCompactVnd(endBal)}</span>
                            </>
                          ) : (
                            <>
                              <AlertTriangle className="w-3.5 h-3.5 text-danger shrink-0" />
                              <span>Âm quỹ ({formatCompactVnd(endBal)})</span>
                            </>
                          )}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Breaking Point Diagnostics */}
        {stressData?.breaking_point && (
          <div className="p-3.5 rounded-card bg-bg border border-border text-caption space-y-2.5 mt-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/50 pb-2">
              <div className="flex items-center space-x-2">
                <ShieldAlert className="w-4 h-4 text-warning shrink-0" />
                <span className="font-semibold text-fg">Điểm Gãy Thanh Khoản (Liquidity Breaking Point)</span>
              </div>
              {stressData.breaking_point.max_safe_delay_days_at_100 !== null && stressData.breaking_point.max_safe_delay_days_at_100 !== undefined && (
                <span className="px-2 py-0.5 rounded text-[11px] font-mono font-semibold bg-primary/10 text-primary border border-primary/20 shrink-0">
                  Trễ tối đa an toàn: {stressData.breaking_point.max_safe_delay_days_at_100} ngày (@ 100% thu)
                </span>
              )}
            </div>

            <p className="text-fg leading-relaxed text-caption">{stressData.breaking_point.summary_vi}</p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 font-mono text-[11px]">
              <div className="p-2 rounded bg-surface border border-border flex justify-between items-center">
                <span className="text-muted">Đúng hạn (0d):</span>
                <span className="font-semibold text-fg">
                  {stressData.breaking_point.min_safe_realization_pct_by_delay?.delay_0 !== null && stressData.breaking_point.min_safe_realization_pct_by_delay?.delay_0 !== undefined
                    ? `>= ${stressData.breaking_point.min_safe_realization_pct_by_delay.delay_0}%`
                    : 'Không an toàn'}
                </span>
              </div>
              <div className="p-2 rounded bg-surface border border-border flex justify-between items-center">
                <span className="text-muted">Trễ 7 ngày:</span>
                <span className="font-semibold text-fg">
                  {stressData.breaking_point.min_safe_realization_pct_by_delay?.delay_7 !== null && stressData.breaking_point.min_safe_realization_pct_by_delay?.delay_7 !== undefined
                    ? `>= ${stressData.breaking_point.min_safe_realization_pct_by_delay.delay_7}%`
                    : 'Gãy thanh khoản'}
                </span>
              </div>
              <div className="p-2 rounded bg-surface border border-border flex justify-between items-center">
                <span className="text-muted">Trễ 14 ngày:</span>
                <span className="font-semibold text-fg">
                  {stressData.breaking_point.min_safe_realization_pct_by_delay?.delay_14 !== null && stressData.breaking_point.min_safe_realization_pct_by_delay?.delay_14 !== undefined
                    ? `>= ${stressData.breaking_point.min_safe_realization_pct_by_delay.delay_14}%`
                    : 'Gãy thanh khoản'}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Legend */}
        <div className="flex items-center space-x-4 pt-2 text-[11px] text-muted">
          <span className="flex items-center space-x-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-success/80" />
            <span>Dòng tiền an toàn</span>
          </span>
          <span className="flex items-center space-x-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-danger/80" />
            <span>Âm quỹ tiền mặt</span>
          </span>
          <span className="flex items-center space-x-1.5">
            <span className="w-2.5 h-2.5 rounded border border-primary ring-1 ring-primary" />
            <span>Kịch bản đang chọn</span>
          </span>
        </div>
      </div>
    </Card>
  );
};
