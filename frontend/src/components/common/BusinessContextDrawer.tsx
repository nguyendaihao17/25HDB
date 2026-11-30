import React, { useState, useEffect, useRef } from 'react';
import { Wallet, X, Plus, Trash2, Save, Sparkles, CheckCircle2, AlertCircle, LogIn } from 'lucide-react';
import { Button } from './Button';
import { api, isAuthRequiredError } from '../../services/api';
import type {
  BusinessContextInput,
  BusinessContextResponse,
  BusinessContextInflow,
  BusinessFixedCost,
  BusinessPurchaseOutflow,
} from '../../types';
import { formatVnd } from '../../utils/formatters';

const MAX_SAFE_INT = Number.MAX_SAFE_INTEGER;

interface BusinessContextDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onContextUpdated: (context: BusinessContextResponse) => void;
  isGuest?: boolean;
  onRequestSignIn?: () => void;
}

const FIXED_COST_CATEGORIES: Array<{ value: string; label: string; defaultCanCut: boolean }> = [
  { value: 'operations', label: 'Vận hành chung', defaultCanCut: true },
  { value: 'staff', label: 'Nhân sự / Lương', defaultCanCut: true },
  { value: 'warehouse', label: 'Kho bãi / Mặt bằng', defaultCanCut: true },
  { value: 'ads', label: 'Ví Ads trả trước', defaultCanCut: true },
  { value: 'loan', label: 'Vay nợ / Trả góp NH', defaultCanCut: false },
  { value: 'tax', label: 'Thuế & BHXH cố định', defaultCanCut: false },
];

