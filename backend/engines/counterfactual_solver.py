"""
backend/engines/counterfactual_solver.py — Bộ Giải Phản Thực (Counterfactual Solver).
Giải bài toán ngược định lượng khi phương án gặp rào cản (REJECTED hoặc CONDITIONAL).
Mọi phép tính thực hiện trên đơn vị VND nguyên đồng (int).

4 đòn bẩy điều chỉnh:
- ADJ-01 (RESTRUCTURE_PAYMENT_SCHEDULE): Đàm phán lùi lịch thanh toán hoặc giảm số tiền chi tại mốc thiếu hụt.
- ADJ-02 (ACCELERATE_RECEIVABLES): Đôn đốc thu hồi dòng tiền trước thời điểm chi.
- ADJ-03 (ADJUST_ORDER_QTY_OR_MOQ): Quy mô đặt hàng tối đa theo vốn tự có tại Ngày 0 / Đàm phán giảm MOQ.
- ADJ-04 (SWITCH_TO_SPOT_OR_RENEGOTIATE_SURCHARGE): Chi phí vốn ngầm so với vay ngắn hạn / Đàm phán tổng giá trả chậm.
"""

from typing import Dict, Any, List, Optional
from backend.ai.schemas import CounterfactualResult
from backend.engines.morphos_engine_b import (
    MorphosInput,
    evaluate_morphos_plan,
    resolve_unit_price,
)


