import { useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowRight, Plus, Trash2, Wallet } from 'lucide-react';
import { Button, Card, SectionHeader } from '../common';
import type { ConfirmedQuote, MorphosPlan, BusinessContextResponse, PaymentScheduleItem } from '../../types';
import { formatVnd } from '../../utils/formatters';

interface MorphosInputsProps {
  quote?: ConfirmedQuote;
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

interface EditablePayment extends PaymentScheduleItem {
  id: number;
}

export function MorphosInputs({ quote, plan, defaultContext, evaluating, onEvaluate }: MorphosInputsProps) {
  const [manualPayments, setManualPayments] = useState<EditablePayment[]>(() => quote?.payment_schedule.map((payment, id) => ({ ...payment, id })) ?? [{ id: 0, day: 0, amount_vnd: NaN, label: 'Đợt thanh toán 1' }]);
  const [nextPaymentId, setNextPaymentId] = useState(manualPayments.length);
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
  const toggleUncertain = (id: number) =>
    setInflows(rows => rows.map(r => r.id === id ? { ...r, is_uncertain: !r.is_uncertain } : r));
  const [expanded, setExpanded] = useState(!plan);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const number = (key: string) => {
      const value = data.get(key);
      return value ? Number(value) : undefined;
    };
    const rate = number('loan_rate_pct');
    const quoteDetails: ConfirmedQuote = quote ?? {
      quote_id: '',
      sku: String(data.get('sku') ?? '').trim(),
      product_name: String(data.get('product_name') ?? '').trim(),
      quantity: Number(data.get('quantity')),
      unit: String(data.get('unit') ?? 'sản phẩm').trim() || 'sản phẩm',
      moq: Number(data.get('moq')),
      base_unit_price_vnd: Number(data.get('base_unit_price_vnd')),
      quote_valid_until_day: Number(data.get('quote_valid_until_day')),
      shipping_fee_vnd: number('shipping_fee_vnd'),
      tax_vnd: number('tax_vnd'),
      other_cost_vnd: number('other_cost_vnd'),
      payment_schedule: manualPayments.map(({ id, ...payment }) => ({
        ...payment,
        day: Number(data.get('payment-day-' + id)),
        amount_vnd: Number(data.get('payment-amount-' + id)),
        label: String(data.get('payment-label-' + id) ?? '').trim() || `Đợt thanh toán (Ngày ${Number(data.get('payment-day-' + id))})`,
      })),
      source: 'user_entered',
    };

    onEvaluate({
      ...quoteDetails,
      manual_scenario: !quote,
      initial_cash_vnd: Number(data.get('initial_cash_vnd')),
      min_reserve_vnd: number('min_reserve_vnd') ?? 0,
      acceptance_day: number('acceptance_day') ?? 0,
      spot_total_price_vnd: rate == null ? undefined : number('spot_total_price_vnd'),
      short_term_loan_rate_annual: rate == null ? undefined : rate / 100,
      expected_inflows: inflows.map(({ id, is_uncertain }) => ({
        day: Number(data.get('day-' + id)),
        amount_vnd: Number(data.get('amount-' + id)),
        label: String(data.get('label-' + id)).trim() || 'Khoản thu dự kiến',
        is_uncertain: is_uncertain ?? false,
      })),
    });
  };

