import React, { useState } from 'react';
import { ExtractedQuote, MorphosResult } from '../types';
import { api } from '../services/api';

export const MorphosTab: React.FC = () => {
  // Quote extraction state
  const [rawQuoteText, setRawQuoteText] = useState(
    `BÁO GIÁ THIẾT BỊ ĐIỆN TỬ GIA DỤNG
Nhà cung cấp: Shenzhen Smart Tech Co., Ltd
Sản phẩm: Robot hút bụi lau nhà Model X8
Đơn giá xuất xưởng: 1,850,000 VND / chiếc
Số lượng đặt tối thiểu (MOQ): 500 chiếc
Thời gian sản xuất & giao hàng (Lead time): 25 ngày
Điều khoản thanh toán: Đặt cọc 30%, thanh toán 70% còn lại khi hàng cập cảng Cát Lái
Hiệu lực báo giá: 30 ngày kể từ ngày 01/11/2026`
  );
  const [extractedQuote, setExtractedQuote] = useState<ExtractedQuote | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isQuoteConfirmed, setIsQuoteConfirmed] = useState(false);

  // Simulation form inputs
  const [unitPrice, setUnitPrice] = useState<number>(1850000);
  const [orderQuantity, setOrderQuantity] = useState<number>(500);
  const [sellingPrice, setSellingPrice] = useState<number>(2790000);
  const [leadTime, setLeadTime] = useState<number>(25);
  const [dailyDemand, setDailyDemand] = useState<number>(15);
  const [operatingCash, setOperatingCash] = useState<number>(600000000);
  const [paymentTerms, setPaymentTerms] = useState<string>('30/70');

  // Simulation results
  const [isSimulating, setIsSimulating] = useState(false);
  const [simResult, setSimResult] = useState<MorphosResult | null>(null);
  const [simError, setSimError] = useState<string | null>(null);

  const handleExtractQuote = async () => {
    setIsExtracting(true);
    try {
      const q = await api.extractQuote(rawQuoteText);
      setExtractedQuote(q);
      setIsQuoteConfirmed(false); // Reset confirmation
      if (q.unit_price_vnd?.value) setUnitPrice(Number(q.unit_price_vnd.value));
      if (q.moq?.value) setOrderQuantity(Number(q.moq.value));
      if (q.lead_time_days?.value) setLeadTime(Number(q.lead_time_days.value));
      if (q.payment_terms?.value) setPaymentTerms(String(q.payment_terms.value));
    } catch (e: any) {
      alert('Không thể trích xuất báo giá: ' + e.message);
    } finally {
      setIsExtracting(false);
    }
  };

  const handleRunSimulation = async () => {
    setIsSimulating(true);
    setSimError(null);
    try {
      const res = await api.evaluateMorphos({
        unit_price_vnd: Math.round(Number(unitPrice)),
        order_quantity: Math.round(Number(orderQuantity)),
        selling_price_vnd: Math.round(Number(sellingPrice)),
        lead_time_days: Math.round(Number(leadTime)),
        daily_demand: Math.round(Number(dailyDemand)),
        payment_terms: paymentTerms,
        operating_cash_vnd: Math.round(Number(operatingCash)),
        quote_confirmed: isQuoteConfirmed,
      });
      setSimResult(res);
    } catch (e: any) {
      setSimError(e.message || 'Lỗi mô phỏng');
    } finally {
      setIsSimulating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Intro Box */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
        <h2 className="text-lg font-bold text-slate-900">
          Engine MORPHOS — Đánh Giá Khả Thi Tài Chính & Dòng Tiền (VND nguyên)
        </h2>
        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
          Độc lập hoàn toàn với suy đoán của AI. Toàn bộ tính toán được thực thi bằng mã nguồn xác định (deterministic code),
          tuân thủ quy tắc <strong>"trả tiền trước khi nhận hàng trong ngày"</strong>, tính chi phí vốn tín dụng thương mại ẩn và yêu cầu con người xác nhận dữ liệu.
        </p>
      </div>

      {/* Step 1: Quote Extraction & Human Confirmation */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center text-xs">
              1
            </span>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Trích xuất & Xác nhận Báo giá (Human-in-the-Loop)
            </h3>
          </div>
          <button
            onClick={handleExtractQuote}
            disabled={isExtracting}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
          >
            {isExtracting ? 'Đang trích xuất...' : 'Trích xuất thông số'}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Text Area */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Dán nội dung báo giá từ nhà cung cấp:
            </label>
            <textarea
              rows={7}
              className="w-full text-xs font-mono p-3 border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-500 leading-relaxed"
              value={rawQuoteText}
              onChange={(e) => setRawQuoteText(e.target.value)}
            />
          </div>

          {/* Extracted Fields Checklist */}
          <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 flex flex-col justify-between">
            <div className="space-y-2.5 text-xs">
              <div className="font-semibold text-slate-800 text-[11px] uppercase tracking-wider">
                Kết quả trích xuất & Bằng chứng gốc:
              </div>

              {extractedQuote ? (
                <div className="space-y-1.5 text-slate-700">
                  <div className="flex justify-between border-b border-slate-200 py-1">
                    <span className="text-slate-500">Nhà cung cấp:</span>
                    <span className="font-medium">{extractedQuote.supplier_name || 'N/A'}</span>
                  </div>
                  <div className="flex justify-between border-b border-slate-200 py-1">
                    <span className="text-slate-500">Đơn giá:</span>
                    <span className="font-semibold text-emerald-700">
                      {extractedQuote.unit_price_vnd?.value?.toLocaleString() || unitPrice.toLocaleString()} VND
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-slate-200 py-1">
                    <span className="text-slate-500">MOQ tối thiểu:</span>
                    <span className="font-medium">
                      {extractedQuote.moq?.value || orderQuantity} chiếc
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-slate-200 py-1">
                    <span className="text-slate-500">Lead time giao hàng:</span>
                    <span className="font-medium">
                      {extractedQuote.lead_time_days?.value || leadTime} ngày
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-500">Điều khoản thanh toán:</span>
                    <span className="font-medium">
                      {extractedQuote.payment_terms?.value || paymentTerms}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-slate-400 text-xs italic py-4">
                  Nhấn "Trích xuất thông số" để tự động nhận dạng các chỉ tiêu từ văn bản báo giá.
                </p>
              )}
            </div>

            {/* MANDATORY HUMAN CONFIRMATION CHECKBOX */}
            <div className="mt-4 pt-3 border-t border-slate-200">
              <label className="flex items-start gap-2 cursor-pointer bg-white p-2.5 rounded border border-slate-300 hover:border-emerald-500 transition-colors">
                <input
                  type="checkbox"
                  checked={isQuoteConfirmed}
                  onChange={(e) => setIsQuoteConfirmed(e.target.checked)}
                  className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                />
                <span className="text-xs text-slate-800 font-medium">
                  <strong>Tôi xác nhận dữ liệu:</strong> Đã kiểm tra số liệu báo giá đối chiếu với hợp đồng thực tế. 
                  (Nếu không tick, MORPHOS sẽ từ chối với trạng thái <code>DATA_INCOMPLETE</code>).
                </span>
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Step 2: Simulation Parameters Form */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-200 mb-4">
          <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center text-xs">
            2
          </span>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
            Thông số Mô phỏng Dòng tiền
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <label className="block text-slate-600 font-medium mb-1">Đơn giá nhập (VND):</label>
            <input
              type="number"
              className="w-full p-2 border border-slate-300 rounded focus:outline-none focus:border-emerald-500 font-semibold"
              value={unitPrice}
              onChange={(e) => setUnitPrice(Number(e.target.value))}
            />
          </div>

          <div>
            <label className="block text-slate-600 font-medium mb-1">Số lượng đặt hàng (Chiếc):</label>
            <input
              type="number"
              className="w-full p-2 border border-slate-300 rounded focus:outline-none focus:border-emerald-500 font-semibold"
              value={orderQuantity}
              onChange={(e) => setOrderQuantity(Number(e.target.value))}
            />
          </div>

          <div>
            <label className="block text-slate-600 font-medium mb-1">Giá bán lẻ dự kiến (VND):</label>
            <input
              type="number"
              className="w-full p-2 border border-slate-300 rounded focus:outline-none focus:border-emerald-500 font-semibold text-emerald-700"
              value={sellingPrice}
              onChange={(e) => setSellingPrice(Number(e.target.value))}
            />
          </div>

          <div>
            <label className="block text-slate-600 font-medium mb-1">Tiêu thụ dự kiến (Chiếc/ngày):</label>
            <input
              type="number"
              className="w-full p-2 border border-slate-300 rounded focus:outline-none focus:border-emerald-500 font-semibold"
              value={dailyDemand}
              onChange={(e) => setDailyDemand(Number(e.target.value))}
            />
          </div>

          <div>
            <label className="block text-slate-600 font-medium mb-1">Lead time (Ngày):</label>
            <input
              type="number"
              className="w-full p-2 border border-slate-300 rounded focus:outline-none focus:border-emerald-500 font-semibold"
              value={leadTime}
              onChange={(e) => setLeadTime(Number(e.target.value))}
            />
          </div>

          <div>
            <label className="block text-slate-600 font-medium mb-1">Vốn lưu động sẵn có (VND):</label>
            <input
              type="number"
              className="w-full p-2 border border-slate-300 rounded focus:outline-none focus:border-emerald-500 font-semibold text-blue-700"
              value={operatingCash}
              onChange={(e) => setOperatingCash(Number(e.target.value))}
            />
          </div>

          <div>
            <label className="block text-slate-600 font-medium mb-1">Điều khoản thanh toán:</label>
            <select
              className="w-full p-2 border border-slate-300 rounded focus:outline-none focus:border-emerald-500 font-medium cursor-pointer"
              value={paymentTerms}
              onChange={(e) => setPaymentTerms(e.target.value)}
            >
              <option value="30/70">Đặt cọc 30% / Nhận hàng 70%</option>
              <option value="100% trước">100% Trả trước (Tiền mặt)</option>
              <option value="Net 0 COD">Net 0 (Thanh toán khi nhận)</option>
              <option value="Net 30">Net 30 (Trả chậm 30 ngày)</option>
            </select>
          </div>

          <div className="flex items-end">
            <button
              onClick={handleRunSimulation}
              disabled={isSimulating}
              className="w-full py-2 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded transition-colors cursor-pointer shadow-xs"
            >
              {isSimulating ? 'Đang chạy tính toán...' : 'Chạy Mô phỏng MORPHOS'}
            </button>
          </div>
        </div>
      </div>

      {/* Step 3: Simulation Output */}
      {simError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 p-4 rounded-xl text-xs">
          {simError}
        </div>
      )}

      {simResult && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
            <div>
              <div className="text-xs uppercase font-bold text-slate-400">Kết quả đánh giá MORPHOS</div>
              <div className="flex items-center gap-3 mt-1">
                {simResult.status === 'CONDITIONAL' && (
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                    CONDITIONAL — Khả thi có điều kiện
                  </span>
                )}
                {simResult.status === 'REJECTED' && (
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-300">
                    REJECTED — Không khả thi / Thâm hụt vốn
                  </span>
                )}
                {simResult.status === 'DATA_INCOMPLETE' && (
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
                    DATA_INCOMPLETE — Thiếu xác nhận người dùng
                  </span>
                )}
              </div>
            </div>

            <div className="text-right">
              <span className="text-[11px] text-slate-400">Thời gian chạy mô phỏng:</span>
              <p className="text-xs font-mono text-slate-600">Động cơ số nguyên VND</p>
            </div>
          </div>

          {/* Metric Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200">
              <span className="text-[11px] text-slate-500 font-medium">Tổng vốn hàng (COGS):</span>
              <p className="text-sm font-bold text-slate-900 mt-1">
                {simResult.total_cogs.toLocaleString()} VND
              </p>
            </div>

            <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200">
              <span className="text-[11px] text-slate-500 font-medium">Lợi nhuận gộp ước tính:</span>
              <p className="text-sm font-bold text-emerald-600 mt-1">
                {simResult.expected_profit.toLocaleString()} VND ({simResult.gross_margin_pct}%)
              </p>
            </div>

            <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200">
              <span className="text-[11px] text-slate-500 font-medium">Vốn tối thiểu cần có:</span>
              <p className="text-sm font-bold text-slate-900 mt-1">
                {simResult.min_cash_required.toLocaleString()} VND
              </p>
            </div>

            <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200">
              <span className="text-[11px] text-slate-500 font-medium">Thâm hụt vốn lưu động:</span>
              <p className={`text-sm font-bold mt-1 ${simResult.cash_deficit > 0 ? 'text-rose-600' : 'text-slate-700'}`}>
                {simResult.cash_deficit > 0 ? `-${simResult.cash_deficit.toLocaleString()} VND` : '0 VND (Đủ vốn)'}
              </p>
            </div>
          </div>

          {/* Explanation & Actionable Conditions */}
          <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 text-xs space-y-2">
            <div className="font-semibold text-slate-800">Phân tích chi tiết:</div>
            <p className="text-slate-600 leading-relaxed">{simResult.explanation}</p>

            {simResult.conditions && simResult.conditions.length > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-200">
                <div className="font-semibold text-slate-800 mb-1.5">Điều kiện cần thương lượng / xác minh:</div>
                <ul className="list-disc pl-4 space-y-1 text-slate-600">
                  {simResult.conditions.map((cond, idx) => (
                    <li key={idx}>{cond}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Cashflow Timeline Table */}
          {simResult.cashflow_timeline && simResult.cashflow_timeline.length > 0 && (
            <div className="overflow-x-auto">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                Biểu đồ biến động dòng tiền theo ngày (Cashflow Timeline)
              </h4>
              <table className="w-full text-left text-xs border border-slate-200 rounded-lg overflow-hidden">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3 font-semibold">Ngày (T+)</th>
                    <th className="py-2 px-3 font-semibold">Diễn giải sự kiện</th>
                    <th className="py-2 px-3 font-semibold text-right">Dòng tiền vào</th>
                    <th className="py-2 px-3 font-semibold text-right">Dòng tiền ra</th>
                    <th className="py-2 px-3 font-semibold text-right">Thay đổi ròng</th>
                    <th className="py-2 px-3 font-semibold text-right">Số dư cuối kỳ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {simResult.cashflow_timeline.map((item, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono font-medium text-slate-800">Ngày {item.day}</td>
                      <td className="py-2.5 px-3 text-slate-600">{item.description}</td>
                      <td className="py-2.5 px-3 text-right text-emerald-600 font-mono">
                        {item.cash_inflow > 0 ? `+${item.cash_inflow.toLocaleString()}` : '-'}
                      </td>
                      <td className="py-2.5 px-3 text-right text-rose-600 font-mono">
                        {item.cash_outflow > 0 ? `-${item.cash_outflow.toLocaleString()}` : '-'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold">
                        {item.net_change > 0 ? `+${item.net_change.toLocaleString()}` : item.net_change.toLocaleString()}
                      </td>
                      <td className={`py-2.5 px-3 text-right font-mono font-bold ${item.closing_balance < 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                        {item.closing_balance.toLocaleString()} VND
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