def solve_morphos_counterfactuals(
    quantity: int,
    moq: int,
    unit_price_vnd: int,
    initial_cash_vnd: int,
    min_reserve_vnd: int,
    payment_schedule: List[Dict[str, Any]],
    expected_inflows: List[Dict[str, Any]],
    morphos_result: Dict[str, Any],
    spot_total_price_vnd: int = 0,
    bank_rate_annual: float = 0.15,
) -> Dict[str, Any]:
    """
    Giải bài toán ngược định lượng khi phương án gặp rào cản (REJECTED hoặc rủi ro cao).
    Mọi phép tính thực hiện trên đơn vị VND nguyên đồng (int).
    Nếu trạng thái là DATA_INCOMPLETE -> trả về solver_status "NOT_APPLICABLE".
    """
    if morphos_result.get("status") == "DATA_INCOMPLETE":
        return {
            "solver_status": "NOT_APPLICABLE",
            "adjustments_count": 0,
            "recommended_adjustments": [],
            "notes": ["Dữ liệu phương án chưa đầy đủ hoặc chưa được xác nhận (DATA_INCOMPLETE), không thể giải phản thực."],
        }

    adjustments: List[Dict[str, Any]] = []
    deficits = morphos_result.get("negative_milestones", [])

    # Tính toán max_deficit thống nhất cho ADJ-02 và đòn bẩy 3
    max_deficit = 0
    def_day = 0
    if deficits:
        def_day = int(deficits[0].get("day", 0))
        for m in deficits:
            bal = int(m.get("balance_after_vnd", 0))
            def_amt = min_reserve_vnd - bal
            if def_amt > max_deficit:
                max_deficit = def_amt

    # Đòn bẩy 1 & 2: Nếu bị thiếu tiền mặt tại một mốc thanh toán
    if deficits and max_deficit > 0:
        shortfall_vnd = max_deficit

        # Tìm ngày khoản thu tích lũy đủ bù đắp thâm hụt (mô phỏng theo số tiền thực tế)
        future_inflows = [inf for inf in expected_inflows if int(inf.get("day", 0)) > def_day]
        future_inflows.sort(key=lambda x: int(x.get("day", 0)))
        
        cum_inflow = 0
        earliest_safe_day = None
        for inf in future_inflows:
            cum_inflow += int(inf.get("amount_vnd", 0))
            if cum_inflow >= shortfall_vnd:
                earliest_safe_day = int(inf.get("day", 0))
                break

        if earliest_safe_day is not None:
            adj01_desc = (
                f"Đàm phán lùi ngày thanh toán mốc Ngày {def_day} sang sau Ngày {earliest_safe_day} "
                f"(hoặc giảm số tiền chi tại Ngày {def_day} đi ít nhất {shortfall_vnd:,} VND)."
            )
        else:
            adj01_desc = (
                f"Không đủ khoản thu dự kiến để bù đắp thâm hụt {shortfall_vnd:,} VND cho mốc Ngày {def_day}; "
                f"cần bổ sung vốn tự có hoặc giãn thanh toán sâu hơn."
            )

        adjustments.append({
            "option_id": "ADJ-01",
            "lever": "RESTRUCTURE_PAYMENT_SCHEDULE",
            "description_vi": adj01_desc,
            "required_reduction_vnd": shortfall_vnd,
            "recommended_payment_day": earliest_safe_day,
        })

        total_expected_inflow = sum(int(inf.get("amount_vnd", 0)) for inf in expected_inflows)
        if total_expected_inflow > 0:
            required_pct = round(min(100.0, (shortfall_vnd / total_expected_inflow) * 100.0), 2)
            adjustments.append({
                "option_id": "ADJ-02",
                "lever": "ACCELERATE_RECEIVABLES",
                "description_vi": (
                    f"Đôn đốc thu hồi tối thiểu {shortfall_vnd:,} VND (tương đương {required_pct}% tổng khoản thu dự kiến) "
                    f"trước thời điểm chi tại Ngày {def_day}."
                ),
                "min_required_inflow_vnd": shortfall_vnd,
                "min_required_inflow_pct": required_pct,
            })

    # Đòn bẩy 3: Quy mô đặt hàng tối đa theo vốn tự có tại Ngày 0
    if unit_price_vnd > 0:
        usable_cash = max(0, initial_cash_vnd - min_reserve_vnd)
        max_affordable_qty = usable_cash // unit_price_vnd
        if quantity > max_affordable_qty:
            adjustments.append({
                "option_id": "ADJ-03",
                "lever": "ADJUST_ORDER_QTY_OR_MOQ",
                "description_vi": (
                    f"Với vốn khả dụng {usable_cash:,} VND và đơn giá {unit_price_vnd:,} VND, "
                    f"số lượng trả ngay tối đa chịu được là {max_affordable_qty:,} đơn vị "
                    f"(cần đàm phán giảm MOQ từ {moq:,} xuống <= {max_affordable_qty:,} nếu không có vốn bổ sung)."
                ),
                "max_affordable_qty": max_affordable_qty,
                "current_moq": moq,
            })

    # Đòn bẩy 4: Chi phí vốn ngầm so với vay ngắn hạn
    imp = morphos_result.get("implicit_capital_analysis")
    if imp and imp.get("net_saving_if_borrow_and_pay_spot_vnd", 0) > 0:
        retained = imp["retained_principal_vnd"]
        days = imp["deferral_days"]
        fair_interest_vnd = int(round(retained * bank_rate_annual * (days / 365.0)))
        max_fair_total_vnd = spot_total_price_vnd + fair_interest_vnd
        adjustments.append({
            "option_id": "ADJ-04",
            "lever": "SWITCH_TO_SPOT_OR_RENEGOTIATE_SURCHARGE",
            "description_vi": (
                f"Trả chậm làm tăng giá thêm {imp['extra_cost_vnd']:,} VND (chi phí vốn ngầm {imp['annualized_simple_rate_364_pct']}%/năm). "
                f"Nếu vay ngắn hạn {imp['shortfall_at_day0_for_spot_vnd']:,} VND @ {bank_rate_annual*100:.1f}%/năm để trả ngay, "
                f"doanh nghiệp tiết kiệm ròng {imp['net_saving_if_borrow_and_pay_spot_vnd']:,} VND; "
                f"hoặc đàm phán tổng giá trả chậm tối đa <= {max_fair_total_vnd:,} VND."
            ),
            "max_fair_installment_total_vnd": max_fair_total_vnd,
            "net_saving_with_short_term_loan_vnd": imp["net_saving_if_borrow_and_pay_spot_vnd"],
        })

    return {
        "solver_status": "SOLVED",
        "adjustments_count": len(adjustments),
        "recommended_adjustments": adjustments,
    }


