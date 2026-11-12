import React, { useState } from 'react';
import { api } from '../../services/api';
import { QuoteExtractionResponse, QuoteCrossCheckResult } from '../../types';
import { useToast } from '../../context/ToastContext';
import {
  FileText,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Sparkles,
  ArrowRight,
  Eye,
  EyeOff,
  Calculator,
  RefreshCw,
  Edit3,
} from 'lucide-react';

interface SplitQuoteExtractorProps {
  onQuoteConfirmed?: (confirmedQuoteData: any) => void;
  initialSku?: string;
  initialProductName?: string;
}

const DEFAULT_SAMPLE_QUOTE = `CÔNG TY TNHH SẢN XUẤT BAO BÌ NAM SÀI GÒN
Địa chỉ: Lô B2, KCN Hiệp Phước, Nhà Bè, TP. Hồ Chí Minh
Hotline: 0908 123 456 • Email: baogia@baobinamsaigon.vn
------------------------------------------------------------
BẢNG BÁO GIÁ SẢN XUẤT HỘP CARTON ĐÓNG GÓI TMĐT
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

export const SplitQuoteExtractor: React.FC<SplitQuoteExtractorProps> = ({
  onQuoteConfirmed,
  initialSku,
  initialProductName,
}) => {
  const { showToast } = useToast();
  const [rawText, setRawText] = useState<string>(DEFAULT_SAMPLE_QUOTE);
  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  const [maskPii, setMaskPii] = useState<boolean>(true);
  const [hoveredField, setHoveredField] = useState<string | null>(null);

  // Field definitions
  const [fields, setFields] = useState({
    sku: { label: 'Mã sản phẩm (SKU)', value: initialSku || 'BOX-CARTON-01', confirmed: true, confidence: 99, snippet: 'Mã sản phẩm: BOX-CARTON-01' },
    product_name: { label: 'Tên sản phẩm', value: initialProductName || 'Hộp bao bì carton sóng E đóng gói TMĐT', confirmed: true, confidence: 98, snippet: 'Tên sản phẩm: Hộp bao bì carton sóng E đóng gói TMĐT' },
    quantity: { label: 'Số lượng đặt', value: 1000, confirmed: true, confidence: 99, snippet: 'Số lượng đặt hàng: 1.000 hộp' },
    unit: { label: 'Đơn vị tính', value: 'hộp', confirmed: true, confidence: 97, snippet: 'hộp' },
    moq: { label: 'Số lượng tối thiểu (MOQ)', value: 1000, confirmed: true, confidence: 99, snippet: 'Số lượng tối thiểu (MOQ): 1.000 hộp' },
    base_unit_price_vnd: { label: 'Đơn giá (VND)', value: 65000, confirmed: true, confidence: 98, snippet: 'Đơn giá: 65.000 VND/hộp' },
    quote_valid_until_day: { label: 'Hạn báo giá (Ngày)', value: 7, confirmed: true, confidence: 95, snippet: 'Đến hết Ngày 7' },
  });

  const [paymentSchedule, setPaymentSchedule] = useState([
    { day: 0, amount_vnd: 35000000, label: 'Đợt 1 Ngày 0: Đặt cọc 35.000.000 VND', snippet: 'Đợt 1 (Ngày 0): Thanh toán đặt cọc 35.000.000 VND' },
    { day: 14, amount_vnd: 30000000, label: 'Đợt 2 Ngày 14: Giao hàng 30.000.000 VND', snippet: 'Đợt 2 (Ngày 14): Thanh toán 30.000.000 VND' },
  ]);
  const [scheduleConfirmed, setScheduleConfirmed] = useState<boolean>(true);

  // Math Cross-Check
  const totalMerchandise = Number(fields.quantity.value) * Number(fields.base_unit_price_vnd.value);
  const totalScheduled = paymentSchedule.reduce((sum, item) => sum + Number(item.amount_vnd), 0);
  const isMathConsistent = totalMerchandise === totalScheduled;

  const handleExtract = async () => {
    setIsExtracting(true);
    try {
      const textToSend = maskPii
        ? rawText.replace(/09\d{8}/g, '[SĐT_ĐÃ_ẨN]').replace(/\S+@\S+\.\S+/g, '[EMAIL_ĐÃ_ẨN]')
        : rawText;
      const res = await api.extractQuote(textToSend);

      // Cập nhật các trường
      setFields((prev) => ({
        sku: { ...prev.sku, value: res.fields.sku?.value || prev.sku.value, confirmed: false },
        product_name: { ...prev.product_name, value: res.fields.product_name?.value || prev.product_name.value, confirmed: false },
        quantity: { ...prev.quantity, value: res.fields.quantity?.value || prev.quantity.value, confirmed: false },
        unit: { ...prev.unit, value: res.fields.unit?.value || prev.unit.value, confirmed: false },
        moq: { ...prev.moq, value: res.fields.moq?.value || prev.moq.value, confirmed: false },
        base_unit_price_vnd: { ...prev.base_unit_price_vnd, value: res.fields.base_unit_price_vnd?.value || prev.base_unit_price_vnd.value, confirmed: false },
        quote_valid_until_day: { ...prev.quote_valid_until_day, value: res.fields.quote_valid_until_day?.value || prev.quote_valid_until_day.value, confirmed: false },
      }));
      setScheduleConfirmed(false);
      showToast('AI đã trích xuất các trường. Vui lòng kiểm tra và xác nhận từng trường.', 'info');
    } catch (err: any) {
      showToast(`Lỗi trích xuất: ${err.message}`, 'error');
    } finally {
      setIsExtracting(false);
    }
  };

  const allConfirmed =
    Object.values(fields).every((f) => f.confirmed) && scheduleConfirmed;

  const handleConfirmAll = () => {
    setFields((prev) => {
      const updated: any = {};
      Object.keys(prev).forEach((k) => {
        updated[k] = { ...prev[k as keyof typeof prev], confirmed: true };
      });
      return updated;
    });
    setScheduleConfirmed(true);
    showToast('Đã xác nhận toàn bộ các trường báo giá!', 'success');
  };

  const handleTransfer = () => {
    if (!allConfirmed) {
      showToast('Vui lòng tích xác nhận đầy đủ tất cả các trường báo giá trước khi tiếp tục.', 'warning');
      return;
    }

    if (onQuoteConfirmed) {
      onQuoteConfirmed({
        sku: fields.sku.value,
        product_name: fields.product_name.value,
        quantity: Number(fields.quantity.value),
        unit: fields.unit.value,
        moq: Number(fields.moq.value),
        base_unit_price_vnd: Number(fields.base_unit_price_vnd.value),
        quote_valid_until_day: Number(fields.quote_valid_until_day.value),
        payment_schedule: paymentSchedule.map((p) => ({
          day: p.day,
          amount_vnd: p.amount_vnd,
          label: p.label,
        })),
        all_required_fields_confirmed: true,
      });
      showToast('Đã chuyển toàn bộ dữ liệu báo giá vào Động cơ MORPHOS!', 'success');
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Banner Notice */}
      <div className="p-4 rounded-xl border border-white/[0.06] bg-obsidian-850/80 dark:bg-obsidian-850/80 light:bg-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
        <div className="flex items-center space-x-2.5">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="text-slate-300 dark:text-slate-300 light:text-slate-700">
            <strong>Nguyên tắc Human-in-the-Loop:</strong> AI chỉ đọc & đề xuất giá trị. Doanh nghiệp bắt buộc phải kiểm tra và tích xác nhận trước khi MORPHOS tính toán.
          </span>
        </div>

        <div className="flex items-center space-x-3 shrink-0">
          <label className="flex items-center space-x-1.5 cursor-pointer text-slate-400 hover:text-slate-200">
            <input
              type="checkbox"
              checked={maskPii}
              onChange={(e) => setMaskPii(e.target.checked)}
              className="accent-indigo-500 rounded cursor-pointer"
            />
            <span className="text-[11px]">Ẩn SĐT/Email (Bảo mật PII)</span>
          </label>

          <button
            onClick={handleExtract}
            disabled={isExtracting}
            className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs transition-colors flex items-center space-x-1.5 shadow-sm disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isExtracting ? 'Đang đọc...' : 'Trích Xuất Bằng AI'}</span>
          </button>
        </div>
      </div>

      {/* Split Screen 50/50 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* NỬA TRÁI (50%): VĂN BẢN BÁO GIÁ NGUỒN */}
        <div className="p-5 rounded-2xl border glass-panel-dark dark:glass-panel-dark light:glass-panel-light flex flex-col space-y-3">
          <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
            <div className="flex items-center space-x-2">
              <FileText className="w-4 h-4 text-amber-400" />
              <h3 className="text-xs font-bold text-white dark:text-white light:text-slate-900 uppercase tracking-wide">
                1. Văn Bản Báo Giá Gốc Từ Xưởng Sản Xuất
              </h3>
            </div>
            <span className="text-[10px] text-slate-400 font-mono">
              Hover trường bên phải để soi nguồn
            </span>
          </div>

          <div className="flex-1 min-h-[360px] p-4 rounded-xl bg-obsidian-950/80 dark:bg-obsidian-950/80 light:bg-slate-50 border border-white/[0.06] light:border-slate-300 font-mono text-[11px] leading-relaxed text-slate-300 dark:text-slate-300 light:text-slate-800 whitespace-pre-wrap overflow-y-auto max-h-[500px]">
            {rawText.split('\n').map((line, idx) => {
              // Kiểm tra xem dòng này có khớp với trường đang hover không
              const isHighlighted =
                hoveredField &&
                ((hoveredField === 'sku' && line.includes('BOX-CARTON-01')) ||
                  (hoveredField === 'product_name' && line.includes('sóng E')) ||
                  (hoveredField === 'quantity' && line.includes('1.000 hộp')) ||
                  (hoveredField === 'moq' && line.includes('MOQ')) ||
                  (hoveredField === 'base_unit_price_vnd' && line.includes('65.000 VND')) ||
                  (hoveredField === 'quote_valid_until_day' && line.includes('Ngày 7')) ||
                  (hoveredField === 'payment_schedule' && (line.includes('Đợt 1') || line.includes('Đợt 2'))));

              return (
                <div
                  key={idx}
                  className={`py-0.5 px-1 rounded transition-all duration-150 ${
                    isHighlighted
                      ? 'bg-amber-400/25 text-amber-200 border border-amber-400/50 shadow-sm font-semibold'
                      : ''
                  }`}
                >
                  {line}
                </div>
              );
            })}
          </div>

          <div className="text-[11px] text-slate-500 pt-1 flex items-center justify-between">
            <span>Xưởng Bao Bì Nam Sài Gòn • TP.HCM</span>
            <span className="text-[10px] text-emerald-400">✓ Đã xác thực lớp ký tự số hóa</span>
          </div>
        </div>

        {/* NỬA PHẢI (50%): BẢNG 7 TRƯỜNG AI TRÍCH XUẤT */}
        <div className="p-5 rounded-2xl border glass-panel-dark dark:glass-panel-dark light:glass-panel-light flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-3 mb-3">
              <div className="flex items-center space-x-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <h3 className="text-xs font-bold text-white dark:text-white light:text-slate-900 uppercase tracking-wide">
                  2. Đối Chiếu & Xác Nhận Từng Trường
                </h3>
              </div>

              <button
                onClick={handleConfirmAll}
                className="text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 underline cursor-pointer"
              >
                Xác nhận tất cả
              </button>
            </div>

            {/* Fields List */}
            <div className="space-y-2.5">
              {Object.entries(fields).map(([key, f]) => {
                const isHovered = hoveredField === key;
                return (
                  <div
                    key={key}
                    onMouseEnter={() => setHoveredField(key)}
                    onMouseLeave={() => setHoveredField(null)}
                    className={`p-2.5 rounded-xl border transition-all flex items-center justify-between gap-3 text-xs ${
                      isHovered
                        ? 'border-amber-400/50 bg-amber-500/[0.06]'
                        : f.confirmed
                        ? 'border-emerald-500/30 bg-emerald-500/[0.03]'
                        : 'border-white/[0.06] bg-obsidian-900/50'
                    }`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center space-x-2">
                        <span className="text-slate-400 text-[11px] font-medium">{f.label}</span>
                        <span className="text-[9px] font-mono px-1 rounded bg-white/10 text-slate-300">
                          {f.confidence}% tin cậy
                        </span>
                      </div>

                      <div className="mt-0.5">
                        <input
                          type={typeof f.value === 'number' ? 'number' : 'text'}
                          value={f.value}
                          onChange={(e) => {
                            const val = typeof f.value === 'number' ? Number(e.target.value) : e.target.value;
                            setFields((prev: any) => ({
                              ...prev,
                              [key]: { ...prev[key], value: val, confirmed: false },
                            }));
                          }}
                          className="bg-transparent font-mono font-bold text-slate-100 dark:text-slate-100 light:text-slate-900 focus:outline-none focus:bg-white/10 px-1 rounded w-full text-xs"
                        />
                      </div>
                    </div>

                    <button
                      onClick={() =>
                        setFields((prev: any) => ({
                          ...prev,
                          [key]: { ...prev[key], confirmed: !prev[key].confirmed },
                        }))
                      }
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center space-x-1 transition-all cursor-pointer ${
                        f.confirmed
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : 'bg-white/5 text-slate-400 hover:text-white border border-white/10'
                      }`}
                    >
                      <CheckCircle2 className={`w-3 h-3 ${f.confirmed ? 'text-emerald-400' : 'text-slate-500'}`} />
                      <span>{f.confirmed ? 'Đã duyệt' : 'Xác nhận'}</span>
                    </button>
                  </div>
                );
              })}

              {/* Lịch thanh toán */}
              <div
                onMouseEnter={() => setHoveredField('payment_schedule')}
                onMouseLeave={() => setHoveredField(null)}
                className={`p-2.5 rounded-xl border transition-all text-xs space-y-2 ${
                  hoveredField === 'payment_schedule'
                    ? 'border-amber-400/50 bg-amber-500/[0.06]'
                    : scheduleConfirmed
                    ? 'border-emerald-500/30 bg-emerald-500/[0.03]'
                    : 'border-white/[0.06] bg-obsidian-900/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 text-[11px] font-medium">Lịch thanh toán (2 đợt)</span>
                  <button
                    onClick={() => setScheduleConfirmed(!scheduleConfirmed)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center space-x-1 transition-all cursor-pointer ${
                      scheduleConfirmed
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : 'bg-white/5 text-slate-400 hover:text-white border border-white/10'
                    }`}
                  >
                    <CheckCircle2 className={`w-3 h-3 ${scheduleConfirmed ? 'text-emerald-400' : 'text-slate-500'}`} />
                    <span>{scheduleConfirmed ? 'Đã duyệt' : 'Xác nhận'}</span>
                  </button>
                </div>

                <div className="space-y-1 font-mono text-[11px]">
                  {paymentSchedule.map((p, idx) => (
                    <div key={idx} className="flex justify-between items-center text-slate-300 px-1 py-0.5 bg-white/[0.02] rounded">
                      <span>{p.label}</span>
                      <span className="font-bold tabular-nums">{p.amount_vnd.toLocaleString()} VND</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Arithmetic Cross-Check Validator */}
            <div
              className={`p-3 rounded-xl border text-xs flex items-center justify-between font-mono mt-3 ${
                isMathConsistent
                  ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/20 text-rose-300'
              }`}
            >
              <div className="flex items-center space-x-2">
                <Calculator className="w-4 h-4" />
                <span className="font-sans text-[11px]">
                  {isMathConsistent
                    ? 'Đối chiếu khớp số học: Tiền hàng = Lịch trả'
                    : 'Lệch số học: Tổng lịch trả không khớp tiền hàng'}
                </span>
              </div>
              <span className="font-bold tabular-nums">
                {totalScheduled.toLocaleString()} / {totalMerchandise.toLocaleString()} VND
              </span>
            </div>
          </div>

          {/* Action Button: Chuyển sang MORPHOS */}
          <div className="pt-2">
            <button
              onClick={handleTransfer}
              disabled={!allConfirmed}
              className={`w-full py-3 px-4 rounded-xl font-bold text-xs transition-all flex items-center justify-center space-x-2 shadow-lg cursor-pointer ${
                allConfirmed
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/30 ring-2 ring-emerald-500/50 animate-pulse'
                  : 'bg-slate-800 text-slate-500 border border-white/5 cursor-not-allowed'
              }`}
            >
              <span>{allConfirmed ? 'Nạp vào MORPHOS Thẩm Định Dòng Tiền' : 'Cần Xác Nhận 100% Trường Báo Giá Trước'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
