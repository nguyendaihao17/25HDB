"""
backend/engines/counterfactual_solver.py — Bộ Giải Phản Thực (Counterfactual Solver).
Tính toán 4 đòn bẩy điều chỉnh khi MORPHOS trả về REJECTED hoặc CONDITIONAL:
1. max_day0_payment: Số tiền tối đa có thể trả ở Ngày 0 mà không gây thâm hụt.
2. earliest_safe_batch2_day: Ngày sớm nhất có thể thanh toán đợt 2 an toàn.
3. min_required_inflow: Khoản tiền thu bổ sung tối thiểu cần có để tránh âm quỹ.
4. max_affordable_qty: Số lượng đặt tối đa doanh nghiệp có thể tự mua bằng vốn hiện có.
"""

from typing import Dict, Any, List, Optional
from backend.ai.schemas import CounterfactualResult
from backend.engines.morphos_engine_b import (
    MorphosInput,
    evaluate_morphos_plan,
    resolve_unit_price,
    STATUS_CONDITIONAL,
    STATUS_REJECTED,
)


def compute_counterfactual_adjustments(
    plan: MorphosInput,
    morphos_result: Optional[Dict[str, Any]] = None,
) -> CounterfactualResult:
    """
    Tính toán 4 đòn bẩy điều chỉnh cụ thể.
    """
    if morphos_result is None:
        morphos_result = evaluate_morphos_plan(plan)

    notes: List[str] = []

    # ------------------------------------------------------------------------
    # Đòn bẩy 1: max_day0_payment_vnd
    # Số tiền đợt 1 có thể trả tại Ngày 0 để số dư không rơi xuống dưới min_reserve
    # ------------------------------------------------------------------------
    initial_cash = plan.initial_cash_vnd if plan.initial_cash_vnd is not None else 0
    min_reserve = plan.min_reserve_vnd or 0
    max_day0 = max(0, initial_cash - min_reserve)
    notes.append(
        f"Đòn bẩy 1 (Tiền mặt Đợt 1 tối đa Ngày 0): {max_day0:,} VND (giữ an toàn ngưỡng dự trữ {min_reserve:,} VND)."
    )

    # ------------------------------------------------------------------------
    # Đòn bẩy 2: earliest_safe_batch2_day
    # Ngày sớm nhất có thể trả đợt 2 mà không âm quỹ (chờ dòng tiền thu về)
    # ------------------------------------------------------------------------
    earliest_day: Optional[int] = None
    if len(plan.payment_schedule) >= 2:
        batch2_amount = plan.payment_schedule[1][1]
        day0_out = plan.payment_schedule[0][1]
        
        # Xem xét tích lũy các khoản thu theo từng ngày
        cumulative_cash_by_day = {}
        cur = initial_cash - day0_out
        
        # Tập hợp tất cả các ngày có inflow
        inflow_days = sorted(list({int(day) + int(plan.inflow_delay_days) for day, _, _, _ in plan.expected_inflows}))
        
        for d in range(0, max(inflow_days + [60]) + 1):
            # Kiểm tra xem có khoản thu nào đến vào ngày d không
            for inf_day, inf_amt, _, _ in plan.expected_inflows:
                eff_day = int(inf_day) + int(plan.inflow_delay_days)
                if eff_day == d:
                    eff_amt = int(round(int(inf_amt) * float(plan.inflow_realization_rate)))
                    cur += eff_amt
            if cur - batch2_amount >= min_reserve:
                earliest_day = d
                break

        if earliest_day is not None:
            notes.append(
                f"Đòn bẩy 2 (Lùi lịch thanh toán Đợt 2): An toàn nhất từ Ngày {earliest_day} trở đi (khi tích lũy đủ tiền thu)."
            )
        else:
            notes.append("Đòn bẩy 2: Các dòng thu dự kiến hiện tại không đủ bù đắp Đợt 2 trong khung 60 ngày.")

    # ------------------------------------------------------------------------
    # Đòn bẩy 3: min_required_inflow_vnd
    # Thâm hụt tối đa trong toàn bộ dòng tiền -> chính là số tiền thu bổ sung cần
    # ------------------------------------------------------------------------
    negative_milestones = morphos_result.get("negative_milestones", [])
    min_required_inflow = 0
    if negative_milestones:
        max_deficit = 0
        for m in negative_milestones:
            bal = m.get("balance_after_vnd", 0)
            deficit = min_reserve - bal
            if deficit > max_deficit:
                max_deficit = deficit
        min_required_inflow = max_deficit
        notes.append(
            f"Đòn bẩy 3 (Dòng tiền thu bù đắp tối thiểu): Cần bổ sung thêm ít nhất {min_required_inflow:,} VND để không thủng ngưỡng an toàn."
        )
    else:
        notes.append("Đòn bẩy 3: Không có mốc thâm hụt tiền mặt nào trong mô phỏng.")

    # ------------------------------------------------------------------------
    # Đòn bẩy 4: max_affordable_qty
    # Số lượng đặt tối đa mà doanh nghiệp có thể chi trả với số vốn hiện có
    # ------------------------------------------------------------------------
    unit_price = resolve_unit_price(plan.quantity or 1, plan.base_unit_price_vnd, plan.price_tiers) or 0
    max_affordable_qty = None
    if unit_price > 0:
        # Tiền sẵn có để chi trả tiền hàng
        available_budget = initial_cash - min_reserve
        if available_budget > 0:
            max_affordable_qty = available_budget // unit_price
            notes.append(
                f"Đòn bẩy 4 (Số lượng tự mua tối đa với vốn hiện tại): {max_affordable_qty:,} {plan.unit} "
                f"(đơn giá {unit_price:,} VND)."
            )
            if plan.moq and max_affordable_qty < plan.moq:
                shortfall_qty = plan.moq - max_affordable_qty
                notes.append(
                    f"-> Đề xuất gom đơn mua chung (Co-purchasing): Thiếu {shortfall_qty:,} {plan.unit} để đạt MOQ {plan.moq:,} {plan.unit}. "
                    f"Cần tìm 2-4 shop cùng ngành để chia sẻ đơn hàng."
                )
        else:
            max_affordable_qty = 0
            notes.append("Đòn bẩy 4: Tiền mặt hiện tại thấp hơn ngưỡng dự trữ tối thiểu, không thể tự đặt hàng.")

    return CounterfactualResult(
        max_day0_payment_vnd=max_day0,
        earliest_safe_batch2_day=earliest_day,
        min_required_inflow_vnd=min_required_inflow if min_required_inflow > 0 else None,
        max_affordable_qty=max_affordable_qty,
        notes=notes,
    )