def compute_counterfactual_adjustments(
    plan: MorphosInput,
    morphos_result: Optional[Dict[str, Any]] = None,
) -> CounterfactualResult:
    """
    Hàm wrapper tương thích tính toán 4 đòn bẩy điều chỉnh cụ thể.
    Tích hợp kết quả định lượng từ solve_morphos_counterfactuals.
    Nếu trạng thái là DATA_INCOMPLETE -> trả về solver_status "NOT_APPLICABLE".
    """
    if morphos_result is None:
        morphos_result = evaluate_morphos_plan(plan)

    if morphos_result.get("status") == "DATA_INCOMPLETE":
        return CounterfactualResult(
            solver_status="NOT_APPLICABLE",
            adjustments_count=0,
            recommended_adjustments=[],
            max_day0_payment_vnd=None,
            earliest_safe_batch2_day=None,
            min_required_inflow_vnd=None,
            max_affordable_qty=None,
            notes=["Dữ liệu phương án chưa đầy đủ hoặc chưa được xác nhận (DATA_INCOMPLETE), không thể giải phản thực."],
        )

    notes: List[str] = []

    # 1. max_day0_payment_vnd
    initial_cash = plan.initial_cash_vnd if plan.initial_cash_vnd is not None else 0
    min_reserve = plan.min_reserve_vnd or 0
    max_day0 = max(0, initial_cash - min_reserve)
    notes.append(
        f"Đòn bẩy 1 (Tiền mặt Đợt 1 tối đa Ngày 0): {max_day0:,} VND (giữ an toàn ngưỡng dự trữ {min_reserve:,} VND)."
    )

    # 2. earliest_safe_batch2_day
    earliest_day: Optional[int] = None
    if len(plan.payment_schedule) >= 2:
        batch2_amount = plan.payment_schedule[1][1] if isinstance(plan.payment_schedule[1], (list, tuple)) else plan.payment_schedule[1].get("amount_vnd", 0)
        day0_out = plan.payment_schedule[0][1] if isinstance(plan.payment_schedule[0], (list, tuple)) else plan.payment_schedule[0].get("amount_vnd", 0)
        
        cur = initial_cash - day0_out
        inflow_days = []
        for item in plan.expected_inflows:
            inf_d = item[0] if isinstance(item, (list, tuple)) else item.get("day", 0)
            inflow_days.append(int(inf_d) + int(plan.inflow_delay_days))
        
        max_scan_day = max(inflow_days + [60]) if inflow_days else 60
        for d in range(0, max_scan_day + 1):
            for item in plan.expected_inflows:
                inf_d = item[0] if isinstance(item, (list, tuple)) else item.get("day", 0)
                inf_amt = item[1] if isinstance(item, (list, tuple)) else item.get("amount_vnd", 0)
                eff_day = int(inf_d) + int(plan.inflow_delay_days)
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
            notes.append("Đòn bẩy 2: Các dòng thu dự kiến hiện tại không đủ khoản thu để bù đắp Đợt 2 trong khung mô phỏng.")

    # 3. min_required_inflow_vnd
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

    # 4. max_affordable_qty
    unit_price = resolve_unit_price(plan.quantity or 1, plan.base_unit_price_vnd, plan.price_tiers) or 0
    max_affordable_qty = None
    if unit_price > 0:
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

    # Chuẩn bị dữ liệu đầu vào cho solve_morphos_counterfactuals
    norm_schedule = []
    for item in plan.payment_schedule:
        if isinstance(item, (list, tuple)):
            norm_schedule.append({"day": item[0], "amount_vnd": item[1], "label": item[2] if len(item) > 2 else ""})
        elif isinstance(item, dict):
            norm_schedule.append(item)

    norm_inflows = []
    for item in plan.expected_inflows:
        if isinstance(item, (list, tuple)):
            eff_day = int(item[0]) + int(plan.inflow_delay_days)
            eff_amt = int(round(int(item[1]) * float(plan.inflow_realization_rate)))
            norm_inflows.append({"day": eff_day, "amount_vnd": eff_amt, "label": item[2] if len(item) > 2 else ""})
        elif isinstance(item, dict):
            eff_day = int(item.get("day", 0)) + int(plan.inflow_delay_days)
            eff_amt = int(round(int(item.get("amount_vnd", 0)) * float(plan.inflow_realization_rate)))
            norm_inflows.append({"day": eff_day, "amount_vnd": eff_amt, "label": item.get("label", "")})

    structured_res = solve_morphos_counterfactuals(
        quantity=plan.quantity or 0,
        moq=plan.moq or 0,
        unit_price_vnd=unit_price,
        initial_cash_vnd=initial_cash,
        min_reserve_vnd=min_reserve,
        payment_schedule=norm_schedule,
        expected_inflows=norm_inflows,
        morphos_result=morphos_result,
        spot_total_price_vnd=plan.spot_total_price_vnd or 0,
        bank_rate_annual=plan.short_term_loan_rate_annual,
    )

    return CounterfactualResult(
        solver_status=structured_res.get("solver_status", "SOLVED"),
        adjustments_count=structured_res.get("adjustments_count", 0),
        recommended_adjustments=structured_res.get("recommended_adjustments", []),
        max_day0_payment_vnd=max_day0,
        earliest_safe_batch2_day=earliest_day,
        min_required_inflow_vnd=min_required_inflow if min_required_inflow > 0 else None,
        max_affordable_qty=max_affordable_qty,
        notes=notes,
    )
