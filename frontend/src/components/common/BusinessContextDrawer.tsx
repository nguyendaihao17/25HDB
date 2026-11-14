import React, { useState, useEffect, useRef } from 'react';
import { Wallet, X, Plus, Trash2, Save, Sparkles, CheckCircle2, AlertCircle } from 'lucide-react';
import { Button } from './Button';
import { api } from '../../services/api';
import type { BusinessContextInput, BusinessContextResponse, BusinessContextInflow } from '../../types';
import { formatVnd } from '../../utils/formatters';

interface BusinessContextDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onContextUpdated: (context: BusinessContextResponse) => void;
}

export const BusinessContextDrawer: React.FC<BusinessContextDrawerProps> = ({
  isOpen,
  onClose,
  onContextUpdated,
}) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const [initialCash, setInitialCash] = useState<number>(50000000);
  const [minReserve, setMinReserve] = useState<number>(5000000);
  const [loanRate, setLoanRate] = useState<number>(9.0); // 9%
  const [settlementDelay, setSettlementDelay] = useState<number>(7);
  const [inflows, setInflows] = useState<BusinessContextInflow[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadCurrentContext = async () => {
    setLoading(true);
    try {
      const ctx = await api.getBusinessContext();
      if (ctx) {
        setInitialCash(ctx.initial_cash_vnd);
        setMinReserve(ctx.min_reserve_vnd);
        setLoanRate(roundTo(ctx.short_term_loan_rate_annual * 100, 2));
        setSettlementDelay(ctx.platform_settlement_delay_days);
        setInflows(ctx.expected_inflows || []);
      }
    } catch (err) {
      console.error('Không thể tải bối cảnh doanh nghiệp:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      if (!dialog.current?.open) dialog.current?.showModal();
      void loadCurrentContext();
    }
  }, [isOpen]);

  const roundTo = (num: number, dec: number) => Math.round(num * Math.pow(10, dec)) / Math.pow(10, dec);

  const addInflowRow = () => {
    setInflows([...inflows, { day: 15, amount_vnd: 20000000, description: 'Thu tiền khách hàng', is_realized: true }]);
  };

  const removeInflowRow = (index: number) => {
    setInflows(inflows.filter((_, i) => i !== index));
  };

  const updateInflow = (index: number, field: keyof BusinessContextInflow, val: any) => {
    const next = [...inflows];
    next[index] = { ...next[index], [field]: val };
    setInflows(next);
  };

  const fillSyntheticDemo = () => {
    setInitialCash(40000000);
    setMinReserve(5000000);
    setLoanRate(9.0);
    setSettlementDelay(7);
    setInflows([
      { day: 17, amount_vnd: 35000000, description: 'Thu tiền khách sỉ (Đợt 1)', is_realized: true },
      { day: 25, amount_vnd: 15000000, description: 'Đối soát sàn Shopee', is_realized: true },
    ]);
    setStatusMsg({ type: 'success', text: 'Đã nạp bộ dữ liệu mẫu (SYNTHETIC) cho SME.' });
  };

  const saveContext = async () => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const payload: BusinessContextInput = {
        initial_cash_vnd: initialCash,
        min_reserve_vnd: minReserve,
        short_term_loan_rate_annual: loanRate / 100.0,
        platform_settlement_delay_days: settlementDelay,
        expected_inflows: inflows,
      };
      const res = await api.saveBusinessContext(payload);
      setStatusMsg({ type: 'success', text: 'Đã lưu bối cảnh tài chính vào máy chủ thành công!' });
      onContextUpdated(res);
      dialog.current?.close();
    } catch (err) {
      setStatusMsg({ type: 'error', text: err instanceof Error ? err.message : 'Lỗi khi lưu bối cảnh.' });
    } finally {
      setSaving(false);
    }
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
                step={1000000}
                value={initialCash}
                onChange={e => setInitialCash(Math.max(0, parseInt(e.target.value) || 0))}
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

          {/* Expected Cash Inflows */}
          <div className="space-y-2.5 pt-2 border-t border-border">
          <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-h3">Khoản thu dự kiến</h3>
                <p className="text-caption text-muted">Khoản thu dùng để bù đắp thanh toán đợt sau.</p>
              </div>
              <Button variant="ghost" size="sm" disabled={loading || saving} onClick={addInflowRow} leftIcon={<Plus className="w-3.5 h-3.5" />}>
                Thêm khoản thu
              </Button>
            </div>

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
                        max={180}
                        value={inf.day}
                        onChange={e => updateInflow(idx, 'day', parseInt(e.target.value) || 0)}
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
