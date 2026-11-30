import { useState, useEffect, useRef } from 'react';
import { AlertCircle, Sliders, Sparkles, TrendingUp } from 'lucide-react';
import { Card, Button, SectionHeader, Skeleton, StatusPill } from '../common';
import { api } from '../../services/api';
import type { SourcingOptimizationResponse } from '../../types';
import { formatNumber, formatPct, formatVnd } from '../../utils/formatters';

interface SourcingOptimizationPanelProps {
  quoteId: string;
}

export function SourcingOptimizationPanel({ quoteId }: SourcingOptimizationPanelProps) {
  const [retailPrice, setRetailPrice] = useState<number>(100000);
  const [platformFeePct, setPlatformFeePct] = useState<number>(10); // 10%
  const [operatingCost, setOperatingCost] = useState<number>(5000);
  const [salesVelocity, setSalesVelocity] = useState<number>(20); // 20 units / day
  const [holdingCostDay, setHoldingCostDay] = useState<number>(50); // 50 VND / unit / day

  const [data, setData] = useState<SourcingOptimizationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasEdits, setHasEdits] = useState(false);
  const requestId = useRef(0);

  const calculate = async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    setData(null);
    setHasEdits(false);
    try {
      const res = await api.optimizeSourcing({
        quote_id: quoteId,
        retail_price_vnd: retailPrice,
        platform_fee_pct: platformFeePct / 100.0,
        operating_cost_per_unit_vnd: operatingCost,
        sales_velocity_units_per_day: salesVelocity,
        daily_holding_cost_per_unit_vnd: holdingCostDay,
      });
      if (requestId.current === id) setData(res);
    } catch (err) {
      if (requestId.current === id) setError(err instanceof Error ? err.message : 'Lỗi khi tính toán hiệu quả kinh doanh');
    } finally {
      if (requestId.current === id) setLoading(false);
    }
  };

  useEffect(() => {
    void calculate();
    return () => { requestId.current++; };
  }, [quoteId]);

  return (
    <Card className="space-y-5">
      <SectionHeader title="Hiệu quả kinh doanh và lượng nhập" description="Ước tính biên lợi nhuận và thời gian thu hồi vốn khi giá bán hoặc tốc độ bán thay đổi." icon={<TrendingUp className="size-4" />} action={<StatusPill tone="warning" showIcon={false}>Giả định đầu ra</StatusPill>} />
      <form noValidate className="space-y-3 rounded-card border border-border bg-surface-2 p-3 sm:p-4" onChange={() => setHasEdits(true)} onSubmit={event => {
        event.preventDefault();
        if (!Number.isFinite(retailPrice) || retailPrice < 1) {
          setError('Giá bán lẻ phải lớn hơn hoặc bằng 1 VND.');
          return;
        }
        if (!Number.isFinite(salesVelocity) || salesVelocity < 0.1) {
          setError('Tốc độ bán phải lớn hơn hoặc bằng 0,1 sản phẩm/ngày.');
          return;
        }
        void calculate();
      }}>
        <fieldset disabled={loading} className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <div className="space-y-1">
            <label htmlFor="sourcing-retail" className="text-sm font-medium">
              Giá bán lẻ (VND)
            </label>
            <input
              type="number"
              id="sourcing-retail"
              min={1}
              max={Number.MAX_SAFE_INTEGER}
              required
              value={retailPrice}
              onChange={e => setRetailPrice(Math.max(0, parseInt(e.target.value) || 0))}
              className="workspace-input bg-surface"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="sourcing-platform" className="text-sm font-medium">
              Phí sàn (%)
            </label>
            <input
              type="number"
              id="sourcing-platform"
              min={0}
              max={50}
              step="any"
              value={platformFeePct}
              onChange={e => setPlatformFeePct(Math.max(0, parseFloat(e.target.value) || 0))}
              className="workspace-input bg-surface"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="sourcing-operating" className="text-sm font-medium">
              Vận hành (VND/sp)
            </label>
            <input
              type="number"
              id="sourcing-operating"
              min={0}
              max={Number.MAX_SAFE_INTEGER}
              value={operatingCost}
              onChange={e => setOperatingCost(Math.max(0, parseInt(e.target.value) || 0))}
              className="workspace-input bg-surface"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="sourcing-velocity" className="text-sm font-medium">
              Tốc độ bán (sp/ngày)
            </label>
            <input
              type="number"
              id="sourcing-velocity"
              min={0.1}
              step="any"
              required
              value={salesVelocity}
              onChange={e => setSalesVelocity(Math.max(0.1, parseFloat(e.target.value) || 1))}
              className="workspace-input bg-surface"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="sourcing-storage" className="text-sm font-medium">
              Phí lưu kho (đ/sp/ngày)
            </label>
            <input
              type="number"
              id="sourcing-storage"
              min={0}
              max={Number.MAX_SAFE_INTEGER}
              value={holdingCostDay}
              onChange={e => setHoldingCostDay(Math.max(0, parseInt(e.target.value) || 0))}
              className="workspace-input bg-surface"
            />
          </div>
        </fieldset>
        <div className="flex flex-wrap items-center justify-end gap-3">
          {hasEdits && data && <p role="status" className="mr-auto text-sm text-muted">Cập nhật để áp dụng dữ liệu vừa sửa.</p>}
          <Button type="submit" size="sm" isLoading={loading}>Cập nhật phân tích</Button>
        </div>
      </form>

      {loading && <div role="status" aria-label="Đang tính hiệu quả kinh doanh"><Skeleton className="h-28 w-full" /></div>}

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-control border border-danger/20 bg-danger/10 p-3 text-sm text-danger">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {data && data.status !== 'DATA_INCOMPLETE' && (
        <div className="space-y-6">
          {/* Key KPI Cards */}
          <div className="grid gap-3 min-[380px]:grid-cols-2 lg:grid-cols-4">
            <div className="min-w-0 space-y-1 rounded-card border border-border bg-surface-2 p-3 [overflow-wrap:anywhere] sm:p-4">
              <span className="text-caption font-medium text-muted">Lãi gộp / Đơn vị</span>
              <div className="break-words font-display text-h3 tabular-nums">{formatVnd(data.unit_gross_margin_vnd)}</div>
              <div className={`text-caption font-semibold ${data.gross_margin_pct < 0 ? 'text-danger' : 'text-success'}`}>
                Biên lãi: {formatPct(data.gross_margin_pct)}
              </div>
            </div>

            <div className="min-w-0 space-y-1 rounded-card border border-border bg-surface-2 p-3 [overflow-wrap:anywhere] sm:p-4">
              <span className="text-caption font-medium text-muted">Thời gian bán hết lô</span>
              <div className="text-base font-bold text-fg">{data.days_to_sell_out} ngày</div>
              <div className="text-caption text-muted">
                Tốc độ: {data.scenarios.find(scenario => scenario.name === 'BASE')?.velocity_units_per_day.toLocaleString('vi-VN') ?? '—'} sp/ngày
              </div>
            </div>

            <div className="min-w-0 space-y-1 rounded-card border border-border bg-surface-2 p-3 [overflow-wrap:anywhere] sm:p-4">
              <span className="text-caption font-medium text-muted">Điểm hòa vốn sản lượng</span>
              <div className="text-base font-bold tabular-nums">{formatNumber(data.breakeven_units)} sp</div>
              <div className="text-caption text-muted">
                {data.quantity > 0 ? formatPct(data.breakeven_units / data.quantity * 100) + ' lô hàng' : '—'}
              </div>
            </div>

            <div className="min-w-0 space-y-1 rounded-card border border-border bg-surface-2 p-3 [overflow-wrap:anywhere] sm:p-4">
              <span className="text-caption font-medium text-muted">Thu hồi vốn</span>
              <div className="text-base font-bold text-primary">{data.payback_days} ngày</div>
              <div className="text-caption text-muted">
                Phí kho ước tính: {formatVnd(data.estimated_holding_cost_vnd)}
              </div>
            </div>
          </div>

          {/* Optimal Order Quantity Recommendation */}
          {data.status === 'INFEASIBLE' ? (
            <div className="p-4 rounded-xl bg-danger/10 border border-danger/30 space-y-2">
              <div className="flex items-center gap-2 text-danger">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span className="text-sm font-semibold">
                  Phương án nhập hàng không khả thi
                </span>
              </div>
              <p className="text-xs text-fg/80 leading-relaxed">
                {data.quantity_recommendation_reason}
              </p>
              {data.blocking_constraints && data.blocking_constraints.length > 0 && (
                <ul className="text-xs text-danger space-y-1 list-disc pl-5">
                  {data.blocking_constraints.map((c, idx) => (
                    <li key={idx}>{c}</li>
                  ))}
                </ul>
              )}
            </div>
          ) : data.recommended_order_quantity != null ? (
            <div className="p-4 rounded-xl bg-gradient-to-r from-primary/10 via-primary/5 to-transparent border border-primary/20 space-y-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-primary" />
                <span className="text-sm font-semibold text-primary">
                  Đề xuất nhập {formatNumber(data.recommended_order_quantity)} sản phẩm
                </span>
              </div>
              <p className="text-xs text-muted leading-relaxed">
                {data.quantity_recommendation_reason}
              </p>
            </div>
          ) : null}

          {/* Sensitivity Stress Test Table */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2"><Sliders className="size-4 shrink-0 text-primary" aria-hidden="true" /> Kịch bản giá bán và tốc độ bán</h3>
              <span className="text-[11px] font-medium text-muted sm:hidden">Vuốt ngang để xem thêm →</span>
            </div>

            <div className="focus-ring overflow-x-auto overscroll-x-contain scroll-smooth rounded-control border border-border" role="region" aria-label="Bảng kịch bản kinh doanh" tabIndex={0}>
              <table className="finance-table min-w-[750px] text-left">
                <thead>
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Kịch bản</th>
                    <th className="py-2.5 px-3 font-semibold">Tốc độ bán</th>
                    <th className="py-2.5 px-3 font-semibold">Giá bán lẻ</th>
                    <th className="py-2.5 px-3 font-semibold">Lãi gộp/đv</th>
                    <th className="py-2.5 px-3 font-semibold">Biên lãi</th>
                    <th className="py-2.5 px-3 font-semibold">Ngày bán hết</th>
                    <th className="py-2.5 px-3 font-semibold">Tổng doanh thu</th>
                    <th className="py-2.5 px-3 font-semibold">Tổng lãi gộp</th>
                    <th className="py-2.5 px-3 font-semibold">Thu hồi vốn</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.scenarios.map(sc => {
                    const isBase = sc.name === 'BASE';
                    return (
                      <tr key={sc.name} className={isBase ? 'bg-primary/5 font-medium' : 'hover:bg-surface-2'}>
                        <td className="py-2.5 px-3 font-semibold text-fg">
                          {sc.label}
                        </td>
                        <td className="py-2.5 px-3 text-muted">
                          {sc.velocity_units_per_day} sp/ngày
                        </td>
                        <td className="py-2.5 px-3 text-fg tabular-nums">
                          {formatVnd(sc.retail_price_vnd)}
                        </td>
                        <td className="py-2.5 px-3 tabular-nums font-medium text-fg">
                          {formatVnd(sc.unit_gross_margin_vnd)}
                        </td>
                        <td className={`font-medium tabular-nums ${sc.gross_margin_pct < 0 ? 'text-danger' : 'text-success'}`}>
                          {formatPct(sc.gross_margin_pct)}
                        </td>
                        <td className="py-2.5 px-3 text-muted">
                          {sc.days_to_sell_out} ngày
                        </td>
                        <td className="py-2.5 px-3 text-muted tabular-nums">
                          {formatVnd(sc.total_revenue_vnd)}
                        </td>
                        <td className="py-2.5 px-3 tabular-nums font-semibold text-fg">
                          {formatVnd(sc.total_gross_profit_vnd)}
                        </td>
                        <td className="py-2.5 px-3 text-fg">
                          {sc.payback_days} ngày
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {data && data.status === 'DATA_INCOMPLETE' && (
        <div className="p-4 bg-surface-2 border border-dashed border-border rounded-xl text-center py-6">
          <p className="text-xs text-muted">
            Thiếu thông tin để tính toán hiệu quả: {data.missing_fields.join(', ')}. Hãy nhập giá bán và tốc độ bán dự kiến.
          </p>
        </div>
      )}
    </Card>
  );
}