  return (
    <Card className="space-y-5">
      <SectionHeader title="Thiết lập dòng tiền" description={quote ? 'Các mốc ngày tính từ ngày nhận báo giá. Để trống khoản thu nếu chưa dự kiến.' : 'Các mốc ngày tính từ ngày 0 của kịch bản. Nhập dữ liệu phương án và lịch chi; khoản thu có thể để trống nếu chưa dự kiến.'} icon={<Wallet className="size-4" />} action={plan && <Button variant="ghost" size="sm" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>{expanded ? 'Thu gọn' : 'Sửa dữ liệu'}</Button>} />
      <form onSubmit={submit} className={expanded ? 'grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]' : 'hidden'}>
        <fieldset disabled={evaluating} className="space-y-5">
          {!quote && <div className="grid gap-3 rounded-card border border-warning/35 bg-warning-tint/30 p-3.5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <h3 className="text-sm font-semibold">Thông tin phương án tự nhập</h3>
              <p className="mt-1 text-xs text-muted">Nhập dữ liệu báo giá hoặc giả định để MORPHOS kiểm tra. Đây chưa phải xác nhận chứng từ nhà cung cấp.</p>
            </div>
            <label className="grid content-start gap-1.5 text-sm">Tên mặt hàng<input name="product_name" className="workspace-input" required defaultValue={plan?.product_name} /></label>
            <label className="grid content-start gap-1.5 text-sm">Mã sản phẩm (SKU)<input name="sku" className="workspace-input" required defaultValue={plan?.sku} /></label>
            <label className="grid content-start gap-1.5 text-sm">Số lượng đặt<input name="quantity" type="number" min={1} step={1} required className="workspace-input tabular-nums" defaultValue={plan?.quantity} /></label>
            <label className="grid content-start gap-1.5 text-sm">Đơn vị<input name="unit" className="workspace-input" required defaultValue={plan?.unit ?? 'sản phẩm'} /></label>
            <label className="grid content-start gap-1.5 text-sm">Số lượng tối thiểu (MOQ)<input name="moq" type="number" min={1} step={1} required className="workspace-input tabular-nums" defaultValue={plan?.moq} /></label>
            <label className="grid content-start gap-1.5 text-sm">Đơn giá (VND/đơn vị)<input name="base_unit_price_vnd" type="number" min={1} step={1} required className="workspace-input tabular-nums" defaultValue={plan?.base_unit_price_vnd} /></label>
            <label className="grid content-start gap-1.5 text-sm">Hiệu lực báo giá (ngày)<input name="quote_valid_until_day" type="number" min={0} step={1} required className="workspace-input tabular-nums" defaultValue={plan?.quote_valid_until_day} /></label>
            <label className="grid content-start gap-1.5 text-sm">Phí vận chuyển (VND, nếu biết)<input name="shipping_fee_vnd" type="number" min={0} step={1} className="workspace-input tabular-nums" defaultValue={plan?.shipping_fee_vnd} /></label>
            <label className="grid content-start gap-1.5 text-sm">Thuế (VND, nếu biết)<input name="tax_vnd" type="number" min={0} step={1} className="workspace-input tabular-nums" defaultValue={plan?.tax_vnd} /></label>
            <label className="grid content-start gap-1.5 text-sm">Chi phí khác (VND, nếu biết)<input name="other_cost_vnd" type="number" min={0} step={1} className="workspace-input tabular-nums" defaultValue={plan?.other_cost_vnd} /></label>
          </div>}
          <div className="grid gap-3 rounded-card border border-border bg-surface-2/65 p-3.5 sm:grid-cols-2">
            <h3 className="text-sm font-semibold sm:col-span-2">Vốn và điều kiện thanh toán</h3>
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
                      ? quote?.spot_total_price_vnd
                      : undefined
                  );
              return <label key={field.key} className="grid content-start gap-1.5 text-sm text-fg">
                {field.label}
                <input name={field.key} type="number" className="workspace-input tabular-nums" min={0} max={field.key === 'loan_rate_pct' ? 100 : Number.MAX_SAFE_INTEGER} step={field.key === 'loan_rate_pct' ? '0.01' : 1} required={'required' in field} placeholder={'placeholder' in field ? field.placeholder : undefined} defaultValue={value} />
              </label>;
            })}
            <p className="text-xs text-muted sm:col-span-2">Nhập cả tổng giá trả ngay và lãi vay để so sánh chi phí vốn.</p>
          </div>
          {!quote && <div className="rounded-card border border-border bg-surface-2/65 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h3 className="text-sm font-semibold">Lịch thanh toán dự kiến</h3><p className="mt-1 text-xs text-muted">Tổng các đợt cần khớp với tiền hàng, hoặc tiền hàng cộng các phí đã nhập.</p></div>
              <Button type="button" variant="secondary" size="sm" disabled={manualPayments.length >= 100} leftIcon={<Plus className="size-4" />} onClick={() => { setManualPayments(rows => [...rows, { id: nextPaymentId, day: 0, amount_vnd: NaN, label: '' }]); setNextPaymentId(id => id + 1); }}>Thêm đợt</Button>
            </div>
            {manualPayments.map((payment, index) => <div key={payment.id} className="mt-3 grid grid-cols-2 items-end gap-2 rounded-card border border-border p-3 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.4fr)_auto]">
              <label className="col-span-2 grid gap-1.5 text-xs text-muted sm:col-span-1">Tên đợt<input name={'payment-label-' + payment.id} className="workspace-input" defaultValue={payment.label} placeholder={`Đợt thanh toán ${index + 1}`} /></label>
              <label className="grid gap-1.5 text-xs text-muted">Ngày<input name={'payment-day-' + payment.id} type="number" min={0} step={1} required className="workspace-input tabular-nums" defaultValue={Number.isNaN(payment.day) ? undefined : payment.day} /></label>
              <label className="grid gap-1.5 text-xs text-muted">Số tiền (VND)<input name={'payment-amount-' + payment.id} type="number" min={1} step={1} required className="workspace-input tabular-nums" defaultValue={Number.isNaN(payment.amount_vnd) ? undefined : payment.amount_vnd} /></label>
              <Button type="button" variant="ghost" size="sm" aria-label={'Xóa đợt thanh toán ' + (index + 1)} disabled={manualPayments.length === 1} onClick={() => setManualPayments(rows => rows.filter(row => row.id !== payment.id))}><Trash2 className="size-4" /></Button>
            </div>)}
          </div>}
          <div className="rounded-card border border-border bg-surface-2/65 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-h3">Các khoản thu dự kiến</h3>
              <Button type="button" variant="secondary" size="sm" disabled={inflows.length >= 100} leftIcon={<Plus className="size-4" />} onClick={() => { setInflows(rows => [...rows, { id: nextId, day: NaN, amount_vnd: NaN, label: '', is_uncertain: false }]); setNextId(id => id + 1); }}>Thêm khoản thu</Button>
            </div>
            {inflows.map((inflow, index) => (
              <div key={inflow.id} className={`mt-3 grid grid-cols-2 items-end gap-2 rounded-card border p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.4fr)_auto] transition-colors ${inflow.is_uncertain ? 'border-dashed border-warning/60 bg-warning-tint/60' : 'border-border'}`}>
                <label className={`col-span-2 grid gap-1.5 text-xs sm:col-span-1 ${inflow.is_uncertain ? 'text-warning' : 'text-muted'}`}>Tên khoản thu<input name={'label-' + inflow.id} className="workspace-input" defaultValue={inflow.label} /></label>
                <label className={`grid gap-1.5 text-xs ${inflow.is_uncertain ? 'text-warning' : 'text-muted'}`}>Ngày<input name={'day-' + inflow.id} type="number" min={0} max={Number.MAX_SAFE_INTEGER} step={1} required className="workspace-input tabular-nums" defaultValue={Number.isNaN(inflow.day) ? undefined : inflow.day} /></label>
                <label className={`grid gap-1.5 text-xs ${inflow.is_uncertain ? 'text-warning' : 'text-muted'}`}>Số tiền (VND)<input name={'amount-' + inflow.id} type="number" min={1} max={Number.MAX_SAFE_INTEGER} step={1} required className="workspace-input tabular-nums" defaultValue={Number.isNaN(inflow.amount_vnd) ? undefined : inflow.amount_vnd} /></label>
                <Button type="button" variant="ghost" size="sm" aria-label={'Xóa khoản thu ' + (index + 1)} onClick={() => setInflows(rows => rows.filter(row => row.id !== inflow.id))}><Trash2 className="size-4" /></Button>
                <label className="col-span-2 flex items-center gap-2 text-xs text-muted cursor-pointer select-none">
                  <input type="checkbox" name={'uncertain-' + inflow.id} checked={inflow.is_uncertain ?? false} onChange={() => toggleUncertain(inflow.id)} className="accent-warning" />
                  <span className={inflow.is_uncertain ? 'text-warning font-medium' : ''}>Chưa chắc chắn</span>
                </label>
              </div>
            ))}
          </div>
          <Button type="submit" isLoading={evaluating} rightIcon={<ArrowRight className="size-4" />}>{evaluating ? 'Đang mô phỏng' : 'Chạy mô phỏng'}</Button>
        </fieldset>
        <aside className="workspace-tinted-panel row-start-1 min-w-0 self-start rounded-card border border-border p-4 xl:col-start-2">
          <h3 className="text-sm font-semibold">{quote ? 'Lịch trả theo báo giá' : 'Tóm tắt lịch thanh toán'}</h3>
          <ul className="mt-3 divide-y divide-border">
            {(quote?.payment_schedule ?? manualPayments).map((payment, index) => (
              <li key={index} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2.5 text-sm">
                <span className="text-muted">Ngày {payment.day}</span>
                <strong className="break-words tabular-nums">{Number.isFinite(payment.amount_vnd) ? formatVnd(payment.amount_vnd) : 'Chưa nhập'}</strong>
              </li>
            ))}
          </ul>
        </aside>
      </form>
    </Card>
  );
}
