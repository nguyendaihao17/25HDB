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
