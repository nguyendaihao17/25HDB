import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowRight, FileCheck2, FolderOpen, Plus, RotateCcw, Trash2, Wallet } from 'lucide-react';
import { Button, Card, SectionHeader } from '../common';
import type { ConfirmedQuote, MorphosPlan, MorphosEvaluationResponse, BusinessContextResponse, PaymentScheduleItem, TrackingCalibrationResponse } from '../../types';
import { api } from '../../services/api';
import { getActiveWorkspaceId } from '../../services/supabase';
import { formatVnd } from '../../utils/formatters';

const MAX_SAFE_INT = Number.MAX_SAFE_INTEGER; // 9007199254740991

function getMorphosStorageKey(quoteId?: string): string {
  const ws = (getActiveWorkspaceId() || 'default').trim() || 'default';
  return `vietbiz_morphos_state:v1:${ws}:${quoteId || 'manual'}`;
}

interface StoredMorphosState {
  fields: Record<string, string>;
  manualPayments: EditablePayment[];
  inflows: Array<{ id: number; day: number; amount_vnd: number; label: string; is_uncertain?: boolean }>;
  lastEvaluatedPlan?: MorphosPlan | null;
  lastEvaluatedResult?: MorphosEvaluationResponse | null;
  updatedAt: number;
}

function readStoredMorphosState(storageKey: string): StoredMorphosState | null {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredMorphosState;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    if (parsed.fields != null && (typeof parsed.fields !== 'object' || Array.isArray(parsed.fields))) return null;
    if (parsed.manualPayments != null && !Array.isArray(parsed.manualPayments)) return null;
    if (parsed.inflows != null && !Array.isArray(parsed.inflows)) return null;
    if (parsed.lastEvaluatedPlan != null && (typeof parsed.lastEvaluatedPlan !== 'object' || Array.isArray(parsed.lastEvaluatedPlan))) return null;
    if (parsed.lastEvaluatedResult != null && (typeof parsed.lastEvaluatedResult !== 'object' || Array.isArray(parsed.lastEvaluatedResult))) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeStoredMorphosState(storageKey: string, state: StoredMorphosState): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    // Ignore quota/storage errors
  }
}

