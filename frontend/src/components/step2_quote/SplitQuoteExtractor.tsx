import React, { useState, useRef, useEffect } from 'react';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { ClauseRisk, ConfirmedQuote, QuoteCrossCheckResult, QuoteExtractionResponse } from '../../types';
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
} from 'lucide-react';
import { Button } from '../common/Button';
import { Card } from '../common/Card';
import { EmptyState } from '../common/EmptyState';
import { StatusPill } from '../common/StatusBadge';
import { Skeleton } from '../common/Skeleton';
import { formatVnd } from '../../utils/formatters';

interface SplitQuoteExtractorProps {
  onQuoteConfirmed?: (confirmedQuoteData: ConfirmedQuote) => void;
  initialSku?: string;
  initialProductName?: string;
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
}) => {
  const { showToast } = useToast();
  const [rawText, setRawText] = useState<string>('');
  const [hasExtracted, setHasExtracted] = useState<boolean>(false);
  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  const [isConfirmingServer, setIsConfirmingServer] = useState<boolean>(false);
  const [maskPii, setMaskPii] = useState<boolean>(true);
  const [hoveredField, setHoveredField] = useState<string | null>(null);
  const [securityWarnings, setSecurityWarnings] = useState<string[]>([]);
  const [acceptMismatch, setAcceptMismatch] = useState<boolean>(false);
  const [confirmedSnapshotHash, setConfirmedSnapshotHash] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [clauseRisks, setClauseRisks] = useState<ClauseRisk[]>([]);
  const [isProcessingImage, setIsProcessingImage] = useState<boolean>(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
        .catch(() => { if (active) setMath({ key: mathKey, error: 'Không thể kiểm tra tổng thanh toán.' }); });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [canCheckMath, quantity, unitPrice, paymentSchedule, mathKey, mathRetry]);

  const processExtractedResponse = (res: QuoteExtractionResponse) => {
    if (res.security_warnings && res.security_warnings.length > 0) {
      setSecurityWarnings(res.security_warnings);
    }
    setClauseRisks(res.clause_risks || []);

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

  const handleImageFile = async (file: File) => {
    if (file.size > 5 * 1024 * 1024) {
      showToast('Kích thước ảnh vượt quá 5MB. Vui lòng chọn ảnh nhỏ hơn.', 'error');
      return;
    }
    const nameLower = file.name.toLowerCase();
    const isImg = nameLower.endsWith('.png') || nameLower.endsWith('.jpg') || nameLower.endsWith('.jpeg') || nameLower.endsWith('.webp');
    if (!isImg) {
      showToast('Chỉ chấp nhận định dạng ảnh PNG, JPEG, WEBP; từ chối SVG, GIF.', 'error');
      return;
    }

    if (isExtracting || isProcessingImage || isConfirmingServer) return;
    setIsProcessingImage(true);
    setHasExtracted(false);
    setSecurityWarnings([]);
    setConfirmedSnapshotHash(null);
    try {
      showToast('Đang gửi ảnh tới Gemini Multimodal để bóc tách báo giá...', 'info');
      const res = await api.extractQuoteImage(file);
      processExtractedResponse(res);
      setRawText(`[ẢNH BÁO GIÁ ĐÃ TẢI LÊN: ${file.name} (${(file.size / 1024).toFixed(1)} KB)]\nTrích xuất trực tiếp bằng Gemini Vision API`);
      showToast('Đã trích xuất thành công từ ảnh báo giá!', 'success');
    } catch (err: any) {
      showToast(err.message || 'Lỗi trích xuất ảnh', 'error');
    } finally {
      setIsProcessingImage(false);
    }
  };

  const handleExtract = async () => {
    if (isExtracting || isProcessingImage || isConfirmingServer) return;
    if (!rawText.trim()) {
      showToast('Dán nội dung báo giá trước khi trích xuất.', 'warning');
      return;
    }

    setIsExtracting(true);
    setHasExtracted(false);
    setSecurityWarnings([]);
    setConfirmedSnapshotHash(null);
    try {
      const textToSend = maskPii
        ? rawText.replace(/09\d{8}/g, '[SĐT_ĐÃ_ẨN]').replace(/\S+@\S+\.\S+/g, '[EMAIL_ĐÃ_ẨN]')
        : rawText;
      const res = await api.extractQuote(textToSend);
      processExtractedResponse(res);
      showToast('Đã đọc báo giá. Hãy kiểm tra từng trường.', 'info');
    } catch (err: any) {
      showToast(`Lỗi trích xuất: ${err.message}`, 'error');
    } finally {
      setIsExtracting(false);
    }
  };

  // Drag and drop file text or image
  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isExtracting || isProcessingImage || isConfirmingServer) return;
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      const file = files[0];
      const nameLower = file.name.toLowerCase();
      if (nameLower.endsWith('.png') || nameLower.endsWith('.jpg') || nameLower.endsWith('.jpeg') || nameLower.endsWith('.webp') || file.type.startsWith('image/')) {
        await handleImageFile(file);
      } else if (nameLower.endsWith('.txt')) {
        try {
          const text = await file.text();
          if (text.length > 20000) {
            showToast('Tệp vượt quá giới hạn 20.000 ký tự.', 'error');
            return;
          }
          setHasExtracted(false);
          setRawText(text);
          showToast(`Đã nạp tệp: ${file.name}`, 'info');
        } catch (err) {
          showToast('Không thể đọc nội dung tệp văn bản.', 'error');
        }
      } else {
        showToast('Chọn tệp TXT, PNG, JPEG hoặc WEBP.', 'warning');
      }
    }
  };

  // Hover highlighting
  const handleFieldHover = (fieldKey: string | null, snippet?: string) => {
    setHoveredField(fieldKey);
    if (snippet && textareaRef.current && rawText) {
      const idx = rawText.indexOf(snippet);
      if (idx !== -1) {
        textareaRef.current.setSelectionRange(idx, idx + snippet.length);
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
        source: 'extracted' as const,
      };

      const serverConfirmRes = await api.confirmQuote(confirmPayload);
      if (serverConfirmRes.status !== 'CONFIRMED') throw new Error('Máy chủ chưa xác nhận báo giá.');
      setConfirmedSnapshotHash(serverConfirmRes.content_hash);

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

  return (
    <div className="space-y-5">
      {/* Top Banner Notice & Actions */}
      <Card className="flex flex-wrap items-center justify-between gap-4 text-sm">
        <div className="flex items-center space-x-2.5">
          <ShieldCheck className="w-5 h-5 text-primary shrink-0" />
          <span className="text-fg">
            Bạn xác nhận trước khi tính. Đối chiếu từng trường với báo giá gốc.
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Tải ảnh báo giá */}
          <input
            type="file"
            ref={fileInputRef}
            className="hidden"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                handleImageFile(e.target.files[0]);
              }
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
            <span>{isProcessingImage ? 'Đang đọc ảnh...' : 'Tải ảnh báo giá'}</span>
          </Button>

          {/* Ẩn PII */}
          <label className="flex items-center space-x-1.5 cursor-pointer text-muted hover:text-fg text-caption">
            <input
              type="checkbox"
              checked={maskPii}
              onChange={(e) => setMaskPii(e.target.checked)}
              className="accent-primary rounded cursor-pointer"
            />
            <span>Ẩn SĐT/email trong văn bản dán</span>
          </label>

          {/* Trích xuất bằng AI */}
          <Button
            variant="primary"
            size="sm"
            onClick={handleExtract}
            isLoading={isExtracting}
            disabled={!rawText.trim() || isProcessingImage || isConfirmingServer} disabledTooltip="Dán hoặc tải nội dung báo giá trước."
            leftIcon={<Sparkles className="w-3.5 h-3.5" />}
          >
            {isExtracting ? 'Đang đọc...' : 'Trích xuất báo giá'}
          </Button>
        </div>
      </Card>

      <p className="px-1 text-xs text-muted">
        Ảnh tải lên hoặc kéo thả được gửi đến Gemini sau khi loại metadata.
        Hãy che thông tin cá nhân xuất hiện trên ảnh trước khi tải.
      </p>

      {/* Security Warnings if any */}
      {securityWarnings.length > 0 && (
        <div className="p-4 rounded-card border border-danger/30 bg-danger/10 text-danger text-caption flex items-start space-x-2.5">
          <AlertTriangle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
          <div className="space-y-1">
            <span className="font-semibold">Cảnh báo an toàn dữ liệu đầu vào:</span>
            <ul className="list-disc list-inside space-y-0.5">
              {securityWarnings.map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Split Screen 5/7 (Desktop xl:grid-cols-12 gap-6) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* NỬA TRÁI (5 phần): VĂN BẢN BÁO GIÁ NGUỒN */}
        <div className="xl:col-span-5 flex flex-col space-y-3">
          <Card className="flex-1 flex flex-col space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <div className="flex items-center space-x-2">
                <FileText className="w-4 h-4 text-warning" />
                <label
                  htmlFor="raw-quote-textarea"
                  className="text-h3 font-semibold text-fg cursor-pointer"
                >
                  Văn bản báo giá gốc
                </label>
              </div>
              <span className="text-caption text-muted tabular-nums">
                Kéo thả tệp TXT hoặc ảnh
              </span>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`relative flex-1 flex flex-col rounded-card transition-colors ${
                isDragging ? 'ring-2 ring-primary bg-primary/5' : ''
              }`}
            >
              <textarea
                ref={textareaRef}
                id="raw-quote-textarea"
                maxLength={20000}
                value={rawText}
                disabled={isExtracting || isProcessingImage || isConfirmingServer}
                onChange={(e) => { setRawText(e.target.value); setHasExtracted(false); }}
                placeholder="Dán báo giá của nhà cung cấp hoặc kéo tệp vào đây…"
                className="w-full flex-1 min-h-[260px] sm:min-h-[340px] max-h-[460px] p-3.5 rounded-card bg-bg text-fg placeholder:text-muted border border-border tabular-nums text-caption leading-relaxed resize-none focus-ring "
              />

              {isDragging && (
                <div className="absolute inset-0 bg-surface/90 border-2 border-dashed border-primary rounded-card flex flex-col items-center justify-center space-y-2 pointer-events-none">
                  <Upload className="w-8 h-8 text-primary " />
                  <span className="text-body font-semibold text-fg">Thả tệp báo giá vào đây</span>
                </div>
              )}
            </div>

            <div className="text-caption text-muted pt-1 flex flex-wrap items-center justify-between gap-2">
              <span>
                Độ dài: <strong className="tabular-nums text-fg">{rawText.length.toLocaleString('vi-VN')}</strong> ký tự
              </span>
              <span className="text-muted">Giới hạn <span className="tabular-nums">20.000</span> ký tự</span>
            </div>
          </Card>
        </div>

        {/* NỬA PHẢI (7 phần): BẢNG CÁC TRƯỜNG ĐỐI CHIẾU */}
        <div className="xl:col-span-7 flex flex-col space-y-4">
          <Card className="flex-1 flex flex-col justify-between space-y-4">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 mb-3">
                <div className="flex items-center space-x-2">
                  <CheckCircle2 className="w-4 h-4 text-primary" />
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
                <div className="py-6 space-y-4">
                  <EmptyState
                    icon={<FileText className="w-6 h-6" />}
                    title="Chờ trích xuất báo giá"
                    description="Dán báo giá và chọn Trích xuất báo giá. Các trường cần đối chiếu sẽ xuất hiện ở đây."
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
