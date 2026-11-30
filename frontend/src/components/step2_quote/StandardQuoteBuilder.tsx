import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Calculator,
  CheckCircle2,
  Copy,
  Eye,
  FileSpreadsheet,
  FileText,
  PenLine,
  Plus,
  Printer,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import type { ConfirmedQuote, QuoteBuilderLineItem, QuoteDraftMode, QuoteBuilderSeedDraft } from '../../types';
import { formatVnd } from '../../utils/formatters';
import { readMoneyInVietnameseWords } from '../../utils/numberToVietnameseWords';
import { Button } from '../common/Button';
import { Card } from '../common/Card';
import { StatusPill } from '../common/StatusBadge';

interface StandardQuoteBuilderProps {
  seedDraft?: QuoteBuilderSeedDraft | null;
  seedVersion?: number;
  onAnalyzeQuote?: (generatedText: string) => void;
  onQuoteConfirmed?: (confirmedQuoteData: ConfirmedQuote) => void;
}

const DEFAULT_ITEMS: QuoteBuilderLineItem[] = [
  {
    id: 'row-1',
    sku: 'BOX-CARTON-01',
    product_name: 'Hộp carton 3 lớp sóng E đóng gói TMĐT (25x18x10cm)',
    unit: 'hộp',
    quantity: 1000,
    unit_price_vnd: 6500,
    discount_pct: 0,
    vat_rate_pct: 8,
    cost_unit_vnd: 4800,
  },
];

const SAMPLE_MULTI_SKU_ITEMS: QuoteBuilderLineItem[] = [
  {
    id: 'sample-1',
    sku: 'SERUM-B5-30ML',
    product_name: 'Serum phục hồi da Vitamin B5 Hyalu 30ml (Tem phụ đầy đủ)',
    unit: 'chai',
    quantity: 300,
    unit_price_vnd: 145000,
    discount_pct: 5,
    vat_rate_pct: 8,
    cost_unit_vnd: 98000,
  },
  {
    id: 'sample-2',
    sku: 'BOX-GIFT-02',
    product_name: 'Hộp quà cứng ép kim logo thương hiệu',
    unit: 'hộp',
    quantity: 300,
    unit_price_vnd: 22000,
    discount_pct: 0,
    vat_rate_pct: 8,
    cost_unit_vnd: 15500,
  },
  {
    id: 'sample-3',
    sku: 'TOTE-CANVAS-01',
    product_name: 'Túi vải canvas quà tặng chiến dịch Mega Sale',
    unit: 'chiếc',
    quantity: 300,
    unit_price_vnd: 18000,
    discount_pct: 10,
    vat_rate_pct: 8,
    cost_unit_vnd: 12000,
  },
];

function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysLabel(dateIso: string, days: number): string {
  const parsed = new Date(dateIso);
  if (Number.isNaN(parsed.getTime())) return `${days} ngày`;
  const target = new Date(parsed.getTime() + days * 86400000);
  return target.toLocaleDateString('vi-VN');
}

function defaultQuoteNumber(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `BG-${y}${m}${day}-01`;
}

