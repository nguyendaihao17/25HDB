import { useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowRight, Plus, Trash2, Wallet } from 'lucide-react';
import { Button, Card, SectionHeader } from '../common';
import type { ConfirmedQuote, MorphosPlan, BusinessContextResponse } from '../../types';

interface MorphosInputsProps {
  quote: ConfirmedQuote;
  plan?: MorphosPlan;
  defaultContext?: BusinessContextResponse | null;
  evaluating: boolean;
  onEvaluate: (plan: MorphosPlan) => void;
}

const fields = [
  { key: 'initial_cash_vnd', label: 'Tiền mặt đầu kỳ (VND)', required: true },
  { key: 'min_reserve_vnd', label: 'Mức dự phòng tối thiểu (VND)', placeholder: '0' },
  { key: 'acceptance_day', label: 'Ngày chấp nhận báo giá', placeholder: '0' },
  { key: 'spot_total_price_vnd', label: 'Tổng giá trả ngay (VND)' },
  { key: 'loan_rate_pct', label: 'Lãi vay ngắn hạn (%/năm)' },
] as const;

export function MorphosInputs({ quote, plan, defaultContext, evaluating, onEvaluate }: MorphosInputsProps) {
  const [inflows, setInflows] = useState(() => {
    if (plan?.expected_inflows?.length) {
      return plan.expected_inflows.map((inflow, id) => ({ ...inflow, id }));
    }
    if (defaultContext?.expected_inflows?.length) {
      return defaultContext.expected_inflows.map((inflow, id) => ({
        day: inflow.day,
        amount_vnd: inflow.amount_vnd,
        label: inflow.description || 'Khoản thu dự kiến',
        is_uncertain: !inflow.is_realized,
        id,
      }));
    }
    return [];
  });
  const [nextId, setNextId] = useState(inflows.length);
  const [expanded, setExpanded] = useState(!plan);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const number = (key: string) => {
      const value = data.get(key);
      return value ? Number(value) : undefined;
    };
    const rate = number('loan_rate_pct');

    onEvaluate({
      ...quote,
      initial_cash_vnd: Number(data.get('initial_cash_vnd')),
      min_reserve_vnd: number('min_reserve_vnd') ?? 0,
      acceptance_day: number('acceptance_day') ?? 0,
      spot_total_price_vnd: rate == null ? undefined : number('spot_total_price_vnd'),
      short_term_loan_rate_annual: rate == null ? undefined : rate / 100,
      expected_inflows: inflows.map(({ id }) => ({
        day: Number(data.get('day-' + id)),
        amount_vnd: Number(data.get('amount-' + id)),
        label: String(data.get('label-' + id)).trim() || 'Khoản thu dự kiến',
        is_uncertain: data.has('uncertain-' + id),
      })),
    });
  };

  return (
    <Card className="space-y-5">
      <SectionHeader title="Thiết lập dòng tiền" description="Các mốc ngày tính từ ngày nhận báo giá. Để trống khoản thu nếu chưa dự kiến." icon={<Wallet className="size-4" />} action={plan && <Button variant="ghost" size="sm" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>{expanded ? 'Thu gọn' : 'Sửa dữ liệu'}</Button>} />
      <form onSubmit={submit} className={expanded ? 'space-y-5' : 'hidden'}>
        <fieldset disabled={evaluating} className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-3">
            {fields.map(field => {
              const value = field.key === 'loan_rate_pct'
                ? plan?.short_term_loan_rate_annual != null
                  ? +(plan.short_term_loan_rate_annual * 100).toFixed(2)
                  : defaultContext?.short_term_loan_rate_annual != null
                  ? +(defaultContext.short_term_loan_rate_annual * 100).toFixed(2)
                  : undefined
                : plan?.[field.key] ?? (
                    field.key === 'initial_cash_vnd'
                      ? defaultContext?.initial_cash_vnd
                      : field.key === 'min_reserve_vnd'
                      ? defaultContext?.min_reserve_vnd
                      : field.key === 'spot_total_price_vnd'
                      ? quote.spot_total_price_vnd
                      : undefined
                  );
              return <label key={field.key} className="grid content-start gap-1.5 text-sm text-fg">
                {field.label}
                <input name={field.key} type="number" className="workspace-input tabular-nums" min={0} max={field.key === 'loan_rate_pct' ? 100 : Number.MAX_SAFE_INTEGER} step={field.key === 'loan_rate_pct' ? '0.01' : 1} required={'required' in field} placeholder={'placeholder' in field ? field.placeholder : undefined} defaultValue={value} />
              </label>;
            })}
          </div>
          <p className="text-xs text-muted">Nhập cả tổng giá trả ngay và lãi vay để so sánh chi phí vốn.</p>
          <div className="border-t border-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-h3">Các khoản thu dự kiến</h3>
              <Button type="button" variant="secondary" size="sm" disabled={inflows.length >= 100} leftIcon={<Plus className="size-4" />} onClick={() => { setInflows(rows => [...rows, { id: nextId, day: NaN, amount_vnd: NaN, label: '', is_uncertain: true }]); setNextId(id => id + 1); }}>Thêm khoản thu</Button>
            </div>
            {inflows.map((inflow, index) => (
              <div key={inflow.id} className="mt-3 grid grid-cols-2 items-end gap-2 rounded-card border border-border p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.4fr)_auto]">
                <label className="col-span-2 grid gap-1.5 text-xs text-muted sm:col-span-1">Tên khoản thu<input name={'label-' + inflow.id} className="workspace-input" defaultValue={inflow.label} /></label>
                <label className="grid gap-1.5 text-xs text-muted">Ngày<input name={'day-' + inflow.id} type="number" min={0} max={Number.MAX_SAFE_INTEGER} step={1} required className="workspace-input tabular-nums" defaultValue={Number.isNaN(inflow.day) ? undefined : inflow.day} /></label>
                <label className="grid gap-1.5 text-xs text-muted">Số tiền (VND)<input name={'amount-' + inflow.id} type="number" min={1} max={Number.MAX_SAFE_INTEGER} step={1} required className="workspace-input tabular-nums" defaultValue={Number.isNaN(inflow.amount_vnd) ? undefined : inflow.amount_vnd} /></label>
                <Button type="button" variant="ghost" size="sm" aria-label={'Xóa khoản thu ' + (index + 1)} onClick={() => setInflows(rows => rows.filter(row => row.id !== inflow.id))}><Trash2 className="size-4" /></Button>
                <label className="col-span-2 flex items-center gap-2 text-xs text-muted"><input type="checkbox" name={'uncertain-' + inflow.id} defaultChecked={inflow.is_uncertain} className="accent-primary" /> Khoản thu chưa chắc chắn</label>
              </div>
            ))}
          </div>
        </fieldset>
        <Button type="submit" isLoading={evaluating} rightIcon={<ArrowRight className="size-4" />}>{evaluating ? 'Đang mô phỏng' : 'Chạy mô phỏng'}</Button>
      </form>
    </Card>
  );
}
