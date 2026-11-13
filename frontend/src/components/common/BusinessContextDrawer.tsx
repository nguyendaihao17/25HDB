import React, { useState, useEffect } from 'react';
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
      setTimeout(() => {
        onClose();
      }, 700);
    } catch (err) {
      setStatusMsg({ type: 'error', text: err instanceof Error ? err.message : 'Lỗi khi lưu bối cảnh.' });
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-card border border-border rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden my-8">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border bg-muted/20">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
              <Wallet className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground">Bối Cảnh Tài Chính Doanh Nghiệp</h3>
              <p className="text-xs text-muted-foreground">Các tham số thực tế áp dụng cho mô phỏng MORPHOS</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-5 max-h-[70vh] overflow-y-auto">
          {statusMsg && (
            <div
              className={`p-3 rounded-lg text-xs flex items-center gap-2 border ${
                statusMsg.type === 'success'
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                  : 'bg-destructive/10 text-destructive border-destructive/20'
              }`}
            >
              {statusMsg.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {/* Quick Preset: Synthetic */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                <span>Dữ liệu thử nghiệm</span>
                <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-500/20 border border-amber-500/30">
                  SYNTHETIC
                </span>
              </div>
              <p className="text-[11px] text-amber-600/90 dark:text-amber-400/90">
                Nhanh chóng điền số liệu mẫu thực tế của xưởng carton để thử tính năng.
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={fillSyntheticDemo} leftIcon={<Sparkles className="w-3.5 h-3.5 text-amber-500" />}>
              Nạp mẫu
            </Button>
          </div>

          {/* Core Balance Parameters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                Tiền mặt sẵn có ban đầu (VND) <span className="text-primary">*</span>
              </label>
              <input
                type="number"
                min={0}
                step={1000000}
                value={initialCash}
                onChange={e => setInitialCash(Math.max(0, parseInt(e.target.value) || 0))}
                className="w-full px-3 py-2 text-xs bg-background border border-border rounded-lg text-foreground font-mono focus:ring-1 focus:ring-primary"
              />
              <span className="text-[11px] text-muted-foreground block">{formatVnd(initialCash)}</span>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                Dự trữ tối thiểu bắt buộc (VND) <span className="text-primary">*</span>
              </label>
              <input
                type="number"
                min={0}
                step={500000}
                value={minReserve}
                onChange={e => setMinReserve(Math.max(0, parseInt(e.target.value) || 0))}
                className="w-full px-3 py-2 text-xs bg-background border border-border rounded-lg text-foreground font-mono focus:ring-1 focus:ring-primary"
              />
              <span className="text-[11px] text-muted-foreground block">{formatVnd(minReserve)}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                Lãi suất vay ngắn hạn tham chiếu (%/năm)
              </label>
              <input
                type="number"
                min={0}
                max={50}
                step={0.1}
                value={loanRate}
                onChange={e => setLoanRate(Math.max(0, parseFloat(e.target.value) || 0))}
                className="w-full px-3 py-2 text-xs bg-background border border-border rounded-lg text-foreground focus:ring-1 focus:ring-primary"
              />
              <span className="text-[11px] text-muted-foreground block">Dùng đối chiếu chi phí vốn ngầm</span>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                Độ trễ đối soát tiền về từ sàn (ngày)
              </label>
              <input
                type="number"
                min={0}
                max={60}
                step={1}
                value={settlementDelay}
                onChange={e => setSettlementDelay(Math.max(0, parseInt(e.target.value) || 0))}
                className="w-full px-3 py-2 text-xs bg-background border border-border rounded-lg text-foreground focus:ring-1 focus:ring-primary"
              />
              <span className="text-[11px] text-muted-foreground block">Shopee/TikTok Shop thường 7–14 ngày</span>
            </div>
          </div>

          {/* Expected Cash Inflows */}
          <div className="space-y-2.5 pt-2 border-t border-border">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-foreground">Dòng tiền thu kỳ vọng (Expected Inflows)</div>
                <div className="text-[11px] text-muted-foreground">Khoản thu về trong chu kỳ để bù đắp thanh toán đợt sau</div>
              </div>
              <Button variant="ghost" size="sm" onClick={addInflowRow} leftIcon={<Plus className="w-3.5 h-3.5" />}>
                Thêm khoản thu
              </Button>
            </div>

            {inflows.length === 0 ? (
              <div className="text-center py-4 bg-muted/20 border border-dashed border-border rounded-xl text-xs text-muted-foreground">
                Chưa có khoản thu nào. Nhấn "Thêm khoản thu" nếu có khoản tiền về dự kiến.
              </div>
            ) : (
              <div className="space-y-2">
                {inflows.map((inf, idx) => (
                  <div key={idx} className="flex items-center gap-2 p-2 bg-muted/30 rounded-lg border border-border">
                    <div className="w-20">
                      <label className="text-[10px] text-muted-foreground block">Ngày</label>
                      <input
                        type="number"
                        min={0}
                        max={180}
                        value={inf.day}
                        onChange={e => updateInflow(idx, 'day', parseInt(e.target.value) || 0)}
                        className="w-full px-2 py-1 text-xs bg-background border border-border rounded text-foreground"
                      />
                    </div>
                    <div className="flex-1">
                      <label className="text-[10px] text-muted-foreground block">Số tiền (VND)</label>
                      <input
                        type="number"
                        min={0}
                        step={1000000}
                        value={inf.amount_vnd}
                        onChange={e => updateInflow(idx, 'amount_vnd', parseInt(e.target.value) || 0)}
                        className="w-full px-2 py-1 text-xs bg-background border border-border rounded text-foreground font-mono"
                      />
                    </div>
                    <div className="flex-1">
                      <label className="text-[10px] text-muted-foreground block">Mô tả</label>
                      <input
                        type="text"
                        value={inf.description}
                        onChange={e => updateInflow(idx, 'description', e.target.value)}
                        placeholder="VD: Thu khách hàng A"
                        className="w-full px-2 py-1 text-xs bg-background border border-border rounded text-foreground"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => removeInflowRow(idx)}
                      className="p-1.5 mt-3 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded transition-colors"
                      title="Xóa khoản thu"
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
        <div className="flex items-center justify-end gap-2 p-4 border-t border-border bg-muted/20">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
            Đóng
          </Button>
          <Button variant="primary" size="sm" onClick={saveContext} disabled={saving} leftIcon={<Save className="w-3.5 h-3.5" />}>
            {saving ? 'Đang lưu...' : 'Lưu bối cảnh'}
          </Button>
        </div>
      </div>
    </div>
  );
};
