import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle, DollarSign, FolderOpen, Layers, PieChart, ShieldAlert, Sparkles, TrendingUp, Upload } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, Button } from '../common';
import { api, isAuthRequiredError } from '../../services/api';
import { formatCompactVnd, formatVnd, formatPct } from '../../utils/formatters';
import type { ConfirmedQuoteItem, TrueMarginResponse, SkuMarginResult, SkuMarginInput } from '../../types';

function buildWaterfallData(r: SkuMarginResult) {
  const price = r.selling_price_vnd;
  const cogs = Math.max(0, price - r.gross_margin_vnd);
  const feeAndTax = Math.max(0, price - r.net_revenue_vnd);
  const returnCost = Math.max(0, r.expected_return_cost_per_order_vnd);
  const otherVar = Math.max(0, r.total_variable_costs_vnd - cogs - feeAndTax - returnCost);
  const netMargin = r.net_contribution_margin_vnd;

  const afterCogs = price - cogs;
  const afterFeeTax = afterCogs - feeAndTax;
  const afterReturn = afterFeeTax - returnCost;

  return [
    {
      step: 'Giá bán',
      offset: 0,
      amount: price,
      raw: price,
      color: '#2563eb',
    },
    {
      step: '− Giá vốn',
      offset: Math.max(0, afterCogs),
      amount: cogs,
      raw: -cogs,
      color: '#d97706',
    },
    {
      step: '− Phí sàn & Thuế',
      offset: Math.max(0, afterFeeTax),
      amount: feeAndTax,
      raw: -feeAndTax,
      color: '#ea580c',
    },
    {
      step: '− Hoàn COD',
      offset: Math.max(0, afterReturn),
      amount: returnCost,
      raw: -returnCost,
      color: '#dc2626',
    },
    {
      step: '− Ship/Bao bì/Ads',
      offset: Math.max(0, netMargin),
      amount: otherVar,
      raw: -otherVar,
      color: '#7c3aed',
    },
    {
      step: '= Lãi thực/đơn',
      offset: 0,
      amount: Math.abs(netMargin),
      raw: netMargin,
      color: netMargin > 0 ? '#16a34a' : '#dc2626',
    },
  ];
}

interface TrueMarginPanelProps {
  onSendNetInflowToRunway?: (payload: {
    sku: string;
    productName: string;
    dailyUnits: number;
    netInflowPerUnitVnd: number;
  }) => void;
}

