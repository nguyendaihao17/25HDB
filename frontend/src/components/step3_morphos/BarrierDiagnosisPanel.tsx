import React, { useState } from 'react';
import { api } from '../../services/api';
import { MorphosEvaluationResponse, CounterfactualResult } from '../../types';

interface BarrierDiagnosisPanelProps {
  morphosResponse: MorphosEvaluationResponse | null;
  rawPlanRequest: any;
}

export const BarrierDiagnosisPanel: React.FC<BarrierDiagnosisPanelProps> = ({
  morphosResponse,
  rawPlanRequest,
}) => {
  const [counterfactual, setCounterfactual] = useState<CounterfactualResult | null>(null);
  const [isSolving, setIsSolving] = useState(false);

  if (!morphosResponse) return null;

  const handleComputeCounterfactual = async () => {
    setIsSolving(true);
    try {
      const res = await api.getCounterfactual(rawPlanRequest);
      setCounterfactual(res);
    } catch (e: any) {
      alert(`Lỗi tính đòn bẩy phản thực: ${e.message}`);
    } finally {
      setIsSolving(false);
    }
  };

  const isRejected = morphosResponse.status === 'REJECTED';
  const isConditional = morphosResponse.status === 'CONDITIONAL';

  return (
    <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-sm space-y-5">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-2">
            <span>🩺</span>
            <span>Chẩn Đoán Rào Cản & Đòn Bẩy Điều Chỉnh Phản Thực (Counterfactual Levers)</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Khi phát hiện vi phạm hoặc thâm hụt tiền mặt, hệ thống tự động giải toán 4 đòn bẩy cụ thể để tháo gỡ rào cản.
          </p>
        </div>

        <button
          onClick={handleComputeCounterfactual}
          disabled={isSolving}
          className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-md shadow-xs transition-colors"
        >
          {isSolving ? 'Đang giải toán...' : 'Tính Toán 4 Đòn Bẩy Điều Chỉnh'}
        </button>
      </div>

      {/* Rào cản vi phạm */}
      {isRejected && (
        <div className="p-3.5 bg-rose-50 border border-rose-300 rounded-md text-xs space-y-2">
          <div className="font-bold text-rose-800 flex items-center space-x-1.5">
            <span>❌</span>
            <span>RÀO CẢN VI PHẠM (TRẠNG THÁI REJECTED):</span>
          </div>
          <ul className="list-disc pl-5 space-y-1 text-rose-700">
            {morphosResponse.violations.map((v, idx) => (
              <li key={idx}>{v}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Điều kiện giả định */}
      {isConditional && (
        <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-md text-xs space-y-2">
          <div className="font-bold text-amber-800 flex items-center space-x-1.5">
            <span>⚠️</span>
            <span>CÁC ĐIỀU KIỆN RÀNG BUỘC (TRẠNG THÁI CONDITIONAL):</span>
          </div>
          <ul className="list-disc pl-5 space-y-1 text-amber-700">
            {morphosResponse.conditional_notes.map((c, idx) => (
              <li key={idx}>{c}</li>
            ))}
          </ul>
        </div>
      )}

      {/* 4 Đòn Bẩy Phản Thực */}
      {counterfactual && (
        <div className="mt-4 space-y-3">
          <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wide">
            Kết Quả 4 Đòn Bẩy Điều Chỉnh Cụ Thể (Counterfactual Solvers):
          </h4>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Đòn bẩy 1 */}
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md text-xs">
              <div className="font-bold text-slate-800 flex items-center space-x-1 mb-1">
                <span>1️⃣</span>
                <span>Mức Trả Đợt 1 Tối Đa (Ngày 0)</span>
              </div>
              <div className="text-lg font-bold text-emerald-700 font-mono tabular-nums">
                {counterfactual.max_day0_payment_vnd !== undefined
                  ? `${counterfactual.max_day0_payment_vnd.toLocaleString()} VND`
                  : 'N/A'}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Số tiền đợt 1 trả tối đa mà không làm số dư rơi xuống dưới ngưỡng an toàn.
              </p>
            </div>

            {/* Đòn bẩy 2 */}
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md text-xs">
              <div className="font-bold text-slate-800 flex items-center space-x-1 mb-1">
                <span>2️⃣</span>
                <span>Ngày Sớm Nhất Trả Đợt 2 An Toàn</span>
              </div>
              <div className="text-lg font-bold text-emerald-700 font-mono tabular-nums">
                {counterfactual.earliest_safe_batch2_day !== null && counterfactual.earliest_safe_batch2_day !== undefined
                  ? `Từ Ngày ${counterfactual.earliest_safe_batch2_day}`
                  : 'Chưa đủ dòng thu'}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Lùi lịch thanh toán đợt 2 đến ngày này để chờ dòng tiền thu bán hàng về tích lũy đủ.
              </p>
            </div>

            {/* Đòn bẩy 3 */}
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md text-xs">
              <div className="font-bold text-slate-800 flex items-center space-x-1 mb-1">
                <span>3️⃣</span>
                <span>Dòng Thu Bổ Sung Cần Thiết</span>
              </div>
              <div className="text-lg font-bold text-rose-700 font-mono tabular-nums">
                {counterfactual.min_required_inflow_vnd
                  ? `+${counterfactual.min_required_inflow_vnd.toLocaleString()} VND`
                  : '0 VND (Không thâm hụt)'}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Mức tiền mặt cần thu thêm hoặc ứng trước để xóa bỏ toàn bộ mốc âm quỹ.
              </p>
            </div>

            {/* Đòn bẩy 4 */}
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md text-xs">
              <div className="font-bold text-slate-800 flex items-center space-x-1 mb-1">
                <span>4️⃣</span>
                <span>Số Lượng Tự Mua Tối Đa</span>
              </div>
              <div className="text-lg font-bold text-emerald-700 font-mono tabular-nums">
                {counterfactual.max_affordable_qty !== null && counterfactual.max_affordable_qty !== undefined
                  ? `${counterfactual.max_affordable_qty.toLocaleString()} hộp`
                  : 'N/A'}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Số lượng đặt tối đa doanh nghiệp đủ tiền tự nhập mà không vi phạm ngưỡng tiền mặt.
              </p>
            </div>
          </div>

          {/* Chi tiết từng phương án đòn bẩy định lượng (ADJ-01 -> ADJ-04) */}
          {counterfactual.recommended_adjustments && counterfactual.recommended_adjustments.length > 0 && (
            <div className="space-y-2.5 pt-2">
              <div className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-1.5">
                <span>🎯</span>
                <span>Phương án tháo gỡ rào cản định lượng ({counterfactual.adjustments_count || counterfactual.recommended_adjustments.length} phương án):</span>
              </div>
              <div className="space-y-2">
                {counterfactual.recommended_adjustments.map((adj) => (
                  <div
                    key={adj.option_id}
                    className="p-3 bg-white border border-slate-200 rounded-md shadow-xs hover:border-slate-300 transition-colors text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <span className="px-2 py-0.5 bg-slate-900 text-white font-mono font-bold text-[10px] rounded">
                          {adj.option_id}
                        </span>
                        <span className="font-semibold text-slate-800">
                          {adj.lever === 'RESTRUCTURE_PAYMENT_SCHEDULE' && 'Lùi Lịch Thanh Toán Đợt Chi'}
                          {adj.lever === 'ACCELERATE_RECEIVABLES' && 'Đôn Đốc Thu Hồi Nợ / Dòng Tiền Vào'}
                          {adj.lever === 'ADJUST_ORDER_QTY_OR_MOQ' && 'Điều Chỉnh Quy Mô Đơn Hàng / Đàm Phán MOQ'}
                          {adj.lever === 'SWITCH_TO_SPOT_OR_RENEGOTIATE_SURCHARGE' && 'Vay Ngắn Hạn Trả Ngay / Đàm Phán Chi Phí Trả Chậm'}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400 font-mono">{adj.lever}</span>
                    </div>

                    <p className="text-slate-700 leading-relaxed bg-slate-50 p-2 rounded border border-slate-100">
                      {adj.description_vi}
                    </p>

                    <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
                      {adj.required_reduction_vnd !== undefined && (
                        <span className="px-2 py-0.5 bg-rose-50 text-rose-800 border border-rose-200 rounded">
                          Mức thiếu hụt: <strong>{adj.required_reduction_vnd.toLocaleString()} VND</strong>
                        </span>
                      )}
                      {adj.recommended_payment_day !== undefined && (
                        <span className="px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded">
                          Khuyến nghị dời sau: <strong>Ngày {adj.recommended_payment_day}</strong>
                        </span>
                      )}
                      {adj.min_required_inflow_vnd !== undefined && (
                        <span className="px-2 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 rounded">
                          Dòng tiền cần thu: <strong>{adj.min_required_inflow_vnd.toLocaleString()} VND</strong>
                          {adj.min_required_inflow_pct !== undefined && ` (~${adj.min_required_inflow_pct}%)`}
                        </span>
                      )}
                      {adj.max_affordable_qty !== undefined && (
                        <span className="px-2 py-0.5 bg-sky-50 text-sky-800 border border-sky-200 rounded">
                          Số lượng tự mua tối đa: <strong>{adj.max_affordable_qty.toLocaleString()}</strong>
                          {adj.current_moq !== undefined && ` (MOQ hiện tại: ${adj.current_moq.toLocaleString()})`}
                        </span>
                      )}
                      {adj.max_fair_installment_total_vnd !== undefined && (
                        <span className="px-2 py-0.5 bg-indigo-50 text-indigo-800 border border-indigo-200 rounded">
                          Tổng giá trả chậm hợp lý: <strong>&lt;= {adj.max_fair_installment_total_vnd.toLocaleString()} VND</strong>
                        </span>
                      )}
                      {adj.net_saving_with_short_term_loan_vnd !== undefined && (
                        <span className="px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded font-semibold">
                          Tiết kiệm nếu vay trả ngay: <strong>+{adj.net_saving_with_short_term_loan_vnd.toLocaleString()} VND</strong>
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Ghi chú chi tiết */}
          {counterfactual.notes.length > 0 && (
            <div className="p-3 bg-emerald-50/50 border border-emerald-200 rounded-md text-xs text-slate-700 space-y-1">
              <div className="font-bold text-emerald-800">Khuyến nghị chiến lược:</div>
              {counterfactual.notes.map((n, idx) => (
                <div key={idx} className="text-[11px]">{n}</div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