export const StandardQuoteBuilder: React.FC<StandardQuoteBuilderProps> = ({
  seedDraft,
  seedVersion = 0,
  onAnalyzeQuote,
  onQuoteConfirmed,
}) => {
  const { showToast } = useToast();

  const [mode, setMode] = useState<QuoteDraftMode>('sales');
  const [showPrintPreview, setShowPrintPreview] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);

  // Header metadata (Chuẩn doanh nghiệp)
  const [quoteNo, setQuoteNo] = useState<string>(defaultQuoteNumber);
  const [issueDate, setIssueDate] = useState<string>(todayIso);
  const [validDays, setValidDays] = useState<number>(15);

  // Sender & Partner info
  const [senderName, setSenderName] = useState('CÔNG TY TNHH THƯƠNG MẠI ĐIỆN TỬ VIETBIZ');
  const [senderTaxCode, setSenderTaxCode] = useState('0316892451');
  const [senderAddress, setSenderAddress] = useState('Số 128 Nguyễn Thị Minh Khai, Quận 3, TP. Hồ Chí Minh');
  const [senderContact, setSenderContact] = useState('Phòng Kinh doanh · 0908 112 233 · sales@vietbiz.vn');

  const [partnerName, setPartnerName] = useState('Chuỗi Cửa hàng Mỹ phẩm & Bao bì Minh Anh');
  const [partnerTaxCode, setPartnerTaxCode] = useState('0109456123');
  const [partnerContact, setPartnerContact] = useState('Chị Thảo (Thu mua) · 0918 776 889');
  const [partnerAddress, setPartnerAddress] = useState('Số 45 Duy Tân, Cầu Giấy, Hà Nội');

  // Line items + order-level discount/shipping
  const [items, setItems] = useState<QuoteBuilderLineItem[]>(DEFAULT_ITEMS);
  const [orderDiscountPct, setOrderDiscountPct] = useState<number>(0);
  const [shippingFeeVnd, setShippingFeeVnd] = useState<number>(0);

  // Payment milestones & terms
  const [milestones, setMilestones] = useState<Array<{ day: number; pct: number; label: string }>>([
    { day: 0, pct: 30, label: 'Đợt 1 — Đặt cọc xác nhận đơn hàng' },
    { day: 14, pct: 70, label: 'Đợt 2 — Thanh toán trước khi bàn giao' },
  ]);
  const [deliveryTerms, setDeliveryTerms] = useState('Giao hàng trong 5–7 ngày làm việc tại kho bên mua; miễn phí đổi trả lỗi NSX trong 7 ngày.');
  const [bankInfo, setBankInfo] = useState('Techcombank CN Sài Gòn · STK: 1903 8866 5520 11 · Chủ TK: VietBiz Trading');
  const [notes, setNotes] = useState('Báo giá đã bao gồm quy cách đóng gói tiêu chuẩn sàn TMĐT. Vui lòng phản hồi xác nhận trước ngày hết hạn.');

  // Populate from seedDraft (e.g. from AI quote analyzer or Market SKU)
  useEffect(() => {
    if (!seedDraft) return;
    if (seedDraft.mode) setMode(seedDraft.mode);
    if (seedDraft.supplierOrPartnerName) setPartnerName(seedDraft.supplierOrPartnerName);
    if (seedDraft.shippingFeeVnd !== undefined) setShippingFeeVnd(Math.max(0, Math.round(seedDraft.shippingFeeVnd)));
    if (seedDraft.validDays !== undefined && seedDraft.validDays > 0) setValidDays(Math.round(seedDraft.validDays));
    if (seedDraft.notes) setNotes(seedDraft.notes);
    if (seedDraft.sku || seedDraft.productName || seedDraft.unitPriceVnd) {
      setItems([
        {
          id: `seed-${Date.now()}`,
          sku: seedDraft.sku || 'SKU-01',
          product_name: seedDraft.productName || 'Sản phẩm từ phân tích báo giá',
          unit: seedDraft.unit || 'đơn vị',
          quantity: Math.max(1, Math.round(seedDraft.quantity || 100)),
          unit_price_vnd: Math.max(0, Math.round(seedDraft.unitPriceVnd || 0)),
          discount_pct: 0,
          vat_rate_pct: 8,
          cost_unit_vnd: seedDraft.costUnitVnd !== undefined ? Math.max(0, Math.round(seedDraft.costUnitVnd)) : undefined,
        },
      ]);
    }
  }, [seedDraft, seedVersion]);

  // Deterministic integer VND line & document totals (chuẩn kế toán Việt Nam)
  const totals = useMemo(() => {
    let grossMerchandise = 0;
    let lineDiscountTotal = 0;
    let totalAfterLineDiscount = 0;
    let totalCostBasis = 0;
    let hasCostBasis = true;

    const computedRows = items.map(row => {
      const qty = Math.max(1, Math.round(Number(row.quantity) || 0));
      const price = Math.max(0, Math.round(Number(row.unit_price_vnd) || 0));
      const discPct = Math.min(100, Math.max(0, Number(row.discount_pct) || 0));
      const vatPct = row.vat_rate_pct;

      const gross = qty * price;
      const lineDisc = Math.round((gross * discPct) / 100);
      const netBeforeOrderDisc = gross - lineDisc;
      const orderDiscShare = Math.round((netBeforeOrderDisc * Math.min(100, Math.max(0, orderDiscountPct))) / 100);
      const taxableAmount = Math.max(0, netBeforeOrderDisc - orderDiscShare);
      const vatAmount = Math.round((taxableAmount * vatPct) / 100);
      const lineTotal = taxableAmount + vatAmount;

      if (row.cost_unit_vnd != null && row.cost_unit_vnd > 0) {
        totalCostBasis += qty * Math.round(row.cost_unit_vnd);
      } else {
        hasCostBasis = false;
      }

      grossMerchandise += gross;
      lineDiscountTotal += lineDisc;
      totalAfterLineDiscount += netBeforeOrderDisc;

      return {
        ...row,
        qty,
        price,
        gross,
        lineDisc,
        taxableAmount,
        vatAmount,
        lineTotal,
      };
    });

    const orderDiscountVnd = computedRows.reduce((s, r) => s + Math.max(0, r.gross - r.lineDisc - r.taxableAmount), 0);
    const totalDiscountVnd = lineDiscountTotal + orderDiscountVnd;
    const subtotalAfterDiscount = Math.max(0, totalAfterLineDiscount - orderDiscountVnd);
    const vatTotalVnd = computedRows.reduce((s, r) => s + r.vatAmount, 0);
    const shippingVnd = Math.max(0, Math.round(Number(shippingFeeVnd) || 0));
    const grandTotalVnd = subtotalAfterDiscount + vatTotalVnd + shippingVnd;

    const grossProfitVnd = hasCostBasis && totalCostBasis > 0 ? subtotalAfterDiscount - totalCostBasis : null;
    const grossMarginPct =
      grossProfitVnd != null && subtotalAfterDiscount > 0
        ? Math.round((grossProfitVnd * 1000) / subtotalAfterDiscount) / 10
        : null;

    // Distribute integer VND payment milestones so they sum identically to grandTotalVnd when pct sums to 100
    const pctSum = milestones.reduce((s, m) => s + (Number(m.pct) || 0), 0);
    let allocated = 0;
    const resolvedSchedule = milestones.map((m, idx) => {
      const isLast = idx === milestones.length - 1;
      const rawAmt =
        isLast && Math.abs(pctSum - 100) < 0.01
          ? Math.max(0, grandTotalVnd - allocated)
          : Math.round((grandTotalVnd * Math.max(0, Number(m.pct) || 0)) / 100);
      allocated += rawAmt;
      return {
        day: Math.max(0, Math.round(Number(m.day) || 0)),
        pct: Math.max(0, Number(m.pct) || 0),
        amount_vnd: rawAmt,
        label: m.label || `Đợt ${idx + 1}`,
      };
    });

    return {
      rows: computedRows,
      grossMerchandise,
      lineDiscountTotal,
      orderDiscountVnd,
      totalDiscountVnd,
      subtotalAfterDiscount,
      vatTotalVnd,
      shippingVnd,
      grandTotalVnd,
      totalCostBasis,
      grossProfitVnd,
      grossMarginPct,
      pctSum,
      resolvedSchedule,
      totalWords: readMoneyInVietnameseWords(grandTotalVnd),
    };
  }, [items, orderDiscountPct, shippingFeeVnd, milestones]);

  const updateItem = (id: string, patch: Partial<QuoteBuilderLineItem>) => {
    setItems(prev => prev.map(row => (row.id === id ? { ...row, ...patch } : row)));
  };

  const addItem = () => {
    setItems(prev => [
      ...prev,
      {
        id: `row-${Date.now()}`,
        sku: `SKU-0${prev.length + 1}`,
        product_name: 'Sản phẩm / Dịch vụ mới',
        unit: 'cái',
        quantity: 100,
        unit_price_vnd: 50000,
        discount_pct: 0,
        vat_rate_pct: 8,
      },
    ]);
  };

  const removeItem = (id: string) => {
    if (items.length <= 1) {
      showToast('Báo giá cần tối thiểu 1 dòng hàng hóa.', 'warning');
      return;
    }
    setItems(prev => prev.filter(r => r.id !== id));
  };

  const applyPaymentPreset = (preset: 'full' | '30_70' | '50_50') => {
    if (preset === 'full') {
      setMilestones([{ day: 0, pct: 100, label: 'Đợt 1 — Thanh toán 100% khi xác nhận đơn' }]);
    } else if (preset === '30_70') {
      setMilestones([
        { day: 0, pct: 30, label: 'Đợt 1 — Đặt cọc 30% lên đơn' },
        { day: 14, pct: 70, label: 'Đợt 2 — Thanh toán 70% trước giao hàng' },
      ]);
    } else {
      setMilestones([
        { day: 0, pct: 50, label: 'Đợt 1 — Đặt cọc 50% sản xuất' },
        { day: 14, pct: 50, label: 'Đợt 2 — Thanh toán 50% khi nhận hàng' },
      ]);
    }
  };

  const buildStructuredQuoteText = (): string => {
    const primary = totals.rows[0];
    const totalQty = totals.rows.reduce((s, r) => s + r.qty, 0);
    const weightedUnit = totalQty > 0 ? Math.round(totals.subtotalAfterDiscount / totalQty) : primary?.price ?? 0;

    const lines = [
      `${mode === 'sales' ? 'BÁO GIÁ BÁN HÀNG' : 'ĐỀ NGHỊ BÁO GIÁ MUA HÀNG (RFQ)'} — ${quoteNo}`,
      `Nhà cung cấp: ${mode === 'sales' ? senderName : partnerName}`,
      `Khách hàng / Đối tác: ${mode === 'sales' ? partnerName : senderName}`,
      `Mã hàng (SKU): ${totals.rows.map(r => r.sku).join(', ')}`,
      `Sản phẩm: ${totals.rows.map(r => `${r.product_name} (${r.qty} ${r.unit} x ${formatVnd(r.price)})`).join('; ')}`,
      `Số lượng đặt: ${totalQty} ${primary?.unit || 'đơn vị'} (MOQ: ${primary?.qty || totalQty} ${primary?.unit || 'đơn vị'})`,
      `Đơn giá: ${formatVnd(weightedUnit)}/${primary?.unit || 'đơn vị'}`,
      `Cước vận chuyển nội địa: ${formatVnd(totals.shippingVnd)} | Thuế VAT: ${formatVnd(totals.vatTotalVnd)}`,
      `Tổng cộng thanh toán: ${formatVnd(totals.grandTotalVnd)} (${totals.totalWords})`,
      `Điều kiện thanh toán ${totals.resolvedSchedule.length} đợt:`,
      ...totals.resolvedSchedule.map(
        (m, idx) => `- Đợt ${idx + 1} (Ngày ${m.day}): Thanh toán ${formatVnd(m.amount_vnd)} (${m.label})`,
      ),
      `Hiệu lực báo giá: ${validDays} ngày (đến ${addDaysLabel(issueDate, validDays)})`,
      `Điều khoản giao hàng & bảo hành: ${deliveryTerms}`,
    ];
    return lines.join('\n');
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(buildStructuredQuoteText());
      showToast('Đã sao chép nội dung báo giá chuẩn!', 'success');
    } catch {
      showToast('Không thể sao chép tự động; vui lòng dùng Xem bản in hoặc Gửi phân tích.', 'warning');
    }
  };

  const handleConfirmToMorphos = async () => {
    const primary = totals.rows[0];
    if (!primary || totals.grandTotalVnd <= 0 || totals.resolvedSchedule.length === 0) {
      showToast('Vui lòng nhập đầy đủ hàng hóa và lịch thanh toán hợp lệ.', 'warning');
      return;
    }

    const validSchedule = totals.resolvedSchedule.filter(s => s.amount_vnd > 0);
    if (validSchedule.length === 0) {
      showToast('Cần ít nhất 1 đợt thanh toán có số tiền > 0.', 'warning');
      return;
    }

    const totalQty = totals.rows.reduce((s, r) => s + r.qty, 0);
    const effectiveBaseUnit = totalQty > 0 ? Math.round(totals.subtotalAfterDiscount / totalQty) : primary.price;

    setIsConfirming(true);
    try {
      const payload: ConfirmedQuote = {
        quote_id: `${quoteNo}-${Date.now().toString().slice(-4)}`,
        sku: primary.sku.trim() || 'SKU-QUOTE-01',
        product_name:
          totals.rows.length > 1
            ? `${primary.product_name} (+${totals.rows.length - 1} SKU)`
            : primary.product_name,
        quantity: totalQty,
        unit: primary.unit || 'đơn vị',
        moq: totalQty,
        base_unit_price_vnd: effectiveBaseUnit,
        shipping_fee_vnd: totals.shippingVnd,
        tax_vnd: totals.vatTotalVnd,
        other_cost_vnd: 0,
        quote_valid_until_day: validDays,
        payment_schedule: validSchedule.map(s => ({
          day: s.day,
          amount_vnd: s.amount_vnd,
          label: s.label,
        })),
        supplier_name: mode === 'sales' ? senderName : partnerName,
        source: 'user_entered',
      };

      const res = await api.confirmQuote(payload);
      if (res.status !== 'CONFIRMED') throw new Error('Không xác nhận được snapshot báo giá.');
      showToast(`Đã chốt báo giá ${quoteNo} và chuyển sang MORPHOS!`, 'success');
      onQuoteConfirmed?.(payload);
    } catch (err: any) {
      showToast(err?.message || 'Chưa chốt được báo giá lên máy chủ.', 'error');
    } finally {
      setIsConfirming(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Toolbar: Quote Mode + View Toggle + Export Actions */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <span className="section-icon" aria-hidden="true">
              <FileSpreadsheet className="size-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-h3 font-semibold text-fg">
                  Trình tạo Báo giá Chuẩn Doanh nghiệp
                </h2>
                <StatusPill tone={mode === 'sales' ? 'success' : 'neutral'}>
                  {mode === 'sales' ? 'Báo giá Bán hàng' : 'Đề nghị Báo giá (RFQ)'}
                </StatusPill>
              </div>
              <p className="text-xs text-muted mt-0.5">
                Lập bảng báo giá nhiều dòng SKU với chiết khấu %, thuế GTGT (0–10%), đọc tiền bằng chữ & xuất bản in A4 chuẩn Việt Nam.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-border bg-surface-2 p-1">
              <button
                type="button"
                onClick={() => setMode('sales')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  mode === 'sales' ? 'bg-primary text-white shadow-2xs' : 'text-muted hover:text-fg'
                }`}
              >
                Báo giá Bán ra
              </button>
              <button
                type="button"
                onClick={() => setMode('rfq')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  mode === 'rfq' ? 'bg-primary text-white shadow-2xs' : 'text-muted hover:text-fg'
                }`}
              >
                Yêu cầu Báo giá (RFQ)
              </button>
            </div>

            <Button
              variant={showPrintPreview ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setShowPrintPreview(v => !v)}
              leftIcon={showPrintPreview ? <PenLine className="size-3.5" /> : <Eye className="size-3.5" />}
            >
              {showPrintPreview ? 'Quay lại soạn thảo' : 'Xem mẫu in A4'}
            </Button>
          </div>
        </div>

        {/* Quick 4-Card Summary Strip */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-card border border-border bg-surface-2 p-3.5">
            <p className="text-caption text-muted">Tiền hàng (chưa CK & VAT)</p>
            <p className="mt-1 font-display text-lg font-bold tabular-nums text-fg">
              {formatVnd(totals.grossMerchandise)}
            </p>
            <p className="text-[11px] text-muted mt-0.5">{totals.rows.length} dòng hàng hóa</p>
          </div>
          <div className="rounded-card border border-border bg-surface-2 p-3.5">
            <p className="text-caption text-muted">Chiết khấu & Thuế GTGT</p>
            <p className="mt-1 font-display text-lg font-bold tabular-nums text-fg">
              {formatVnd(totals.vatTotalVnd)} <span className="text-xs font-normal text-muted">VAT</span>
            </p>
            <p className="text-[11px] text-muted mt-0.5">
              Giảm CK: −{formatVnd(totals.totalDiscountVnd)}
            </p>
          </div>
          <div className="rounded-card border border-primary/25 bg-primary/5 p-3.5">
            <p className="text-caption font-semibold text-primary">Tổng cộng thanh toán</p>
            <p className="mt-1 font-display text-lg font-bold tabular-nums text-primary">
              {formatVnd(totals.grandTotalVnd)}
            </p>
            <p className="truncate text-[11px] text-muted mt-0.5" title={totals.totalWords}>
              {totals.totalWords}
            </p>
          </div>
          <div className="rounded-card border border-border bg-surface-2 p-3.5">
            <p className="text-caption text-muted flex items-center gap-1">
              <TrendingUp className="size-3.5 text-success" /> Lãi gộp ước tính
            </p>
            <p className={`mt-1 font-display text-lg font-bold tabular-nums ${
              totals.grossProfitVnd == null ? 'text-muted' : totals.grossProfitVnd >= 0 ? 'text-success' : 'text-danger'
            }`}>
              {totals.grossProfitVnd != null ? formatVnd(totals.grossProfitVnd) : 'Chưa nhập giá vốn'}
            </p>
            <p className="text-[11px] text-muted mt-0.5">
              {totals.grossMarginPct != null ? `Biên gộp ${totals.grossMarginPct}% (sau CK)` : 'Nhập cột Giá vốn để ước tính'}
            </p>
          </div>
        </div>
      </Card>

      {showPrintPreview ? (
        /* ================== STANDARD A4 PRINTABLE PREVIEW SHEET ================== */
        <div className="space-y-4">
          <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-card border border-border bg-surface px-4 py-3">
            <p className="text-xs text-muted">
              Bản xem trước mẫu chứng từ chuẩn doanh nghiệp khổ A4 — bấm <strong>In / Lưu PDF</strong> để xuất file gửi đối tác.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={handleCopyText} leftIcon={<Copy className="size-3.5" />}>
                Sao chép văn bản
              </Button>
              <Button variant="primary" size="sm" onClick={() => window.print()} leftIcon={<Printer className="size-3.5" />}>
                In / Xuất PDF
              </Button>
            </div>
          </div>

          <div className="quote-print-sheet mx-auto max-w-[920px] rounded-card border border-slate-200 bg-white p-6 sm:p-10 text-slate-900 shadow-lg">
            {/* Company & Quote Header */}
            <div className="flex flex-col sm:flex-row justify-between gap-4 border-b-2 border-slate-900 pb-5">
              <div className="space-y-1 max-w-md">
                <h3 className="text-base font-bold uppercase tracking-tight text-slate-900">{senderName}</h3>
                <p className="text-xs text-slate-600">MST: {senderTaxCode}</p>
                <p className="text-xs text-slate-600">Địa chỉ: {senderAddress}</p>
                <p className="text-xs text-slate-600">Liên hệ: {senderContact}</p>
              </div>
              <div className="sm:text-right space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-purple-700">
                  {mode === 'sales' ? 'BẢNG BÁO GIÁ' : 'ĐỀ NGHỊ BÁO GIÁ (RFQ)'}
                </p>
                <p className="text-sm font-mono font-bold text-slate-900">Số: {quoteNo}</p>
                <p className="text-xs text-slate-600">Ngày lập: {issueDate}</p>
                <p className="text-xs text-slate-600">Hiệu lực đến: {addDaysLabel(issueDate, validDays)} ({validDays} ngày)</p>
              </div>
            </div>

            {/* Recipient Box */}
            <div className="my-5 rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-xs space-y-1">
              <p className="font-bold uppercase tracking-wider text-slate-500">
                {mode === 'sales' ? 'Kính gửi Quý khách hàng' : 'Kính gửi Quý Nhà cung cấp'}
              </p>
              <p className="text-sm font-bold text-slate-900">{partnerName}</p>
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-slate-700">
                <span>MST: {partnerTaxCode || '—'}</span>
                <span>Người liên hệ: {partnerContact || '—'}</span>
              </div>
              <p className="text-slate-700">Địa chỉ nhận hàng: {partnerAddress}</p>
            </div>

            {/* Line Items Table */}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-800">
                    <th className="border border-slate-300 px-2 py-2 text-center w-10">STT</th>
                    <th className="border border-slate-300 px-2 py-2 text-left">Mã SKU</th>
                    <th className="border border-slate-300 px-2 py-2 text-left">Tên hàng hóa & Quy cách</th>
                    <th className="border border-slate-300 px-2 py-2 text-center">ĐVT</th>
                    <th className="border border-slate-300 px-2 py-2 text-right">SL</th>
                    <th className="border border-slate-300 px-2 py-2 text-right">Đơn giá (VND)</th>
                    <th className="border border-slate-300 px-2 py-2 text-right">CK (%)</th>
                    <th className="border border-slate-300 px-2 py-2 text-right">VAT</th>
                    <th className="border border-slate-300 px-2 py-2 text-right">Thành tiền sau thuế</th>
                  </tr>
                </thead>
                <tbody>
                  {totals.rows.map((r, i) => (
                    <tr key={r.id}>
                      <td className="border border-slate-300 px-2 py-2 text-center tabular-nums">{i + 1}</td>
                      <td className="border border-slate-300 px-2 py-2 font-mono">{r.sku}</td>
                      <td className="border border-slate-300 px-2 py-2">{r.product_name}</td>
                      <td className="border border-slate-300 px-2 py-2 text-center">{r.unit}</td>
                      <td className="border border-slate-300 px-2 py-2 text-right tabular-nums">{r.qty.toLocaleString('vi-VN')}</td>
                      <td className="border border-slate-300 px-2 py-2 text-right tabular-nums">{r.price.toLocaleString('vi-VN')}</td>
                      <td className="border border-slate-300 px-2 py-2 text-right tabular-nums">{r.discount_pct}%</td>
                      <td className="border border-slate-300 px-2 py-2 text-right tabular-nums">{r.vat_rate_pct}%</td>
                      <td className="border border-slate-300 px-2 py-2 text-right font-semibold tabular-nums">
                        {r.lineTotal.toLocaleString('vi-VN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Totals Right Block + Words */}
            <div className="mt-5 flex flex-col sm:flex-row justify-between gap-4 border-b border-slate-200 pb-5">
              <div className="text-xs space-y-1.5 flex-1">
                <p>
                  <span className="font-semibold text-slate-600">Tổng số tiền viết bằng chữ:</span>{' '}
                  <strong className="italic text-slate-900">{totals.totalWords}</strong>
                </p>
                <p className="text-slate-600">
                  <strong>Tài khoản nhận thanh toán:</strong> {bankInfo}
                </p>
              </div>
              <div className="w-full sm:w-72 space-y-1.5 text-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-600">Cộng tiền hàng:</span>
                  <span>{formatVnd(totals.grossMerchandise)}</span>
                </div>
                {totals.totalDiscountVnd > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Tổng chiết khấu:</span>
                    <span>−{formatVnd(totals.totalDiscountVnd)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-600">Tiền thuế GTGT (VAT):</span>
                  <span>{formatVnd(totals.vatTotalVnd)}</span>
                </div>
                {totals.shippingVnd > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-600">Phí vận chuyển / Bốc xếp:</span>
                    <span>{formatVnd(totals.shippingVnd)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-300 pt-1.5 text-sm font-bold text-slate-900">
                  <span>TỔNG THANH TOÁN:</span>
                  <span>{formatVnd(totals.grandTotalVnd)}</span>
                </div>
              </div>
            </div>

            {/* Payment Schedule & Terms */}
            <div className="mt-4 grid gap-4 sm:grid-cols-2 text-xs text-slate-700">
              <div>
                <p className="font-bold text-slate-900 mb-1">Lịch thanh toán đề xuất:</p>
                <ul className="list-disc list-inside space-y-0.5">
                  {totals.resolvedSchedule.map((m, i) => (
                    <li key={i}>
                      Ngày {m.day} ({m.pct}%): <strong>{formatVnd(m.amount_vnd)}</strong> — {m.label}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-bold text-slate-900 mb-1">Điều khoản giao nhận & ghi chú:</p>
                <p>{deliveryTerms}</p>
                {notes && <p className="mt-1 italic text-slate-500">{notes}</p>}
              </div>
            </div>

            {/* Signature Blocks */}
            <div className="mt-8 grid grid-cols-2 gap-8 text-center text-xs">
              <div>
                <p className="font-bold uppercase text-slate-900">ĐẠI DIỆN KHÁCH HÀNG / ĐỐI TÁC</p>
                <p className="text-slate-500 italic">(Ký, ghi rõ họ tên & đóng dấu xác nhận)</p>
                <div className="h-16" />
              </div>
              <div>
                <p className="font-bold uppercase text-slate-900">ĐẠI DIỆN BÊN LẬP BÁO GIÁ</p>
                <p className="text-slate-500 italic">(Ký, ghi rõ họ tên)</p>
                <div className="h-16" />
                <p className="font-semibold text-slate-800">{senderName}</p>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* ================== STANDARD QUOTE EDITOR ================== */
        <div className="space-y-5">
          {/* Block 1: Header & Parties */}
          <div className="grid gap-5 lg:grid-cols-2">
            <Card className="space-y-3">
              <div className="flex items-center justify-between border-b border-border pb-2.5">
                <div className="flex items-center gap-2">
                  <Building2 className="size-4 text-primary" />
                  <h3 className="text-sm font-semibold text-fg">Thông tin Đơn vị lập & Chứng từ</h3>
                </div>
                <span className="font-mono text-xs font-semibold text-primary">{quoteNo}</span>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-3">
                <label className="grid gap-1 text-xs text-muted">
                  Số báo giá
                  <input value={quoteNo} onChange={e => setQuoteNo(e.target.value)} className="workspace-input font-mono" />
                </label>
                <label className="grid gap-1 text-xs text-muted">
                  Ngày lập
                  <input type="date" value={issueDate} onChange={e => setIssueDate(e.target.value)} className="workspace-input" />
                </label>
                <label className="grid gap-1 text-xs text-muted">
                  Hiệu lực (ngày)
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={validDays}
                    onChange={e => setValidDays(Math.max(1, Number(e.target.value) || 7))}
                    className="workspace-input tabular-nums"
                  />
                </label>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <label className="grid gap-1 text-xs text-muted sm:col-span-2">
                  Tên công ty / Gian hàng của bạn
                  <input value={senderName} onChange={e => setSenderName(e.target.value)} className="workspace-input" />
                </label>
                <label className="grid gap-1 text-xs text-muted">
                  Mã số thuế (MST)
                  <input value={senderTaxCode} onChange={e => setSenderTaxCode(e.target.value)} className="workspace-input font-mono" />
                </label>
                <label className="grid gap-1 text-xs text-muted">
                  Liên hệ người lập
                  <input value={senderContact} onChange={e => setSenderContact(e.target.value)} className="workspace-input" />
                </label>
                <label className="grid gap-1 text-xs text-muted sm:col-span-2">
                  Địa chỉ doanh nghiệp
                  <input value={senderAddress} onChange={e => setSenderAddress(e.target.value)} className="workspace-input" />
                </label>
              </div>
            </Card>

            <Card className="space-y-3">
              <div className="flex items-center justify-between border-b border-border pb-2.5">
                <div className="flex items-center gap-2">
                  <FileText className="size-4 text-primary" />
                  <h3 className="text-sm font-semibold text-fg">
                    {mode === 'sales' ? 'Thông tin Khách hàng / Bên mua' : 'Thông tin Nhà cung cấp (Nhận RFQ)'}
                  </h3>
                </div>
                <span className="text-[11px] text-muted">Hết hạn: {addDaysLabel(issueDate, validDays)}</span>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <label className="grid gap-1 text-xs text-muted sm:col-span-2">
                  Tên đối tác / Khách hàng
                  <input value={partnerName} onChange={e => setPartnerName(e.target.value)} className="workspace-input" />
                </label>
                <label className="grid gap-1 text-xs text-muted">
                  MST đối tác
                  <input value={partnerTaxCode} onChange={e => setPartnerTaxCode(e.target.value)} className="workspace-input font-mono" />
                </label>
                <label className="grid gap-1 text-xs text-muted">
                  Người phụ trách / SĐT
                  <input value={partnerContact} onChange={e => setPartnerContact(e.target.value)} className="workspace-input" />
                </label>
                <label className="grid gap-1 text-xs text-muted sm:col-span-2">
                  Địa chỉ giao nhận hàng
                  <input value={partnerAddress} onChange={e => setPartnerAddress(e.target.value)} className="workspace-input" />
                </label>
              </div>
            </Card>
          </div>

          {/* Block 2: Line Item Table */}
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <div>
                <h3 className="text-sm font-semibold text-fg">Bảng chi tiết Hàng hóa & Thuế GTGT</h3>
                <p className="text-xs text-muted">Tự động tính chiết khấu dòng, thuế VAT 0/5/8/10% và biên lợi nhuận theo giá vốn.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setItems(SAMPLE_MULTI_SKU_ITEMS);
                    setOrderDiscountPct(2);
                    setShippingFeeVnd(350000);
                    showToast('Đã nạp mẫu báo giá 3 SKU TMĐT chuẩn doanh nghiệp.', 'info');
                  }}
                  leftIcon={<Sparkles className="size-3.5 text-primary" />}
                >
                  Nạp mẫu 3 SKU
                </Button>
                <Button variant="primary" size="sm" onClick={addItem} leftIcon={<Plus className="size-3.5" />}>
                  Thêm dòng hàng
                </Button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-card border border-border">
              <table className="w-full min-w-[1040px] text-left text-xs">
                <thead className="bg-surface-2 text-muted border-b border-border">
                  <tr>
                    <th className="px-2.5 py-2.5 w-10 text-center">#</th>
                    <th className="px-2.5 py-2.5 w-36">Mã SKU</th>
                    <th className="px-2.5 py-2.5 min-w-[240px]">Tên hàng hóa / Quy cách</th>
                    <th className="px-2.5 py-2.5 w-24">ĐVT</th>
                    <th className="px-2.5 py-2.5 w-24 text-right">Số lượng</th>
                    <th className="px-2.5 py-2.5 w-36 text-right">Đơn giá (VND)</th>
                    <th className="px-2.5 py-2.5 w-20 text-right">CK (%)</th>
                    <th className="px-2.5 py-2.5 w-24 text-right">VAT</th>
                    <th className="px-2.5 py-2.5 w-32 text-right">Giá vốn/đv</th>
                    <th className="px-2.5 py-2.5 w-36 text-right">Thành tiền sau VAT</th>
                    <th className="px-2 py-2.5 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {totals.rows.map((row, idx) => (
                    <tr key={row.id} className="hover:bg-surface-2/60">
                      <td className="px-2.5 py-2 text-center tabular-nums text-muted">{idx + 1}</td>
                      <td className="px-2 py-2">
                        <input
                          aria-label={`SKU dòng ${idx + 1}`}
                          value={row.sku}
                          onChange={e => updateItem(row.id, { sku: e.target.value })}
                          className="workspace-input font-mono text-xs py-1.5"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          aria-label={`Tên hàng dòng ${idx + 1}`}
                          value={row.product_name}
                          onChange={e => updateItem(row.id, { product_name: e.target.value })}
                          className="workspace-input text-xs py-1.5"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          aria-label={`Đơn vị tính dòng ${idx + 1}`}
                          value={row.unit}
                          onChange={e => updateItem(row.id, { unit: e.target.value })}
                          className="workspace-input text-xs py-1.5"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          aria-label={`Số lượng dòng ${idx + 1}`}
                          type="number"
                          min={1}
                          value={row.quantity}
                          onChange={e => updateItem(row.id, { quantity: Math.max(1, Number(e.target.value) || 1) })}
                          className="workspace-input text-right tabular-nums text-xs py-1.5"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          aria-label={`Đơn giá dòng ${idx + 1}`}
                          type="number"
                          min={0}
                          step={500}
                          value={row.unit_price_vnd}
                          onChange={e => updateItem(row.id, { unit_price_vnd: Math.max(0, Number(e.target.value) || 0) })}
                          className="workspace-input text-right tabular-nums text-xs py-1.5"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          aria-label={`Chiết khấu dòng ${idx + 1}`}
                          type="number"
                          min={0}
                          max={100}
                          value={row.discount_pct}
                          onChange={e => updateItem(row.id, { discount_pct: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })}
                          className="workspace-input text-right tabular-nums text-xs py-1.5"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <select
                          aria-label={`Thuế VAT dòng ${idx + 1}`}
                          value={row.vat_rate_pct}
                          onChange={e => updateItem(row.id, { vat_rate_pct: Number(e.target.value) as 0 | 5 | 8 | 10 })}
                          className="workspace-input text-right tabular-nums text-xs py-1.5"
                        >
                          <option value={0}>0%</option>
                          <option value={5}>5%</option>
                          <option value={8}>8%</option>
                          <option value={10}>10%</option>
                        </select>
                      </td>
                      <td className="px-2 py-2">
                        <input
                          aria-label={`Giá vốn dòng ${idx + 1}`}
                          type="number"
                          min={0}
                          step={500}
                          placeholder="—"
                          value={row.cost_unit_vnd ?? ''}
                          onChange={e =>
                            updateItem(row.id, {
                              cost_unit_vnd: e.target.value === '' ? undefined : Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="workspace-input text-right tabular-nums text-xs py-1.5"
                        />
                      </td>
                      <td className="px-2.5 py-2 text-right font-semibold tabular-nums text-fg whitespace-nowrap">
                        {formatVnd(row.lineTotal)}
                      </td>
                      <td className="px-1.5 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => removeItem(row.id)}
                          aria-label={`Xóa dòng ${idx + 1}`}
                          className="rounded-lg p-1.5 text-muted transition hover:bg-danger/10 hover:text-danger"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Order-level Totals + Payment Schedule */}
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] pt-2">
              <div className="space-y-3 rounded-card border border-border bg-surface-2 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-fg flex items-center gap-1.5">
                    <Calculator className="size-4 text-primary" /> Lịch thanh toán theo đợt
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => applyPaymentPreset('full')}
                      className="rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-medium text-muted hover:text-fg"
                    >
                      100% Ngày 0
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPaymentPreset('30_70')}
                      className="rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-medium text-muted hover:text-fg"
                    >
                      30% / 70%
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPaymentPreset('50_50')}
                      className="rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-medium text-muted hover:text-fg"
                    >
                      50% / 50%
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {milestones.map((m, idx) => (
                    <div key={idx} className="grid grid-cols-[72px_72px_minmax(0,1fr)_auto] items-center gap-2">
                      <input
                        aria-label={`Ngày đợt ${idx + 1}`}
                        type="number"
                        min={0}
                        value={m.day}
                        onChange={e =>
                          setMilestones(prev =>
                            prev.map((row, i) => (i === idx ? { ...row, day: Math.max(0, Number(e.target.value) || 0) } : row)),
                          )
                        }
                        className="workspace-input text-xs py-1.5 tabular-nums"
                        title="Ngày thanh toán"
                      />
                      <input
                        aria-label={`Tỷ lệ % đợt ${idx + 1}`}
                        type="number"
                        min={0}
                        max={100}
                        value={m.pct}
                        onChange={e =>
                          setMilestones(prev =>
                            prev.map((row, i) => (i === idx ? { ...row, pct: Math.min(100, Math.max(0, Number(e.target.value) || 0)) } : row)),
                          )
                        }
                        className="workspace-input text-xs py-1.5 tabular-nums"
                        title="Tỷ lệ %"
                      />
                      <div className="min-w-0">
                        <input
                          aria-label={`Diễn giải đợt ${idx + 1}`}
                          value={m.label}
                          onChange={e =>
                            setMilestones(prev => prev.map((row, i) => (i === idx ? { ...row, label: e.target.value } : row)))
                          }
                          className="workspace-input text-xs py-1.5"
                        />
                        <p className="text-[11px] text-primary font-semibold tabular-nums mt-0.5">
                          = {formatVnd(totals.resolvedSchedule[idx]?.amount_vnd ?? 0)}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={milestones.length <= 1}
                        onClick={() => setMilestones(prev => prev.filter((_, i) => i !== idx))}
                        className="rounded-lg p-1.5 text-muted hover:text-danger disabled:opacity-40"
                        aria-label={`Xóa đợt ${idx + 1}`}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      setMilestones(prev => [...prev, { day: 21, pct: 0, label: `Đợt ${prev.length + 1}` }])
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    <Plus className="size-3.5" /> Thêm đợt thanh toán
                  </button>
                  <span className={`text-xs font-semibold tabular-nums ${
                    Math.abs(totals.pctSum - 100) < 0.01 ? 'text-success' : 'text-warning'
                  }`}>
                    Tổng tỷ lệ: {totals.pctSum}% {Math.abs(totals.pctSum - 100) < 0.01 ? '(Khớp 100%)' : '(Nên đủ 100%)'}
                  </span>
                </div>
              </div>

              <div className="space-y-3 rounded-card border border-border bg-surface-2 p-4">
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="grid gap-1 text-xs text-muted">
                    Chiết khấu thêm toàn đơn (%)
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={orderDiscountPct}
                      onChange={e => setOrderDiscountPct(Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
                      className="workspace-input tabular-nums"
                    />
                  </label>
                  <label className="grid gap-1 text-xs text-muted">
                    Phí vận chuyển / Khác (VND)
                    <input
                      type="number"
                      min={0}
                      step={50000}
                      value={shippingFeeVnd}
                      onChange={e => setShippingFeeVnd(Math.max(0, Number(e.target.value) || 0))}
                      className="workspace-input tabular-nums"
                    />
                  </label>
                </div>

                <div className="space-y-1.5 border-t border-border pt-3 text-xs tabular-nums">
                  <div className="flex justify-between text-muted">
                    <span>Cộng tiền hàng (trước CK):</span>
                    <span>{formatVnd(totals.grossMerchandise)}</span>
                  </div>
                  <div className="flex justify-between text-success">
                    <span>Tổng chiết khấu:</span>
                    <span>−{formatVnd(totals.totalDiscountVnd)}</span>
                  </div>
                  <div className="flex justify-between text-muted">
                    <span>Tổng tiền thuế GTGT (VAT):</span>
                    <span>{formatVnd(totals.vatTotalVnd)}</span>
                  </div>
                  <div className="flex justify-between text-muted">
                    <span>Phí vận chuyển / Khác:</span>
                    <span>{formatVnd(totals.shippingVnd)}</span>
                  </div>
                  <div className="flex justify-between border-t border-border pt-2 text-base font-bold text-fg">
                    <span>Tổng thanh toán:</span>
                    <span className="text-primary">{formatVnd(totals.grandTotalVnd)}</span>
                  </div>
                  <p className="rounded-lg bg-surface px-2.5 py-2 text-[11px] italic text-muted border border-border">
                    Bằng chữ: <strong className="text-fg not-italic">{totals.totalWords}</strong>
                  </p>
                </div>
              </div>
            </div>

            {/* Delivery Terms, Bank Info & Notes */}
            <div className="grid gap-3 md:grid-cols-3 pt-1">
              <label className="grid gap-1 text-xs text-muted">
                Điều khoản giao hàng & bảo hành
                <textarea
                  rows={2}
                  value={deliveryTerms}
                  onChange={e => setDeliveryTerms(e.target.value)}
                  className="workspace-input resize-y text-xs"
                />
              </label>
              <label className="grid gap-1 text-xs text-muted">
                Tài khoản ngân hàng nhận tiền
                <textarea
                  rows={2}
                  value={bankInfo}
                  onChange={e => setBankInfo(e.target.value)}
                  className="workspace-input resize-y text-xs"
                />
              </label>
              <label className="grid gap-1 text-xs text-muted">
                Ghi chú báo giá
                <textarea
                  rows={2}
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  className="workspace-input resize-y text-xs"
                />
              </label>
            </div>
          </Card>

          {/* Bottom Unified Action Bar */}
          <Card className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={handleCopyText} leftIcon={<Copy className="size-3.5" />}>
                Sao chép văn bản
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowPrintPreview(true)}
                leftIcon={<Printer className="size-3.5" />}
              >
                Xem & In mẫu A4
              </Button>
              {onAnalyzeQuote && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onAnalyzeQuote(buildStructuredQuoteText())}
                  leftIcon={<Sparkles className="size-3.5 text-primary" />}
                >
                  Đọc & Kiểm toán Báo giá AI
                </Button>
              )}
            </div>

            <Button
              variant="primary"
              size="md"
              isLoading={isConfirming}
              onClick={handleConfirmToMorphos}
              leftIcon={<CheckCircle2 className="size-4" />}
              rightIcon={<ArrowRight className="size-4" />}
            >
              Chốt báo giá & Thẩm định dòng tiền
            </Button>
          </Card>
        </div>
      )}
    </div>
  );
};