interface MorphosInputsProps {
  quote?: ConfirmedQuote;
  savedQuotes?: ConfirmedQuote[];
  onSelectQuote?: (quote: ConfirmedQuote | undefined) => void;
  plan?: MorphosPlan;
  result?: MorphosEvaluationResponse;
  defaultContext?: BusinessContextResponse | null;
  evaluating: boolean;
  onEvaluate: (plan: MorphosPlan) => void;
  onRestore?: (plan: MorphosPlan, result: MorphosEvaluationResponse) => void;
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

export function MorphosInputs({
  quote,
  savedQuotes = [],
  onSelectQuote,
  plan,
  result,
  defaultContext,
  evaluating,
  onEvaluate,
  onRestore,
}: MorphosInputsProps) {
  const storageKey = getMorphosStorageKey(quote?.quote_id);
  const initialStored = useMemo(() => readStoredMorphosState(storageKey), [storageKey]);
  const formRef = useRef<HTMLFormElement | null>(null);
  const submitLockRef = useRef(false);
  const autoRestoredRef = useRef(false);

  const [sampleDraft, setSampleDraft] = useState<Partial<MorphosPlan> | null>(() => {
    if (plan || !initialStored?.fields) return null;
    const f = initialStored.fields;
    const num = (k: string) => (f[k] !== undefined && f[k] !== '' ? Number(f[k]) : undefined);
    const ratePct = num('loan_rate_pct');
    return {
      product_name: f.product_name,
      sku: f.sku,
      quantity: num('quantity'),
      unit: f.unit,
      moq: num('moq'),
      base_unit_price_vnd: num('base_unit_price_vnd'),
      quote_valid_until_day: num('quote_valid_until_day'),
      shipping_fee_vnd: num('shipping_fee_vnd'),
      tax_vnd: num('tax_vnd'),
      other_cost_vnd: num('other_cost_vnd'),
      initial_cash_vnd: num('initial_cash_vnd'),
      min_reserve_vnd: num('min_reserve_vnd'),
      acceptance_day: num('acceptance_day'),
      spot_total_price_vnd: num('spot_total_price_vnd'),
      short_term_loan_rate_annual: ratePct != null && Number.isFinite(ratePct) ? ratePct / 100 : undefined,
    };
  });
  const [hasSavedDraft, setHasSavedDraft] = useState<boolean>(() => Boolean(initialStored));
  const [isSubmittingLocal, setIsSubmittingLocal] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const effectivePlan = sampleDraft ? ({ ...plan, ...sampleDraft } as MorphosPlan) : plan;
  const [manualPayments, setManualPayments] = useState<EditablePayment[]>(() => {
    if (quote?.payment_schedule) {
      return quote.payment_schedule.map((payment, id) => ({ ...payment, id }));
    }
    if (initialStored?.manualPayments?.length) {
      return initialStored.manualPayments;
    }
    return [{ id: 0, day: 0, amount_vnd: NaN, label: 'Đợt thanh toán 1' }];
  });
  const [nextPaymentId, setNextPaymentId] = useState(() =>
    manualPayments.reduce((max, p) => Math.max(max, p.id + 1), manualPayments.length),
  );
  const [inflows, setInflows] = useState(() => {
    if (plan?.expected_inflows?.length) {
      return plan.expected_inflows.map((inflow, id) => ({ ...inflow, id }));
    }
    if (initialStored?.inflows) {
      return initialStored.inflows;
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
  const [nextId, setNextId] = useState(() =>
    inflows.reduce((max, inf) => Math.max(max, inf.id + 1), inflows.length),
  );
  const [calibration, setCalibration] = useState<TrackingCalibrationResponse | null>(null);
  const [calibrationApplied, setCalibrationApplied] = useState(false);

  const uniqueSavedQuotes = useMemo(() => {
    const seen = new Set<string>();
    return savedQuotes.filter((sq) => {
      if (!sq.quote_id || seen.has(sq.quote_id)) return false;
      seen.add(sq.quote_id);
      return true;
    });
  }, [savedQuotes]);

  useEffect(() => {
    if (!evaluating) {
      submitLockRef.current = false;
      setIsSubmittingLocal(false);
    }
  }, [evaluating]);

  useEffect(() => {
    if (autoRestoredRef.current) return;
    autoRestoredRef.current = true;
    if (!plan && !evaluating && initialStored?.lastEvaluatedPlan) {
      if (initialStored.lastEvaluatedResult && onRestore) {
        onRestore(initialStored.lastEvaluatedPlan, initialStored.lastEvaluatedResult);
      } else {
        onEvaluate(initialStored.lastEvaluatedPlan);
      }
    }
  }, [plan, evaluating, initialStored, onEvaluate, onRestore]);

  const persistCurrentState = (
    overridePayments?: EditablePayment[],
    overrideInflows?: typeof inflows,
    overrideLastEvaluated?: MorphosPlan | null,
    overrideLastEvaluatedResult?: MorphosEvaluationResponse | null,
  ) => {
    const form = formRef.current;
    const fieldsSnapshot: Record<string, string> = initialStored?.fields ? { ...initialStored.fields } : {};
    if (form) {
      const fd = new FormData(form);
      const scalarKeys = [
        'product_name',
        'sku',
        'quantity',
        'unit',
        'moq',
        'base_unit_price_vnd',
        'quote_valid_until_day',
        'shipping_fee_vnd',
        'tax_vnd',
        'other_cost_vnd',
        'initial_cash_vnd',
        'min_reserve_vnd',
        'acceptance_day',
        'spot_total_price_vnd',
        'loan_rate_pct',
      ];
      for (const k of scalarKeys) {
        const val = fd.get(k);
        if (val != null) fieldsSnapshot[k] = String(val);
      }
    }
    const existing = readStoredMorphosState(storageKey);
    writeStoredMorphosState(storageKey, {
      fields: fieldsSnapshot,
      manualPayments: overridePayments ?? manualPayments,
      inflows: overrideInflows ?? inflows,
      lastEvaluatedPlan:
        overrideLastEvaluated !== undefined ? overrideLastEvaluated : existing?.lastEvaluatedPlan ?? plan ?? null,
      lastEvaluatedResult: overrideLastEvaluatedResult !== undefined
        ? overrideLastEvaluatedResult
        : overrideLastEvaluated !== undefined
        ? null
        : existing?.lastEvaluatedResult ?? null,
      updatedAt: Date.now(),
    });
    setHasSavedDraft(true);
  };

  useEffect(() => {
    if (plan && result) {
      persistCurrentState(undefined, undefined, plan, result);
    }
  }, [plan, result]);

  useEffect(() => {
    let active = true;
    api
      .getTrackingCalibration()
      .then((res) => {
        if (active && res?.has_calibration_data) setCalibration(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (plan?.expected_inflows?.length) return;
    if (initialStored?.inflows) return;
    if (!defaultContext?.expected_inflows?.length) return;
    setInflows(
      defaultContext.expected_inflows.map((inflow, id) => ({
        day: inflow.day,
        amount_vnd: inflow.amount_vnd,
        label: inflow.description || 'Khoản thu dự kiến',
        is_uncertain: !inflow.is_realized,
        id,
      })),
    );
    setNextId(defaultContext.expected_inflows.length);
  }, [defaultContext?.expected_inflows, plan?.expected_inflows, initialStored]);
  const paymentRows = quote?.payment_schedule ?? manualPayments;
  const paymentTotal = paymentRows.reduce((total, payment) => total + (Number.isFinite(payment.amount_vnd) ? payment.amount_vnd : 0), 0);
  const inflowTotal = inflows.reduce((total, inflow) => total + (Number.isFinite(inflow.amount_vnd) ? inflow.amount_vnd : 0), 0);
  const incompletePaymentCount = paymentRows.filter(payment => !Number.isFinite(payment.amount_vnd)).length;
  const updateManualPayment = (id: number, field: 'day' | 'amount_vnd' | 'label', value: string) => {
    setManualPayments(rows => {
      const next = rows.map(row => row.id !== id ? row : field === 'label'
        ? { ...row, label: value }
        : { ...row, [field]: value === '' ? NaN : Number(value) });
      persistCurrentState(next, undefined);
      return next;
    });
  };
  const updateInflow = (id: number, field: 'day' | 'amount_vnd' | 'label', value: string) => {
    setInflows(rows => {
      const next = rows.map(row => row.id !== id ? row : field === 'label'
        ? { ...row, label: value }
        : { ...row, [field]: value === '' ? NaN : Number(value) });
      persistCurrentState(undefined, next);
      return next;
    });
  };
  const toggleUncertain = (id: number) =>
    setInflows(rows => {
      const next = rows.map(r => r.id === id ? { ...r, is_uncertain: !r.is_uncertain } : r);
      persistCurrentState(undefined, next);
      return next;
    });
  const [expanded, setExpanded] = useState(!plan);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const clearFieldError = (key: string) => {
    setErrors(prev => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const isExceedingSafeMax = (text: string, n: number): boolean => {
    if (!Number.isFinite(n) || n > MAX_SAFE_INT || !Number.isSafeInteger(n)) return true;
    const trimmed = text.trim();
    if (/^\d+$/.test(trimmed)) {
      try {
        if (BigInt(trimmed) > BigInt(MAX_SAFE_INT)) return true;
      } catch {
        return true;
      }
    }
    return false;
  };

  const handleSafeIntChange = (key: string, label: string, value: string) => {
    const trimmed = value.trim();
    if (!trimmed) {
      clearFieldError(key);
      return;
    }
    const n = Number(trimmed);
    if (!Number.isFinite(n) || (Number.isInteger(n) && isExceedingSafeMax(trimmed, n))) {
      setErrors(prev => ({
        ...prev,
        [key]: `${label} vượt quá giới hạn an toàn tối đa (${MAX_SAFE_INT.toLocaleString('vi-VN')}).`,
      }));
      return;
    }
    clearFieldError(key);
  };

  const renderFieldError = (key: string) =>
    errors[key] ? (
      <span role="alert" className="text-xs font-normal text-danger">
        {errors[key]}
      </span>
    ) : null;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (evaluating || submitLockRef.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const nextErrors: Record<string, string> = {};
    const str = (key: string) => String(data.get(key) ?? '').trim();
    const raw = (key: string) => String(data.get(key) ?? '').trim();

    const requireInt = (key: string, label: string, min: number) => {
      const text = raw(key);
      if (!text) {
        nextErrors[key] = `Vui lòng nhập ${label}.`;
        return;
      }
      const n = Number(text);
      if (!Number.isFinite(n) || !Number.isInteger(n) || n < min) {
        nextErrors[key] = `${label} phải là số nguyên từ ${min.toLocaleString('vi-VN')} trở lên.`;
        return;
      }
      if (isExceedingSafeMax(text, n)) {
        nextErrors[key] = `${label} vượt quá giới hạn an toàn tối đa (${MAX_SAFE_INT.toLocaleString('vi-VN')}).`;
      }
    };

    const optionalInt = (key: string, label: string, min: number) => {
      const text = raw(key);
      if (!text) return;
      const n = Number(text);
      if (!Number.isFinite(n) || !Number.isInteger(n) || n < min) {
        nextErrors[key] = `${label} phải là số nguyên từ ${min.toLocaleString('vi-VN')} trở lên.`;
        return;
      }
      if (isExceedingSafeMax(text, n)) {
        nextErrors[key] = `${label} vượt quá giới hạn an toàn tối đa (${MAX_SAFE_INT.toLocaleString('vi-VN')}).`;
      }
    };

    if (!quote) {
      if (!str('product_name')) nextErrors.product_name = 'Vui lòng nhập tên mặt hàng.';
      if (!str('sku')) nextErrors.sku = 'Vui lòng nhập mã sản phẩm (SKU).';
      requireInt('quantity', 'số lượng đặt', 1);
      if (!str('unit')) nextErrors.unit = 'Vui lòng nhập đơn vị tính.';
      requireInt('moq', 'số lượng tối thiểu (MOQ)', 1);
      requireInt('base_unit_price_vnd', 'đơn giá (VND)', 1);
      requireInt('quote_valid_until_day', 'hiệu lực báo giá (ngày)', 0);
      optionalInt('shipping_fee_vnd', 'phí vận chuyển', 0);
      optionalInt('tax_vnd', 'thuế', 0);
      optionalInt('other_cost_vnd', 'chi phí khác', 0);

      for (const payment of manualPayments) {
        requireInt(`payment-day-${payment.id}`, 'ngày thanh toán', 0);
        requireInt(`payment-amount-${payment.id}`, 'số tiền thanh toán', 1);
      }
    }

    requireInt('initial_cash_vnd', 'tiền mặt đầu kỳ (VND)', 0);
    optionalInt('min_reserve_vnd', 'mức dự phòng tối thiểu', 0);
    optionalInt('acceptance_day', 'ngày chấp nhận báo giá', 0);
    optionalInt('spot_total_price_vnd', 'tổng giá trả ngay', 0);

    const loanRaw = raw('loan_rate_pct');
    if (loanRaw) {
      const loanVal = Number(loanRaw);
      if (!Number.isFinite(loanVal) || loanVal < 0 || loanVal > 100) {
        nextErrors.loan_rate_pct = 'Lãi vay ngắn hạn phải nằm trong khoảng 0% đến 100%/năm.';
      }
    }

    for (const inflow of inflows) {
      requireInt(`day-${inflow.id}`, 'ngày thu dự kiến', 0);
      requireInt(`amount-${inflow.id}`, 'số tiền thu dự kiến', 1);
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      const firstKey = Object.keys(nextErrors)[0];
      const firstEl = form.elements.namedItem(firstKey);
      if (firstEl instanceof HTMLElement) {
        firstEl.focus();
      }
      return;
    }

    setErrors({});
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

    const nextPlan: MorphosPlan = {
      ...quoteDetails,
      manual_scenario: !quote,
      initial_cash_vnd: Number(data.get('initial_cash_vnd')),
      min_reserve_vnd: number('min_reserve_vnd') ?? 0,
      acceptance_day: number('acceptance_day') ?? 0,
      spot_total_price_vnd: number('spot_total_price_vnd'),
      short_term_loan_rate_annual: rate == null ? undefined : rate / 100,
      expected_inflows: inflows.map(({ id, is_uncertain }) => ({
        day: Number(data.get('day-' + id)),
        amount_vnd: Number(data.get('amount-' + id)),
        label: String(data.get('label-' + id)).trim() || 'Khoản thu dự kiến',
        is_uncertain: is_uncertain ?? false,
      })),
    };
    submitLockRef.current = true;
    setIsSubmittingLocal(true);
    persistCurrentState(undefined, undefined, nextPlan, null);
    onEvaluate(nextPlan);
  };

  const applySampleScenario = (andEvaluate: boolean = false) => {
    if (andEvaluate && (evaluating || submitLockRef.current)) return;
    const samplePlan: MorphosPlan = {
      quote_id: '',
      product_name: 'Hộp bao bì carton đóng gói',
      sku: 'BOX-CARTON-01',
      quantity: 1000,
      unit: 'hộp',
      moq: 1000,
      base_unit_price_vnd: 65000,
      quote_valid_until_day: 7,
      shipping_fee_vnd: 0,
      tax_vnd: 0,
      other_cost_vnd: 0,
      initial_cash_vnd: 40000000,
      min_reserve_vnd: 5000000,
      acceptance_day: 0,
      spot_total_price_vnd: 60000000,
      short_term_loan_rate_annual: 0.12,
      manual_scenario: true,
      source: 'sample',
      payment_schedule: [
        { day: 0, amount_vnd: 35000000, label: 'Thanh toán đợt 1 (Cọc)' },
        { day: 14, amount_vnd: 30000000, label: 'Thanh toán đợt 2 (Trước giao)' },
      ],
      expected_inflows: [
        { day: 10, amount_vnd: 35000000, label: 'Thu tiền đối soát đơn cũ', is_uncertain: false },
      ],
    };
    const nextPayments: EditablePayment[] = [
      { id: 100, day: 0, amount_vnd: 35000000, label: 'Thanh toán đợt 1 (Cọc)' },
      { id: 101, day: 14, amount_vnd: 30000000, label: 'Thanh toán đợt 2 (Trước giao)' },
    ];
    const nextInflows = [
      { id: 200, day: 10, amount_vnd: 35000000, label: 'Thu tiền đối soát đơn cũ', is_uncertain: false },
    ];
    setSampleDraft(samplePlan);
    setManualPayments(nextPayments);
    setNextPaymentId(102);
    setInflows(nextInflows);
    setNextId(201);
    setErrors({});
    setExpanded(true);
    setFormKey(k => k + 1);
    writeStoredMorphosState(storageKey, {
      fields: {
        product_name: samplePlan.product_name,
        sku: samplePlan.sku,
        quantity: String(samplePlan.quantity),
        unit: samplePlan.unit,
        moq: String(samplePlan.moq),
        base_unit_price_vnd: String(samplePlan.base_unit_price_vnd),
        quote_valid_until_day: String(samplePlan.quote_valid_until_day),
        shipping_fee_vnd: String(samplePlan.shipping_fee_vnd ?? 0),
        tax_vnd: String(samplePlan.tax_vnd ?? 0),
        other_cost_vnd: String(samplePlan.other_cost_vnd ?? 0),
        initial_cash_vnd: String(samplePlan.initial_cash_vnd),
        min_reserve_vnd: String(samplePlan.min_reserve_vnd),
        acceptance_day: String(samplePlan.acceptance_day),
        spot_total_price_vnd: String(samplePlan.spot_total_price_vnd ?? ''),
        loan_rate_pct: '12',
      },
      manualPayments: nextPayments,
      inflows: nextInflows,
      lastEvaluatedPlan: andEvaluate ? samplePlan : null,
      lastEvaluatedResult: null,
      updatedAt: Date.now(),
    });
    setHasSavedDraft(true);
    if (andEvaluate) {
      submitLockRef.current = true;
      setIsSubmittingLocal(true);
      onEvaluate(samplePlan);
    }
  };

  const handleResetDefaults = () => {
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // Ignore
    }
    setHasSavedDraft(false);
    setSampleDraft(null);
    setManualPayments(
      quote?.payment_schedule.map((payment, id) => ({ ...payment, id })) ?? [
        { id: 0, day: 0, amount_vnd: NaN, label: 'Đợt thanh toán 1' },
      ],
    );
    setNextPaymentId(quote?.payment_schedule.length ?? 1);
    if (defaultContext?.expected_inflows?.length) {
      setInflows(
        defaultContext.expected_inflows.map((inflow, id) => ({
          day: inflow.day,
          amount_vnd: inflow.amount_vnd,
          label: inflow.description || 'Khoản thu dự kiến',
          is_uncertain: !inflow.is_realized,
          id,
        })),
      );
      setNextId(defaultContext.expected_inflows.length);
    } else {
      setInflows([]);
      setNextId(0);
    }
    setErrors({});
    setExpanded(true);
    setFormKey(k => k + 1);
  };

  return (
      <Card id="morphos-inputs" className="morphos-input-card scroll-mt-24 space-y-5">
      <SectionHeader
        title="Thiết lập dòng tiền"
        description={quote ? 'Các mốc ngày tính từ ngày nhận báo giá. Để trống khoản thu nếu chưa dự kiến.' : 'Các mốc ngày tính từ ngày 0 của kịch bản. Nhập dữ liệu phương án và lịch chi; khoản thu có thể để trống nếu chưa dự kiến.'}
        icon={<Wallet className="size-4" />}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {uniqueSavedQuotes.length > 0 && onSelectQuote && (
              <div className="flex items-center gap-1.5">
                <FolderOpen className="size-4 text-primary shrink-0" />
                <select
                  aria-label="Chọn báo giá đã xác nhận để thẩm định dòng tiền"
                  value={quote?.quote_id ?? ''}
                  onChange={(e) => {
                    const qid = e.target.value;
                    if (!qid) {
                      onSelectQuote(undefined);
                    } else {
                      const found = uniqueSavedQuotes.find((q) => q.quote_id === qid);
                      if (found) onSelectQuote(found);
                    }
                  }}
                  className="max-w-full rounded-control border border-primary/35 bg-primary/5 px-2.5 py-1.5 text-xs font-semibold text-fg"
                >
                  <option value="">-- Tự nhập kịch bản thủ công --</option>
                  {uniqueSavedQuotes.map((sq) => {
                    const hasDuplicateLabel =
                      uniqueSavedQuotes.filter(
                        (other) => other.product_name === sq.product_name && other.sku === sq.sku,
                      ).length > 1;
                    return (
                      <option key={sq.quote_id} value={sq.quote_id}>
                        Báo giá: {sq.product_name} ({sq.sku}) · {formatVnd(sq.total_payment_vnd ?? sq.quantity * sq.base_unit_price_vnd)}
                        {hasDuplicateLabel ? ` · Mã: ${sq.quote_id}` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
            )}
            {!quote && (
              <>
                <Button type="button" variant="secondary" size="sm" onClick={() => applySampleScenario(false)}>
                  Nạp kịch bản mẫu
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  isLoading={evaluating || isSubmittingLocal}
                  disabled={evaluating || isSubmittingLocal}
                  onClick={() => applySampleScenario(true)}
                >
                  Chạy thử ngay
                </Button>
              </>
            )}
            {(hasSavedDraft || sampleDraft) && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                leftIcon={<RotateCcw className="size-3.5" />}
                onClick={handleResetDefaults}
                title="Xóa dữ liệu đã lưu tạm trên trình duyệt và khôi phục mặc định"
              >
                Khôi phục mặc định
              </Button>
            )}
            {plan && (
              <Button variant="ghost" size="sm" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
                {expanded ? 'Thu gọn' : 'Sửa dữ liệu'}
              </Button>
            )}
          </div>
        }
      />
      {quote && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-success/35 bg-success/10 p-3.5 text-xs">
          <div className="flex items-start gap-2.5">
            <FileCheck2 className="mt-0.5 size-4 shrink-0 text-success" />
            <div>
              <p className="font-semibold text-fg">
                Đã đồng bộ lịch thanh toán từ Báo giá: {quote.product_name} ({quote.sku})
              </p>
              <p className="mt-0.5 text-muted">
                Số lượng: <strong>{quote.quantity.toLocaleString('vi-VN')} {quote.unit}</strong> × Đơn giá <strong>{formatVnd(quote.base_unit_price_vnd)}</strong> · Tổng thanh toán: <strong className="text-fg">{formatVnd(paymentTotal)}</strong> ({quote.payment_schedule.length} đợt)
              </p>
            </div>
          </div>
          {onSelectQuote && (
            <Button type="button" variant="ghost" size="sm" onClick={() => onSelectQuote(undefined)}>
              Tách báo giá (Tự nhập)
            </Button>
          )}
        </div>
      )}
      <form
        ref={formRef}
        key={formKey}
        noValidate
        onInput={() => persistCurrentState()}
        onSubmit={submit}
        className={expanded ? 'morphos-input-grid grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.8fr)_minmax(18rem,0.9fr)]' : 'hidden'}
      >
        <fieldset disabled={evaluating || isSubmittingLocal} className="space-y-5">
          {!quote && <div className="grid gap-3 rounded-card border border-warning/35 bg-warning-tint/30 p-3.5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <h3 className="text-sm font-semibold">Thông tin phương án tự nhập</h3>
              <p className="mt-1 text-xs text-muted">Nhập dữ liệu báo giá hoặc giả định để MORPHOS kiểm tra. Đây chưa phải xác nhận chứng từ nhà cung cấp.</p>
            </div>
            <label className="grid content-start gap-1.5 text-sm">Tên mặt hàng<input name="product_name" className={`workspace-input ${errors.product_name ? 'border-danger' : ''}`} required aria-invalid={Boolean(errors.product_name)} defaultValue={effectivePlan?.product_name} onChange={() => clearFieldError('product_name')} />{renderFieldError('product_name')}</label>
            <label className="grid content-start gap-1.5 text-sm">Mã sản phẩm (SKU)<input name="sku" className={`workspace-input ${errors.sku ? 'border-danger' : ''}`} required aria-invalid={Boolean(errors.sku)} defaultValue={effectivePlan?.sku} onChange={() => clearFieldError('sku')} />{renderFieldError('sku')}</label>
            <label className="grid content-start gap-1.5 text-sm">Số lượng đặt<input name="quantity" type="number" min={1} max={MAX_SAFE_INT} step={1} required aria-invalid={Boolean(errors.quantity)} className={`workspace-input tabular-nums ${errors.quantity ? 'border-danger' : ''}`} defaultValue={effectivePlan?.quantity} onChange={e => handleSafeIntChange('quantity', 'Số lượng đặt', e.target.value)} />{renderFieldError('quantity')}</label>
            <label className="grid content-start gap-1.5 text-sm">Đơn vị<input name="unit" className={`workspace-input ${errors.unit ? 'border-danger' : ''}`} required aria-invalid={Boolean(errors.unit)} defaultValue={effectivePlan?.unit ?? 'sản phẩm'} onChange={() => clearFieldError('unit')} />{renderFieldError('unit')}</label>
            <label className="grid content-start gap-1.5 text-sm">Số lượng tối thiểu (MOQ)<input name="moq" type="number" min={1} max={MAX_SAFE_INT} step={1} required aria-invalid={Boolean(errors.moq)} className={`workspace-input tabular-nums ${errors.moq ? 'border-danger' : ''}`} defaultValue={effectivePlan?.moq} onChange={e => handleSafeIntChange('moq', 'Số lượng tối thiểu (MOQ)', e.target.value)} />{renderFieldError('moq')}</label>
            <label className="grid content-start gap-1.5 text-sm">Đơn giá (VND/đơn vị)<input name="base_unit_price_vnd" type="number" min={1} max={MAX_SAFE_INT} step={1} required aria-invalid={Boolean(errors.base_unit_price_vnd)} className={`workspace-input tabular-nums ${errors.base_unit_price_vnd ? 'border-danger' : ''}`} defaultValue={effectivePlan?.base_unit_price_vnd} onChange={e => handleSafeIntChange('base_unit_price_vnd', 'Đơn giá (VND)', e.target.value)} />{renderFieldError('base_unit_price_vnd')}</label>
            <label className="grid content-start gap-1.5 text-sm">Hiệu lực báo giá (ngày)<input name="quote_valid_until_day" type="number" min={0} max={MAX_SAFE_INT} step={1} required aria-invalid={Boolean(errors.quote_valid_until_day)} className={`workspace-input tabular-nums ${errors.quote_valid_until_day ? 'border-danger' : ''}`} defaultValue={effectivePlan?.quote_valid_until_day} onChange={e => handleSafeIntChange('quote_valid_until_day', 'Hiệu lực báo giá (ngày)', e.target.value)} />{renderFieldError('quote_valid_until_day')}</label>
            <label className="grid content-start gap-1.5 text-sm">Phí vận chuyển (VND, nếu biết)<input name="shipping_fee_vnd" type="number" min={0} max={MAX_SAFE_INT} step={1} aria-invalid={Boolean(errors.shipping_fee_vnd)} className={`workspace-input tabular-nums ${errors.shipping_fee_vnd ? 'border-danger' : ''}`} defaultValue={effectivePlan?.shipping_fee_vnd} onChange={e => handleSafeIntChange('shipping_fee_vnd', 'Phí vận chuyển', e.target.value)} />{renderFieldError('shipping_fee_vnd')}</label>
            <label className="grid content-start gap-1.5 text-sm">Thuế (VND, nếu biết)<input name="tax_vnd" type="number" min={0} max={MAX_SAFE_INT} step={1} aria-invalid={Boolean(errors.tax_vnd)} className={`workspace-input tabular-nums ${errors.tax_vnd ? 'border-danger' : ''}`} defaultValue={effectivePlan?.tax_vnd} onChange={e => handleSafeIntChange('tax_vnd', 'Thuế', e.target.value)} />{renderFieldError('tax_vnd')}</label>
            <label className="grid content-start gap-1.5 text-sm">Chi phí khác (VND, nếu biết)<input name="other_cost_vnd" type="number" min={0} max={MAX_SAFE_INT} step={1} aria-invalid={Boolean(errors.other_cost_vnd)} className={`workspace-input tabular-nums ${errors.other_cost_vnd ? 'border-danger' : ''}`} defaultValue={effectivePlan?.other_cost_vnd} onChange={e => handleSafeIntChange('other_cost_vnd', 'Chi phí khác', e.target.value)} />{renderFieldError('other_cost_vnd')}</label>
          </div>}
          <div className="grid gap-3 rounded-card border border-border bg-surface-2/65 p-3.5 sm:grid-cols-2">
            <h3 className="text-sm font-semibold sm:col-span-2">Vốn và điều kiện thanh toán</h3>
            {fields.map(field => {
              const value = field.key === 'loan_rate_pct'
                ? effectivePlan?.short_term_loan_rate_annual != null
                  ? +(effectivePlan.short_term_loan_rate_annual * 100).toFixed(2)
                  : defaultContext?.short_term_loan_rate_annual != null
                  ? +(defaultContext.short_term_loan_rate_annual * 100).toFixed(2)
                  : undefined
                : effectivePlan?.[field.key] ?? (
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
                <input
                  name={field.key}
                  type="number"
                  className={`workspace-input tabular-nums ${errors[field.key] ? 'border-danger' : ''}`}
                  min={0}
                  max={field.key === 'loan_rate_pct' ? 100 : MAX_SAFE_INT}
                  step={field.key === 'loan_rate_pct' ? '0.01' : 1}
                  required={'required' in field}
                  aria-invalid={Boolean(errors[field.key])}
                  placeholder={'placeholder' in field ? field.placeholder : undefined}
                  defaultValue={value}
                  onChange={e =>
                    field.key === 'loan_rate_pct'
                      ? clearFieldError(field.key)
                      : handleSafeIntChange(field.key, field.label, e.target.value)
                  }
                />
                {renderFieldError(field.key)}
              </label>;
            })}
            <p className="text-xs text-muted sm:col-span-2">Nhập cả tổng giá trả ngay và lãi vay để so sánh chi phí vốn.</p>
          </div>
          {!quote && <div className="rounded-card border border-border bg-surface-2/65 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h3 className="text-sm font-semibold">Lịch thanh toán dự kiến</h3><p className="mt-1 text-xs text-muted">Tổng các đợt cần khớp với tiền hàng, hoặc tiền hàng cộng các phí đã nhập.</p></div>
              <Button type="button" variant="secondary" size="sm" disabled={manualPayments.length >= 100} leftIcon={<Plus className="size-4" />} onClick={() => { setManualPayments(rows => { const next = [...rows, { id: nextPaymentId, day: 0, amount_vnd: NaN, label: '' }]; persistCurrentState(next); return next; }); setNextPaymentId(id => id + 1); }}>Thêm đợt</Button>
            </div>
            {manualPayments.map((payment, index) => <div key={payment.id} className="mt-3 grid grid-cols-2 items-start gap-2 rounded-card border border-border p-3 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.4fr)_auto]">
              <label className="col-span-2 grid gap-1.5 text-xs text-muted sm:col-span-1">Tên đợt<input name={'payment-label-' + payment.id} className="workspace-input" defaultValue={payment.label} onChange={event => updateManualPayment(payment.id, 'label', event.target.value)} placeholder={`Đợt thanh toán ${index + 1}`} /></label>
              <label className="grid gap-1.5 text-xs text-muted">Ngày<input name={'payment-day-' + payment.id} type="number" min={0} max={MAX_SAFE_INT} step={1} required aria-invalid={Boolean(errors['payment-day-' + payment.id])} className={`workspace-input tabular-nums ${errors['payment-day-' + payment.id] ? 'border-danger' : ''}`} defaultValue={Number.isNaN(payment.day) ? undefined : payment.day} onChange={event => { updateManualPayment(payment.id, 'day', event.target.value); handleSafeIntChange('payment-day-' + payment.id, 'Ngày thanh toán', event.target.value); }} />{renderFieldError('payment-day-' + payment.id)}</label>
              <label className="grid gap-1.5 text-xs text-muted">Số tiền (VND)<input name={'payment-amount-' + payment.id} type="number" min={1} max={MAX_SAFE_INT} step={1} required aria-invalid={Boolean(errors['payment-amount-' + payment.id])} className={`workspace-input tabular-nums ${errors['payment-amount-' + payment.id] ? 'border-danger' : ''}`} defaultValue={Number.isNaN(payment.amount_vnd) ? undefined : payment.amount_vnd} onChange={event => { updateManualPayment(payment.id, 'amount_vnd', event.target.value); handleSafeIntChange('payment-amount-' + payment.id, 'Số tiền thanh toán', event.target.value); }} />{renderFieldError('payment-amount-' + payment.id)}</label>
              <Button type="button" variant="ghost" size="sm" aria-label={'Xóa đợt thanh toán ' + (index + 1)} disabled={manualPayments.length === 1} className="mt-5" onClick={() => { setManualPayments(rows => { const next = rows.filter(row => row.id !== payment.id); persistCurrentState(next); return next; }); clearFieldError('payment-day-' + payment.id); clearFieldError('payment-amount-' + payment.id); }}><Trash2 className="size-4" /></Button>
            </div>)}
          </div>}
          <div className="rounded-card border border-border bg-surface-2/65 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-h3">Các khoản thu dự kiến</h3>
              <Button type="button" variant="secondary" size="sm" disabled={inflows.length >= 100} leftIcon={<Plus className="size-4" />} onClick={() => { setInflows(rows => { const next = [...rows, { id: nextId, day: NaN, amount_vnd: NaN, label: '', is_uncertain: false }]; persistCurrentState(undefined, next); return next; }); setNextId(id => id + 1); }}>Thêm khoản thu</Button>
            </div>
            {calibration?.has_calibration_data && (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-control border border-primary/25 bg-primary/[0.06] px-3 py-2 text-xs">
                <div className="min-w-0 flex-1 text-fg">
                  <span className="font-semibold text-primary">Tự học từ Bước 4 ({calibration.event_count} mốc đối soát): </span>
                  <span>
                    {calibration.summary_notes?.[0] ||
                      `Chênh lịch thu ${calibration.avg_inflow_delay_days ?? 0} ngày · Tỷ lệ thực thu ${Math.round((calibration.inflow_realization_rate ?? 1) * 100)}%`}
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={calibrationApplied ? 'ghost' : 'secondary'}
                  disabled={calibrationApplied || inflows.length === 0}
                  onClick={() => {
                    const delayShift = Math.round(calibration.avg_inflow_delay_days ?? 0);
                    const realRate = Math.max(0.4, Math.min(1.2, calibration.inflow_realization_rate ?? 1.0));
                    setInflows((rows) => {
                      const next = rows.map((r) => ({
                        ...r,
                        day: Number.isFinite(r.day) ? Math.max(0, r.day + delayShift) : r.day,
                        amount_vnd: Number.isFinite(r.amount_vnd) ? Math.max(1, Math.round(r.amount_vnd * realRate)) : r.amount_vnd,
                        is_uncertain: true,
                      }));
                      persistCurrentState(undefined, next);
                      return next;
                    });
                    setCalibrationApplied(true);
                    setFormKey((k) => k + 1);
                  }}
                >
                  {calibrationApplied ? 'Đã áp dụng' : 'Áp dụng số thực tế'}
                </Button>
              </div>
            )}
            {inflows.map((inflow, index) => (
              <div key={inflow.id} className={`mt-3 grid grid-cols-2 items-start gap-2 rounded-card border p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.4fr)_auto] transition-colors ${inflow.is_uncertain ? 'border-dashed border-warning/60 bg-warning-tint/60' : 'border-border'}`}>
                <label className={`col-span-2 grid gap-1.5 text-xs sm:col-span-1 ${inflow.is_uncertain ? 'text-warning' : 'text-muted'}`}>Tên khoản thu<input name={'label-' + inflow.id} className="workspace-input" defaultValue={inflow.label} onChange={event => updateInflow(inflow.id, 'label', event.target.value)} /></label>
                <label className={`grid gap-1.5 text-xs ${inflow.is_uncertain ? 'text-warning' : 'text-muted'}`}>Ngày<input name={'day-' + inflow.id} type="number" min={0} max={MAX_SAFE_INT} step={1} required aria-invalid={Boolean(errors['day-' + inflow.id])} className={`workspace-input tabular-nums ${errors['day-' + inflow.id] ? 'border-danger' : ''}`} defaultValue={Number.isNaN(inflow.day) ? undefined : inflow.day} onChange={event => { updateInflow(inflow.id, 'day', event.target.value); handleSafeIntChange('day-' + inflow.id, 'Ngày thu dự kiến', event.target.value); }} />{renderFieldError('day-' + inflow.id)}</label>
                <label className={`grid gap-1.5 text-xs ${inflow.is_uncertain ? 'text-warning' : 'text-muted'}`}>Số tiền (VND)<input name={'amount-' + inflow.id} type="number" min={1} max={MAX_SAFE_INT} step={1} required aria-invalid={Boolean(errors['amount-' + inflow.id])} className={`workspace-input tabular-nums ${errors['amount-' + inflow.id] ? 'border-danger' : ''}`} defaultValue={Number.isNaN(inflow.amount_vnd) ? undefined : inflow.amount_vnd} onChange={event => { updateInflow(inflow.id, 'amount_vnd', event.target.value); handleSafeIntChange('amount-' + inflow.id, 'Số tiền thu dự kiến', event.target.value); }} />{renderFieldError('amount-' + inflow.id)}</label>
                <Button type="button" variant="ghost" size="sm" aria-label={'Xóa khoản thu ' + (index + 1)} className="mt-5" onClick={() => { setInflows(rows => { const next = rows.filter(row => row.id !== inflow.id); persistCurrentState(undefined, next); return next; }); clearFieldError('day-' + inflow.id); clearFieldError('amount-' + inflow.id); }}><Trash2 className="size-4" /></Button>
                <label className="col-span-2 flex items-center gap-2 text-xs text-muted cursor-pointer select-none">
                  <input type="checkbox" name={'uncertain-' + inflow.id} checked={inflow.is_uncertain ?? false} onChange={() => toggleUncertain(inflow.id)} className="accent-warning" />
                  <span className={inflow.is_uncertain ? 'text-warning font-medium' : ''}>Chưa chắc chắn</span>
                </label>
              </div>
            ))}
          </div>
          {Object.keys(errors).length > 0 && (
            <p role="alert" className="rounded-control border border-danger/30 bg-danger/10 p-3 text-sm text-danger">
              Vui lòng điền hoặc sửa {Object.keys(errors).length} trường chưa hợp lệ ở trên trước khi chạy mô phỏng.
            </p>
          )}
          <Button type="submit" isLoading={evaluating || isSubmittingLocal} disabled={evaluating || isSubmittingLocal} rightIcon={<ArrowRight className="size-4" />}>{evaluating || isSubmittingLocal ? 'Đang mô phỏng' : 'Chạy mô phỏng'}</Button>
        </fieldset>
        <aside className="morphos-scenario-summary workspace-tinted-panel min-w-0 self-start rounded-card border border-border p-4 xl:sticky xl:top-24">
          <div className="border-b border-border pb-3">
            <p className="text-caption font-semibold uppercase tracking-[.12em] text-muted">Tóm tắt kịch bản</p>
            <h3 className="mt-1 text-h3">Dòng tiền dự kiến</h3>
          </div>
          <div className="grid grid-cols-2 gap-2 py-3">
            <div className="morphos-summary-metric">
              <span>Khoản chi đã nhập</span>
              <strong>{paymentRows.length ? formatVnd(paymentTotal) : 'Chưa có'}</strong>
              <small>{incompletePaymentCount ? `${incompletePaymentCount} đợt thiếu số tiền` : `${paymentRows.length} đợt thanh toán`}</small>
            </div>
            <div className="morphos-summary-metric is-inflow">
              <span>Khoản thu dự kiến</span>
              <strong>{inflows.length ? formatVnd(inflowTotal) : 'Chưa có'}</strong>
              <small>{inflows.length ? `${inflows.length} khoản thu` : 'Chưa nhập khoản thu'}</small>
            </div>
          </div>
          <h4 className="border-t border-border pt-3 text-caption font-semibold text-muted">LỊCH THANH TOÁN</h4>
          {paymentRows.length ? (
            <ol className="morphos-schedule-list mt-1 divide-y divide-border">
              {paymentRows.map((payment, index) => (
                <li key={index} className="flex min-w-0 items-start gap-2.5 py-2.5 text-sm">
                  <span className="morphos-schedule-day">{Number.isFinite(payment.day) ? `N${payment.day}` : '—'}</span>
                  <span className="min-w-0 flex-1">
                    <strong className="block break-words text-xs font-semibold text-fg">{payment.label || `Đợt thanh toán ${index + 1}`}</strong>
                    <span className="mt-0.5 block break-words text-caption text-muted">{Number.isFinite(payment.amount_vnd) ? formatVnd(payment.amount_vnd) : 'Chưa nhập số tiền'}</span>
                  </span>
                </li>
              ))}
            </ol>
          ) : <p className="py-3 text-sm text-muted">Chưa có lịch thanh toán.</p>}
          {inflows.some(inflow => inflow.is_uncertain) && <p className="mt-2 rounded-control border border-warning/25 bg-warning/10 p-2.5 text-caption text-warning">Có khoản thu chưa chắc chắn; kết quả sẽ cần được xem xét thận trọng.</p>}
        </aside>
      </form>
    </Card>
  );
}
