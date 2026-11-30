import React, { useState, useRef, useEffect } from 'react';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { ClauseRisk, ConfirmedQuote, QuoteAuditSummary, QuoteBuilderSeedDraft, QuoteCrossCheckResult, QuoteDeepAuditResponse, QuoteExtractionResponse, QuotePriceTier } from '../../types';
import {
  FileText,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  Calculator,
  AlertTriangle,
  HelpCircle,
  Upload,
  Check,
  ImageIcon,
  ShieldAlert,
  Plus,
  Trash2,
  Info,
  FileSpreadsheet,
  Scale,
  Wallet,
  Copy,
} from 'lucide-react';
import { Button } from '../common/Button';
import { Card } from '../common/Card';
import { EmptyState } from '../common/EmptyState';
import { StatusPill } from '../common/StatusBadge';
import { Skeleton } from '../common/Skeleton';
import { formatVnd } from '../../utils/formatters';

const VN_PHONE_REGEX =
  /(?<![\dA-Za-z])(?:\(\+?84\)|\+?84|\(0\d{1,2}\)|0)(?:[\s.-]?[35789]\d(?:[\s.-]?\d){7}|[\s.-]?2\d(?:[\s.-]?\d){7,8})(?!\d)/g;
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

function maskQuotePii(text: string): string {
  return text.replace(VN_PHONE_REGEX, '[SĐT_ĐÃ_ẨN]').replace(EMAIL_REGEX, '[EMAIL_ĐÃ_ẨN]');
}

const SAMPLE_QUOTE_TEXT = `BÁO GIÁ XƯỞNG BAO BÌ AN PHÁT (Liên hệ: 0912345678 - sale@anphatpack.vn)
Mã hàng (SKU): BOX-CARTON-01
Sản phẩm: Hộp bao bì carton đóng gói 3 lớp sóng E
Số lượng đặt: 1.000 hộp (MOQ: 1.000 hộp)
Đơn giá: 65.000 VND/hộp (Giá trả ngay 1 lần: 60.000.000 VND)
Cước vận chuyển nội địa: 0 VND | Thuế VAT: 0 VND
Điều kiện thanh toán 2 đợt:
- Đợt 1 (Ngày 0): Thanh toán 35.000.000 VND khi lên đơn
- Đợt 2 (Ngày 14): Thanh toán 30.000.000 VND trước khi giao hàng
Hiệu lực báo giá: 7 ngày`;

interface SplitQuoteExtractorProps {
  onQuoteConfirmed?: (confirmedQuoteData: ConfirmedQuote) => void;
  initialSku?: string;
  initialProductName?: string;
  externalRawText?: string;
  externalTextVersion?: number;
  onSendToQuoteBuilder?: (seed: QuoteBuilderSeedDraft) => void;
  hideInnerSubnav?: boolean;
}

interface FieldState {
  label: string;
  value: any;
  confirmed: boolean;
  confidence: number;
  snippet: string;
}

