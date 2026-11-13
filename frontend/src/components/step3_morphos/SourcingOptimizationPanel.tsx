import React, { useState, useEffect } from 'react';
import { TrendingUp, DollarSign, Clock, ShieldCheck, AlertCircle, Sparkles, Sliders } from 'lucide-react';
import { Card, Button, StatusBadge } from '../common';
import { api } from '../../services/api';
import type { SourcingOptimizationResponse, SensitivityScenario } from '../../types';
import { formatVnd } from '../../utils/formatters';

interface SourcingOptimizationPanelProps {
  quoteId?: string;
  defaultLandedCost?: number;
  quantity?: number;
}

export const SourcingOptimizationPanel: React.FC<SourcingOptimizationPanelProps> = ({
  quoteId,
  defaultLandedCost,
  quantity,
}) => {
  const [retailPrice, setRetailPrice] = useState<number>(100000);
  const [platformFeePct, setPlatformFeePct] = useState<number>(10); // 10%
  const [operatingCost, setOperatingCost] = useState<number>(5000);
  const [salesVelocity, setSalesVelocity] = useState<number>(20); // 20 units / day
  const [holdingCostDay, setHoldingCostDay] = useState<number>(50); // 50 VND / unit / day

  const [data, setData] = useState<SourcingOptimizationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const calculate = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.optimizeSourcing({
        quote_id: quoteId,
        retail_price_vnd: retailPrice,
        platform_fee_pct: platformFeePct / 100.0,
        operating_cost_per_unit_vnd: operatingCost,
        sales_velocity_units_per_day: salesVelocity,
        daily_holding_cost_per_unit_vnd: holdingCostDay,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi khi tính toán hiệu quả kinh doanh');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (retailPrice > 0 && salesVelocity > 0) {
      void calculate();
    }
  }, [quoteId]);

  return (
    <Card className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-primary" />
            <h3 className="text-base font-semibold text-foreground">Hiệu Quả Kinh Doanh & Số Lượng Tối Ưu</h3>
            <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
              Giả định đầu ra
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Đánh giá biên lợi nhuận, thời gian thu hồi vốn và phân tích độ nhạy trước rủi ro giảm tốc độ bán hoặc giảm giá.
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={calculate}
          disabled={loading || retailPrice <= 0 || salesVelocity <= 0}
          leftIcon={<Sparkles className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
        >
          {loading ? 'Đang tính toán...' : 'Cập nhật phân tích'}
        </Button>
      </div>

      {/* Assumptions Input Form */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 p-4 bg-muted/30 rounded-xl border border-border">
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-muted-foreground">
            Giá bán lẻ dự kiến (VND) <span className="text-amber-500">*</span>
          </label>
          <input
            type="number"
            min={0}
            step={1000}
            value={retailPrice}
            onChange={e => setRetailPrice(Math.max(0, parseInt(e.target.value) || 0))}
            className="w-full px-3 py-1.5 text-xs bg-background border border-border rounded-lg text-foreground focus:ring-1 focus:ring-primary"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-medium text-muted-foreground">
            Phí sàn thương mại (%)
          </label>
          <input
            type="number"
            min={0}
            max={50}
            step={0.5}
            value={platformFeePct}
            onChange={e => setPlatformFeePct(Math.max(0, parseFloat(e.target.value) || 0))}
            className="w-full px-3 py-1.5 text-xs bg-background border border-border rounded-lg text-foreground focus:ring-1 focus:ring-primary"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-medium text-muted-foreground">
            Phí đóng gói & vận hành / đv
          </label>
          <input
            type="number"
            min={0}
            step={500}
            value={operatingCost}
            onChange={e => setOperatingCost(Math.max(0, parseInt(e.target.value) || 0))}
            className="w-full px-3 py-1.5 text-xs bg-background border border-border rounded-lg text-foreground focus:ring-1 focus:ring-primary"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-medium text-muted-foreground">
            Tốc độ bán dự kiến (sp/ngày) <span className="text-amber-500">*</span>
          </label>
          <input
            type="number"
            min={0.1}
            step={1}
            value={salesVelocity}
            onChange={e => setSalesVelocity(Math.max(0.1, parseFloat(e.target.value) || 1))}
            className="w-full px-3 py-1.5 text-xs bg-background border border-border rounded-lg text-foreground focus:ring-1 focus:ring-primary"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-medium text-muted-foreground">
            Phí lưu kho (đ/sp/ngày)
          </label>
          <input
            type="number"
            min={0}
            step={10}
            value={holdingCostDay}
            onChange={e => setHoldingCostDay(Math.max(0, parseInt(e.target.value) || 0))}
            className="w-full px-3 py-1.5 text-xs bg-background border border-border rounded-lg text-foreground focus:ring-1 focus:ring-primary"
          />
        </div>
      </div>

      {error && (
        <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-lg text-xs text-destructive flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {data && data.status !== 'DATA_INCOMPLETE' && (
        <div className="space-y-6">
          {/* Key KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl border border-border bg-card shadow-sm space-y-1">
              <span className="text-[11px] font-medium text-muted-foreground">Lãi gộp / Đơn vị</span>
              <div className="text-base font-bold text-foreground">{formatVnd(data.unit_gross_margin_vnd)}</div>
              <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                Biên lãi: {data.gross_margin_pct}%
              </div>
            </div>

            <div className="p-4 rounded-xl border border-border bg-card shadow-sm space-y-1">
              <span className="text-[11px] font-medium text-muted-foreground">Thời gian bán hết lô</span>
              <div className="text-base font-bold text-foreground">{data.days_to_sell_out} ngày</div>
              <div className="text-[11px] text-muted-foreground">
                Tốc độ: {salesVelocity} sp/ngày
              </div>
            </div>

            <div className="p-4 rounded-xl border border-border bg-card shadow-sm space-y-1">
              <span className="text-[11px] font-medium text-muted-foreground">Điểm hòa vốn sản lượng</span>
              <div className="text-base font-bold text-foreground">{data.breakeven_units.toLocaleString()} sp</div>
              <div className="text-[11px] text-muted-foreground">
                Đạt {( (data.breakeven_units / (data.quantity || 1)) * 100 ).toFixed(1)}% lô hàng
              </div>
            </div>

            <div className="p-4 rounded-xl border border-border bg-card shadow-sm space-y-1">
              <span className="text-[11px] font-medium text-muted-foreground">Thu hồi vốn (Payback)</span>
              <div className="text-base font-bold text-primary">{data.payback_days} ngày</div>
              <div className="text-[11px] text-muted-foreground">
                Phí kho ước tính: {formatVnd(data.estimated_holding_cost_vnd)}
              </div>
            </div>
          </div>

          {/* Optimal Order Quantity Recommendation */}
          <div className="p-4 rounded-xl bg-gradient-to-r from-primary/10 via-primary/5 to-transparent border border-primary/20 space-y-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" />
              <span className="text-xs font-bold text-primary uppercase tracking-wide">
                Đề xuất số lượng nhập tối ưu: {data.recommended_order_quantity.toLocaleString()} sản phẩm
              </span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {data.quantity_recommendation_reason}
            </p>
          </div>

          {/* Sensitivity Stress Test Table */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <Sliders className="w-4 h-4 text-primary" />
                <span>Kiểm tra độ nhạy (Stress Test) trước biến động thị trường</span>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/50 text-muted-foreground border-b border-border">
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
                      <tr key={sc.name} className={isBase ? 'bg-primary/5 font-medium' : 'hover:bg-muted/30'}>
                        <td className="py-2.5 px-3 font-semibold text-foreground">
                          {sc.label}
                        </td>
                        <td className="py-2.5 px-3 text-muted-foreground">
                          {sc.velocity_units_per_day} sp/ngày
                        </td>
                        <td className="py-2.5 px-3 text-foreground font-mono">
                          {formatVnd(sc.retail_price_vnd)}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-medium text-foreground">
                          {formatVnd(sc.unit_gross_margin_vnd)}
                        </td>
                        <td className="py-2.5 px-3 text-emerald-600 dark:text-emerald-400 font-medium">
                          {sc.gross_margin_pct}%
                        </td>
                        <td className="py-2.5 px-3 text-muted-foreground">
                          {sc.days_to_sell_out} ngày
                        </td>
                        <td className="py-2.5 px-3 text-muted-foreground font-mono">
                          {formatVnd(sc.total_revenue_vnd)}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-foreground">
                          {formatVnd(sc.total_gross_profit_vnd)}
                        </td>
                        <td className="py-2.5 px-3 text-foreground">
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
        <div className="p-4 bg-muted/30 border border-dashed border-border rounded-xl text-center py-6">
          <p className="text-xs text-muted-foreground">
            Thiếu thông tin để tính toán hiệu quả: {data.missing_fields.join(', ')}. Hãy nhập giá bán và tốc độ bán dự kiến.
          </p>
        </div>
      )}
    </Card>
  );
};
