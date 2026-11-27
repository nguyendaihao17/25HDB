import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle, DollarSign, Layers, PieChart, ShieldAlert, Sparkles, TrendingUp } from 'lucide-react';
import { Card, Button } from '../common';
import { api } from '../../services/api';
import { formatVnd, formatPct } from '../../utils/formatters';
import type { TrueMarginResponse, SkuMarginResult, SkuMarginInput } from '../../types';

export function TrueMarginPanel() {
  const [data, setData] = useState<TrueMarginResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Form for custom SKU check
  const [sku, setSku] = useState('SKU-CUSTOM');
  const [name, setName] = useState('Nồi cơm điện mini đa năng');
  const [price, setPrice] = useState(250000);
  const [cogs, setCogs] = useState(110000);
  const [platformFeePct, setPlatformFeePct] = useState(13.5);
  const [shippingSubsidy, setShippingSubsidy] = useState(5000);
  const [returnRatePct, setReturnRatePct] = useState(6.0);
  const [returnCostPerReturn, setReturnCostPerReturn] = useState(15000);
  const [packaging, setPackaging] = useState(4000);
  const [adSpend, setAdSpend] = useState(30000);

  useEffect(() => {
    void handleLoadInitial();
  }, []);

  const handleLoadInitial = async () => {
    setIsLoading(true);
    try {
      const res = await api.computeTrueMargin([]);
      setData(res);
    } catch {
      // Ignore
    } finally {
      setIsLoading(false);
    }
  };

  const handleCalculateCustom = async () => {
    setIsLoading(true);
    const item: SkuMarginInput = {
      sku,
      product_name: name,
      selling_price_vnd: price,
      cogs_vnd: cogs,
      platform_fee_pct: platformFeePct,
      shipping_subsidy_vnd: shippingSubsidy,
      return_rate_pct: returnRatePct,
      return_cost_per_return_vnd: returnCostPerReturn,
      packaging_vnd: packaging,
      ad_spend_per_order_vnd: adSpend,
    };
    try {
      const res = await api.computeTrueMargin([item]);
      setData(res);
    } catch (err: any) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'EXCELLENT':
        return <span className="rounded-control bg-success/15 px-2.5 py-0.5 text-xs font-bold text-success">Biên siêu cao (&gt;25%)</span>;
      case 'HEALTHY':
        return <span className="rounded-control bg-primary/15 px-2.5 py-0.5 text-xs font-bold text-primary">Biên lành mạnh (12-25%)</span>;
      case 'RISKY':
        return <span className="rounded-control bg-warning/15 px-2.5 py-0.5 text-xs font-bold text-warning">Biên mỏng (&lt;12%)</span>;
      default:
        return <span className="rounded-control bg-danger/15 px-2.5 py-0.5 text-xs font-bold text-danger">Bán lỗ thật</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Calculator Card */}
      <Card className="border-border">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-h3 font-semibold text-fg flex items-center gap-2">
              <PieChart className="size-5 text-primary" />
              Bóc tách biên lợi nhuận thực tế theo SKU (True Margin)
            </h3>
            <p className="text-caption text-muted">
              Bóc trần toàn bộ chi phí ngầm: Phí sàn (13-15%), Hoàn hàng COD, Chi phí đóng gói và Quảng cáo/đơn hàng.
            </p>
          </div>
          <span className="text-xs text-muted font-mono">Tránh bẫy "Bán đắt hàng nhưng tài khoản rỗng"</span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="text-caption text-muted">Tên SKU / Sản phẩm</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-control border border-border bg-surface-2 px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="text-caption text-muted">Giá bán niêm yết trên sàn (VND)</label>
            <input
              type="number"
              value={price}
              onChange={(e) => setPrice(Number(e.target.value))}
              className="mt-1 w-full rounded-control border border-border bg-surface-2 px-3 py-1.5 text-sm font-mono"
            />
          </div>
          <div>
            <label className="text-caption text-muted">Giá vốn nhập kho - COGS (VND)</label>
            <input
              type="number"
              value={cogs}
              onChange={(e) => setCogs(Number(e.target.value))}
              className="mt-1 w-full rounded-control border border-border bg-surface-2 px-3 py-1.5 text-sm font-mono"
            />
          </div>
          <div>
            <label className="text-caption text-muted">Phí sàn tổng hợp (%)</label>
            <input
              type="number"
              step="0.5"
              value={platformFeePct}
              onChange={(e) => setPlatformFeePct(Number(e.target.value))}
              className="mt-1 w-full rounded-control border border-border bg-surface-2 px-3 py-1.5 text-sm font-mono"
            />
          </div>
          <div>
            <label className="text-caption text-muted">Hỗ trợ vận chuyển / Voucher (VND)</label>
            <input
              type="number"
              value={shippingSubsidy}
              onChange={(e) => setShippingSubsidy(Number(e.target.value))}
              className="mt-1 w-full rounded-control border border-border bg-surface-2 px-3 py-1.5 text-sm font-mono"
            />
          </div>
          <div>
            <label className="text-caption text-muted">Tỷ lệ hoàn hàng COD (%)</label>
            <input
              type="number"
              step="0.5"
              value={returnRatePct}
              onChange={(e) => setReturnRatePct(Number(e.target.value))}
              className="mt-1 w-full rounded-control border border-border bg-surface-2 px-3 py-1.5 text-sm font-mono"
            />
          </div>
          <div>
            <label className="text-caption text-muted">Chi phí thực tế mỗi đơn hoàn (VND)</label>
            <input
              type="number"
              min="0"
              value={returnCostPerReturn}
              onChange={(e) => setReturnCostPerReturn(Number(e.target.value))}
              className="mt-1 w-full rounded-control border border-border bg-surface-2 px-3 py-1.5 text-sm font-mono"
            />
            <p className="mt-1 text-2xs text-muted">Mặc định 15.000đ là giả định; thay bằng ship hoàn, xử lý và tổn thất thực tế.</p>
          </div>
          <div>
            <label className="text-caption text-muted">Bao bì & Đóng gói (VND/đơn)</label>
            <input
              type="number"
              value={packaging}
              onChange={(e) => setPackaging(Number(e.target.value))}
              className="mt-1 w-full rounded-control border border-border bg-surface-2 px-3 py-1.5 text-sm font-mono"
            />
          </div>
          <div>
            <label className="text-caption text-muted">Chi phí Ads bình quân / đơn (VND)</label>
            <input
              type="number"
              value={adSpend}
              onChange={(e) => setAdSpend(Number(e.target.value))}
              className="mt-1 w-full rounded-control border border-border bg-surface-2 px-3 py-1.5 text-sm font-mono"
            />
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <Button variant="primary" onClick={handleCalculateCustom} disabled={isLoading}>
            {isLoading ? 'Đang tính toán…' : 'Bóc tách chi phí SKU này'}
          </Button>
        </div>
      </Card>

      {/* 2. Results List */}
      {data?.sku_results.map((r: SkuMarginResult, i: number) => (
        <Card key={i} className="border-border">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-base font-semibold text-fg">{r.product_name}</h4>
                <span className="font-mono text-xs text-muted">[{r.sku}]</span>
              </div>
              <span className="text-caption text-muted">
                Giá bán: <strong>{formatVnd(r.selling_price_vnd)}</strong> · Doanh thu thuần sau sàn:{' '}
                <strong>{formatVnd(r.net_revenue_vnd)}</strong>
              </span>
            </div>
            {getStatusBadge(r.status_label)}
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-control border border-border bg-surface-2/40 p-3">
              <span className="text-2xs text-muted uppercase">Lợi nhuận gộp danh nghĩa</span>
              <p className="mt-1 font-mono text-base font-bold text-fg">
                {formatVnd(r.gross_margin_vnd)}{' '}
                <span className="text-xs text-muted font-normal">({r.gross_margin_pct}%)</span>
              </p>
              <span className="text-2xs text-muted">(Giá bán − Giá vốn COGS)</span>
            </div>

            <div className="rounded-control border border-border bg-surface-2/40 p-3">
              <span className="text-2xs text-muted uppercase">Biên đóng góp thực sự</span>
              <p
                className={`mt-1 font-mono text-base font-extrabold ${
                  r.net_contribution_margin_vnd > 0 ? 'text-success' : 'text-danger'
                }`}
              >
                {formatVnd(r.net_contribution_margin_vnd)}{' '}
                <span className="text-xs font-normal">({r.net_contribution_margin_pct}%)</span>
              </p>
              <span className="text-2xs text-muted">Sau trừ phí sàn, ship, hoàn, ads</span>
            </div>

            <div className="rounded-control border border-border bg-surface-2/40 p-3">
              <span className="text-2xs text-muted uppercase">Tổng chi phí biến đổi</span>
              <p className="mt-1 font-mono text-base font-bold text-danger">
                {formatVnd(r.total_variable_costs_vnd)}
              </p>
              <span className="text-2xs text-muted">Chi phí thực sự để giao thành công 1 đơn</span>
              <span className="mt-1 block text-2xs text-muted">
                Trong đó, chi phí hoàn kỳ vọng: {formatVnd(r.expected_return_cost_per_order_vnd)}/đơn
              </span>
            </div>

            <div className="rounded-control border border-border bg-surface-2/40 p-3">
              <span className="text-2xs text-muted uppercase">Sản lượng hòa vốn (BEP)</span>
              <p className="mt-1 font-mono text-base font-bold text-fg">
                {r.break_even_units.toLocaleString('vi-VN')} đơn
              </p>
              <span className="text-2xs text-muted">Để bù đắp 10 triệu định phí vận hành</span>
            </div>
          </div>

          {r.improvement_levers.length > 0 && (
            <div className="mt-4 rounded-control bg-surface-2/60 border border-border p-3 text-xs space-y-1.5">
              <span className="font-semibold text-fg flex items-center gap-1.5">
                <Sparkles className="size-3.5 text-primary" /> Đánh giá & Khuyến nghị điều chỉnh:
              </span>
              <ul className="list-disc pl-4 space-y-1 text-muted">
                {r.improvement_levers.map((lev, idx) => (
                  <li key={idx}>{lev}</li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}
