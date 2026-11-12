"""
Động cơ Tài chính Xác định MORPHOS (Chức năng B)
Chân lý tài chính duy nhất (Single Source of Financial Truth) của VIETBIZ GENESIS.

Nguyên tắc bất biến:
- 100% phép tính thực hiện trên số nguyên VND (int).
- Quy tắc trong cùng một ngày: CHI TRƯỚC - THU SAU để phát hiện đúng mốc thiếu tiền tức thời.
- Chỉ nhận dữ liệu đã được người dùng xác nhận (confirmed=True).
- Đúng 3 trạng thái kết luận: DATA_INCOMPLETE, REJECTED, CONDITIONAL.
- Tuyệt đối không có trạng thái AI "đã duyệt" hoặc "chắc chắn khả thi".
"""

from typing import Dict, List, Optional, Tuple, Any
from dataclasses import dataclass, field
from backend.app.models.schemas import (
    MorphosEvaluationRequest,
    MorphosEvaluationResponse,
    MorphosStatus,
    CashflowDaySnapshot,
    NegativeMilestone,
    ImplicitCapitalAnalysis,
)


@dataclass
class CashEvent:
    day: int
    event_type: str  # "outflow" | "inflow"
    amount_vnd: int
    label: str
    is_uncertain: bool = False
    confirmed: bool = True


def resolve_unit_price(quantity: int, base_price: Optional[int], tiers: List[Any]) -> Optional[int]:
    """Xác định đơn giá VND nguyên đồng theo bậc số lượng (nếu có)."""
    for tier in tiers:
        min_q = getattr(tier, "min_qty", None) if not isinstance(tier, dict) else tier.get("min_qty")
        max_q = getattr(tier, "max_qty", None) if not isinstance(tier, dict) else tier.get("max_qty")
        price = getattr(tier, "unit_price_vnd", None) if not isinstance(tier, dict) else tier.get("unit_price_vnd")
        
        if min_q is not None and quantity >= min_q:
            if max_q is None or quantity <= max_q:
                return int(price)
    return int(base_price) if base_price is not None else None