export const BusinessContextDrawer: React.FC<BusinessContextDrawerProps> = ({
  isOpen,
  onClose,
  onContextUpdated,
  isGuest = false,
  onRequestSignIn,
}) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const [initialCash, setInitialCash] = useState<number>(50000000);
  const [minReserve, setMinReserve] = useState<number>(5000000);
  const [loanRate, setLoanRate] = useState<number>(9.0); // 9%
  const [settlementDelay, setSettlementDelay] = useState<number>(7);
  const [inflows, setInflows] = useState<BusinessContextInflow[]>([]);
  const [fixedCosts, setFixedCosts] = useState<BusinessFixedCost[]>([]);
  const [purchaseOutflows, setPurchaseOutflows] = useState<BusinessPurchaseOutflow[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [authNeeded, setAuthNeeded] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadCurrentContext = async () => {
    setLoading(true);
    setAuthNeeded(false);
    setStatusMsg(null);
    try {
      const ctx = await api.getBusinessContext();
      if (ctx) {
        setInitialCash(ctx.initial_cash_vnd);
        setMinReserve(ctx.min_reserve_vnd);
        setLoanRate(roundTo(ctx.short_term_loan_rate_annual * 100, 2));
        setSettlementDelay(ctx.platform_settlement_delay_days);
        setInflows(ctx.expected_inflows || []);
        setFixedCosts(ctx.fixed_costs || []);
        setPurchaseOutflows(ctx.purchase_outflows || []);
      }
    } catch (err) {
      if (isAuthRequiredError(err)) {
        setAuthNeeded(true);
      } else {
        setStatusMsg({
          type: 'error',
          text: err instanceof Error ? err.message : 'Không thể tải bối cảnh doanh nghiệp.',
        });
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      if (!dialog.current?.open) dialog.current?.showModal();
      void loadCurrentContext();
    } else if (dialog.current?.open) {
      dialog.current.close();
    }
  }, [isOpen]);

  const roundTo = (num: number, dec: number) => Math.round(num * Math.pow(10, dec)) / Math.pow(10, dec);

  const addInflowRow = () => {
    setInflows(rows => rows.length >= 100
      ? rows
      : [...rows, { day: 15, amount_vnd: 20000000, description: 'Thu tiền khách hàng', is_realized: true }]);
  };

  const removeInflowRow = (index: number) => {
    setInflows(inflows.filter((_, i) => i !== index));
  };

  const updateInflow = (index: number, field: keyof BusinessContextInflow, val: any) => {
    const next = [...inflows];
    next[index] = { ...next[index], [field]: val };
    setInflows(next);
  };

  const updateFixedCost = (index: number, field: keyof BusinessFixedCost, value: string | number | boolean) => {
    setFixedCosts(current => current.map((item, itemIndex) =>
      itemIndex === index ? { ...item, [field]: value } : item
    ));
  };

  const updatePurchaseOutflow = (index: number, field: keyof BusinessPurchaseOutflow, value: string | number | boolean) => {
    setPurchaseOutflows(current => current.map((item, itemIndex) =>
      itemIndex === index ? { ...item, [field]: value } : item
    ));
  };

  const fillSyntheticDemo = () => {
    setInitialCash(40000000);
    setMinReserve(5000000);
    setLoanRate(9.0);
    setSettlementDelay(7);
    setFixedCosts([
      { day: 5, amount_vnd: 8000000, label: 'Lương nhân viên đóng gói', recurs_monthly: true, can_cut: true, cost_category: 'staff' },
      { day: 15, amount_vnd: 5000000, label: 'Thuê kho bãi', recurs_monthly: true, can_cut: true, cost_category: 'warehouse' },
      { day: 25, amount_vnd: 2000000, label: 'Phần mềm & viễn thông', recurs_monthly: true, can_cut: true, cost_category: 'operations' },
    ]);
    setPurchaseOutflows([
      { day: 10, amount_vnd: 35000000, label: 'Thanh toán đợt 1 đơn hàng xưởng', recurs_monthly: false, cost_category: 'inventory' },
      { day: 40, amount_vnd: 40000000, label: 'Thanh toán đợt 2 đơn hàng xưởng', recurs_monthly: false, cost_category: 'inventory' },
    ]);
    setInflows([
      { day: 17, amount_vnd: 35000000, description: 'Thu tiền khách sỉ (Đợt 1)', is_realized: true },
      { day: 25, amount_vnd: 15000000, description: 'Đối soát sàn Shopee', is_realized: true },
    ]);
    setStatusMsg({ type: 'success', text: 'Đã nạp bộ dữ liệu mẫu (SYNTHETIC) cho SME.' });
  };

  const saveContext = async () => {
    if (!Number.isSafeInteger(initialCash) || initialCash < 0 || initialCash > MAX_SAFE_INT) {
      setStatusMsg({
        type: 'error',
        text: `Tiền mặt đầu kỳ phải là số nguyên từ 0 đến ${MAX_SAFE_INT.toLocaleString('vi-VN')} VND.`,
      });
      return;
    }
    setSaving(true);
    setStatusMsg(null);
    try {
      const payload: BusinessContextInput = {
        initial_cash_vnd: initialCash,
        min_reserve_vnd: minReserve,
        short_term_loan_rate_annual: loanRate / 100.0,
        platform_settlement_delay_days: settlementDelay,
        expected_inflows: inflows,
        fixed_costs: fixedCosts,
        purchase_outflows: purchaseOutflows,
      };
      const res = await api.saveBusinessContext(payload, { promptAuthOn401: false });
      setStatusMsg({ type: 'success', text: 'Đã lưu bối cảnh tài chính vào máy chủ thành công!' });
      onContextUpdated(res);
      dialog.current?.close();
    } catch (err) {
      if (isAuthRequiredError(err)) {
        setAuthNeeded(true);
        setStatusMsg({ type: 'error', text: 'Cần đăng nhập để lưu bối cảnh tài chính vào tài khoản.' });
      } else {
        setStatusMsg({ type: 'error', text: err instanceof Error ? err.message : 'Lỗi khi lưu bối cảnh.' });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSignInFromDrawer = () => {
    dialog.current?.close();
    onClose();
    onRequestSignIn?.();
  };

  if (!isOpen) return null;

  return (
    <dialog ref={dialog} onClose={onClose} onCancel={event => { if (saving) event.preventDefault(); }} aria-labelledby="finance-context-heading" className="workspace-dialog surface-raised fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-xl overflow-hidden p-0 text-fg">
      <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
              <Wallet className="w-4 h-4" />
            </div>
            <div>
              <h2 id="finance-context-heading" className="text-h3">Bối cảnh tài chính doanh nghiệp</h2>
              <p className="text-caption text-muted">Dữ liệu dùng cho mô phỏng MORPHOS.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            disabled={saving}
            aria-label="Đóng bối cảnh tài chính"
            className="advisor-icon-button"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="min-h-0 space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-5" aria-busy={loading}>
          {(authNeeded || (isGuest && statusMsg?.type === 'error')) && (
            <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-primary/25 bg-primary/5 p-3 text-xs text-fg">
              <span>Đang ở chế độ xem trước. Đăng nhập để tải và đồng bộ bối cảnh tài chính theo tài khoản.</span>
              {onRequestSignIn && (
                <Button variant="secondary" size="sm" onClick={handleSignInFromDrawer} leftIcon={<LogIn className="size-3.5" />}>
                  Đăng nhập
                </Button>
              )}
            </div>
          )}
          {statusMsg && (
            <div
              role="status"
              className={`p-3 rounded-lg text-xs flex items-center gap-2 border ${
                statusMsg.type === 'success'
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                  : 'bg-danger/10 text-danger border-danger/20'
              }`}
            >
              {statusMsg.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {/* Quick Preset: Synthetic */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-warning/20 bg-warning/10 p-3">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-warning">
                <span>Dữ liệu thử nghiệm</span>
                <span className="text-caption font-bold px-1.5 py-0.2 rounded bg-amber-500/20 border border-amber-500/30">
                  SYNTHETIC
                </span>
              </div>
              <p className="text-caption text-muted">
                Điền số liệu mẫu của xưởng carton để thử mô phỏng.
              </p>
            </div>
            <Button variant="secondary" size="sm" disabled={loading || saving} onClick={fillSyntheticDemo} leftIcon={<Sparkles className="size-3.5 text-warning" />}>
              Nạp mẫu
            </Button>
          </div>

          {/* Core Balance Parameters */}
          <fieldset disabled={loading || saving} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="finance-initial-cash" className="text-sm font-medium">
                Tiền mặt sẵn có ban đầu (VND) <span className="text-primary">*</span>
              </label>
              <input
                type="number"
                id="finance-initial-cash"
                min={0}
                max={MAX_SAFE_INT}
                step={1000000}
                value={initialCash}
                onChange={e => setInitialCash(Math.max(0, parseInt(e.target.value) || 0))}
                aria-invalid={!Number.isSafeInteger(initialCash) || initialCash > MAX_SAFE_INT}
                className="workspace-input"
              />
              <span className="text-caption text-muted block">{formatVnd(initialCash)}</span>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="finance-min-reserve" className="text-sm font-medium">
                Dự trữ tối thiểu bắt buộc (VND) <span className="text-primary">*</span>
              </label>
              <input
                type="number"
                id="finance-min-reserve"
                min={0}
                step={500000}
                value={minReserve}
                onChange={e => setMinReserve(Math.max(0, parseInt(e.target.value) || 0))}
                className="workspace-input"
              />
              <span className="text-caption text-muted block">{formatVnd(minReserve)}</span>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="finance-loan-rate" className="text-sm font-medium">
                Lãi suất vay ngắn hạn tham chiếu (%/năm)
              </label>
              <input
                type="number"
                id="finance-loan-rate"
                min={0}
                max={50}
                step={0.1}
                value={loanRate}
                onChange={e => setLoanRate(Math.max(0, parseFloat(e.target.value) || 0))}
                className="workspace-input"
              />
              <span className="text-caption text-muted block">Dùng đối chiếu chi phí vốn ngầm</span>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="finance-settlement-delay" className="text-sm font-medium">
                Độ trễ đối soát tiền về từ sàn (ngày)
              </label>
              <input
                type="number"
                id="finance-settlement-delay"
                min={0}
                max={60}
                step={1}
                value={settlementDelay}
                onChange={e => setSettlementDelay(Math.max(0, parseInt(e.target.value) || 0))}
                className="workspace-input"
              />
              <span className="text-caption text-muted block">Shopee/TikTok Shop thường 7–14 ngày</span>
            </div>
          </fieldset>

          <section aria-labelledby="finance-fixed-costs-heading" className="space-y-2.5 border-t border-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 id="finance-fixed-costs-heading" className="text-h3">Chi phí vận hành</h3>
                <p className="text-caption text-muted">Nhập chi phí thực tế; khoản lặp lại sẽ được tính mỗi 30 ngày.</p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={loading || saving}
                onClick={() => setFixedCosts(current => [...current, {
                  day: 1,
                  amount_vnd: 1,
                  label: '',
                  recurs_monthly: true,
                  can_cut: true,
                  cost_category: 'operations',
                }])}
                leftIcon={<Plus className="size-3.5" />}
              >
                Thêm chi phí
              </Button>
            </div>
            {fixedCosts.length === 0 ? (
              <p className="rounded-control border border-dashed border-border bg-surface-2 p-3 text-caption text-muted">
                Chưa có chi phí vận hành. Radar Sinh tồn sẽ không dùng số liệu chi phí mẫu.
              </p>
            ) : fixedCosts.map((cost, index) => (
              <div key={`fixed-cost-${index}`} className="grid gap-2 rounded-control border border-border bg-surface-2 p-3 sm:grid-cols-[5.5rem_minmax(8rem,1fr)_minmax(8rem,1fr)_auto]">
                <label className="text-caption text-muted">
                  Ngày bắt đầu
                  <input
                    type="number"
                    min={1}
                    max={730}
                    value={cost.day}
                    disabled={loading || saving}
                    onChange={event => updateFixedCost(index, 'day', Number(event.target.value))}
                    className="workspace-input mt-1 bg-surface px-2"
                  />
                </label>
                <label className="text-caption text-muted">
                  Chi phí (VND)
                  <input
                    type="number"
                    min={1}
                    step={100000}
                    value={cost.amount_vnd}
                    disabled={loading || saving}
                    onChange={event => updateFixedCost(index, 'amount_vnd', Number(event.target.value))}
                    className="workspace-input mt-1 bg-surface px-2 font-mono"
                  />
                </label>
                <label className="text-caption text-muted">
                  Nội dung
                  <input
                    type="text"
                    maxLength={160}
                    value={cost.label}
                    disabled={loading || saving}
                    onChange={event => updateFixedCost(index, 'label', event.target.value)}
                    placeholder="VD: Thuê kho"
                    className="workspace-input mt-1 bg-surface px-2"
                  />
                </label>
                <button
                  type="button"
                  disabled={loading || saving}
                  onClick={() => setFixedCosts(current => current.filter((_, itemIndex) => itemIndex !== index))}
                  className="mt-4 rounded-control p-2 text-muted hover:bg-danger/10 hover:text-danger"
                  aria-label={`Xóa chi phí ${index + 1}`}
                >
                  <Trash2 className="size-4" />
                </button>
                <label className="text-caption text-muted sm:col-span-2">
                  Nhóm định phí
                  <select
                    aria-label={`Nhóm định phí ${index + 1}`}
                    value={cost.cost_category ?? 'operations'}
                    disabled={loading || saving}
                    onChange={event => {
                      const cat = event.target.value;
                      const meta = FIXED_COST_CATEGORIES.find(c => c.value === cat);
                      setFixedCosts(current => current.map((item, itemIndex) =>
                        itemIndex === index
                          ? { ...item, cost_category: cat, can_cut: meta ? meta.defaultCanCut : (item.can_cut ?? true) }
                          : item
                      ));
                    }}
                    className="workspace-input mt-1 bg-surface px-2"
                  >
                    {FIXED_COST_CATEGORIES.map(c => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                </label>
                <div className="flex flex-wrap items-center gap-4 sm:col-span-4">
                  <label className="flex min-h-8 items-center gap-2 text-caption text-muted">
                    <input
                      type="checkbox"
                      checked={Boolean(cost.recurs_monthly)}
                      disabled={loading || saving}
                      onChange={event => updateFixedCost(index, 'recurs_monthly', event.target.checked)}
                      className="size-4 accent-primary"
                    />
                    Lặp lại mỗi 30 ngày
                  </label>
                  <label className="flex min-h-8 items-center gap-2 text-caption text-muted">
                    <input
                      type="checkbox"
                      checked={cost.can_cut ?? true}
                      disabled={loading || saving}
                      onChange={event => updateFixedCost(index, 'can_cut', event.target.checked)}
                      className="size-4 accent-primary"
                    />
                    Có thể cắt giảm khi khẩn cấp
                  </label>
                </div>
              </div>
            ))}
          </section>

          <section aria-labelledby="finance-purchase-outflows-heading" className="space-y-2.5 border-t border-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 id="finance-purchase-outflows-heading" className="text-h3">Thanh toán đơn hàng / nhà cung cấp</h3>
                <p className="text-caption text-muted">Lịch chi một lần, ví dụ tiền cọc và các đợt thanh toán.</p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={loading || saving}
                onClick={() => setPurchaseOutflows(current => [...current, {
                  day: 1,
                  amount_vnd: 1,
                  label: '',
                  recurs_monthly: false,
                  cost_category: 'inventory',
                }])}
                leftIcon={<Plus className="size-3.5" />}
              >
                Thêm khoản chi
              </Button>
            </div>
            {purchaseOutflows.length === 0 ? (
              <p className="rounded-control border border-dashed border-border bg-surface-2 p-3 text-caption text-muted">
                Chưa có lịch thanh toán nhà cung cấp. Hãy thêm các khoản chi cần thẩm định.
              </p>
            ) : purchaseOutflows.map((outflow, index) => (
              <div key={`purchase-outflow-${index}`} className="grid gap-2 rounded-control border border-border bg-surface-2 p-3 sm:grid-cols-[5.5rem_minmax(8rem,1fr)_minmax(8rem,1fr)_auto]">
                <label className="text-caption text-muted">
                  Ngày chi
                  <input
                    type="number"
                    min={1}
                    max={730}
                    value={outflow.day}
                    disabled={loading || saving}
                    onChange={event => updatePurchaseOutflow(index, 'day', Number(event.target.value))}
                    className="workspace-input mt-1 bg-surface px-2"
                  />
                </label>
                <label className="text-caption text-muted">
                  Số tiền (VND)
                  <input
                    type="number"
                    min={1}
                    step={100000}
                    value={outflow.amount_vnd}
                    disabled={loading || saving}
                    onChange={event => updatePurchaseOutflow(index, 'amount_vnd', Number(event.target.value))}
                    className="workspace-input mt-1 bg-surface px-2 font-mono"
                  />
                </label>
                <label className="text-caption text-muted">
                  Nội dung
                  <input
                    type="text"
                    maxLength={160}
                    value={outflow.label}
                    disabled={loading || saving}
                    onChange={event => updatePurchaseOutflow(index, 'label', event.target.value)}
                    placeholder="VD: Đặt cọc báo giá"
                    className="workspace-input mt-1 bg-surface px-2"
                  />
                </label>
                <button
                  type="button"
                  disabled={loading || saving}
                  onClick={() => setPurchaseOutflows(current => current.filter((_, itemIndex) => itemIndex !== index))}
                  className="mt-4 rounded-control p-2 text-muted hover:bg-danger/10 hover:text-danger"
                  aria-label={`Xóa khoản chi ${index + 1}`}
                >
                  <Trash2 className="size-4" />
                </button>
                <label className="flex min-h-8 items-center gap-2 text-caption text-muted sm:col-span-4">
                  <input
                    type="checkbox"
                    checked={Boolean(outflow.recurs_monthly)}
                    disabled={loading || saving}
                    onChange={event => updatePurchaseOutflow(index, 'recurs_monthly', event.target.checked)}
                    className="size-4 accent-primary"
                  />
                  Lặp lại mỗi 30 ngày (nhập bổ sung định kỳ)
                </label>
              </div>
            ))}
          </section>

          {/* Expected Cash Inflows */}
          <div className="space-y-2.5 pt-2 border-t border-border">
          <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-h3">Khoản thu dự kiến</h3>
                <p className="text-caption text-muted">Khoản thu dùng để bù đắp thanh toán đợt sau.</p>
              </div>
              <Button variant="ghost" size="sm" disabled={loading || saving || inflows.length >= 100} onClick={addInflowRow} leftIcon={<Plus className="w-3.5 h-3.5" />}>
                Thêm khoản thu
              </Button>
            </div>
            <p className="mt-1 text-2xs text-muted">Tối đa 100 khoản thu để bảo đảm tính toán ổn định.</p>

            {inflows.length === 0 ? (
              <div className="text-center py-4 bg-surface-2 border border-dashed border-border rounded-xl text-xs text-muted">
                Chưa có khoản thu nào. Nhấn "Thêm khoản thu" nếu có khoản tiền về dự kiến.
              </div>
            ) : (
              <div className="space-y-2">
                {inflows.map((inf, idx) => (
                  <div key={idx} className="flex flex-wrap items-center gap-2 rounded-control border border-border bg-surface-2 p-2">
                    <div className="w-20">
                      <label htmlFor={`finance-inflow-day-${idx}`} className="block text-caption text-muted">Ngày</label>
                      <input
                        type="number"
                        id={`finance-inflow-day-${idx}`}
                        disabled={loading || saving}
                        min={0}
                        max={365}
                        value={inf.day}
                        onChange={e => updateInflow(idx, 'day', Math.min(365, Math.max(0, parseInt(e.target.value) || 0)))}
                        className="workspace-input bg-surface px-2"
                      />
                    </div>
                    <div className="min-w-28 flex-1">
                      <label htmlFor={`finance-inflow-amount-${idx}`} className="block text-caption text-muted">Số tiền (VND)</label>
                      <input
                        type="number"
                        id={`finance-inflow-amount-${idx}`}
                        disabled={loading || saving}
                        min={0}
                        step={1000000}
                        value={inf.amount_vnd}
                        onChange={e => updateInflow(idx, 'amount_vnd', parseInt(e.target.value) || 0)}
                        className="workspace-input bg-surface px-2 font-mono"
                      />
                    </div>
                    <div className="min-w-28 flex-1">
                      <label htmlFor={`finance-inflow-description-${idx}`} className="block text-caption text-muted">Mô tả</label>
                      <input
                        type="text"
                        id={`finance-inflow-description-${idx}`}
                        disabled={loading || saving}
                        value={inf.description}
                        onChange={e => updateInflow(idx, 'description', e.target.value)}
                        placeholder="VD: Thu khách hàng A"
                        className="workspace-input bg-surface px-2"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={loading || saving}
                      onClick={() => removeInflowRow(idx)}
                      className="p-1.5 mt-3 text-muted hover:text-danger hover:bg-danger/10 rounded transition-colors"
                      aria-label={`Xóa khoản thu ${idx + 1}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-border bg-surface-2 p-4">
          <Button variant="ghost" size="sm" onClick={() => dialog.current?.close()} disabled={saving}>
            Đóng
          </Button>
          <Button variant="primary" size="sm" onClick={saveContext} disabled={loading} isLoading={saving} leftIcon={<Save className="w-3.5 h-3.5" />}>
            {saving ? 'Đang lưu...' : 'Lưu bối cảnh'}
          </Button>
        </div>
      </div>
    </dialog>
  );
};