export const SplitQuoteExtractor: React.FC<SplitQuoteExtractorProps> = ({
  onQuoteConfirmed,
  initialSku,
  initialProductName,
  externalRawText,
  externalTextVersion = 0,
  onSendToQuoteBuilder,
  hideInnerSubnav = false,
}) => {
  const { showToast } = useToast();
  const [rawText, setRawText] = useState<string>('');
  const [hasExtracted, setHasExtracted] = useState<boolean>(false);
  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  const extractInFlightRef = useRef<boolean>(false);
  const [isConfirmingServer, setIsConfirmingServer] = useState<boolean>(false);
  const [maskPii, setMaskPii] = useState<boolean>(true);
  const [hoveredField, setHoveredField] = useState<string | null>(null);
  const [securityWarnings, setSecurityWarnings] = useState<string[]>([]);
  const [acceptMismatch, setAcceptMismatch] = useState<boolean>(false);
  const [confirmedSnapshotHash, setConfirmedSnapshotHash] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [clauseRisks, setClauseRisks] = useState<ClauseRisk[]>([]);
  const [auditSummary, setAuditSummary] = useState<QuoteAuditSummary | null>(null);
  const [supplierName, setSupplierName] = useState<string>('');
  const [deepAudit, setDeepAudit] = useState<QuoteDeepAuditResponse | null>(null);
  const [isAuditingDeep, setIsAuditingDeep] = useState<boolean>(false);
  const [isProcessingImage, setIsProcessingImage] = useState<boolean>(false);
  const [extractionMeta, setExtractionMeta] = useState<{
    currency?: string | null;
    exchange_rate_to_vnd?: number | null;
    incoterms?: string | null;
    price_tiers?: QuotePriceTier[];
    line_items?: Array<Record<string, any>>;
  } | null>(null);
  const extractedAtRef = useRef<number | null>(null);
  const aiSuggestedSnapshotRef = useRef<Record<string, any> | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textFileInputRef = useRef<HTMLInputElement>(null);

  const [fields, setFields] = useState<Record<string, FieldState>>({
    sku: { label: 'Mã sản phẩm (SKU)', value: initialSku ?? '', confirmed: false, confidence: 0, snippet: '' },
    product_name: { label: 'Tên sản phẩm', value: initialProductName ?? '', confirmed: false, confidence: 0, snippet: '' },
    quantity: { label: 'Số lượng đặt', value: '', confirmed: false, confidence: 0, snippet: '' },
    unit: { label: 'Đơn vị tính', value: '', confirmed: false, confidence: 0, snippet: '' },
    moq: { label: 'Số lượng tối thiểu (MOQ)', value: '', confirmed: false, confidence: 0, snippet: '' },
    base_unit_price_vnd: { label: 'Đơn giá (VND)', value: '', confirmed: false, confidence: 0, snippet: '' },
    shipping_fee_vnd: { label: 'Cước vận chuyển (VND)', value: '0', confirmed: false, confidence: 0, snippet: '' },
    tax_vnd: { label: 'Thuế VAT (VND)', value: '0', confirmed: false, confidence: 0, snippet: '' },
    other_cost_vnd: { label: 'Chi phí khác (VND)', value: '0', confirmed: false, confidence: 0, snippet: '' },
    spot_total_price_vnd: { label: 'Giá trả ngay (VND)', value: '', confirmed: false, confidence: 0, snippet: '' },
    quote_valid_until_day: { label: 'Hạn báo giá (Số ngày)', value: '', confirmed: false, confidence: 0, snippet: '' },
  });

  const [paymentSchedule, setPaymentSchedule] = useState<Array<{ day: number; amount_vnd: number; label: string; snippet?: string }>>([]);
  const [scheduleConfirmed, setScheduleConfirmed] = useState<boolean>(false);

  const [math, setMath] = useState<{ key: string; result?: QuoteCrossCheckResult; error?: string }>();
  const [mathRetry, setMathRetry] = useState(0);
  const quantity = Number(fields.quantity.value);
  const unitPrice = Number(fields.base_unit_price_vnd.value);
  const mathKey = JSON.stringify([quantity, unitPrice, paymentSchedule]);
  const scheduleIsValid = paymentSchedule.length > 0 && paymentSchedule.every(row =>
    Number.isSafeInteger(row.day) && row.day >= 0 && Number.isSafeInteger(row.amount_vnd) && row.amount_vnd > 0
  );
  const canCheckMath = hasExtracted && Number.isSafeInteger(quantity) && quantity > 0 && Number.isSafeInteger(unitPrice) && unitPrice > 0 && scheduleIsValid;
  const crossCheck = canCheckMath && math?.key === mathKey ? math.result : undefined;
  const mathError = canCheckMath && math?.key === mathKey ? math.error : undefined;

  useEffect(() => {
    setAcceptMismatch(false);
    if (!canCheckMath) return;
    let active = true;
    const timer = window.setTimeout(() => {
      api.crossValidateQuote(quantity, unitPrice, paymentSchedule.map(row => ({ amount_vnd: row.amount_vnd })))
        .then(result => { if (active) setMath({ key: mathKey, result }); })
        .catch(() => {
          if (!active) return;
          const expectedTotal = quantity * unitPrice;
          const actualSum = paymentSchedule.reduce((sum, row) => sum + row.amount_vnd, 0);
          const discrepancy = actualSum - expectedTotal;
          setMath({
            key: mathKey,
            result: {
              is_consistent: discrepancy === 0,
              expected_total_vnd: expectedTotal,
              actual_scheduled_sum_vnd: actualSum,
              discrepancy_vnd: discrepancy,
              detail: discrepancy === 0
                ? 'Tổng lịch thanh toán khớp với tiền hàng.'
                : `Tổng lịch thanh toán lệch ${Math.abs(discrepancy).toLocaleString('vi-VN')} VND so với tiền hàng.`,
            },
          });
        });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [canCheckMath, quantity, unitPrice, paymentSchedule, mathKey, mathRetry]);

  useEffect(() => {
    if (!maskPii || !rawText) return;
    const masked = maskQuotePii(rawText);
    if (masked === rawText) return;
    const timer = window.setTimeout(() => {
      setRawText(prev => {
        const nextMasked = maskQuotePii(prev);
        return nextMasked === prev ? prev : nextMasked;
      });
    }, 220);
    return () => window.clearTimeout(timer);
  }, [maskPii, rawText]);

  const processExtractedResponse = (res: QuoteExtractionResponse) => {
    if (res.security_warnings && res.security_warnings.length > 0) {
      setSecurityWarnings(res.security_warnings);
    }
    setClauseRisks(res.clause_risks || []);
    setAuditSummary(res.audit_summary ?? null);
    setSupplierName(res.audit_summary?.detected_supplier_name ?? '');
    setExtractionMeta({
      currency: res.currency ?? null,
      exchange_rate_to_vnd: res.exchange_rate_to_vnd ?? null,
      incoterms: res.incoterms ?? null,
      price_tiers: Array.isArray(res.price_tiers) ? res.price_tiers : [],
      line_items: Array.isArray(res.line_items) ? res.line_items : [],
    });
    extractedAtRef.current = Date.now();
    aiSuggestedSnapshotRef.current = {
      sku: res.fields?.sku?.value ?? '',
      product_name: res.fields?.product_name?.value ?? '',
      quantity: res.fields?.quantity?.value ?? '',
      unit: res.fields?.unit?.value ?? '',
      moq: res.fields?.moq?.value ?? '',
      base_unit_price_vnd: res.fields?.base_unit_price_vnd?.value ?? '',
      shipping_fee_vnd: res.fields?.shipping_fee_vnd?.value ?? 0,
      tax_vnd: res.fields?.tax_vnd?.value ?? 0,
      other_cost_vnd: res.fields?.other_cost_vnd?.value ?? 0,
      spot_total_price_vnd: res.fields?.spot_total_price_vnd?.value ?? '',
      quote_valid_until_day: res.fields?.quote_valid_until_day?.value ?? '',
      payment_schedule: res.fields?.payment_schedule?.value ?? [],
    };

    setFields({
      sku: {
        label: 'Mã sản phẩm (SKU)',
        value: res.fields?.sku?.value ?? initialSku ?? '',
        confirmed: false,
        confidence: res.fields?.sku?.confidence_score ?? 0,
        snippet: res.fields?.sku?.source_snippet ?? '',
      },
      product_name: {
        label: 'Tên sản phẩm',
        value: res.fields?.product_name?.value ?? initialProductName ?? '',
        confirmed: false,
        confidence: res.fields?.product_name?.confidence_score ?? 0,
        snippet: res.fields?.product_name?.source_snippet ?? '',
      },
      quantity: {
        label: 'Số lượng đặt',
        value: res.fields?.quantity?.value ?? '',
        confirmed: false,
        confidence: res.fields?.quantity?.confidence_score ?? 0,
        snippet: res.fields?.quantity?.source_snippet ?? '',
      },
      unit: {
        label: 'Đơn vị tính',
        value: res.fields?.unit?.value ?? '',
        confirmed: false,
        confidence: res.fields?.unit?.confidence_score ?? 0,
        snippet: res.fields?.unit?.source_snippet ?? '',
      },
      moq: {
        label: 'Số lượng tối thiểu (MOQ)',
        value: res.fields?.moq?.value ?? '',
        confirmed: false,
        confidence: res.fields?.moq?.confidence_score ?? 0,
        snippet: res.fields?.moq?.source_snippet ?? '',
      },
      base_unit_price_vnd: {
        label: 'Đơn giá (VND)',
        value: res.fields?.base_unit_price_vnd?.value ?? '',
        confirmed: false,
        confidence: res.fields?.base_unit_price_vnd?.confidence_score ?? 0,
        snippet: res.fields?.base_unit_price_vnd?.source_snippet ?? '',
      },
      shipping_fee_vnd: {
        label: 'Cước vận chuyển (VND)',
        value: res.fields?.shipping_fee_vnd?.value ?? 0,
        confirmed: false,
        confidence: res.fields?.shipping_fee_vnd?.confidence_score ?? 0,
        snippet: res.fields?.shipping_fee_vnd?.source_snippet ?? '',
      },
      tax_vnd: {
        label: 'Thuế VAT (VND)',
        value: res.fields?.tax_vnd?.value ?? 0,
        confirmed: false,
        confidence: res.fields?.tax_vnd?.confidence_score ?? 0,
        snippet: res.fields?.tax_vnd?.source_snippet ?? '',
      },
      other_cost_vnd: {
        label: 'Chi phí khác (VND)',
        value: res.fields?.other_cost_vnd?.value ?? 0,
        confirmed: false,
        confidence: res.fields?.other_cost_vnd?.confidence_score ?? 0,
        snippet: res.fields?.other_cost_vnd?.source_snippet ?? '',
      },
      spot_total_price_vnd: {
        label: 'Giá trả ngay (VND)',
        value: res.fields?.spot_total_price_vnd?.value ?? '',
        confirmed: false,
        confidence: res.fields?.spot_total_price_vnd?.confidence_score ?? 0,
        snippet: res.fields?.spot_total_price_vnd?.source_snippet ?? '',
      },
      quote_valid_until_day: {
        label: 'Hạn báo giá (Số ngày)',
        value: res.fields?.quote_valid_until_day?.value ?? '',
        confirmed: false,
        confidence: res.fields?.quote_valid_until_day?.confidence_score ?? 0,
        snippet: res.fields?.quote_valid_until_day?.source_snippet ?? '',
      },
    });

    const rawSchedule = res.fields?.payment_schedule?.value;
    if (Array.isArray(rawSchedule) && rawSchedule.length > 0) {
      setPaymentSchedule(
        rawSchedule.map((item: any, idx: number) => ({
          day: item.day ?? 0,
          amount_vnd: item.amount_vnd ?? 0,
          label: item.label ?? `Đợt ${idx + 1}`,
          snippet: item.source_snippet ?? '',
        }))
      );
    } else {
      setPaymentSchedule([]);
    }
    setScheduleConfirmed(false);
    setAcceptMismatch(false);
    setHasExtracted(true);
  };

  const handleMediaFiles = async (fileListInput: File[] | File) => {
    const files = Array.isArray(fileListInput) ? fileListInput : [fileListInput];
    if (files.length === 0) return;
    for (const file of files) {
      const nameLower = file.name.toLowerCase();
      const isPdf = nameLower.endsWith('.pdf') || file.type === 'application/pdf';
      const isImg = nameLower.endsWith('.png') || nameLower.endsWith('.jpg') || nameLower.endsWith('.jpeg') || nameLower.endsWith('.webp');
      if (!isImg && !isPdf) {
        showToast('Chỉ chấp nhận ảnh PNG, JPEG, WEBP hoặc tài liệu PDF báo giá.', 'error');
        return;
      }
      const maxSize = isPdf ? 10 * 1024 * 1024 : 5 * 1024 * 1024;
      if (file.size > maxSize) {
        showToast(`Tệp "${file.name}" vượt quá giới hạn dung lượng (${isPdf ? '10MB PDF' : '5MB ảnh'}).`, 'error');
        return;
      }
    }

    if (extractInFlightRef.current || isExtracting || isProcessingImage || isConfirmingServer) return;
    extractInFlightRef.current = true;
    setIsProcessingImage(true);
    setHasExtracted(false);
    setSecurityWarnings([]);
    setConfirmedSnapshotHash(null);
    try {
      showToast(`Cố vấn VietBiz đang đọc ${files.length} tệp báo giá…`, 'info');
      const res = await api.extractQuoteFromMedia(files);
      processExtractedResponse(res);
      const summaryLines = files.map((f) => `- ${f.name} (${(f.size / 1024).toFixed(1)} KB)`).join('\n');
      setRawText(`[BÁO GIÁ ĐA PHƯƠNG THỨC (${files.length} tệp)]\n${summaryLines}\nTrích xuất bằng Cố vấn VietBiz`);
      showToast(`Đã trích xuất thành công từ ${files.length} tệp báo giá!`, 'success');
    } catch (err: any) {
      showToast(err.message || 'Lỗi trích xuất ảnh / PDF báo giá', 'error');
    } finally {
      extractInFlightRef.current = false;
      setIsProcessingImage(false);
    }
  };

  const handleExtract = async () => {
    if (extractInFlightRef.current || isExtracting || isProcessingImage || isConfirmingServer) return;
    if (!rawText.trim()) {
      showToast('Dán nội dung báo giá trước khi trích xuất.', 'warning');
      return;
    }

    extractInFlightRef.current = true;
    setIsExtracting(true);
    setHasExtracted(false);
    setSecurityWarnings([]);
    setConfirmedSnapshotHash(null);
    try {
      const textToSend = maskPii ? maskQuotePii(rawText) : rawText;
      if (maskPii && textToSend !== rawText) {
        setRawText(textToSend);
      }
      const res = await api.extractQuote(textToSend);
      processExtractedResponse(res);
      const extractedCount = Object.values(res.fields ?? {}).filter(
        (f: any) => f && f.value !== null && f.value !== undefined && String(f.value).trim() !== '',
      ).length;
      if (extractedCount === 0) {
        showToast(
          'Chưa nhận diện được trường báo giá nào trong văn bản. Hãy kiểm tra lại nội dung hoặc nhập thủ công.',
          'warning',
        );
      } else {
        showToast(`Đã trích xuất ${extractedCount} trường báo giá. Hãy kiểm tra và xác nhận.`, 'info');
      }
    } catch (err: any) {
      showToast(`Lỗi trích xuất: ${err.message}`, 'error');
    } finally {
      extractInFlightRef.current = false;
      setIsExtracting(false);
    }
  };

  const handleTextDocumentFile = async (file: File) => {
    const nameLower = file.name.toLowerCase();
    if (!nameLower.endsWith('.txt') && !nameLower.endsWith('.csv') && !nameLower.endsWith('.md')) {
      showToast('Chỉ hỗ trợ tệp văn bản .TXT, .CSV, .MD (hoặc ảnh PNG/JPEG/WEBP).', 'warning');
      return;
    }
    try {
      const text = await file.text();
      if (text.length > 20000) {
        showToast('Tệp vượt quá giới hạn 20.000 ký tự — đã cắt bớt phần cuối.', 'warning');
      }
      const sliced = text.slice(0, 20000);
      setHasExtracted(false);
      setAuditSummary(null);
      setRawText(maskPii ? maskQuotePii(sliced) : sliced);
      showToast(`Đã nạp tệp: ${file.name}`, 'info');
    } catch {
      showToast('Không thể đọc nội dung tệp văn bản.', 'error');
    }
  };

  useEffect(() => {
    if (!externalRawText || externalTextVersion <= 0) return;
    const textToLoad = maskPii ? maskQuotePii(externalRawText) : externalRawText;
    setRawText(textToLoad);
    setHasExtracted(false);
    setSecurityWarnings([]);
    setConfirmedSnapshotHash(null);
    let cancelled = false;
    setIsExtracting(true);
    api.extractQuote(textToLoad, 'bao_gia_tao_moi.txt')
      .then(res => {
        if (!cancelled) {
          processExtractedResponse(res);
          showToast('VietBiz AI đã phân tích & kiểm toán xong báo giá.', 'success');
        }
      })
      .catch(err => {
        if (!cancelled) showToast(`Lỗi phân tích tự động: ${err?.message || 'Thử lại'}`, 'error');
      })
      .finally(() => {
        if (!cancelled) setIsExtracting(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalTextVersion]);

  // Drag and drop file text or image
  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isExtracting || isProcessingImage || isConfirmingServer) return;
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) {
      const mediaFiles = files.filter((file) => {
        const nameLower = file.name.toLowerCase();
        return (
          nameLower.endsWith('.png') ||
          nameLower.endsWith('.jpg') ||
          nameLower.endsWith('.jpeg') ||
          nameLower.endsWith('.webp') ||
          nameLower.endsWith('.pdf') ||
          file.type.startsWith('image/') ||
          file.type === 'application/pdf'
        );
      });
      if (mediaFiles.length > 0) {
        await handleMediaFiles(mediaFiles);
      } else {
        const first = files[0];
        const nameLower = first.name.toLowerCase();
        if (nameLower.endsWith('.txt') || nameLower.endsWith('.csv') || nameLower.endsWith('.md')) {
          await handleTextDocumentFile(first);
        } else {
          showToast('Chọn tệp TXT, CSV, MD hoặc nhiều ảnh PNG/JPEG/WEBP/PDF.', 'warning');
        }
      }
    }
  };

  // Hover highlighting
  const handleFieldHover = (fieldKey: string | null, snippet?: string) => {
    setHoveredField(fieldKey);
    if (snippet && textareaRef.current && rawText) {
      const idx = rawText.indexOf(snippet);
      const valLen = textareaRef.current.value.length;
      if (idx !== -1 && idx + snippet.length <= valLen) {
        try {
          textareaRef.current.setSelectionRange(idx, idx + snippet.length);
        } catch {
          // Ignore selection errors when textarea is detached/unfocused
        }
      }
    }
  };

  // Field stats
  const numericFields = ['quantity', 'moq', 'base_unit_price_vnd', 'quote_valid_until_day', 'shipping_fee_vnd', 'tax_vnd', 'other_cost_vnd', 'spot_total_price_vnd'];
  const optionalFields = ['shipping_fee_vnd', 'tax_vnd', 'other_cost_vnd', 'spot_total_price_vnd', 'unit'];
  const isValidField = (key: string, value: unknown) => {
    if (value == null || !String(value).trim()) {
      return optionalFields.includes(key);
    }
    if (!numericFields.includes(key)) return true;
    const minimum = (key === 'quote_valid_until_day' || ['shipping_fee_vnd', 'tax_vnd', 'other_cost_vnd', 'spot_total_price_vnd'].includes(key)) ? 0 : 1;
    return Number.isSafeInteger(Number(value)) && Number(value) >= minimum;
  };
  const fieldList = Object.entries(fields);
  const totalFields = fieldList.length + 1; // +1 for payment schedule
  const confirmedCount =
    fieldList.filter(([key, f]) => f.confirmed && isValidField(key, f.value)).length +
    (scheduleConfirmed && scheduleIsValid ? 1 : 0);

  const allFieldsConfirmed = confirmedCount === totalFields;
  const canProceedTransfer = allFieldsConfirmed && !!crossCheck && (crossCheck.is_consistent || acceptMismatch);

  const handleConfirmAll = () => {
    setFields((prev) => {
      const updated: any = {};
      Object.keys(prev).forEach((k) => {
        if (isValidField(k, prev[k].value)) {
          updated[k] = { ...prev[k], confirmed: true };
        } else {
          updated[k] = { ...prev[k] };
        }
      });
      return updated;
    });
    if (scheduleIsValid) {
      setScheduleConfirmed(true);
    }
    showToast('Đã xác nhận các trường có dữ liệu.', 'success');
  };

  const handleTransfer = async () => {
    if (!canProceedTransfer) {
      if (crossCheck && !crossCheck.is_consistent && !acceptMismatch) {
        showToast('Tổng tiền hàng không khớp lịch trả! Bạn phải xác nhận chấp nhận chênh lệch trước khi tiếp tục.', 'error');
      } else {
        showToast('Vui lòng kiểm tra và xác nhận đầy đủ tất cả các trường báo giá.', 'warning');
      }
      return;
    }

    setIsConfirmingServer(true);
    try {
      const confirmPayload = {
        quote_id: `QUOTE-${crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4)), part => part.toString(16).padStart(8, '0')).join('')}`,
        sku: String(fields.sku.value).trim(),
        product_name: String(fields.product_name.value).trim(),
        quantity: Number(fields.quantity.value),
        unit: String(fields.unit.value).trim(),
        moq: Number(fields.moq.value),
        base_unit_price_vnd: Number(fields.base_unit_price_vnd.value),
        shipping_fee_vnd: Number(fields.shipping_fee_vnd?.value || 0),
        tax_vnd: Number(fields.tax_vnd?.value || 0),
        other_cost_vnd: Number(fields.other_cost_vnd?.value || 0),
        spot_total_price_vnd: fields.spot_total_price_vnd?.value ? Number(fields.spot_total_price_vnd.value) : undefined,
        quote_valid_until_day: Number(fields.quote_valid_until_day.value),
        payment_schedule: paymentSchedule.map((p) => ({
          day: Number(p.day),
          amount_vnd: Number(p.amount_vnd),
          label: p.label,
        })),
        supplier_name: supplierName.trim() || undefined,
        source: 'extracted' as const,
      };

      const serverConfirmRes = await api.confirmQuote(confirmPayload);
      if (serverConfirmRes.status !== 'CONFIRMED') throw new Error('Máy chủ chưa xác nhận báo giá.');
      setConfirmedSnapshotHash(serverConfirmRes.content_hash);

      // Submit extraction telemetry (non-blocking) to help self-calibrate extraction accuracy
      const aiSnapshot = aiSuggestedSnapshotRef.current;
      const comparableKeys = [
        'sku',
        'product_name',
        'quantity',
        'unit',
        'moq',
        'base_unit_price_vnd',
        'shipping_fee_vnd',
        'tax_vnd',
        'other_cost_vnd',
        'spot_total_price_vnd',
        'quote_valid_until_day',
      ] as const;
      const editedFieldsCount = aiSnapshot
        ? comparableKeys.reduce((count, k) => {
            const orig = String(aiSnapshot[k] ?? '').trim();
            const curr = String((confirmPayload as Record<string, any>)[k] ?? '').trim();
            return orig !== curr ? count + 1 : count;
          }, 0)
        : 0;
      const timeToConfirmMs = extractedAtRef.current ? Math.max(0, Date.now() - extractedAtRef.current) : 0;
      void api
        .submitExtractionTelemetry({
          quote_id: confirmPayload.quote_id,
          ai_suggested_json: JSON.stringify(aiSnapshot ?? {}),
          user_confirmed_json: JSON.stringify(confirmPayload),
          edited_fields_count: editedFieldsCount,
          time_to_confirm_ms: timeToConfirmMs,
        })
        .catch(() => {
          // Non-blocking telemetry failure
        });

      if (onQuoteConfirmed) {
        onQuoteConfirmed(confirmPayload);
      }

      showToast(`Báo giá ${confirmPayload.sku} đã được xác nhận.`, 'success');
    } catch (err: any) {
      showToast(`Chưa xác nhận được báo giá. Hãy thử lại. ${err.message}`, 'error');
    } finally {
      setIsConfirmingServer(false);
    }
  };

  useEffect(() => {
    setDeepAudit(null);
  }, [rawText, auditSummary]);

  const handleRunDeepAudit = async () => {
    if (isAuditingDeep) return;
    setIsAuditingDeep(true);
    try {
      const res = await api.aiAuditQuote({
        raw_text: rawText,
        sku: String(fields.sku.value || '').trim(),
        product_name: String(fields.product_name.value || '').trim(),
        quantity: liveQty > 0 ? liveQty : 1,
        moq: Math.max(1, Math.round(Number(fields.moq.value) || liveQty || 1)),
        base_unit_price_vnd: liveUnitPrice,
        shipping_fee_vnd: liveShip,
        tax_vnd: liveTax,
        other_cost_vnd: liveOther,
        spot_total_price_vnd: fields.spot_total_price_vnd.value ? Math.round(Number(fields.spot_total_price_vnd.value)) : undefined,
        quote_valid_until_day: fields.quote_valid_until_day.value !== '' ? Math.round(Number(fields.quote_valid_until_day.value)) : undefined,
        supplier_name: supplierName || undefined,
        payment_schedule: paymentSchedule.map((p) => ({
          day: Number.isFinite(p.day) ? Math.max(0, Math.round(p.day)) : 0,
          amount_vnd: Number.isFinite(p.amount_vnd) ? Math.max(0, Math.round(p.amount_vnd)) : 0,
          label: p.label,
        })),
      });
      setDeepAudit(res);
      showToast('AI đã kiểm toán sâu báo giá và soạn 3 kịch bản đàm phán.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Chưa chạy được kiểm toán sâu AI.', 'error');
    } finally {
      setIsAuditingDeep(false);
    }
  };

  const liveQty = Math.max(0, Math.round(Number(fields.quantity.value) || 0));
  const liveUnitPrice = Math.max(0, Math.round(Number(fields.base_unit_price_vnd.value) || 0));
  const liveShip = Math.max(0, Math.round(Number(fields.shipping_fee_vnd.value) || 0));
  const liveTax = Math.max(0, Math.round(Number(fields.tax_vnd.value) || 0));
  const liveOther = Math.max(0, Math.round(Number(fields.other_cost_vnd.value) || 0));
  const liveMerchTotal = liveQty > 0 && liveUnitPrice > 0 ? liveQty * liveUnitPrice : auditSummary?.merchandise_total_vnd ?? 0;
  const liveSurchargeTotal = liveShip + liveTax + liveOther;
  const liveTotalLanded = liveMerchTotal + liveSurchargeTotal;
  const liveUnitLanded = liveQty > 0 && liveTotalLanded > 0 ? Math.floor(liveTotalLanded / liveQty) : liveUnitPrice;
  const liveSurchargePct = liveMerchTotal > 0 ? Math.round((liveSurchargeTotal * 1000) / liveMerchTotal) / 10 : 0;
  const liveScheduleSum = paymentSchedule.reduce((s, r) => s + (Number.isFinite(r.amount_vnd) ? Math.max(0, r.amount_vnd) : 0), 0);
  const liveDay0Sum = paymentSchedule.reduce((s, r) => s + (r.day === 0 && Number.isFinite(r.amount_vnd) ? Math.max(0, r.amount_vnd) : 0), 0);
  const liveDay0Pct = liveScheduleSum > 0 ? Math.round((liveDay0Sum * 1000) / liveScheduleSum) / 10 : auditSummary?.day0_upfront_pct ?? null;

  return (
    <div className="quote-extractor space-y-5">
      {!hideInnerSubnav && (
        <nav aria-label="Điều hướng phân hệ Báo giá" className="quote-subnav">
          <div className="flex items-center gap-2 min-w-0">
            <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary">
              <FileText className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-primary">Không gian Bóc tách & Đối chiếu Báo giá</p>
              <p className="truncate text-xs text-muted">Phân tích báo giá, kiểm tra điều khoản rủi ro & so sánh nhà cung cấp</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'quote-source-card', label: '01. Dán / Tải báo giá' },
              { id: 'quote-review-card', label: '02. Đối chiếu trường' },
              { id: 'supplier-comparison', label: '03. So sánh NCC' },
            ].map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className="market-subnav-link focus-ring"
              >
                <span>{label}</span>
              </button>
            ))}
            <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
              hasExtracted
                ? 'border-success/25 bg-success/10 text-success'
                : 'border-primary/20 bg-primary/10 text-primary'
            }`}>
              {hasExtracted ? `${confirmedCount}/${totalFields} đã duyệt` : 'Chờ trích xuất'}
            </span>
          </div>
        </nav>
      )}

      {/* Autonomous Extraction Pipeline Strip */}
      <div className="grid gap-2 rounded-card border border-border bg-surface p-3 sm:grid-cols-4">
        {[
          { step: '01', label: 'Đọc & Che PII', done: rawText.trim().length > 0 },
          { step: '02', label: 'Bóc tách 11 trường', done: hasExtracted },
          { step: '03', label: 'Đối chiếu Số học', done: Boolean(crossCheck?.is_consistent || acceptMismatch) },
          { step: '04', label: 'Kiểm toán Giá về kho', done: hasExtracted && liveTotalLanded > 0 },
        ].map(stage => (
          <div
            key={stage.step}
            className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
              stage.done ? 'border-success/30 bg-success/8 text-fg' : 'border-border bg-surface-2 text-muted'
            }`}
          >
            <span
              className={`grid size-5 shrink-0 place-items-center rounded-full text-[10px] font-bold ${
                stage.done ? 'bg-success text-white' : 'bg-border/60 text-muted'
              }`}
            >
              {stage.done ? '✓' : stage.step}
            </span>
            <span className="truncate font-medium">{stage.label}</span>
          </div>
        ))}
      </div>

      <div className="quote-assurance flex flex-wrap items-center justify-between gap-3 border border-border px-4 py-3 text-sm">
        <div className="flex items-start gap-2.5">
          <span className="section-icon" aria-hidden="true"><ShieldCheck className="size-4" /></span>
          <div className="self-center">
            <strong className="text-fg">Xác nhận trước khi tính</strong>
            <p className="text-caption text-muted">Đối chiếu từng trường với báo giá gốc.</p>
          </div>
        </div>
        <label className="flex min-h-8 cursor-pointer items-center gap-2 text-caption text-muted hover:text-fg">
          <input
            type="checkbox"
            checked={maskPii}
            onChange={e => {
              const checked = e.target.checked;
              setMaskPii(checked);
              if (checked) {
                setRawText(prev => maskQuotePii(prev));
              }
            }}
            className="accent-primary"
          />
          Ẩn SĐT/email trong văn bản dán
        </label>
      </div>

      {securityWarnings.length > 0 && (
        <div className="flex items-start gap-2.5 rounded-card border border-danger/30 bg-danger/10 p-4 text-caption text-danger" role="alert">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div className="space-y-1">
            <span className="font-semibold">Cảnh báo an toàn dữ liệu đầu vào:</span>
            <ul className="list-inside list-disc space-y-0.5">
              {securityWarnings.map((warning, idx) => <li key={idx}>{warning}</li>)}
            </ul>
          </div>
        </div>
      )}

      <div className="quote-extractor-grid grid items-start gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <Card id="quote-source-card" className="quote-source-card scroll-mt-24 space-y-3 xl:sticky xl:top-[4.75rem]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div className="flex items-center gap-2.5">
              <span className="section-icon" aria-hidden="true"><FileText className="size-4" /></span>
              <label htmlFor="raw-quote-textarea" className="cursor-pointer text-h3 font-semibold text-fg">Văn bản báo giá gốc</label>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isExtracting || isProcessingImage || isConfirmingServer}
                onClick={() => {
                  const nextText = maskPii ? maskQuotePii(SAMPLE_QUOTE_TEXT) : SAMPLE_QUOTE_TEXT;
                  setRawText(nextText);
                  setHasExtracted(false);
                }}
                className="rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary transition hover:bg-primary/15 disabled:opacity-50"
              >
                Dùng báo giá mẫu
              </button>
              {rawText && (
                <button
                  type="button"
                  disabled={isExtracting || isProcessingImage || isConfirmingServer}
                  onClick={() => {
                    setRawText('');
                    setHasExtracted(false);
                  }}
                  className="rounded-full border border-border bg-surface-2 px-2.5 py-1 text-[11px] font-medium text-muted transition hover:text-fg disabled:opacity-50"
                >
                  Xóa
                </button>
              )}
            </div>
          </div>
          <div
            onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`quote-dropzone relative rounded-card transition-colors ${isDragging ? 'is-dragging' : ''}`}
          >
            <textarea
              ref={textareaRef}
              id="raw-quote-textarea"
              maxLength={20000}
              value={rawText}
              disabled={isExtracting || isProcessingImage || isConfirmingServer}
              onPaste={e => {
                if (!maskPii) return;
                const pasted = e.clipboardData.getData('text');
                if (!pasted) return;
                e.preventDefault();
                const el = e.currentTarget;
                const start = el.selectionStart ?? rawText.length;
                const end = el.selectionEnd ?? rawText.length;
                const merged = rawText.slice(0, start) + pasted + rawText.slice(end);
                setRawText(maskQuotePii(merged).slice(0, 20000));
                setHasExtracted(false);
              }}
              onChange={e => {
                const next = e.target.value;
                if (maskPii && (next.length - rawText.length > 1 || /[\s,;)]$/.test(next))) {
                  setRawText(maskQuotePii(next));
                } else {
                  setRawText(next);
                }
                setHasExtracted(false);
              }}
              onBlur={() => {
                if (maskPii) {
                  setRawText(prev => maskQuotePii(prev));
                }
              }}
              placeholder="Dán báo giá của nhà cung cấp hoặc kéo tệp vào đây…"
              className="focus-ring block min-h-[12rem] w-full resize-y rounded-control border border-border bg-surface-2 p-3.5 text-sm leading-relaxed text-fg placeholder:text-muted sm:min-h-[15rem]"
            />
            {isDragging && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed border-primary bg-surface/90">
                <Upload className="size-8 text-primary" />
                <span className="font-semibold text-fg">Thả tệp báo giá vào đây</span>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-caption tabular-nums">
            {rawText.length >= 20000 ? (
              <span className="font-semibold text-warning" role="status">
                Đã chạm giới hạn tối đa 20.000 ký tự — phần nội dung dư đã được cắt bớt.
              </span>
            ) : (
              <span className="text-muted">Hỗ trợ dán văn bản báo giá Zalo/Email hoặc kéo thả tệp TXT/Ảnh</span>
            )}
            <span className={rawText.length >= 20000 ? 'font-bold text-warning' : 'text-muted'}>
              {rawText.length.toLocaleString('vi-VN')} / 20.000 ký tự
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          {/* Tải ảnh báo giá hoặc tệp văn bản */}
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="file"
              ref={fileInputRef}
              className="hidden"
              multiple
              accept="image/png,image/jpeg,image/webp,application/pdf,.pdf"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  void handleMediaFiles(Array.from(e.target.files));
                }
                e.target.value = '';
              }}
            />
            <input
              type="file"
              ref={textFileInputRef}
              className="hidden"
              accept=".txt,.csv,.md,text/plain,text/csv"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  handleTextDocumentFile(e.target.files[0]);
                }
                e.target.value = '';
              }}
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              isLoading={isProcessingImage}
              disabled={isExtracting || isConfirmingServer}
              leftIcon={<ImageIcon className="w-3.5 h-3.5 text-info" />}
            >
              <span>{isProcessingImage ? 'Đang đọc tệp...' : 'Tải ảnh / PDF báo giá'}</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => textFileInputRef.current?.click()}
              disabled={isExtracting || isProcessingImage || isConfirmingServer}
              leftIcon={<Upload className="w-3.5 h-3.5 text-primary" />}
            >
              <span>Tải tệp TXT / CSV</span>
            </Button>
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={handleExtract}
            isLoading={isExtracting}
            disabled={isExtracting || !rawText.trim() || isProcessingImage || isConfirmingServer} disabledTooltip="Dán hoặc tải nội dung báo giá trước."
            leftIcon={<Sparkles className="w-3.5 h-3.5" />}
          >
            {isExtracting ? 'Đang đọc...' : 'Phân tích báo giá'}
          </Button>
          </div>
          <p className="text-caption text-muted">Ảnh được gửi đến dịch vụ AI bên ngoài sau khi loại metadata. Hãy che thông tin cá nhân trên ảnh trước khi tải.</p>
        </Card>
        <div className="min-w-0 space-y-4">
          <Card id="quote-review-card" className="quote-review-card scroll-mt-24 flex flex-col justify-between space-y-4">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 mb-3">
                <div className="flex items-center gap-2.5">
                  <span className="section-icon" aria-hidden="true"><CheckCircle2 className="size-4" /></span>
                  <h2 className="text-h3 font-semibold text-fg">
                    Đối chiếu từng trường
                  </h2>
                </div>

                {hasExtracted && (
                  <div className="flex items-center space-x-3">
                    <span className="text-caption tabular-nums text-muted">
                      <strong className="text-fg">{confirmedCount}</strong>/{totalFields} đã duyệt
                    </span>
                    <button
                      disabled={isConfirmingServer}
                      onClick={handleConfirmAll}
                      className="text-caption font-semibold text-primary hover:underline cursor-pointer focus-ring rounded"
                    >
                      Xác nhận tất cả
                    </button>
                  </div>
                )}
              </div>
              {hasExtracted && (
                <ProgressBar
                  label="Tiến độ đối chiếu trường báo giá"
                  value={confirmedCount}
                  max={totalFields}
                  formatValueLabel={(count, total) => `${count} trên ${total} trường đã duyệt`}
                  isLabelHidden
                  className="workspace-progress mb-3"
                />
              )}

              {/* Khi chưa trích xuất: Neutral Empty State */}
              {!hasExtracted ? (
                <div className="quote-review-empty space-y-4 py-6">
                  <EmptyState
                    icon={<FileText className="w-6 h-6" />}
                    title="Chờ phân tích báo giá"
                    description="Dán báo giá và chọn Phân tích báo giá. Các trường cần đối chiếu sẽ xuất hiện ở đây."
                  />
                  {isExtracting && <div role="status" aria-label="Đang trích xuất" className="space-y-2">
                    <Skeleton className="h-12 w-full" />
                    <Skeleton className="h-12 w-full" />
                    <Skeleton className="h-12 w-full" />
                  </div>}
                </div>
              ) : (
                /* Danh sách trường sau khi trích xuất */
                <fieldset disabled={isConfirmingServer} className="space-y-2.5">
                  {fieldList.map(([key, f]) => {
                    const isHovered = hoveredField === key;
                    const hasValue = f.value !== '' && f.value !== null;
                    const isConfirmed = f.confirmed;

                    return (
                      <div
                        key={key}
                        onMouseEnter={() => handleFieldHover(key, f.snippet)}
                        onMouseLeave={() => handleFieldHover(null)}
                        className={`p-3 rounded-card border transition-all flex flex-wrap items-center justify-between gap-3 text-caption ${
                          isHovered
                            ? 'border-warning/80 bg-warning/5 ring-1 ring-warning/30'
                            : isConfirmed
                            ? 'border-success/40 bg-success/5'
                            : !hasValue
                            ? 'border-border bg-bg/50'
                            : 'border-border bg-surface'
                        }`}
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                            <label
                              htmlFor={`input-${key}`}
                              className="text-fg text-caption font-medium cursor-pointer"
                            >
                              {f.label}
                            </label>

                            {/* Status Badge 3 states */}
                            {isConfirmed ? (
                              <StatusPill tone="success">Đã duyệt</StatusPill>
                            ) : hasValue ? (
                              <StatusPill tone="warning">Cần kiểm tra</StatusPill>
                            ) : (
                              <StatusPill tone="neutral">Chưa tìm thấy</StatusPill>
                            )}

                            {f.confidence > 0 && (
                              <span className="text-caption tabular-nums px-1.5 py-0.2 rounded bg-bg text-muted border border-border">
                                {f.confidence}%
                              </span>
                            )}

                            {f.snippet && (
                              <span
                                className="text-caption text-warning truncate max-w-[160px] tabular-nums"
                                title={f.snippet}
                              >
                                "{f.snippet}"
                              </span>
                            )}
                          </div>

                          <div className="mt-1">
                            <input
                              id={`input-${key}`}
                              type={numericFields.includes(key) ? 'number' : 'text'}
                              value={hasValue ? f.value : ''}
                              placeholder="Chưa tìm thấy thông tin"
                              onChange={(e) => {
                                const val = e.target.value;
                                setFields((prev) => ({
                                  ...prev,
                                  [key]: { ...prev[key], value: val, confirmed: false },
                                }));
                              }}
                              className={`bg-bg ${key === 'sku' ? 'font-mono' : 'tabular-nums'} font-semibold px-3 py-2 rounded-button w-full text-sm border border-border focus-ring ${
                                !hasValue ? 'text-muted italic' : 'text-fg'
                              }`}
                            />
                          </div>
                        </div>

                        <Button
                          variant={isConfirmed ? 'primary' : 'secondary'}
                          size="sm"
                          disabled={!isValidField(key, f.value) || isConfirmingServer} disabledTooltip="Điền giá trị hợp lệ trước khi xác nhận."
                          onClick={() =>
                            setFields((prev) => ({
                              ...prev,
                              [key]: { ...prev[key], confirmed: !prev[key].confirmed },
                            }))
                          }
                          aria-label={`${isConfirmed ? 'Đã duyệt' : 'Xác nhận'} ${f.label}`}
                          leftIcon={<CheckCircle2 className="size-4" />}
                        >
                          {isConfirmed ? 'Đã duyệt' : 'Xác nhận'}
                        </Button>
                      </div>
                    );
                  })}

                  {/* Lịch thanh toán */}
                  <div
                    onMouseEnter={() => handleFieldHover('payment_schedule')}
                    onMouseLeave={() => handleFieldHover(null)}
                    className={`p-3 rounded-card border transition-all text-caption space-y-2 ${
                      hoveredField === 'payment_schedule'
                        ? 'border-warning/80 bg-warning/5 ring-1 ring-warning/30'
                        : scheduleConfirmed
                        ? 'border-success/40 bg-success/5'
                        : paymentSchedule.length === 0
                        ? 'border-border bg-bg/50'
                        : 'border-border bg-surface'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <span className="text-fg text-caption font-medium">
                          Lịch thanh toán ({paymentSchedule.length} đợt)
                        </span>
                        {scheduleConfirmed ? (
                          <StatusPill tone="success">Đã duyệt</StatusPill>
                        ) : paymentSchedule.length > 0 ? (
                          <StatusPill tone="warning">Cần kiểm tra</StatusPill>
                        ) : (
                          <StatusPill tone="neutral">Chưa tìm thấy</StatusPill>
                        )}
                      </div>

                      <Button
                        variant={scheduleConfirmed ? 'primary' : 'secondary'}
                        size="sm"
                        disabled={!scheduleIsValid || isConfirmingServer} disabledTooltip="Điền ngày và số tiền hợp lệ cho mỗi đợt."
                        onClick={() => setScheduleConfirmed(!scheduleConfirmed)}
                        leftIcon={<CheckCircle2 className="size-4" />}
                      >
                        {scheduleConfirmed ? 'Đã duyệt' : 'Xác nhận'}
                      </Button>
                    </div>

                    {paymentSchedule.length === 0 && <p className="py-1 text-muted">Thêm các đợt thanh toán theo báo giá gốc.</p>}
                    <div className="space-y-2">
                      {paymentSchedule.map((row, index) => (
                        <div key={index} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.8fr)_auto] items-end gap-2 border-t border-border pt-2">
                          <div className="col-span-full break-words font-medium text-fg">{row.label}</div>
                          <label className="grid gap-1 text-xs text-muted">Ngày
                            <input aria-label={`Ngày thanh toán đợt ${index + 1}`} type="number" min={0} step={1} value={Number.isNaN(row.day) ? '' : row.day} className="workspace-input" onChange={event => { const day = event.target.valueAsNumber; setPaymentSchedule(items => items.map((item, i) => i === index ? { ...item, day } : item)); setScheduleConfirmed(false); }} />
                          </label>
                          <label className="grid gap-1 text-xs text-muted">Số tiền (VND)
                            <input aria-label={`Số tiền đợt ${index + 1}`} type="number" min={1} step={1} value={Number.isNaN(row.amount_vnd) ? '' : row.amount_vnd} className="workspace-input" onChange={event => { const amount = event.target.valueAsNumber; setPaymentSchedule(items => items.map((item, i) => i === index ? { ...item, amount_vnd: amount } : item)); setScheduleConfirmed(false); }} />
                          </label>
                          <Button variant="ghost" size="sm" aria-label={`Xóa đợt thanh toán ${index + 1}`} onClick={() => { setPaymentSchedule(items => items.filter((_, i) => i !== index)); setScheduleConfirmed(false); }}><Trash2 className="size-4" /></Button>
                        </div>
                      ))}
                    </div>
                    <Button variant="ghost" size="sm" disabled={paymentSchedule.length >= 100} leftIcon={<Plus className="size-4" />} onClick={() => { setPaymentSchedule(items => [...items, { day: NaN, amount_vnd: NaN, label: 'Đợt ' + (items.length + 1) }]); setScheduleConfirmed(false); }}>Thêm đợt thanh toán</Button>
                  </div>
                </fieldset>
              )}

              {hasExtracted && (
                <div className={'mt-4 space-y-2 rounded-card border p-3.5 text-sm ' + (crossCheck ? crossCheck.is_consistent ? 'border-success/30 bg-success/10 text-success' : 'border-danger/30 bg-danger/10 text-danger' : 'border-border bg-bg text-muted')}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2"><Calculator className="size-4 shrink-0" /> {crossCheck ? crossCheck.is_consistent ? 'Tổng thanh toán khớp với tiền hàng' : 'Lịch thanh toán lệch so với tiền hàng' : mathError || (canCheckMath ? 'Đang kiểm tra tổng thanh toán…' : 'Cần đủ số lượng, đơn giá và lịch thanh toán để đối chiếu.')}</span>
                    {mathError && <Button variant="secondary" size="sm" onClick={() => { setMath(undefined); setMathRetry(value => value + 1); }}>Thử lại</Button>}
                  </div>
                  {crossCheck && <p className="tabular-nums text-xs">{formatVnd(crossCheck.actual_scheduled_sum_vnd ?? 0)} / {formatVnd(crossCheck.expected_total_vnd ?? 0)}</p>}
                  {crossCheck && !crossCheck.is_consistent && (
                    <label className="flex items-start gap-2 border-t border-danger/20 pt-2">
                      <input type="checkbox" checked={acceptMismatch} onChange={event => setAcceptMismatch(event.target.checked)} className="mt-1 accent-danger" />
                      <span>Tôi đã kiểm tra khoản chênh lệch <strong className="tabular-nums">{formatVnd(Math.abs(crossCheck.discrepancy_vnd ?? 0))}</strong> và muốn tiếp tục thẩm định.</span>
                    </label>
                  )}
                </div>
              )}

              {/* Multi-currency / Exchange Rate / Incoterms / MOQ Price Tiers */}
              {hasExtracted &&
                extractionMeta &&
                ((extractionMeta.currency && extractionMeta.currency !== 'VND') ||
                  extractionMeta.exchange_rate_to_vnd ||
                  extractionMeta.incoterms ||
                  (extractionMeta.price_tiers && extractionMeta.price_tiers.length > 0)) && (
                  <div className="mt-4 rounded-card border border-info/30 bg-info/5 p-3.5 text-xs space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-fg">
                        Thông số Ngoại tệ &amp; Bậc thang MOQ AI đọc được
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5 font-mono">
                        {extractionMeta.currency && (
                          <span className="rounded bg-surface px-2 py-0.5 font-semibold text-primary border border-border">
                            Tiền tệ gốc: {extractionMeta.currency}
                          </span>
                        )}
                        {extractionMeta.exchange_rate_to_vnd && (
                          <span className="rounded bg-surface px-2 py-0.5 font-semibold text-fg border border-border">
                            Tỷ giá quy đổi: {extractionMeta.exchange_rate_to_vnd.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} VND/{extractionMeta.currency || 'đơn vị'}
                          </span>
                        )}
                        {extractionMeta.incoterms && (
                          <span className="rounded bg-surface px-2 py-0.5 font-semibold text-fg border border-border">
                            Incoterms: {extractionMeta.incoterms}
                          </span>
                        )}
                      </div>
                    </div>
                    {extractionMeta.price_tiers && extractionMeta.price_tiers.length > 0 && (
                      <div className="overflow-x-auto rounded border border-border bg-surface">
                        <table className="w-full text-left text-[11px]">
                          <thead className="bg-surface-2 text-muted">
                            <tr>
                              <th className="px-2.5 py-1.5 font-semibold">Bậc số lượng (MOQ)</th>
                              <th className="px-2.5 py-1.5 text-right font-semibold">Đơn giá</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/70 font-mono">
                            {extractionMeta.price_tiers.map((tier, tIdx) => (
                              <tr key={tIdx}>
                                <td className="px-2.5 py-1.5 text-fg">
                                  {tier.label ||
                                    `${tier.min_qty ?? 1}${tier.max_qty ? ` – ${tier.max_qty}` : '+'}`}
                                </td>
                                <td className="px-2.5 py-1.5 text-right font-semibold text-primary">
                                  {tier.unit_price != null
                                    ? (tier.currency || extractionMeta.currency || 'VND') === 'VND'
                                      ? formatVnd(Number(tier.unit_price))
                                      : `${Number(tier.unit_price).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} ${tier.currency || extractionMeta.currency}`
                                    : '—'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

              {/* Executive Quote Audit Dossier */}
              {hasExtracted && (liveMerchTotal > 0 || auditSummary) && (
                <div className="mt-4 rounded-card border border-primary/25 bg-primary/[0.04] p-3.5 text-caption space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-primary/15 pb-2">
                    <div className="flex items-center gap-2">
                      <Scale className="size-4 text-primary shrink-0" />
                      <span className="font-semibold text-fg">Hồ sơ Kiểm toán Báo giá AI</span>
                      {supplierName && (
                        <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] font-medium text-muted border border-border">
                          NCC: {supplierName}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {auditSummary && (
                        <span className="tabular-nums text-[11px] font-semibold text-muted">
                          Rủi ro: <strong className="text-fg">{auditSummary.risk_score}/100</strong>
                        </span>
                      )}
                      <StatusPill
                        tone={
                          auditSummary?.audit_verdict === 'AN TOÀN'
                            ? 'success'
                            : auditSummary?.audit_verdict === 'RỦI RO CAO'
                            ? 'danger'
                            : 'warning'
                        }
                      >
                        {auditSummary?.audit_verdict || 'CẦN ĐỐI CHIẾU'}
                      </StatusPill>
                    </div>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-lg border border-border bg-surface p-2.5">
                      <span className="text-[11px] text-muted block">Tiền hàng gốc</span>
                      <strong className="font-display text-sm tabular-nums text-fg">{formatVnd(liveMerchTotal)}</strong>
                    </div>
                    <div className="rounded-lg border border-border bg-surface p-2.5">
                      <span className="text-[11px] text-muted block">Phụ phí (Ship+VAT+Khác)</span>
                      <strong className="font-display text-sm tabular-nums text-fg">
                        {formatVnd(liveSurchargeTotal)}{' '}
                        <span className="text-[10px] font-normal text-muted">({liveSurchargePct}%)</span>
                      </strong>
                    </div>
                    <div className="rounded-lg border border-border bg-surface p-2.5">
                      <span className="text-[11px] text-muted block">Giá về kho thực / đv</span>
                      <strong className="font-display text-sm tabular-nums text-primary">{formatVnd(liveUnitLanded)}</strong>
                    </div>
                    <div className="rounded-lg border border-border bg-surface p-2.5">
                      <span className="text-[11px] text-muted block">Ứng trước Ngày 0</span>
                      <strong className="font-display text-sm tabular-nums text-fg">
                        {liveDay0Pct != null ? `${liveDay0Pct}%` : 'Chưa rõ'}
                      </strong>
                    </div>
                  </div>

                  {auditSummary?.spot_vs_installment_spread_vnd != null && auditSummary.spot_vs_installment_spread_vnd > 0 && (
                    <p className="rounded-lg border border-warning/30 bg-warning/10 px-2.5 py-1.5 text-[11px] text-warning font-medium">
                      Chênh lệch trả chậm so với trả ngay: <strong>+{formatVnd(auditSummary.spot_vs_installment_spread_vnd)}</strong> ({auditSummary.spot_vs_installment_spread_pct}%).
                    </p>
                  )}

                  {auditSummary?.action_items && auditSummary.action_items.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Khuyến nghị đàm phán & kiểm tra:</p>
                      <ul className="list-disc list-inside space-y-0.5 text-xs text-fg">
                        {auditSummary.action_items.map((act, i) => (
                          <li key={i}>{act}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-primary/15 pt-2.5">
                    <span className="text-[11px] text-muted flex items-center gap-1">
                      <Wallet className="size-3.5 text-primary" /> Dùng giá về kho {formatVnd(liveUnitLanded)} cho nghiệp vụ tiếp theo:
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="primary"
                        size="sm"
                        isLoading={isAuditingDeep}
                        onClick={() => void handleRunDeepAudit()}
                        leftIcon={<Sparkles className="size-3.5" />}
                      >
                        {isAuditingDeep ? 'Đang kiểm toán…' : 'AI Kiểm toán sâu & Kịch bản Đàm phán'}
                      </Button>
                      {onSendToQuoteBuilder && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            onSendToQuoteBuilder({
                              mode: 'sales',
                              sku: String(fields.sku.value || '').trim() || 'SKU-01',
                              productName: String(fields.product_name.value || '').trim() || 'Sản phẩm',
                              unit: String(fields.unit.value || '').trim() || 'đơn vị',
                              quantity: liveQty > 0 ? liveQty : 100,
                              costUnitVnd: liveUnitLanded,
                              unitPriceVnd: Math.round(liveUnitLanded * 1.25),
                              shippingFeeVnd: liveShip,
                              validDays: Number(fields.quote_valid_until_day.value) || 15,
                            })
                          }
                          leftIcon={<FileSpreadsheet className="size-3.5 text-primary" />}
                        >
                          Tạo Báo giá bán lại (+25%)
                        </Button>
                      )}
                    </div>
                  </div>

                  {deepAudit && (
                    <div className="space-y-3 rounded-xl border border-primary/25 bg-surface p-3 mt-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
                        <span className="font-semibold text-fg flex items-center gap-1.5">
                          <Sparkles className="size-3.5 text-primary" /> Kết luận Kiểm toán Sâu & 3 Kịch bản Phản hồi NCC
                        </span>
                        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                          {deepAudit.mode === 'gemini_live' ? 'Gemini Live' : 'Engine Tất định'} · {deepAudit.risk_score}/100
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-fg">{deepAudit.executive_summary}</p>
                      <div className="space-y-2">
                        {deepAudit.negotiation_scripts.map((sc) => (
                          <div key={sc.script_id} className="rounded-lg border border-border bg-surface-2 p-2.5 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p className="font-semibold text-xs text-fg">{sc.title}</p>
                                <p className="text-[11px] text-muted">{sc.goal}</p>
                              </div>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  void navigator.clipboard?.writeText(sc.message_text);
                                  showToast('Đã sao chép mẫu tin nhắn đàm phán!', 'success');
                                }}
                                leftIcon={<Copy className="size-3" />}
                              >
                                Sao chép
                              </Button>
                            </div>
                            <p className="rounded border border-border/70 bg-surface px-2.5 py-2 text-[11px] leading-relaxed text-fg">
                              {sc.message_text}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Clause Risks & Blindspot Diagnosis */}
              {hasExtracted && clauseRisks.length > 0 && (
                <div className="p-3.5 rounded-card border border-border bg-bg text-caption space-y-2.5 mt-3.5">
                  <div className="flex items-center justify-between border-b border-border/50 pb-2">
                    <div className="flex items-center space-x-2">
                      <ShieldAlert className="w-4 h-4 text-warning" />
                      <span className="font-semibold text-fg">
                        Rủi ro điều khoản ({clauseRisks.length})
                      </span>
                    </div>
                    <span className="text-caption text-muted tabular-nums">
                      Rà soát báo giá
                    </span>
                  </div>

                  <div className="space-y-2">
                    {clauseRisks.map((risk, idx) => {
                      const isHigh = risk.severity === 'high';
                      const isWarn = risk.severity === 'warning';
                      return (
                        <div
                          key={idx}
                          className={`p-2.5 rounded-button border text-caption flex items-start space-x-2.5 ${
                            isHigh
                              ? 'bg-danger/10 border-danger/30 text-danger'
                              : isWarn
                              ? 'bg-warning/10 border-warning/30 text-warning'
                              : 'bg-info/10 border-info/30 text-info'
                          }`}
                        >
                          {isHigh ? (
                            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                          ) : isWarn ? (
                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                          ) : (
                            <Info className="w-4 h-4 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold">{risk.message}</span>
                            </div>
                            <details className="mt-2 text-caption text-fg">
                              <summary className="cursor-pointer text-muted">Xem căn cứ</summary>
                              <p className="mt-2"><code className="break-all font-mono">{risk.code}</code></p>
                              {risk.evidence && <p className="mt-1">{risk.evidence}</p>}
                            </details>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {confirmedSnapshotHash && (
                <div className="text-caption tabular-nums text-success bg-success/10 p-2.5 rounded-card border border-success/20 mt-2.5">
                  ✓ Mã xác nhận: <span className="font-semibold">{confirmedSnapshotHash.slice(0, 16)}...</span>
                </div>
              )}
            </div>

            {/* Action Button: Chuyển sang MORPHOS */}
            {hasExtracted && (
              <div className="pt-2">
                <Button
                  variant="primary"
                  size="lg"
                  className="w-full"
                  disabled={!canProceedTransfer || isConfirmingServer} disabledTooltip="Xác nhận các trường và kiểm tra tổng thanh toán."
                  isLoading={isConfirmingServer}
                  onClick={handleTransfer}
                  rightIcon={<ArrowRight className="w-4 h-4" />}
                >
                  {canProceedTransfer
                    ? 'Xác nhận và thẩm định dòng tiền'
                    : !allFieldsConfirmed
                    ? `Cần xác nhận đủ ${totalFields} trường trước`
                    : !crossCheck ? 'Chờ đối chiếu tổng thanh toán' : 'Cần xác nhận khoản chênh lệch'}
                </Button>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
};
