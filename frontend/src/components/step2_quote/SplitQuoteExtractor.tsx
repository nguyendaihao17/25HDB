import React, { useState, useRef } from 'react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { ClauseRisk } from '../../types';
import {
  FileText,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  Calculator,
  PlusCircle,
  AlertTriangle,
  HelpCircle,
  Upload,
  Check,
  ImageIcon,
  ShieldAlert,
  Info,
} from 'lucide-react';
import { Button } from '../common/Button';
import { Card } from '../common/Card';
import { DataLabelBadge } from '../common/DataLabelBadge';
import { EmptyState } from '../common/EmptyState';
import { Skeleton } from '../common/Skeleton';
import { formatVnd } from '../../utils/formatters';

interface SplitQuoteExtractorProps {
  onQuoteConfirmed?: (confirmedQuoteData: any) => void;
  initialSku?: string;
  initialProductName?: string;
}

const SAMPLE_SYNTHETIC_QUOTE = `CÔNG TY TNHH SẢN XUẤT BAO BÌ NAM SÀI GÒN
Địa chỉ: Lô B2, KCN Hiệp Phước, Nhà Bè, TP. Hồ Chí Minh
Hotline: 0908 123 456 • Email: baogia@baobinamsaigon.vn
------------------------------------------------------------
BẢNG BÁO GIÁ SẢN XUẤT HỘP CARTON ĐÓNG GÓI TMĐT (DỮ LIỆU MẪU)
Kính gửi: Quý Doanh Nghiệp TMĐT
Ngày báo giá: 10/11/2026 • Số: BG-2026/11-089

1. Mã sản phẩm: BOX-CARTON-01
2. Tên sản phẩm: Hộp bao bì carton sóng E đóng gói TMĐT
3. Quy cách: Kích thước 25x15x10cm, 3 lớp sóng E mộc
4. Số lượng đặt hàng: 1.000 hộp
5. Số lượng tối thiểu (MOQ): 1.000 hộp
6. Đơn giá: 65.000 VND/hộp
7. Tổng tiền hàng: 65.000.000 VND (chưa bao gồm VAT & vận chuyển)
8. Thời hạn hiệu lực báo giá: Đến hết Ngày 7 kể từ ngày nhận báo giá

ĐIỀU KHOẢN THANH TOÁN (2 ĐỢT):
- Đợt 1 (Ngày 0): Thanh toán đặt cọc 35.000.000 VND (sau khi ký duyệt mẫu)
- Đợt 2 (Ngày 14): Thanh toán 30.000.000 VND (khi giao hàng tại kho bên mua)`;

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
  const [quoteId] = useState<string>(`QUOTE-${Date.now().toString().slice(-6)}`);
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
    quote_valid_until_day: { label: 'Hạn báo giá (Số ngày)', value: '', confirmed: false, confidence: 0, snippet: '' },
  });

  const [paymentSchedule, setPaymentSchedule] = useState<Array<{ day: number; amount_vnd: number; label: string; snippet?: string }>>([]);
  const [scheduleConfirmed, setScheduleConfirmed] = useState<boolean>(false);

  // Math Cross-Check
  const qtyNum = Number(fields.quantity.value) || 0;
  const priceNum = Number(fields.base_unit_price_vnd.value) || 0;
  const totalMerchandise = qtyNum * priceNum;
  const totalScheduled = paymentSchedule.reduce((sum, item) => sum + (Number(item.amount_vnd) || 0), 0);
  const hasSchedule = paymentSchedule.length > 0;
  const isMathConsistent = hasSchedule && totalMerchandise > 0 ? totalMerchandise === totalScheduled : true;
  const mismatchVnd = Math.abs(totalMerchandise - totalScheduled);

  const handleLoadSample = () => {
    setRawText(SAMPLE_SYNTHETIC_QUOTE);
    setSecurityWarnings([]);
    setConfirmedSnapshotHash(null);
    setAcceptMismatch(false);
    showToast('Đã nạp văn bản báo giá mẫu (Dữ liệu giả lập - Synthetic). Bấm "Trích Xuất Bằng AI" để bóc tách.', 'info');
  };

  const processExtractedResponse = (res: any) => {
    if (res.security_warnings && res.security_warnings.length > 0) {
      setSecurityWarnings(res.security_warnings);
    }
    setClauseRisks(res.clause_risks || []);

    setFields({
      sku: {
        label: 'Mã sản phẩm (SKU)',
        value: res.fields?.sku?.value ?? '',
        confirmed: false,
        confidence: res.fields?.sku?.confidence_score ?? 0,
        snippet: res.fields?.sku?.source_snippet ?? '',
      },
      product_name: {
        label: 'Tên sản phẩm',
        value: res.fields?.product_name?.value ?? '',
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

    setIsProcessingImage(true);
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
    if (!rawText.trim()) {
      showToast('Vui lòng dán nội dung báo giá hoặc bấm "Nạp dữ liệu mẫu" trước.', 'warning');
      return;
    }

    setIsExtracting(true);
    setSecurityWarnings([]);
    setConfirmedSnapshotHash(null);
    try {
      const textToSend = maskPii
        ? rawText.replace(/09\d{8}/g, '[SĐT_ĐÃ_ẨN]').replace(/\S+@\S+\.\S+/g, '[EMAIL_ĐÃ_ẨN]')
        : rawText;
      const res = await api.extractQuote(textToSend);
      processExtractedResponse(res);
      showToast('Đã trích xuất các trường. Vui lòng kiểm tra và xác nhận từng trường.', 'info');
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
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      const file = files[0];
      const nameLower = file.name.toLowerCase();
      if (nameLower.endsWith('.png') || nameLower.endsWith('.jpg') || nameLower.endsWith('.jpeg') || nameLower.endsWith('.webp') || file.type.startsWith('image/')) {
        await handleImageFile(file);
      } else {
        try {
          const text = await file.text();
          setRawText(text);
          showToast(`Đã nạp tệp: ${file.name}`, 'info');
        } catch (err) {
          showToast('Không thể đọc nội dung file văn bản.', 'error');
        }
      }
    }
  };

  // Hover highlighting
  const handleFieldHover = (fieldKey: string | null, snippet?: string) => {
    setHoveredField(fieldKey);
    if (snippet && textareaRef.current && rawText) {
      const idx = rawText.indexOf(snippet);
      if (idx !== -1) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(idx, idx + snippet.length);
      }
    }
  };

  // Field stats
  const fieldList = Object.entries(fields);
  const totalFields = fieldList.length + 1; // +1 for payment schedule
  const confirmedCount =
    fieldList.filter(([_, f]) => f.confirmed && f.value !== '' && f.value !== null).length +
    (scheduleConfirmed && paymentSchedule.length > 0 ? 1 : 0);

  const allFieldsConfirmed = confirmedCount === totalFields;
  const canProceedTransfer = allFieldsConfirmed && (isMathConsistent || acceptMismatch);

  const handleConfirmAll = () => {
    setFields((prev) => {
      const updated: any = {};
      Object.keys(prev).forEach((k) => {
        if (prev[k].value !== '' && prev[k].value !== null) {
          updated[k] = { ...prev[k], confirmed: true };
        } else {
          updated[k] = { ...prev[k] };
        }
      });
      return updated;
    });
    if (paymentSchedule.length > 0) {
      setScheduleConfirmed(true);
    }
    showToast('Đã đánh dấu xác nhận tất cả các trường đang có dữ liệu!', 'success');
  };

  const handleTransfer = async () => {
    if (!canProceedTransfer) {
      if (!isMathConsistent && !acceptMismatch) {
        showToast('Tổng tiền hàng không khớp lịch trả! Bạn phải xác nhận chấp nhận chênh lệch trước khi tiếp tục.', 'error');
      } else {
        showToast('Vui lòng kiểm tra và xác nhận đầy đủ tất cả các trường báo giá.', 'warning');
      }
      return;
    }

    setIsConfirmingServer(true);
    try {
      const confirmPayload = {
        quote_id: quoteId,
        sku: String(fields.sku.value).trim(),
        product_name: String(fields.product_name.value).trim(),
        quantity: Number(fields.quantity.value),
        unit: String(fields.unit.value).trim() || 'hộp',
        moq: Number(fields.moq.value),
        base_unit_price_vnd: Number(fields.base_unit_price_vnd.value),
        quote_valid_until_day: Number(fields.quote_valid_until_day.value),
        payment_schedule: paymentSchedule.map((p) => ({
          day: Number(p.day),
          amount_vnd: Number(p.amount_vnd),
          label: p.label,
        })),
      };

      const serverConfirmRes = await api.confirmQuote(confirmPayload);
      setConfirmedSnapshotHash(serverConfirmRes.content_hash);

      if (onQuoteConfirmed) {
        onQuoteConfirmed({
          ...confirmPayload,
          quote_id: quoteId,
          content_hash: serverConfirmRes.content_hash,
          all_required_fields_confirmed: serverConfirmRes.status === 'CONFIRMED',
        });
      }

      showToast(`Báo giá ${quoteId} đã được server xác thực snapshot (hash: ${serverConfirmRes.content_hash.slice(0, 8)}) và nạp vào MORPHOS!`, 'success');
    } catch (err: any) {
      showToast(`Lỗi xác nhận snapshot: ${err.message}`, 'error');
    } finally {
      setIsConfirmingServer(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Banner Notice & Actions */}
      <Card className="flex flex-col sm:flex-row items-center justify-between gap-3 text-caption">
        <div className="flex items-center space-x-2.5">
          <ShieldCheck className="w-5 h-5 text-primary shrink-0" />
          <span className="text-fg">
            <strong className="font-semibold text-fg">Nguyên tắc Human-in-the-Loop:</strong> AI chỉ đọc &amp; bóc tách đề xuất. Doanh nghiệp bắt buộc kiểm tra và xác nhận snapshot trước khi nạp vào MORPHOS.
          </span>
        </div>

        <div className="flex items-center space-x-2.5 shrink-0 flex-wrap">
          {/* Nạp dữ liệu mẫu */}
          <Button
            variant="secondary"
            size="sm"
            onClick={handleLoadSample}
            leftIcon={<PlusCircle className="w-3.5 h-3.5 text-primary" />}
          >
            <span>Nạp Dữ Liệu Mẫu</span>
            <DataLabelBadge label="synthetic" />
          </Button>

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
            leftIcon={<ImageIcon className="w-3.5 h-3.5 text-info" />}
          >
            <span>{isProcessingImage ? 'Đang đọc ảnh...' : 'Tải Ảnh Báo Giá'}</span>
          </Button>

          {/* Ẩn PII */}
          <label className="flex items-center space-x-1.5 cursor-pointer text-muted hover:text-fg text-caption">
            <input
              type="checkbox"
              checked={maskPii}
              onChange={(e) => setMaskPii(e.target.checked)}
              className="accent-primary rounded cursor-pointer"
            />
            <span>Ẩn SĐT/Email</span>
          </label>

          {/* Trích xuất bằng AI */}
          <Button
            variant="primary"
            size="sm"
            onClick={handleExtract}
            isLoading={isExtracting}
            disabled={!rawText.trim()}
            leftIcon={<Sparkles className="w-3.5 h-3.5" />}
          >
            {isExtracting ? 'Đang đọc...' : 'Trích Xuất Bằng AI'}
          </Button>
        </div>
      </Card>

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

      {/* Split Screen 5/7 (Desktop lg:grid-cols-12 gap-6) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* NỬA TRÁI (5 phần): VĂN BẢN BÁO GIÁ NGUỒN */}
        <div className="lg:col-span-5 flex flex-col space-y-3">
          <Card className="flex-1 flex flex-col space-y-3">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center space-x-2">
                <FileText className="w-4 h-4 text-warning" />
                <label
                  htmlFor="raw-quote-textarea"
                  className="text-body font-semibold text-fg uppercase tracking-wide cursor-pointer"
                >
                  1. Văn Bản Báo Giá Gốc
                </label>
              </div>
              <span className="text-caption text-muted font-mono">
                Kéo thả file .txt/.pdf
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
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Dán toàn bộ nội dung văn bản báo giá từ nhà cung cấp vào đây, kéo thả tệp, hoặc bấm 'Nạp Dữ Liệu Mẫu' ở góc trên..."
                className="w-full flex-1 min-h-[380px] max-h-[460px] p-3.5 rounded-card bg-bg text-fg placeholder:text-muted border border-border font-mono text-caption leading-relaxed resize-none focus:outline-none focus:border-primary shadow-inner"
              />

              {isDragging && (
                <div className="absolute inset-0 bg-surface/90 border-2 border-dashed border-primary rounded-card flex flex-col items-center justify-center space-y-2 pointer-events-none">
                  <Upload className="w-8 h-8 text-primary animate-bounce" />
                  <span className="text-body font-semibold text-fg">Thả tệp báo giá vào đây</span>
                </div>
              )}
            </div>

            <div className="text-caption text-muted pt-1 flex items-center justify-between">
              <span>
                Độ dài: <strong className="font-mono text-fg">{rawText.length.toLocaleString()}</strong> ký tự
              </span>
              <span className="text-success font-medium">✓ An toàn &lt; 20.000 ký tự</span>
            </div>
          </Card>
        </div>

        {/* NỬA PHẢI (7 phần): BẢNG CÁC TRƯỜNG ĐỐI CHIẾU */}
        <div className="lg:col-span-7 flex flex-col space-y-4">
          <Card className="flex-1 flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center justify-between border-b border-border pb-3 mb-3">
                <div className="flex items-center space-x-2">
                  <CheckCircle2 className="w-4 h-4 text-primary" />
                  <h3 className="text-body font-semibold text-fg uppercase tracking-wide">
                    2. Đối Chiếu &amp; Xác Nhận Từng Trường
                  </h3>
                </div>

                {hasExtracted && (
                  <div className="flex items-center space-x-3">
                    <span className="text-caption font-mono text-muted">
                      <strong className="text-fg">{confirmedCount}</strong>/{totalFields} đã duyệt
                    </span>
                    <button
                      onClick={handleConfirmAll}
                      className="text-caption font-semibold text-primary hover:underline cursor-pointer focus-ring rounded"
                    >
                      Xác nhận tất cả
                    </button>
                  </div>
                )}
              </div>

              {/* Khi chưa trích xuất: Neutral Empty State */}
              {!hasExtracted ? (
                <div className="py-6 space-y-4">
                  <EmptyState
                    icon={<FileText className="w-6 h-6" />}
                    title="Chờ trích xuất báo giá"
                    description="Dán nội dung báo giá từ xưởng hoặc bấm 'Nạp Dữ Liệu Mẫu' ở bên trái, sau đó nhấn 'Trích Xuất Bằng AI' để bóc tách thông tin."
                  />
                  <div className="space-y-2 opacity-40 pointer-events-none">
                    <Skeleton className="h-12 w-full" />
                    <Skeleton className="h-12 w-full" />
                    <Skeleton className="h-12 w-full" />
                  </div>
                </div>
              ) : (
                /* Danh sách trường sau khi trích xuất */
                <div className="space-y-2.5">
                  {fieldList.map(([key, f]) => {
                    const isHovered = hoveredField === key;
                    const hasValue = f.value !== '' && f.value !== null;
                    const isConfirmed = f.confirmed;

                    return (
                      <div
                        key={key}
                        onMouseEnter={() => handleFieldHover(key, f.snippet)}
                        onMouseLeave={() => handleFieldHover(null)}
                        className={`p-3 rounded-card border transition-all flex items-center justify-between gap-3 text-caption ${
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
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-success/15 text-success border border-success/30 flex items-center space-x-1">
                                <Check className="w-3 h-3 stroke-[2.5]" />
                                <span>Đã duyệt</span>
                              </span>
                            ) : hasValue ? (
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-warning/15 text-warning border border-warning/30 flex items-center space-x-1">
                                <AlertTriangle className="w-3 h-3" />
                                <span>Cần kiểm tra</span>
                              </span>
                            ) : (
                              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-muted/10 text-muted border border-border flex items-center space-x-1">
                                <HelpCircle className="w-3 h-3" />
                                <span>Chưa tìm thấy</span>
                              </span>
                            )}

                            {f.confidence > 0 && (
                              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-bg text-muted border border-border">
                                {f.confidence}%
                              </span>
                            )}

                            {f.snippet && (
                              <span
                                className="text-[11px] text-warning truncate max-w-[160px] font-mono"
                                title={f.snippet}
                              >
                                "{f.snippet}"
                              </span>
                            )}
                          </div>

                          <div className="mt-1">
                            <input
                              id={`input-${key}`}
                              type={typeof f.value === 'number' ? 'number' : 'text'}
                              value={hasValue ? f.value : ''}
                              placeholder="Chưa tìm thấy thông tin"
                              onChange={(e) => {
                                const val =
                                  typeof f.value === 'number' ? Number(e.target.value) : e.target.value;
                                setFields((prev) => ({
                                  ...prev,
                                  [key]: { ...prev[key], value: val, confirmed: false },
                                }));
                              }}
                              className={`bg-bg font-mono font-semibold px-2 py-1 rounded-button w-full text-caption border border-border focus:outline-none focus:border-primary ${
                                !hasValue ? 'text-muted italic' : 'text-fg'
                              }`}
                            />
                          </div>
                        </div>

                        <Button
                          variant={isConfirmed ? 'primary' : 'secondary'}
                          size="sm"
                          disabled={!hasValue}
                          onClick={() =>
                            setFields((prev) => ({
                              ...prev,
                              [key]: { ...prev[key], confirmed: !prev[key].confirmed },
                            }))
                          }
                          aria-label={`${isConfirmed ? 'Đã duyệt' : 'Xác nhận'} ${f.label}`}
                          leftIcon={<CheckCircle2 className={`w-3.5 h-3.5 ${isConfirmed ? 'text-white' : 'text-muted'}`} />}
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
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-success/15 text-success border border-success/30 flex items-center space-x-1">
                            <Check className="w-3 h-3 stroke-[2.5]" />
                            <span>Đã duyệt</span>
                          </span>
                        ) : paymentSchedule.length > 0 ? (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-warning/15 text-warning border border-warning/30 flex items-center space-x-1">
                            <AlertTriangle className="w-3 h-3" />
                            <span>Cần kiểm tra</span>
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-muted/10 text-muted border border-border flex items-center space-x-1">
                            <HelpCircle className="w-3 h-3" />
                            <span>Chưa tìm thấy</span>
                          </span>
                        )}
                      </div>

                      <Button
                        variant={scheduleConfirmed ? 'primary' : 'secondary'}
                        size="sm"
                        disabled={paymentSchedule.length === 0}
                        onClick={() => setScheduleConfirmed(!scheduleConfirmed)}
                        leftIcon={<CheckCircle2 className={`w-3.5 h-3.5 ${scheduleConfirmed ? 'text-white' : 'text-muted'}`} />}
                      >
                        {scheduleConfirmed ? 'Đã duyệt' : 'Xác nhận'}
                      </Button>
                    </div>

                    {paymentSchedule.length === 0 ? (
                      <div className="text-muted italic text-caption py-1">
                        Chưa tìm thấy lịch thanh toán chia đợt trong báo giá
                      </div>
                    ) : (
                      <div className="space-y-1.5 font-mono text-caption">
                        {paymentSchedule.map((p, idx) => (
                          <div
                            key={idx}
                            className="flex justify-between items-center text-fg px-2.5 py-1.5 bg-bg rounded-button border border-border/50"
                          >
                            <span>
                              {p.label} (Ngày {p.day})
                            </span>
                            <span className="font-semibold tabular-nums text-fg">
                              {formatVnd(p.amount_vnd || 0)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Arithmetic Reconciliation Banner */}
              {hasExtracted && (
                <div
                  className={`p-3.5 rounded-card border text-caption flex flex-col space-y-2 font-mono mt-3.5 transition-colors ${
                    totalMerchandise === 0 && totalScheduled === 0
                      ? 'bg-bg border-border text-muted'
                      : isMathConsistent
                      ? 'bg-success/10 border-success/30 text-success'
                      : 'bg-danger/10 border-danger/30 text-danger'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <Calculator className="w-4 h-4 shrink-0" />
                      <span className="font-sans text-caption font-medium">
                        {isMathConsistent
                          ? 'Đối chiếu khớp số học: Tiền hàng = Lịch thanh toán'
                          : `Cảnh báo lệch số học: Chênh lệch ${formatVnd(mismatchVnd)}`}
                      </span>
                    </div>
                    <span className="font-semibold tabular-nums">
                      {formatVnd(totalScheduled)} / {formatVnd(totalMerchandise)}
                    </span>
                  </div>

                  {!isMathConsistent && (
                    <div className="pt-1.5 border-t border-danger/20 flex items-center space-x-2 font-sans text-caption">
                      <input
                        type="checkbox"
                        id="accept-mismatch"
                        checked={acceptMismatch}
                        onChange={(e) => setAcceptMismatch(e.target.checked)}
                        className="accent-danger rounded cursor-pointer"
                      />
                      <label htmlFor="accept-mismatch" className="cursor-pointer font-medium text-danger">
                        Tôi đã kiểm tra và chấp nhận khoản chênh lệch này (sẽ ghi chú vào MORPHOS).
                      </label>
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
                        Rà soát điều khoản &amp; Rủi ro hợp đồng ({clauseRisks.length})
                      </span>
                    </div>
                    <span className="text-[11px] text-muted font-mono">
                      Quy tắc xác định + AI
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
                          <div className="flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold">{risk.message}</span>
                              <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border border-current opacity-80 shrink-0">
                                {risk.source === 'rule' ? 'Quy tắc' : 'AI'} • {risk.code}
                              </span>
                            </div>
                            {risk.evidence && (
                              <p className="text-[11px] opacity-85">{risk.evidence}</p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {confirmedSnapshotHash && (
                <div className="text-caption font-mono text-success bg-success/10 p-2.5 rounded-card border border-success/20 mt-2.5">
                  ✓ Snapshot xác thực server: <span className="font-semibold">{confirmedSnapshotHash.slice(0, 16)}...</span>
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
                  disabled={!canProceedTransfer || isConfirmingServer}
                  isLoading={isConfirmingServer}
                  onClick={handleTransfer}
                  rightIcon={<ArrowRight className="w-4 h-4" />}
                >
                  {canProceedTransfer
                    ? 'Xác Nhận & Nạp Vào MORPHOS'
                    : !allFieldsConfirmed
                    ? `Cần xác nhận đủ ${totalFields} trường trước`
                    : 'Cần xác nhận chấp nhận lệch số học'}
                </Button>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
};