export function TrueMarginPanel({ onSendNetInflowToRunway }: TrueMarginPanelProps = {}) {
  const [data, setData] = useState<TrueMarginResponse | null>(null);
  const [confirmedQuotes, setConfirmedQuotes] = useState<ConfirmedQuoteItem[]>([]);
  const [selectedQuoteId, setSelectedQuoteId] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [authRequired, setAuthRequired] = useState(false);

  // Form for custom SKU check
  const [sku, setSku] = useState('SKU-CUSTOM');
  const [name, setName] = useState('Nồi cơm điện mini đa năng');
  const [price, setPrice] = useState(250000);
  const [cogs, setCogs] = useState(110000);
  const [platformFeePct, setPlatformFeePct] = useState(13.5);
  const [fixedFeePerOrder, setFixedFeePerOrder] = useState(3000);
  const [shippingSubsidy, setShippingSubsidy] = useState(5000);
  const [returnRatePct, setReturnRatePct] = useState(6.0);
  const [returnCostPerReturn, setReturnCostPerReturn] = useState(15000);
  const [damageRateOnReturnPct, setDamageRateOnReturnPct] = useState(20);
  const [packaging, setPackaging] = useState(4000);
  const [adSpend, setAdSpend] = useState(30000);
  const [taxRegime, setTaxRegime] = useState<'hkd' | 'enterprise'>('hkd');
  const [taxRatePct, setTaxRatePct] = useState(1.5);
  const [affiliateFeePct, setAffiliateFeePct] = useState(0);
  const [shopVoucher, setShopVoucher] = useState(0);
  const [hasInputVatInvoice, setHasInputVatInvoice] = useState(true);
  const [vatRatePct, setVatRatePct] = useState(8);
  const [isImportingFile, setIsImportingFile] = useState(false);
  const [importNotice, setImportNotice] = useState('');
  const [projectedDailyUnits, setProjectedDailyUnits] = useState(10);
  const [applySampleTax15, setApplySampleTax15] = useState(false);
  const uniqueConfirmedQuotes = React.useMemo(() => {
    const seen = new Set<string>();
    return confirmedQuotes.filter((quote) => {
      if (!quote.quote_id || seen.has(quote.quote_id)) return false;
      seen.add(quote.quote_id);
      return true;
    });
  }, [confirmedQuotes]);

  useEffect(() => {
    void handleLoadInitial();
    api
      .listConfirmedQuotes()
      .then((quotes) => setConfirmedQuotes(quotes))
      .catch(() => setConfirmedQuotes([]));
  }, []);

  const handlePrefillFromQuote = (quoteId: string) => {
    setSelectedQuoteId(quoteId);
    const found = confirmedQuotes.find((q) => q.quote_id === quoteId);
    if (!found || !found.payload) return;
    const p = found.payload;
    const qty = Math.max(1, Number(p.quantity || p.moq || 1));
    const unitBase = Number(p.base_unit_price_vnd || 0);
    const landedTotal =
      qty * unitBase +
      Number(p.tax_vnd || p.vat_vnd || 0) +
      Number(p.shipping_fee_vnd || p.shipping_vnd || 0) +
      Number(p.other_cost_vnd || p.other_fees_vnd || 0);
    const landedUnitCost = qty > 0 && landedTotal > 0 ? Math.round(landedTotal / qty) : unitBase;

    if (p.sku) setSku(String(p.sku));
    if (p.product_name) setName(String(p.product_name));
    if (landedUnitCost > 0) {
      setCogs(landedUnitCost);
      if (price <= landedUnitCost) {
        setPrice(Math.round(landedUnitCost * 2.2));
      }
    }
  };

  const handleLoadInitial = async () => {
    setIsLoading(true);
    setError('');
    setAuthRequired(false);
    try {
      const res = await api.computeTrueMargin([]);
      setData(res);
    } catch (err) {
      if (isAuthRequiredError(err)) {
        setAuthRequired(true);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleCalculateCustom = async () => {
    setError('');
    setAuthRequired(false);

    if (!Number.isFinite(price) || price <= 0) {
      setError('Giá bán niêm yết phải lớn hơn 0 VND.');
      setData(null);
      return;
    }
    if (price > 10_000_000_000) {
      setError('Giá bán vượt giới hạn hợp lý (tối đa 10 tỷ VND/đơn vị). Vui lòng kiểm tra lại số chữ số 0.');
      setData(null);
      return;
    }
    if (!Number.isFinite(cogs) || cogs <= 0) {
      setError('Giá vốn nhập kho (COGS) phải lớn hơn 0 VND.');
      setData(null);
      return;
    }
    if (cogs > 10_000_000_000) {
      setError('Giá vốn nhập kho (COGS) vượt giới hạn hợp lý (tối đa 10 tỷ VND/đơn vị).');
      setData(null);
      return;
    }
    if (!Number.isFinite(platformFeePct) || platformFeePct < 0 || platformFeePct > 100) {
      setError('Phí sàn tổng hợp phải nằm trong khoảng 0% – 100%.');
      setData(null);
      return;
    }
    if (!Number.isFinite(returnRatePct) || returnRatePct < 0 || returnRatePct > 100) {
      setError('Tỷ lệ hoàn hàng COD phải nằm trong khoảng 0% – 100%.');
      setData(null);
      return;
    }
    if (!Number.isFinite(taxRatePct) || taxRatePct < 0 || taxRatePct > 100) {
      setError('Thuế khoán TMĐT / GTGT phải nằm trong khoảng 0% – 100%.');
      setData(null);
      return;
    }
    if (shippingSubsidy < 0 || returnCostPerReturn < 0 || packaging < 0 || adSpend < 0 || fixedFeePerOrder < 0) {
      setError('Chi phí cố định/đơn, hỗ trợ ship, hoàn đơn, bao bì và quảng cáo không được là số âm.');
      setData(null);
      return;
    }
    if (!Number.isFinite(damageRateOnReturnPct) || damageRateOnReturnPct < 0 || damageRateOnReturnPct > 100) {
      setError('Tỷ lệ hàng hoàn hư hỏng phải nằm trong khoảng 0% – 100%.');
      setData(null);
      return;
    }

    setIsLoading(true);
    const item: SkuMarginInput = {
      sku: sku.trim() || 'SKU-CUSTOM',
      product_name: name.trim() || 'Sản phẩm chưa đặt tên',
      selling_price_vnd: Math.round(price),
      cogs_vnd: Math.round(cogs),
      platform_fee_pct: platformFeePct,
      fixed_fee_per_order_vnd: Math.round(fixedFeePerOrder),
      shipping_subsidy_vnd: Math.round(shippingSubsidy),
      return_rate_pct: returnRatePct,
      return_cost_per_return_vnd: Math.round(returnCostPerReturn),
      damage_rate_on_return_pct: damageRateOnReturnPct,
      packaging_vnd: Math.round(packaging),
      ad_spend_per_order_vnd: Math.round(adSpend),
      affiliate_fee_pct: affiliateFeePct,
      shop_voucher_per_order_vnd: Math.round(shopVoucher),
      tax_regime: taxRegime,
      ...(taxRegime === 'enterprise'
        ? { has_input_vat_invoice: hasInputVatInvoice, vat_rate_pct: vatRatePct }
        : { tax_rate_pct: taxRatePct }),
    };
    try {
      const res = await api.computeTrueMargin([item]);
      setData(res);
    } catch (err) {
      setData(null);
      if (isAuthRequiredError(err)) {
        setAuthRequired(true);
        setError('Vui lòng đăng nhập để chạy bóc tách biên lợi nhuận thực tế cho SKU.');
      } else {
        setError(err instanceof Error ? err.message : 'Không thể tính biên lợi nhuận thực tế. Hãy thử lại.');
      }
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
          {uniqueConfirmedQuotes.length > 0 ? (
            <div className="flex min-w-0 flex-1 items-center gap-2 sm:flex-none">
              <FolderOpen className="size-4 text-primary shrink-0" />
              <select
                aria-label="Nạp nhanh từ báo giá đã xác nhận"
                value={selectedQuoteId}
                onChange={(e) => handlePrefillFromQuote(e.target.value)}
                className="w-full min-w-0 max-w-full rounded-control border border-primary/30 bg-primary/5 px-2.5 py-1.5 text-xs font-medium text-fg sm:w-[34rem]"
              >
                <option value="">-- Nạp nhanh COGS từ báo giá đã xác nhận --</option>
                {uniqueConfirmedQuotes.map((q) => {
                  const quoteName = q.payload?.product_name || q.payload?.sku || q.quote_id;
                  const dateLabel = q.confirmed_at
                    ? ` · ${new Date(q.confirmed_at).toLocaleDateString('vi-VN')}`
                    : '';
                  return (
                    <option key={q.quote_id} value={q.quote_id} title={`${quoteName}${dateLabel} · ${q.quote_id}`}>
                      {quoteName}{dateLabel} ({q.quote_id})
                    </option>
                  );
                })}
              </select>
            </div>
          ) : (
            <span className="text-xs text-muted font-mono">Tránh bẫy "Bán đắt hàng nhưng tài khoản rỗng"</span>
          )}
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
            <label className="text-caption text-muted">Phí hạ tầng cố định/đơn (VND)</label>
            <input
              type="number"
              min="0"
              step="500"
              value={fixedFeePerOrder}
              onChange={(e) => setFixedFeePerOrder(Number(e.target.value))}
              className="mt-1 w-full rounded-control border border-border bg-surface-2 px-3 py-1.5 text-sm font-mono"
            />
            <p className="mt-1 text-2xs text-muted">Mặc định {formatVnd(3000)}/đơn theo biểu phí sàn 2025–2026.</p>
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
            <p className="mt-1 text-2xs text-muted">Ship hoàn 2 chiều và xử lý mỗi đơn hoàn.</p>
          </div>
          <div>
            <label className="text-caption text-muted">Tỷ lệ hàng hoàn hư hỏng (%)</label>
            <input
              type="number"
              min="0"
              max="100"
              step="5"
              value={damageRateOnReturnPct}
              onChange={(e) => setDamageRateOnReturnPct(Number(e.target.value))}
              className="mt-1 w-full rounded-control border border-border bg-surface-2 px-3 py-1.5 text-sm font-mono"
            />
            <p className="mt-1 text-2xs text-muted">% hàng hoàn móp méo không thể nhập kho bán lại.</p>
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
          <div>
            <label className="text-caption text-muted">Hoa hồng Affiliate / KOC (%)</label>
            <input
              type="number"
              min="0"
              max="50"
              step="0.5"
              value={affiliateFeePct}
              onChange={(e) => setAffiliateFeePct(Math.max(0, Number(e.target.value)))}
              className="mt-1 w-full rounded-control border border-border bg-surface-2 px-3 py-1.5 text-sm font-mono"
            />
          </div>
          <div>
            <label className="text-caption text-muted">Voucher Shop tự tài trợ (VND/đơn)</label>
            <input
              type="number"
              min="0"
              step="1000"
              value={shopVoucher}
              onChange={(e) => setShopVoucher(Math.max(0, Number(e.target.value)))}
              className="mt-1 w-full rounded-control border border-border bg-surface-2 px-3 py-1.5 text-sm font-mono"
            />
          </div>
          <div>
            <label className="text-caption text-muted">Chế độ thuế</label>
            <select
              aria-label="Chế độ thuế áp dụng"
              value={taxRegime}
              onChange={(e) => {
                const next = e.target.value === 'enterprise' ? 'enterprise' : 'hkd';
                setTaxRegime(next);
                if (next === 'hkd' && (taxRatePct === 10 || taxRatePct === 8)) setTaxRatePct(1.5);
              }}
              className="mt-1 w-full rounded-control border border-border bg-surface-2 px-3 py-1.5 text-sm text-fg"
            >
              <option value="hkd">Hộ/Cá nhân KD (1.5% NĐ 117/2025)</option>
              <option value="enterprise">Công ty (VAT khấu trừ + TNDN 20%)</option>
            </select>
          </div>
          {taxRegime === 'hkd' ? (
            <div>
              <label className="text-caption text-muted">Thuế suất khoán (%)</label>
              <input
                type="number"
                step="0.5"
                min="0"
                value={taxRatePct}
                onChange={(e) => setTaxRatePct(Number(e.target.value))}
                className="mt-1 w-full rounded-control border border-border bg-surface-2 px-3 py-1.5 text-sm font-mono"
              />
              <p className="mt-1 text-2xs text-muted">Sàn khấu trừ tại nguồn 1% GTGT + 0.5% TNCN.</p>
            </div>
          ) : (
            <div className="space-y-2">
              <div>
                <label className="text-caption text-muted">Thuế suất GTGT / VAT (%)</label>
                <input
                  type="number"
                  step="1"
                  min="0"
                  max="20"
                  value={vatRatePct}
                  onChange={(e) => setVatRatePct(Math.max(0, Math.min(20, Number(e.target.value))))}
                  className="mt-1 w-full rounded-control border border-border bg-surface-2 px-3 py-1.5 text-sm font-mono"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-fg cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={hasInputVatInvoice}
                  onChange={(e) => setHasInputVatInvoice(e.target.checked)}
                  className="accent-primary"
                />
                <span>Có HĐ GTGT đầu vào (Chính ngạch)</span>
              </label>
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
          {importNotice && (
            <p className="mr-auto rounded-control border border-success/30 bg-success/10 px-3 py-1.5 text-xs text-success">
              {importNotice}
            </p>
          )}
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-control border border-border bg-surface-2 px-3 py-1.5 text-xs font-medium text-fg transition hover:border-primary/40 hover:text-primary">
            <Upload className="size-3.5" aria-hidden="true" />
            <span>{isImportingFile ? 'Đang đọc file sàn...' : 'Nạp nhanh file sàn (.xlsx/.csv)'}</span>
            <input
              type="file"
              accept=".xlsx,.csv"
              className="sr-only"
              disabled={isImportingFile}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setIsImportingFile(true);
                setError('');
                setImportNotice('');
                try {
                  const parsed = await api.uploadSettlement(file, 0, 'VND');
                  if (parsed.avg_order_value_vnd && parsed.avg_order_value_vnd > 0) {
                    setPrice(parsed.avg_order_value_vnd);
                    setImportNotice(
                      `Đã nạp ${parsed.parsed_orders_count ?? parsed.total_rows} dòng từ ${parsed.platform}: giá trị đơn TB ~${formatVnd(parsed.avg_order_value_vnd)}.`,
                    );
                  } else {
                    setImportNotice(
                      `Đã đọc ${parsed.total_rows} dòng từ ${parsed.platform} (tổng ${formatVnd(parsed.total_expected_vnd)}).`,
                    );
                  }
                } catch (err: any) {
                  setError(err?.message || 'Không thể đọc file sàn.');
                } finally {
                  setIsImportingFile(false);
                }
              }}
            />
          </label>
          {error && (
            <p
              role={authRequired ? 'status' : 'alert'}
              className={`mr-auto rounded-control border px-3 py-2 text-xs ${
                authRequired
                  ? 'border-border bg-surface-2 text-muted'
                  : 'border-danger/30 bg-danger/10 text-danger'
              }`}
            >
              {error}
            </p>
          )}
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
              {(() => {
                const rawTax = r.tax_per_order_vnd ?? 0;
                const simulatedTax = rawTax === 0 && applySampleTax15 ? Math.round(r.selling_price_vnd * 0.015) : rawTax;
                const netMarginDisplay = rawTax === 0 && applySampleTax15 ? r.net_contribution_margin_vnd - simulatedTax : r.net_contribution_margin_vnd;
                const netMarginPctDisplay =
                  rawTax === 0 && applySampleTax15 && r.selling_price_vnd > 0
                    ? Number(((netMarginDisplay / r.selling_price_vnd) * 100).toFixed(1))
                    : r.net_contribution_margin_pct;
                return (
                  <>
                    <p
                      className={`mt-1 font-mono text-base font-extrabold ${
                        netMarginDisplay > 0 ? 'text-success' : 'text-danger'
                      }`}
                    >
                      {formatVnd(netMarginDisplay)}{' '}
                      <span className="text-xs font-normal">({netMarginPctDisplay}%)</span>
                    </p>
                    <span className="text-2xs text-muted">Sau trừ phí sàn, ship, hoàn, ads{simulatedTax > 0 ? ', thuế' : ''}</span>
                  </>
                );
              })()}
            </div>

            <div className="rounded-control border border-border bg-surface-2/40 p-3">
              <span className="text-2xs text-muted uppercase">Tổng chi phí biến đổi</span>
              {(() => {
                const rawTax = r.tax_per_order_vnd ?? 0;
                const simulatedTax = rawTax === 0 && applySampleTax15 ? Math.round(r.selling_price_vnd * 0.015) : rawTax;
                const totalVarDisplay = rawTax === 0 && applySampleTax15 ? r.total_variable_costs_vnd + simulatedTax : r.total_variable_costs_vnd;
                return (
                  <>
                    <p className="mt-1 font-mono text-base font-bold text-danger">
                      {formatVnd(totalVarDisplay)}
                    </p>
                    <span className="text-2xs text-muted">Chi phí thực sự để giao thành công 1 đơn</span>
                    <span className="mt-1 block text-2xs text-muted">
                      Hoàn kỳ vọng: {formatVnd(r.expected_return_cost_per_order_vnd)}/đơn · Thuế:{' '}
                      <strong className="text-fg">{formatVnd(simulatedTax)}/đơn</strong>
                      {rawTax === 0 && (
                        <>
                          {' '}
                          <span
                            className="inline-block text-2xs text-muted underline decoration-dotted cursor-help"
                            title={
                              r.tax_regime_note ||
                              'SKU mẫu mặc định chưa áp thuế HKD 1,5% theo NĐ 117/2025 (hoặc doanh nghiệp khấu trừ VAT đầu vào).'
                            }
                          >
                            ({applySampleTax15 ? 'Đã ước tính 1,5% NĐ 117/2025' : 'Chưa áp thuế 1,5%'})
                          </span>
                          <button
                            type="button"
                            onClick={() => setApplySampleTax15((v) => !v)}
                            className="ml-1.5 inline-flex items-center rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary hover:bg-primary/15"
                          >
                            {applySampleTax15 ? 'Về 0 VND' : 'Áp 1,5% NĐ 117/2025'}
                          </button>
                        </>
                      )}
                    </span>
                  </>
                );
              })()}
            </div>

            <div className="rounded-control border border-border bg-surface-2/40 p-3">
              <span className="text-2xs text-muted uppercase">Hòa vốn Kế toán &amp; Tiền mặt (BEP)</span>
              <p className="mt-1 font-mono text-base font-bold text-fg">
                {r.break_even_units.toLocaleString('vi-VN')} đơn
                {r.cash_break_even_units != null && (
                  <span className="ml-1.5 text-xs font-semibold text-primary">
                    (Tiền mặt: {r.cash_break_even_units.toLocaleString('vi-VN')} đơn)
                  </span>
                )}
              </p>
              <span className="text-2xs text-muted">
                Định phí tính: {formatVnd(r.fixed_overhead_used_vnd ?? 10_000_000)}
                {r.roas_breakeven ? ` · ROAS hòa vốn: ${r.roas_breakeven}x` : ''}
              </span>
              {r.tax_regime_note && (
                <span className="mt-1 block text-2xs text-muted">{r.tax_regime_note}</span>
              )}
            </div>
          </div>

          {onSendNetInflowToRunway && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-control border border-primary/25 bg-primary/5 p-3 text-xs">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-fg flex items-center gap-1.5">
                  <TrendingUp className="size-3.5 text-primary" /> Đưa dòng thu thuần từ SKU sang Runway Sinh tồn
                </p>
                <p className="mt-0.5 text-muted">
                  Thu thuần ước tính về ví sàn: <strong className="font-mono text-fg">{formatVnd(Math.max(0, r.net_revenue_vnd - (r.tax_per_order_vnd ?? 0)))}/đơn</strong> · Lãi đóng góp thực: <strong className="font-mono text-fg">{formatVnd(r.net_contribution_margin_vnd)}/đơn</strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1.5 text-muted">
                  <span>SL bán/ngày</span>
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    value={projectedDailyUnits}
                    onChange={(e) => setProjectedDailyUnits(Math.max(1, Number(e.target.value) || 1))}
                    className="w-16 rounded-control border border-border bg-surface px-2 py-1 font-mono text-xs text-fg"
                  />
                </label>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    onSendNetInflowToRunway({
                      sku: r.sku,
                      productName: r.product_name,
                      dailyUnits: projectedDailyUnits,
                      netInflowPerUnitVnd: Math.max(1, r.net_revenue_vnd - (r.tax_per_order_vnd ?? 0)),
                    })
                  }
                >
                  Đẩy dòng thu sang Runway
                </Button>
              </div>
            </div>
          )}

          {/* Waterfall Cost Breakdown Visualization */}
          <div className="mt-4 rounded-panel border border-border bg-surface-2/30 p-3.5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-fg">
                Biểu đồ Thác nước Bóc tách Chi phí trên 1 Đơn hàng (Waterfall)
              </span>
              <span className="text-2xs text-muted font-mono">
                Tỷ trọng chi phí biến đổi: {Math.round((r.total_variable_costs_vnd / Math.max(1, r.selling_price_vnd)) * 100)}% giá bán
              </span>
            </div>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={buildWaterfallData(r)} margin={{ top: 8, right: 12, left: -10, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="step" tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={(v) => formatCompactVnd(Number(v))} tick={{ fontSize: 10 }} />
                  <Tooltip
                    formatter={(_val: any, _name: any, props: any) => [
                      formatVnd(Number(props?.payload?.raw ?? 0)),
                      props?.payload?.step ?? 'Khoản mục',
                    ]}
                    contentStyle={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <ReferenceLine y={0} stroke="var(--border)" />
                  <Bar dataKey="offset" stackId="waterfall" fill="transparent" isAnimationActive={false} />
                  <Bar dataKey="amount" stackId="waterfall" radius={[4, 4, 4, 4]}>
                    {buildWaterfallData(r).map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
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
