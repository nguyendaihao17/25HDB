import React, { useState } from 'react';
import { api } from '../../services/api';
import { QuoteExtractionResponse, QuoteCrossCheckResult } from '../../types';

interface SplitQuoteExtractorProps {
  onQuoteConfirmed?: (confirmedQuoteData: any) => void;
}

const DEFAULT_SAMPLE_QUOTE = `BÁO GIÁ NHẬP HÀNG BAO BÌ TMĐT
Kính gửi: Công ty TNHH Startup Việt
Nhà cung cấp: Xưởng Bao Bì Nam Sài Gòn
Mã SP: BOX-CARTON-01
Sản phẩm: Hộp bao bì carton đóng gói TMĐT
Số lượng đặt: 1.000 hộp
MOQ: 1.000 hộp
Đơn giá: 65.000 VND
Hiệu lực báo giá: ngày 7
Đợt 1 Ngày 0: thanh toán 35.000.000 VND
Đợt 2 Ngày 14: thanh toán 30.000.000 VND

Ghi chú: Giá chưa bao gồm thuế VAT và phí vận chuyển.`;

export const SplitQuoteExtractor: React.FC<SplitQuoteExtractorProps> = ({ onQuoteConfirmed }) => {
  const [rawText, setRawText] = useState<string>(DEFAULT_SAMPLE_QUOTE);
  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  const [maskPii, setMaskPii] = useState<boolean>(true);
  const [extractionResult, setExtractionResult] = useState<QuoteExtractionResponse | null>(null);

  // Trạng thái người dùng chỉnh sửa và xác nhận từng trường
  const [editableFields, setEditableFields] = useState<Record<string, { value: any; confirmed: boolean }>>({
    sku: { value: 'BOX-CARTON-01', confirmed: false },
    product_name: { value: 'Hộp bao bì carton đóng gói TMĐT', confirmed: false },
    quantity: { value: 1000, confirmed: false },
    unit: { value: 'hộp', confirmed: false },
    moq: { value: 1000, confirmed: false },
    base_unit_price_vnd: { value: 65000, confirmed: false },
    quote_valid_until_day: { value: 7, confirmed: false },
  });

  const [paymentSchedule, setPaymentSchedule] = useState<Array<{ day: number; amount_vnd: number; label: string }>>([
    { day: 0, amount_vnd: 35000000, label: 'Đợt 1 Ngày 0' },
    { day: 14, amount_vnd: 30000000, label: 'Đợt 2 Ngày 14' },
  ]);
  const [scheduleConfirmed, setScheduleConfirmed] = useState<boolean>(false);

  const [crossCheck, setCrossCheck] = useState<QuoteCrossCheckResult | null>(null);

  const handleExtract = async () => {
    setIsExtracting(true);
    try {
      const textToSend = maskPii
        ? rawText.replace(/Công ty TNHH [^\n]+/g, '[DOANH_NGHIỆP_ĐÃ_CHE]')
        : rawText;
      const res = await api.extractQuote(textToSend);
      setExtractionResult(res);

      // Cập nhật trường có thể chỉnh sửa
      const newFields: Record<string, { value: any; confirmed: boolean }> = {};
      Object.keys(res.fields).forEach((k) => {
        newFields[k] = {
          value: res.fields[k].value,
          confirmed: false, // Bắt buộc người dùng tự tích
        };
      });
      setEditableFields(newFields);

      if (res.fields.payment_schedule && Array.isArray(res.fields.payment_schedule.value)) {
        setPaymentSchedule(res.fields.payment_schedule.value);
      }

      // Kiểm tra chéo số học
      if (res.cross_check) {
        setCrossCheck(res.cross_check);
      }
    } catch (err: any) {
      alert(`Lỗi trích xuất: ${err.message}`);
    } finally {
      setIsExtracting(false);
    }
  };

  const handleToggleConfirmField = (fieldKey: string) => {
    setEditableFields((prev) => ({
      ...prev,
      [fieldKey]: {
        ...prev[fieldKey],
        confirmed: !prev[fieldKey]?.confirmed,
      },
    }));
  };

  const allConfirmed =
    Object.keys(editableFields).length > 0 &&
    Object.values(editableFields).every((f) => f.confirmed) &&
    scheduleConfirmed;

  const handleTransferToMorphos = () => {
    if (!allConfirmed) {
      alert('Vui lòng tích xác nhận đầy đủ tất cả các trường báo giá trước khi chuyển sang MORPHOS.');
      return;
    }
    const transferPayload = {
      sku: editableFields.sku?.value,
      product_name: editableFields.product_name?.value,
      quantity: Number(editableFields.quantity?.value),
      unit: editableFields.unit?.value || 'hộp',
      moq: Number(editableFields.moq?.value),
      base_unit_price_vnd: Number(editableFields.base_unit_price_vnd?.value),
      quote_valid_until_day: Number(editableFields.quote_valid_until_day?.value),
      payment_schedule: paymentSchedule,
      all_required_fields_confirmed: true,
      unconfirmed_field_names: [],
    };
    if (onQuoteConfirmed) {
      onQuoteConfirmed(transferPayload);
    }
    alert('Đã xác nhận thành công! Dữ liệu sẵn sàng nạp vào Động cơ MORPHOS.');
  };

  return (
    <div className="space-y-6">
      {/* Top Banner: Rules & Privacy Toggle */}
      <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-2">
            <span>📋</span>
            <span>Chức Năng Đọc Báo Giá & Cơ Chế Xác Nhận Của Con Người (Human-In-The-Loop)</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Mọi trường AI trích xuất chỉ là ĐỀ XUẤT (confirmed=False). Người dùng bắt buộc phải soát xét và tích xác nhận từng trường trước khi đưa vào tính dòng tiền.
          </p>
        </div>

        <div className="flex items-center space-x-2 bg-slate-50 px-3 py-1.5 rounded-md border border-slate-200">
          <input
            type="checkbox"
            id="maskPiiToggle"
            checked={maskPii}
            onChange={(e) => setMaskPii(e.target.checked)}
            className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
          />
          <label htmlFor="maskPiiToggle" className="text-xs text-slate-700 font-medium cursor-pointer select-none">
            🔒 Che PII / Ẩn danh tên công ty trước khi gửi
          </label>
        </div>
      </div>

      {/* Security Warning (OWASP LLM01) */}
      {extractionResult && extractionResult.security_warnings.length > 0 && (
        <div className="p-3 bg-rose-50 border border-rose-300 rounded-md text-xs text-rose-800 space-y-1">
          <div className="font-bold flex items-center space-x-1">
            <span>🛡️</span>
            <span>CẢNH BÁO AN NINH PROMPT INJECTION (OWASP LLM01:2025):</span>
          </div>
          {extractionResult.security_warnings.map((w, idx) => (
            <div key={idx}>- {w}</div>
          ))}
          <div className="text-[11px] text-rose-600 mt-1">
            Hệ thống đã cách ly văn bản độc hại, coi đây là dữ liệu thuần và giữ cờ xác nhận = False.
          </div>
        </div>
      )}

      {/* Cross Validator Warning Banner */}
      {crossCheck && (
        <div
          className={`p-3 rounded-md text-xs border ${
            crossCheck.is_consistent
              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
              : 'bg-amber-50 border-amber-300 text-amber-800'
          }`}
        >
          <div className="font-bold flex items-center space-x-1">
            <span>{crossCheck.is_consistent ? '✅' : '⚠️'}</span>
            <span>QuoteCrossValidator: {crossCheck.is_consistent ? 'Số học Khớp Hoàn Toàn' : 'Phát Hiện Chênh Lệch Số Học'}</span>
          </div>
          <div>{crossCheck.detail}</div>
        </div>
      )}

      {/* Split-Screen UI */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Screen: Original Raw Quote Text */}
        <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-bold text-slate-700 uppercase">1. Văn Bản Báo Giá Gốc (Source Snippet)</h3>
            <button
              onClick={handleExtract}
              disabled={isExtracting}
              className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded shadow-xs transition-colors"
            >
              {isExtracting ? 'Đang trích xuất...' : 'Trích Xuất Bằng AI'}
            </button>
          </div>
          <textarea
            rows={15}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            className="w-full flex-1 p-3 border border-slate-200 rounded-md font-mono text-xs text-slate-800 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500 leading-relaxed"
            placeholder="Dán văn bản báo giá vào đây..."
          />
        </div>

        {/* Right Screen: Editable & Confirmed Fields */}
        <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h3 className="text-xs font-bold text-slate-700 uppercase">2. Bảng Soát Xét & Xác Nhận Từng Trường</h3>
            <span className="text-[11px] text-slate-400">
              {allConfirmed ? 'Đã xác nhận đầy đủ ✅' : 'Chưa xác nhận đủ ⚠️'}
            </span>
          </div>

          <div className="space-y-3 flex-1 overflow-y-auto max-h-[420px] pr-1">
            {/* SKU */}
            <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded border border-slate-200 text-xs">
              <div className="flex-1 mr-3">
                <label className="text-[11px] font-bold text-slate-600 block">Mã SKU</label>
                <input
                  type="text"
                  value={editableFields.sku?.value || ''}
                  onChange={(e) =>
                    setEditableFields((prev) => ({
                      ...prev,
                      sku: { ...prev.sku, value: e.target.value },
                    }))
                  }
                  className="mt-0.5 px-2 py-1 w-full border border-slate-300 rounded font-mono text-xs"
                />
              </div>
              <label className="flex items-center space-x-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editableFields.sku?.confirmed || false}
                  onChange={() => handleToggleConfirmField('sku')}
                  className="rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span className="text-[11px] font-semibold text-slate-700">Xác nhận</span>
              </label>
            </div>

            {/* Product Name */}
            <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded border border-slate-200 text-xs">
              <div className="flex-1 mr-3">
                <label className="text-[11px] font-bold text-slate-600 block">Tên Sản Phẩm</label>
                <input
                  type="text"
                  value={editableFields.product_name?.value || ''}
                  onChange={(e) =>
                    setEditableFields((prev) => ({
                      ...prev,
                      product_name: { ...prev.product_name, value: e.target.value },
                    }))
                  }
                  className="mt-0.5 px-2 py-1 w-full border border-slate-300 rounded text-xs"
                />
              </div>
              <label className="flex items-center space-x-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editableFields.product_name?.confirmed || false}
                  onChange={() => handleToggleConfirmField('product_name')}
                  className="rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span className="text-[11px] font-semibold text-slate-700">Xác nhận</span>
              </label>
            </div>

            {/* Quantity & MOQ */}
            <div className="grid grid-cols-2 gap-2">
              <div className="p-2.5 bg-slate-50 rounded border border-slate-200 text-xs">
                <label className="text-[11px] font-bold text-slate-600 block">Số Lượng Đặt</label>
                <input
                  type="number"
                  value={editableFields.quantity?.value || 0}
                  onChange={(e) =>
                    setEditableFields((prev) => ({
                      ...prev,
                      quantity: { ...prev.quantity, value: parseInt(e.target.value) || 0 },
                    }))
                  }
                  className="mt-0.5 px-2 py-1 w-full border border-slate-300 rounded text-xs font-mono tabular-nums"
                />
                <label className="flex items-center space-x-1 mt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editableFields.quantity?.confirmed || false}
                    onChange={() => handleToggleConfirmField('quantity')}
                    className="rounded text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="text-[10px] font-semibold text-slate-700">Xác nhận SL</span>
                </label>
              </div>

              <div className="p-2.5 bg-slate-50 rounded border border-slate-200 text-xs">
                <label className="text-[11px] font-bold text-slate-600 block">MOQ (Tối thiểu)</label>
                <input
                  type="number"
                  value={editableFields.moq?.value || 0}
                  onChange={(e) =>
                    setEditableFields((prev) => ({
                      ...prev,
                      moq: { ...prev.moq, value: parseInt(e.target.value) || 0 },
                    }))
                  }
                  className="mt-0.5 px-2 py-1 w-full border border-slate-300 rounded text-xs font-mono tabular-nums"
                />
                <label className="flex items-center space-x-1 mt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editableFields.moq?.confirmed || false}
                    onChange={() => handleToggleConfirmField('moq')}
                    className="rounded text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="text-[10px] font-semibold text-slate-700">Xác nhận MOQ</span>
                </label>
              </div>
            </div>

            {/* Unit Price */}
            <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded border border-slate-200 text-xs">
              <div className="flex-1 mr-3">
                <label className="text-[11px] font-bold text-slate-600 block">Đơn Giá (VND nguyên đồng)</label>
                <input
                  type="number"
                  value={editableFields.base_unit_price_vnd?.value || 0}
                  onChange={(e) =>
                    setEditableFields((prev) => ({
                      ...prev,
                      base_unit_price_vnd: { ...prev.base_unit_price_vnd, value: parseInt(e.target.value) || 0 },
                    }))
                  }
                  className="mt-0.5 px-2 py-1 w-full border border-slate-300 rounded text-xs font-mono tabular-nums"
                />
              </div>
              <label className="flex items-center space-x-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editableFields.base_unit_price_vnd?.confirmed || false}
                  onChange={() => handleToggleConfirmField('base_unit_price_vnd')}
                  className="rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span className="text-[11px] font-semibold text-slate-700">Xác nhận Giá</span>
              </label>
            </div>

            {/* Validity Day */}
            <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded border border-slate-200 text-xs">
              <div className="flex-1 mr-3">
                <label className="text-[11px] font-bold text-slate-600 block">Hạn Báo Giá (Ngày)</label>
                <input
                  type="number"
                  value={editableFields.quote_valid_until_day?.value || 0}
                  onChange={(e) =>
                    setEditableFields((prev) => ({
                      ...prev,
                      quote_valid_until_day: { ...prev.quote_valid_until_day, value: parseInt(e.target.value) || 0 },
                    }))
                  }
                  className="mt-0.5 px-2 py-1 w-full border border-slate-300 rounded text-xs font-mono tabular-nums"
                />
              </div>
              <label className="flex items-center space-x-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editableFields.quote_valid_until_day?.confirmed || false}
                  onChange={() => handleToggleConfirmField('quote_valid_until_day')}
                  className="rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span className="text-[11px] font-semibold text-slate-700">Xác nhận Hạn</span>
              </label>
            </div>

            {/* Payment Schedule */}
            <div className="p-2.5 bg-slate-50 rounded border border-slate-200 text-xs">
              <div className="flex items-center justify-between mb-1">
                <span className="font-bold text-slate-600 text-[11px]">Lịch Thanh Toán ({paymentSchedule.length} đợt)</span>
                <label className="flex items-center space-x-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={scheduleConfirmed}
                    onChange={(e) => setScheduleConfirmed(e.target.checked)}
                    className="rounded text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="text-[10px] font-semibold text-slate-700">Xác nhận Lịch trả</span>
                </label>
              </div>
              <div className="space-y-1">
                {paymentSchedule.map((item, idx) => (
                  <div key={idx} className="flex justify-between text-[11px] font-mono text-slate-700">
                    <span>Ngày {item.day}: {item.label}</span>
                    <span className="font-bold">{item.amount_vnd.toLocaleString()} VND</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Action button */}
          <button
            onClick={handleTransferToMorphos}
            disabled={!allConfirmed}
            className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-md shadow-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {allConfirmed
              ? 'Chuyển Dữ Liệu Đã Xác Nhận Sang Động Cơ MORPHOS ➔'
              : 'Hãy tích xác nhận tất cả các trường để tiếp tục'}
          </button>
        </div>
      </div>
    </div>
  );
};