def evaluate_morphos(plan: MorphosEvaluationRequest) -> MorphosEvaluationResponse:
    """
    Thực hiện toàn bộ phép kiểm định tài chính MORPHOS trên đơn vị VND nguyên đồng.
    """
    missing_fields: List[str] = []
    violations: List[str] = []
    conditional_notes: List[str] = []

    # 1. Kiểm tra các trường dữ liệu bắt buộc
    if not plan.sku or not str(plan.sku).strip():
        missing_fields.append("sku (Mã sản phẩm)")
    if plan.quantity is None or plan.quantity <= 0:
        missing_fields.append("quantity (Số lượng đặt > 0)")
    if plan.moq is None or plan.moq <= 0:
        missing_fields.append("moq (Số lượng đặt tối thiểu MOQ)")
    if plan.initial_cash_vnd is None or plan.initial_cash_vnd < 0:
        missing_fields.append("initial_cash_vnd (Tiền mặt sẵn có ban đầu >= 0)")
    if plan.quote_valid_until_day is None:
        missing_fields.append("quote_valid_until_day (Thời hạn hiệu lực báo giá)")
    if not plan.payment_schedule:
        missing_fields.append("payment_schedule (Lịch thanh toán)")

    unit_price_vnd = None
    if plan.quantity is not None and plan.quantity > 0:
        unit_price_vnd = resolve_unit_price(plan.quantity, plan.base_unit_price_vnd, plan.price_tiers)
    if unit_price_vnd is None or unit_price_vnd <= 0:
        missing_fields.append("unit_price_vnd (Đơn giá hợp lệ > 0)")

    # 2. Kiểm tra trạng thái xác nhận của con người (Human-in-the-loop)
    if not plan.all_required_fields_confirmed or plan.unconfirmed_field_names:
        for f_name in plan.unconfirmed_field_names:
            missing_fields.append(f"Chưa xác nhận trường báo giá: {f_name}")
        if not plan.unconfirmed_field_names:
            missing_fields.append("Người dùng chưa bấm xác nhận đầy đủ các trường báo giá trích xuất")

    # Nếu thiếu dữ kiện hoặc chưa xác nhận -> Lập tức chặn bằng DATA_INCOMPLETE
    if missing_fields:
        return MorphosEvaluationResponse(
            status=MorphosStatus.DATA_INCOMPLETE,
            sku=plan.sku,
            product_name=plan.product_name,
            missing_fields=missing_fields,
            violations=[],
            conditional_notes=[
                "Hệ thống yêu cầu người dùng xác nhận và bổ sung đầy đủ các trường bắt buộc trước khi tính toán kết luận."
            ],
            merchandise_subtotal_vnd=None,
            total_scheduled_payment_vnd=None,
            cashflow_timeline=[],
            negative_milestones=[],
            implicit_capital_analysis=None,
        )

    # Đã đủ dữ kiện bắt buộc -> Chuyển sang thực hiện phép tính toán học số nguyên VND
    assert plan.quantity is not None
    assert plan.moq is not None
    assert unit_price_vnd is not None
    assert plan.initial_cash_vnd is not None
    assert plan.quote_valid_until_day is not None

    merchandise_subtotal_vnd = int(plan.quantity) * int(unit_price_vnd)
    shipping_vnd = int(plan.shipping_fee_vnd) if plan.shipping_fee_vnd is not None else 0
    tax_vnd = int(plan.tax_vnd) if plan.tax_vnd is not None else 0
    other_vnd = int(plan.other_cost_vnd) if plan.other_cost_vnd is not None else 0
    total_modeled_cost_vnd = merchandise_subtotal_vnd + shipping_vnd + tax_vnd + other_vnd

    scheduled_payment_sum_vnd = sum(int(item.amount_vnd) for item in plan.payment_schedule)

    if plan.shipping_fee_vnd is None or plan.tax_vnd is None:
        conditional_notes.append(
            "Chưa có dữ liệu đầy đủ về thuế/phí vận chuyển; kết quả hiện chỉ phản ánh chi phí trong phạm vi đầu vào, không phải tổng chi phí cuối cùng."
        )

    # 3. Kiểm tra ràng buộc kỹ thuật (MOQ & Hạn hiệu lực)
    if plan.quantity < plan.moq:
        violations.append(
            f"Vi phạm MOQ: Số lượng đặt ({plan.quantity:,} {plan.unit}) thấp hơn MOQ của nhà cung cấp ({plan.moq:,} {plan.unit})."
        )

    if plan.acceptance_day > plan.quote_valid_until_day:
        violations.append(
            f"Báo giá hết hiệu lực: Ngày chấp nhận phương án (Ngày {plan.acceptance_day}) vượt quá thời hạn hiệu lực báo giá (Ngày {plan.quote_valid_until_day})."
        )

    # 4. Mô phỏng dòng tiền theo Quy tắc: Trong cùng 1 ngày, CHI TRƯỚC - THU SAU
    events_by_day: Dict[int, Dict[str, List[CashEvent]]] = {}

    for item in plan.payment_schedule:
        d = int(item.day)
        events_by_day.setdefault(d, {"outflows": [], "inflows": []})
        events_by_day[d]["outflows"].append(
            CashEvent(day=d, event_type="outflow", amount_vnd=int(item.amount_vnd), label=item.label, is_uncertain=False)
        )

    for item in plan.expected_inflows:
        effective_day = int(item.day) + int(plan.inflow_delay_days)
        effective_amt = int(round(int(item.amount_vnd) * float(plan.inflow_realization_rate)))
        events_by_day.setdefault(effective_day, {"outflows": [], "inflows": []})
        events_by_day[effective_day]["inflows"].append(
            CashEvent(
                day=effective_day,
                event_type="inflow",
                amount_vnd=effective_amt,
                label=f"{item.label} (Tỷ lệ thu: {plan.inflow_realization_rate*100:.0f}%, trễ: {plan.inflow_delay_days} ngày)",
                is_uncertain=item.is_uncertain,
            )
        )
        if item.is_uncertain:
            conditional_notes.append(
                f"Khoản thu dự kiến '{item.label}' ({effective_amt:,} VND tại Ngày {effective_day}) là giả định kịch bản, chưa phải tiền mặt chắc chắn."
            )

    sorted_days = sorted(events_by_day.keys())
    current_balance = int(plan.initial_cash_vnd)
    timeline: List[CashflowDaySnapshot] = [
        CashflowDaySnapshot(
            day=0,
            opening_balance_vnd=current_balance,
            total_outflow_vnd=0,
            total_inflow_vnd=0,
            closing_balance_vnd=current_balance,
            outflow_details=[],
            inflow_details=[],
            is_negative=(current_balance < plan.min_reserve_vnd),
        )
    ]

    negative_milestones: List[NegativeMilestone] = []

    for d in sorted_days:
        day_events = events_by_day[d]
        opening = current_balance

        # Bước 4.1: Xử lý TẤT CẢ KHOẢN CHI TRƯỚC
        day_outflows = sum(ev.amount_vnd for ev in day_events["outflows"])
        balance_after_outflow = opening - day_outflows

        outflow_labels = [f"-{ev.amount_vnd:,} VND ({ev.label})" for ev in day_events["outflows"]]

        # Kiểm tra thâm hụt ngay tại thời điểm chi tiền
        if balance_after_outflow < plan.min_reserve_vnd:
            shortfall = plan.min_reserve_vnd - balance_after_outflow
            negative_milestones.append(
                NegativeMilestone(
                    day=d,
                    negative_balance_vnd=balance_after_outflow,
                    shortfall_vnd=shortfall,
                    cause=f"Ngày {d}: Khoản chi ({day_outflows:,} VND) làm số dư giảm xuống {balance_after_outflow:,} VND (dưới ngưỡng tối thiểu {plan.min_reserve_vnd:,} VND) TRƯỚC KHI có dòng tiền thu.",
                )
            )

        # Bước 4.2: Xử lý CÁC KHOẢN THU SAU
        day_inflows = sum(ev.amount_vnd for ev in day_events["inflows"])
        closing = balance_after_outflow + day_inflows
        inflow_labels = [f"+{ev.amount_vnd:,} VND ({ev.label})" for ev in day_events["inflows"]]

        is_neg = (balance_after_outflow < plan.min_reserve_vnd) or (closing < plan.min_reserve_vnd)

        timeline.append(
            CashflowDaySnapshot(
                day=d,
                opening_balance_vnd=opening,
                total_outflow_vnd=day_outflows,
                total_inflow_vnd=day_inflows,
                closing_balance_vnd=closing,
                outflow_details=outflow_labels,
                inflow_details=inflow_labels,
                is_negative=is_neg,
            )
        )
        current_balance = closing

    if negative_milestones:
        for m in negative_milestones:
            violations.append(
                f"Thâm hụt tiền mặt tại Ngày {m.day}: Thiếu {m.shortfall_vnd:,} VND (Số dư sau chi: {m.negative_balance_vnd:,} VND)."
            )

    # 5. Phân tích Chi phí vốn ngầm (Implicit Capital Cost)
    implicit_analysis = None
    if plan.spot_total_price_vnd is not None and plan.spot_total_price_vnd > 0:
        deferred_price = scheduled_payment_sum_vnd
        spot_price = int(plan.spot_total_price_vnd)
        if deferred_price > spot_price:
            last_payment_day = max((item.day for item in plan.payment_schedule), default=30)
            credit_days = max(1, last_payment_day - plan.spot_payment_day)
            
            rate_for_period = (deferred_price - spot_price) / spot_price
            annualized_rate = rate_for_period * (365.0 / credit_days)
            annual_pct = round(annualized_rate * 100.0, 2)
            bank_pct = round(plan.short_term_loan_rate_annual * 100.0, 2)
            more_expensive = annualized_rate > plan.short_term_loan_rate_annual

            summary_text = (
                f"Mua trả chậm đắt hơn trả ngay {deferred_price - spot_price:,} VND trong {credit_days} ngày. "
                f"Lãi suất tín dụng thương mại quy đổi: {annual_pct:.2f}%/năm "
                f"({'CAO HƠN' if more_expensive else 'THẤP HƠN'} lãi suất vay ngắn hạn ngân hàng tham chiếu {bank_pct:.2f}%/năm)."
            )
            implicit_analysis = ImplicitCapitalAnalysis(
                trade_credit_implied_annual_rate_pct=annual_pct,
                bank_annual_rate_pct=bank_pct,
                deferred_is_more_expensive_than_bank=more_expensive,
                summary=summary_text,
            )
            conditional_notes.append(summary_text)

    # 6. Trả về đúng 1 trong 2 trạng thái còn lại: REJECTED hoặc CONDITIONAL
    final_status = MorphosStatus.REJECTED if violations else MorphosStatus.CONDITIONAL

    if final_status == MorphosStatus.CONDITIONAL:
        conditional_notes.append(
            "Phương án an toàn dòng tiền với điều kiện: Các khoản thu dự kiến phải đạt 100% đúng hạn và không phát sinh chi phí ngoài dự toán."
        )

    return MorphosEvaluationResponse(
        status=final_status,
        sku=plan.sku,
        product_name=plan.product_name,
        missing_fields=[],
        violations=violations,
        conditional_notes=conditional_notes,
        merchandise_subtotal_vnd=merchandise_subtotal_vnd,
        total_scheduled_payment_vnd=scheduled_payment_sum_vnd,
        cashflow_timeline=timeline,
        negative_milestones=negative_milestones,
        implicit_capital_analysis=implicit_analysis,
    )
