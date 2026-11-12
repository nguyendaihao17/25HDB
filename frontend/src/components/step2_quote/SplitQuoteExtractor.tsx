import React, { useState } from 'react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import {
  FileText,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  Calculator,
  PlusCircle,
  AlertOctagon,
} from 'lucide-react';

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
  // 1. Trạng thái đầu rỗng và chưa xác nhận
  const [rawText, setRawText] = useState<string>('');
  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  const [isConfirmingServer, setIsConfirmingServer] = useState<boolean>(false);
  const [maskPii, setMaskPii] = useState<boolean>(true);
  const [hoveredField, setHoveredField] = useState<string | null>(null);
  const [securityWarnings, setSecurityWarnings] = useState<string[]>([]);
  const [acceptMismatch, setAcceptMismatch] = useState<boolean>(false);
  const [quoteId, setQuoteId] = useState<string>(`QUOTE-${Date.now().toString().slice(-6)}`);
  const [confirmedSnapshotHash, setConfirmedSnapshotHash] = useState<string | null>(null);

  const [fields, setFields] = useState<Record<string, FieldState>>({
    sku: { label: 'Mã sản phẩm (SKU)', value: initialSku ?? '', confirmed: false, confidence: 0, snippet: '' },
    product_name: { label: 'Tên sản phẩm', value: initialProductName ?? '', confirmed: false, confidence: 0, snippet: '' },
    quantity: { label: 'Số lượng đặt', value: '', confirmed: false, confidence: 0, snippet: '' },
    unit: { label: 'Đơn vị tính', value: '', confirmed: false, confidence: 0, snippet: '' },
    moq: { label: 'Số lượng tối thiểu (MOQ)', value: '', confirmed: false, confidence: 0, snippet: '' },
    base_unit_price_vnd: { label: 'Đơn giá (VND)', value: '', confirmed: false, confidence: 0, snippet: '' },
    quote_valid_until_day: { label: 'Hạn báo giá (Ngày)', value: '', confirmed: false, confidence: 0, snippet: '' },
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

  // 2. Dữ liệu mẫu chỉ nạp qua nút riêng có nhãn synthetic
  const handleLoadSample = () => {
    setRawText(SAMPLE_SYNTHETIC_QUOTE);
    setSecurityWarnings([]);
    setConfirmedSnapshotHash(null);
    setAcceptMismatch(false);
    showToast('Đã nạp văn bản báo giá mẫu (Dữ liệu giả lập - Synthetic). Bấm "Trích Xuất Bằng AI" để bóc tách.', 'info');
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

      // Hiển thị cảnh báo bảo mật nếu có
      if (res.security_warnings && res.security_warnings.length > 0) {
        setSecurityWarnings(res.security_warnings);
      }

      // 3. Trường không tìm thấy hiển thị "Chưa tìm thấy", dùng ?? thay vì || để không lấy giá trị cũ
      setFields({
        sku: {
          label: 'Mã sản phẩm (SKU)',
          value: res.fields.sku?.value ?? '',
          confirmed: false,
          confidence: res.fields.sku?.confidence_score ?? 0,
          snippet: res.fields.sku?.source_snippet ?? '',
        },
        product_name: {
          label: 'Tên sản phẩm',
          value: res.fields.product_name?.value ?? '',
          confirmed: false,
          confidence: res.fields.product_name?.confidence_score ?? 0,
          snippet: res.fields.product_name?.source_snippet ?? '',
        },
        quantity: {
          label: 'Số lượng đặt',
          value: res.fields.quantity?.value ?? '',
          confirmed: false,
          confidence: res.fields.quantity?.confidence_score ?? 0,
          snippet: res.fields.quantity?.source_snippet ?? '',
        },
        unit: {
          label: 'Đơn vị tính',
          value: res.fields.unit?.value ?? '',
          confirmed: false,
          confidence: res.fields.unit?.confidence_score ?? 0,
          snippet: res.fields.unit?.source_snippet ?? '',
        },
        moq: {
          label: 'Số lượng tối thiểu (MOQ)',
          value: res.fields.moq?.value ?? '',
          confirmed: false,
          confidence: res.fields.moq?.confidence_score ?? 0,
          snippet: res.fields.moq?.source_snippet ?? '',
        },
        base_unit_price_vnd: {
          label: 'Đơn giá (VND)',
          value: res.fields.base_unit_price_vnd?.value ?? '',
          confirmed: false,
          confidence: res.fields.base_unit_price_vnd?.confidence_score ?? 0,
          snippet: res.fields.base_unit_price_vnd?.source_snippet ?? '',
        },
        quote_valid_until_day: {
          label: 'Hạn báo giá (Ngày)',
          value: res.fields.quote_valid_until_day?.value ?? '',
          confirmed: false,
          confidence: res.fields.quote_valid_until_day?.confidence_score ?? 0,
          snippet: res.fields.quote_valid_until_day?.source_snippet ?? '',
        },
      });

      // Lịch thanh toán
      const rawSchedule = res.fields.payment_schedule?.value;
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

      showToast('Đã trích xuất các trường. Vui lòng kiểm tra và xác nhận từng trường.', 'info');
    } catch (err: any) {
      showToast(`Lỗi trích xuất: ${err.message}`, 'error');
    } finally {
      setIsExtracting(false);
    }
  };

  const allFieldsConfirmed =
    Object.values(fields).every((f) => f.confirmed && f.value !== '' && f.value !== null) &&
    scheduleConfirmed &&
    paymentSchedule.length > 0;

  // Lệch số học chặn nút chuyển trừ khi người dùng đánh dấu chấp nhận rõ ràng
  const canProceedTransfer = allFieldsConfirmed && (isMathConsistent || acceptMismatch);

  const handleConfirmAll = () => {
    setFields((prev) => {
      const updated: any = {};
      Object.keys(prev).forEach((k) => {
        updated[k] = { ...prev[k], confirmed: true };
      });
      return updated;
    });
    if (paymentSchedule.length > 0) {
      setScheduleConfirmed(true);
    }
    showToast('Đã đánh dấu xác nhận toàn bộ các trường báo giá!', 'success');
  };

  // 4. Cờ xác nhận lấy từ POST /quotes/confirm
  const handleTransfer = async () => {
    if (!canProceedTransfer) {
      if (!isMathConsistent && !acceptMismatch) {
        showToast('Tổng tiền hàng không khớp lịch trả! Bạn phải xác nhận chấp nhận chênh lệch trước khi tiếp tục.', 'error');
      } else {
        showToast('Vui lòng kiểm tra và tích xác nhận đầy đủ tất cả các trường báo giá.', 'warning');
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

      // Gửi snapshot lên server lưu trữ HITL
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
      <div className="p-5 rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0F1622] dark:border-t-slate-700/60 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs shadow-fintech">
        <div className="flex items-center space-x-2.5">
          <ShieldCheck className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
          <span className="text-slate-700 dark:text-slate-200 text-xs">
            <strong className="font-semibold text-slate-900 dark:text-slate-100">Nguyên tắc Human-in-the-Loop:</strong> AI chỉ đọc &amp; đề xuất. Doanh nghiệp bắt buộc kiểm tra và xác nhận snapshot lên server trước khi MORPHOS tính toán.
          </span>
        </div>

        <div className="flex items-center space-x-2.5 shrink-0 flex-wrap">
          {/* Nút nạp dữ liệu mẫu synthetic */}
          <button
            onClick={handleLoadSample}
            type="button"
            className="px-3 py-1.5 rounded-lg bg-purple-500/10 hover:bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/30 font-semibold text-xs transition-colors flex items-center space-x-1.5 cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>Nạp Dữ Liệu Mẫu</span>
            <span className="text-[10px] px-1 py-0.2 rounded bg-purple-500/20 text-purple-800 dark:text-purple-200 uppercase font-mono font-semibold">Synthetic</span>
          </button>

          <label className="flex items-center space-x-1.5 cursor-pointer text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200">
            <input
              type="checkbox"
              checked={maskPii}
              onChange={(e) => setMaskPii(e.target.checked)}
              className="accent-emerald-600 rounded cursor-pointer"
            />
            <span className="text-xs">Ẩn SĐT/Email</span>
          </label>

          <button
            onClick={handleExtract}
            disabled={isExtracting || !rawText.trim()}
            className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-xs transition-colors flex items-center space-x-1.5 shadow-sm disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isExtracting ? 'Đang đọc...' : 'Trích Xuất Bằng AI'}</span>
          </button>
        </div>
      </div>

      {/* Cảnh báo bảo mật / Prompt injection warnings */}
      {securityWarnings.length > 0 && (
        <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs flex items-start space-x-2.5">
          <AlertOctagon className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <span className="font-bold">Cảnh báo an toàn dữ liệu đầu vào (Prompt Injection):</span>
            <ul className="list-disc list-inside text-xs space-y-0.5">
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
        <div className="lg:col-span-5 p-6 rounded-2xl border bg-white border-slate-200 dark:bg-[#0F1622] dark:border-slate-800 dark:border-t-slate-700/60 flex flex-col space-y-3 shadow-fintech">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center space-x-2">
              <FileText className="w-4 h-4 text-amber-500 dark:text-amber-400" />
              <h3 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100 uppercase tracking-wide">
                1. Văn Bản Báo Giá Gốc
              </h3>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
              Hover trường để xem trích xuất
            </span>
          </div>

          <textarea
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Dán toàn bộ nội dung văn bản báo giá từ nhà cung cấp vào đây, hoặc bấm 'Nạp Dữ Liệu Mẫu' ở trên..."
            className="flex-1 min-h-[400px] p-4 rounded-xl bg-slate-50 text-slate-900 placeholder:text-slate-400 border border-slate-200 dark:bg-[#080C12] dark:text-slate-100 dark:placeholder:text-slate-500 dark:border-slate-800 font-mono text-xs leading-relaxed resize-none focus:outline-none focus:ring-1 focus:ring-emerald-500 shadow-inner"
          />

          <div className="text-xs text-slate-500 dark:text-slate-400 pt-1 flex items-center justify-between">
            <span>Độ dài văn bản: <strong className="font-mono text-slate-800 dark:text-slate-200">{rawText.length.toLocaleString()}</strong> ký tự</span>
            <span className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold">✓ An toàn &lt; 20.000 ký tự</span>
          </div>
        </div>

        {/* NỬA PHẢI (7 phần): BẢNG CÁC TRƯỜNG ĐỐI CHIẾU */}
        <div className="lg:col-span-7 p-6 rounded-2xl border bg-white border-slate-200 dark:bg-[#0F1622] dark:border-slate-800 dark:border-t-slate-700/60 flex flex-col justify-between space-y-4 shadow-fintech">
          <div>
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3 mb-3">
              <div className="flex items-center space-x-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <h3 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100 uppercase tracking-wide">
                  2. Đối Chiếu &amp; Xác Nhận Từng Trường
                </h3>
              </div>

              <button
                onClick={handleConfirmAll}
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 hover:underline cursor-pointer"
              >
                Xác nhận tất cả trường
              </button>
            </div>

            {/* Danh sách trường trích xuất */}
            <div className="space-y-2.5">
              {Object.entries(fields).map(([key, f]) => {
                const isHovered = hoveredField === key;
                const isNotFound = f.value === '' || f.value === null;

                return (
                  <div
                    key={key}
                    onMouseEnter={() => setHoveredField(key)}
                    onMouseLeave={() => setHoveredField(null)}
                    className={`p-3 rounded-xl border transition-all flex items-center justify-between gap-3 text-xs ${
                      isHovered
                        ? 'border-amber-400/60 bg-amber-500/10'
                        : f.confirmed
                        ? 'border-emerald-500/40 bg-emerald-500/5 dark:bg-emerald-500/10'
                        : isNotFound
                        ? 'border-rose-500/30 bg-rose-500/5 dark:bg-rose-500/10'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080C12]'
                    }`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                        <span className="text-slate-800 dark:text-slate-200 text-xs font-medium">{f.label}</span>
                        {/* Status Badge */}
                        {f.confirmed ? (
                          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
                            ✓ Đã xác nhận
                          </span>
                        ) : isNotFound ? (
                          <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30">
                            ?? Chưa tìm thấy
                          </span>
                        ) : (
                          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
                            Chờ xác nhận
                          </span>
                        )}

                        {f.confidence > 0 && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-slate-300">
                            {f.confidence}% tin cậy
                          </span>
                        )}
                        {f.snippet && (
                          <span className="text-[11px] text-amber-700 dark:text-amber-300/90 truncate max-w-[160px]" title={f.snippet}>
                            "{f.snippet}"
                          </span>
                        )}
                      </div>

                      <div className="mt-1">
                        <input
                          type={typeof f.value === 'number' ? 'number' : 'text'}
                          value={isNotFound ? '' : f.value}
                          placeholder="?? Chưa tìm thấy"
                          onChange={(e) => {
                            const val = typeof f.value === 'number' ? Number(e.target.value) : e.target.value;
                            setFields((prev) => ({
                              ...prev,
                              [key]: { ...prev[key], value: val, confirmed: false },
                            }));
                          }}
                          className={`bg-transparent font-mono font-bold px-1.5 py-0.5 rounded w-full text-xs focus:outline-none focus:bg-slate-200/80 dark:focus:bg-white/10 ${
                            isNotFound ? 'text-rose-600 dark:text-rose-400 italic placeholder:text-rose-400' : 'text-slate-900 dark:text-slate-50'
                          }`}
                        />
                      </div>
                    </div>

                    <button
                      onClick={() =>
                        setFields((prev) => ({
                          ...prev,
                          [key]: { ...prev[key], confirmed: !prev[key].confirmed },
                        }))
                      }
                      disabled={isNotFound}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition-all cursor-pointer shadow-xs ${
                        isNotFound
                          ? 'opacity-40 cursor-not-allowed bg-slate-100 text-slate-400 border border-slate-200 dark:bg-slate-800 dark:text-slate-500 dark:border-slate-700'
                          : f.confirmed
                          ? 'bg-emerald-700 hover:bg-emerald-800 text-white border border-emerald-600'
                          : 'bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white border border-transparent'
                      }`}
                    >
                      <CheckCircle2 className={`w-3.5 h-3.5 ${f.confirmed ? 'text-white' : 'text-slate-400 dark:text-slate-600'}`} />
                      <span>{f.confirmed ? 'Đã duyệt' : 'Xác nhận'}</span>
                    </button>
                  </div>
                );
              })}

              {/* Lịch thanh toán */}
              <div
                onMouseEnter={() => setHoveredField('payment_schedule')}
                onMouseLeave={() => setHoveredField(null)}
                className={`p-3 rounded-xl border transition-all text-xs space-y-2 ${
                  hoveredField === 'payment_schedule'
                    ? 'border-amber-400/60 bg-amber-500/10'
                    : scheduleConfirmed
                    ? 'border-emerald-500/40 bg-emerald-500/5 dark:bg-emerald-500/10'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080C12]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <span className="text-slate-800 dark:text-slate-200 text-xs font-medium">
                      Lịch thanh toán ({paymentSchedule.length} đợt)
                    </span>
                    {scheduleConfirmed ? (
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
                        ✓ Đã xác nhận
                      </span>
                    ) : paymentSchedule.length === 0 ? (
                      <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30">
                        ?? Chưa tìm thấy
                      </span>
                    ) : (
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
                        Chờ xác nhận
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => setScheduleConfirmed(!scheduleConfirmed)}
                    disabled={paymentSchedule.length === 0}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition-all cursor-pointer shadow-xs ${
                      paymentSchedule.length === 0
                        ? 'opacity-40 cursor-not-allowed bg-slate-100 text-slate-400 border border-slate-200 dark:bg-slate-800 dark:text-slate-500 dark:border-slate-700'
                        : scheduleConfirmed
                        ? 'bg-emerald-700 hover:bg-emerald-800 text-white border border-emerald-600'
                        : 'bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white border border-transparent'
                    }`}
                  >
                    <CheckCircle2 className={`w-3.5 h-3.5 ${scheduleConfirmed ? 'text-white' : 'text-slate-400 dark:text-slate-600'}`} />
                    <span>{scheduleConfirmed ? 'Đã duyệt' : 'Xác nhận'}</span>
                  </button>
                </div>

                {paymentSchedule.length === 0 ? (
                  <div className="text-rose-500 dark:text-rose-400 italic text-xs py-1 font-mono">?? Chưa tìm thấy lịch thanh toán trong báo giá</div>
                ) : (
                  <div className="space-y-1.5 font-mono text-xs">
                    {paymentSchedule.map((p, idx) => (
                      <div key={idx} className="flex justify-between items-center text-slate-700 dark:text-slate-300 px-2.5 py-1.5 bg-slate-200/60 dark:bg-white/[0.04] rounded-lg">
                        <span>{p.label} (Ngày {p.day})</span>
                        <span className="font-bold tabular-nums">{(p.amount_vnd || 0).toLocaleString()} VND</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Arithmetic Cross-Check Validator */}
            <div
              className={`p-3.5 rounded-xl border text-xs flex flex-col space-y-2 font-mono mt-3.5 ${
                isMathConsistent
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Calculator className="w-4 h-4" />
                  <span className="font-sans text-xs font-medium">
                    {isMathConsistent
                      ? 'Đối chiếu khớp số học: Tiền hàng = Lịch trả'
                      : `Cảnh báo lệch số học: Chênh lệch ${mismatchVnd.toLocaleString()} VND`}
                  </span>
                </div>
                <span className="font-bold tabular-nums">
                  {totalScheduled.toLocaleString()} / {totalMerchandise.toLocaleString()} VND
                </span>
              </div>

              {/* 5. Cảnh báo lệch tổng chặn nút chuyển trừ khi người dùng xác nhận rõ */}
              {!isMathConsistent && (
                <div className="pt-1.5 border-t border-rose-500/20 flex items-center space-x-2 font-sans text-xs">
                  <input
                    type="checkbox"
                    id="accept-mismatch"
                    checked={acceptMismatch}
                    onChange={(e) => setAcceptMismatch(e.target.checked)}
                    className="accent-rose-500 rounded cursor-pointer"
                  />
                  <label htmlFor="accept-mismatch" className="cursor-pointer text-rose-800 dark:text-rose-200 font-medium">
                    Tôi đã kiểm tra và xác nhận chấp nhận khoản lệch số học này (sẽ ghi chú vào MORPHOS).
                  </label>
                </div>
              )}
            </div>

            {confirmedSnapshotHash && (
              <div className="text-xs font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 p-2.5 rounded-lg border border-emerald-500/20 mt-2.5">
                ✓ Snapshot xác thực server: <span className="font-bold">{confirmedSnapshotHash.slice(0, 16)}...</span>
              </div>
            )}
          </div>

          {/* Action Button: Chuyển sang MORPHOS */}
          <div className="pt-2">
            <button
              onClick={handleTransfer}
              disabled={!canProceedTransfer || isConfirmingServer}
              className={`w-full py-3.5 px-4 rounded-xl font-bold text-xs transition-all flex items-center justify-center space-x-2 shadow-md ${
                canProceedTransfer
                  ? 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-emerald-700/25 cursor-pointer'
                  : 'bg-slate-100 text-slate-400 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700 opacity-60 cursor-not-allowed'
              }`}
            >
              <span>
                {isConfirmingServer
                  ? 'Đang lưu snapshot xác nhận...'
                  : canProceedTransfer
                  ? 'Xác Nhận & Chạy MORPHOS'
                  : !allFieldsConfirmed
                  ? 'Cần Xác Nhận 100% Trường Trước'
                  : 'Cần Xác Nhận Chấp Nhận Lệch Số Học'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
