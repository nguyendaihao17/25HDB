"""
backend/engines/runway_engine.py — Động cơ tính Runway sinh tồn & Ma trận cú sốc cho doanh nghiệp.
Mở rộng động cơ MORPHOS từ "1 đơn hàng" sang "toàn bộ chân trời sống sót của startup".
Toàn bộ phép tính là số nguyên VND (int), tuân thủ nguyên tắc CHI TRƯỚC - THU SAU.
Không dùng AI để tính toán tiền mặt hay quyết định ngày hết tiền.
"""

import copy
from typing import List, Dict, Any, Optional
from backend.ai.schemas import (
    RunwayComputeRequest,
    RunwayResult,
    MonthlyRunwaySnapshot,
    ShockResult,
    ShockMatrixResponse,
)


def _expand_cashflow_entries(
    entries: List[Dict[str, Any]],
    simulation_days: int,
    default_label: str,
    clear_recurrence: bool = False,
) -> List[Dict[str, Any]]:
    """Mở rộng các khoản thu/chi có recurs_monthly=True thành các mốc ngày cụ thể trong simulation_days."""
    expanded: List[Dict[str, Any]] = []
    for item in entries:
        day = int(item.get("day", 1))
        amt = int(item.get("amount_vnd", 0))
        label = str(item.get("label", default_label))
        recurs = bool(item.get("recurs_monthly", False))
        if amt <= 0:
            continue
        base_entry = {**item, "day": day, "amount_vnd": amt, "label": label}
        if clear_recurrence:
            base_entry["recurs_monthly"] = False
        expanded.append(base_entry)
        if recurs:
            curr_day = day + 30
            while curr_day <= simulation_days:
                next_entry = {**item, "day": curr_day, "amount_vnd": amt, "label": label}
                if clear_recurrence:
                    next_entry["recurs_monthly"] = False
                expanded.append(next_entry)
                curr_day += 30
    return expanded


def compute_runway(inp: RunwayComputeRequest) -> RunwayResult:
    """Mô phỏng dòng tiền từng ngày từ ngày 1 đến simulation_days.
    Nguyên tắc vàng: CHI TRƯỚC - THU SAU.
    """
    simulation_days = min(max(inp.simulation_days, 30), 730)

    # 1. Mở rộng chi phí cố định, chi mua hàng và dòng thu sàn (hỗ trợ recurs_monthly)
    expanded_costs = _expand_cashflow_entries(inp.fixed_costs, simulation_days, "Chi phí cố định")
    expanded_purchases = _expand_cashflow_entries(inp.purchase_outflows, simulation_days, "Thanh toán NCC")
    expanded_inflows = _expand_cashflow_entries(inp.settlement_inflows, simulation_days, "Thu tiền về")

    # Hỗ trợ ví Ads trả trước (nạp tiền giữ chỗ ở Ngày 1 trước khi tiền đối soát về)
    prepaid_ads_wallet = max(0, int(getattr(inp, "prepaid_ads_wallet_vnd", 0) or 0))
    if prepaid_ads_wallet > 0:
        expanded_purchases.append({
            "day": 1,
            "amount_vnd": prepaid_ads_wallet,
            "label": "Nạp ví Ads trả trước",
        })

    # Hỗ trợ độ trễ đối soát sàn (chỉ áp dụng cho khoản thu tương lai day > 0 nếu có cấu hình)
    settlement_delay = getattr(inp, "platform_settlement_delay_days", None)
    if settlement_delay is not None and int(settlement_delay) > 0:
        delay_int = int(settlement_delay)
        for inf in expanded_inflows:
            if inf["day"] > 0:
                inf["day"] = inf["day"] + delay_int

    # 4. Chạy mô phỏng từng ngày
    balance = inp.initial_cash_vnd
    zero_cash_day: Optional[int] = None
    min_balance = balance
    min_balance_day = 0
    total_outflows = 0
    day_zero_inflow = sum(
        int(inf.get("amount_vnd", 0))
        for inf in expanded_inflows
        if int(inf.get("day", 1)) == 0
    )
    balance += day_zero_inflow
    total_inflows = day_zero_inflow
    monthly_snapshots: List[MonthlyRunwaySnapshot] = []

    for day in range(1, simulation_days + 1):
        # A. CHI TRƯỚC (Outflows)
        daily_outflow = 0
        for cost in expanded_costs:
            if cost["day"] == day:
                daily_outflow += cost["amount_vnd"]
        for po in expanded_purchases:
            if po["day"] == day:
                daily_outflow += po["amount_vnd"]

        balance -= daily_outflow
        total_outflows += daily_outflow

        # Kiểm tra ngưỡng dự phòng sau khi chi
        if balance < min_balance:
            min_balance = balance
            min_balance_day = day

        if zero_cash_day is None and balance < inp.min_reserve_vnd:
            zero_cash_day = day

        # B. THU SAU (Inflows)
        daily_inflow = 0
        for inf in expanded_inflows:
            if inf["day"] == day:
                daily_inflow += inf["amount_vnd"]

        balance += daily_inflow
        total_inflows += daily_inflow

        # Ghi nhận snapshot mỗi 30 ngày (1 tháng)
        if day % 30 == 0:
            monthly_snapshots.append(MonthlyRunwaySnapshot(
                month=day // 30,
                closing_balance_vnd=balance,
                cumulative_outflows_vnd=total_outflows,
                cumulative_inflows_vnd=total_inflows,
            ))

    survived = zero_cash_day is None
    runway_days = zero_cash_day if zero_cash_day is not None else simulation_days
    runway_months = round(runway_days / 30.0, 1)

    # Tốc độ đốt tiền trung bình mỗi ngày
    net_burn = total_outflows - total_inflows
    burn_rate_per_day = max(0, net_burn // max(runway_days, 1))

    return RunwayResult(
        zero_cash_day=zero_cash_day,
        runway_days=runway_days,
        runway_months=runway_months,
        burn_rate_per_day_vnd=burn_rate_per_day,
        min_balance_vnd=min_balance,
        min_balance_day=min_balance_day,
        monthly_snapshots=monthly_snapshots,
        survived_full_period=survived,
    )


def run_shock_test(base_input: RunwayComputeRequest, shock_type: str, shock_magnitude: float) -> ShockResult:
    """Thử nghiệm một cú sốc tài chính độc lập và tính số ngày runway bị co lại."""
    shocked = copy.deepcopy(base_input)

    if shock_type == "PLATFORM_FEE_INCREASE":
        # Phí sàn tăng x% -> Khoản thu từ sàn giảm tương ứng
        rate = max(0.0, min(shock_magnitude, 0.50))
        for inf in shocked.settlement_inflows:
            inf["amount_vnd"] = int(inf.get("amount_vnd", 0) * (1.0 - rate))

    elif shock_type == "SETTLEMENT_DELAY":
        # Sàn thanh toán trễ n ngày
        delay_days = int(shock_magnitude)
        for inf in shocked.settlement_inflows:
            inf["day"] = inf.get("day", 1) + delay_days

    elif shock_type == "SALES_DECLINE":
        # Doanh số sụt giảm y%
        rate = max(0.0, min(shock_magnitude, 0.80))
        for inf in shocked.settlement_inflows:
            inf["amount_vnd"] = int(inf.get("amount_vnd", 0) * (1.0 - rate))

    elif shock_type == "COD_RETURN_SURGE":
        # Hoàn hàng COD tăng đột biến -> Mở rộng recurs_monthly, giảm trực tiếp tiền về từ sàn và cộng chi phí ship hoàn/hao hụt
        simulation_days = min(max(shocked.simulation_days, 30), 730)
        rate = max(0.0, min(shock_magnitude, 0.50))
        shocked.settlement_inflows = _expand_cashflow_entries(
            shocked.settlement_inflows, simulation_days, "Thu tiền về", clear_recurrence=True
        )
        shocked.purchase_outflows = _expand_cashflow_entries(
            shocked.purchase_outflows, simulation_days, "Thanh toán NCC", clear_recurrence=True
        )
        for inf in shocked.settlement_inflows:
            orig_amt = int(inf.get("amount_vnd", 0))
            inf_day = int(inf.get("day", 1))
            inf["amount_vnd"] = int(round(orig_amt * (1.0 - rate)))
            # Chi phí ship hoàn 2 chiều + bao bì + tỷ lệ hàng hoàn hư hỏng (~25% phần doanh thu hoàn)
            return_penalty = int(round(orig_amt * rate * 0.25))
            if return_penalty > 0:
                shocked.purchase_outflows.append({
                    "day": max(1, min(simulation_days, inf_day)),
                    "amount_vnd": return_penalty,
                    "label": f"Phí ship hoàn & hao hụt COD ({inf.get('label', 'Sàn')})",
                    "recurs_monthly": False,
                })

    elif shock_type == "SUPPLIER_PRICE_HIKE":
        # Nhà cung cấp tăng giá nhập y%
        rate = max(0.0, min(shock_magnitude, 1.0))
        for po in shocked.purchase_outflows:
            po["amount_vnd"] = int(po.get("amount_vnd", 0) * (1.0 + rate))

    elif shock_type == "COMPOUND_RETURN_FREEZE_SLUMP":
        # Đa cú sốc kết hợp: Bão hoàn +15% + Chậm ví T+14 + Tụt đơn -25%
        simulation_days = min(max(shocked.simulation_days, 30), 730)
        return_rate = max(0.0, min(shock_magnitude if shock_magnitude > 0 else 0.15, 0.50))
        slump_rate = 0.25
        freeze_days = 14
        shocked.settlement_inflows = _expand_cashflow_entries(
            shocked.settlement_inflows, simulation_days, "Thu tiền về", clear_recurrence=True
        )
        shocked.purchase_outflows = _expand_cashflow_entries(
            shocked.purchase_outflows, simulation_days, "Thanh toán NCC", clear_recurrence=True
        )
        for inf in shocked.settlement_inflows:
            orig_amt = int(inf.get("amount_vnd", 0))
            orig_day = int(inf.get("day", 1))
            surviving_rev = orig_amt * (1.0 - slump_rate)
            inf["amount_vnd"] = int(round(surviving_rev * (1.0 - return_rate)))
            inf["day"] = orig_day + freeze_days
            penalty = int(round(surviving_rev * return_rate * 0.25))
            if penalty > 0:
                shocked.purchase_outflows.append({
                    "day": max(1, min(simulation_days, orig_day)),
                    "amount_vnd": penalty,
                    "label": f"Chi phí hoàn COD bão đơn ({inf.get('label', 'Sàn')})",
                    "recurs_monthly": False,
                })

    elif shock_type == "BORDER_STOCKOUT_DELAY":
        # Đa cú sốc tắc biên 14 ngày: Đứt hàng hụt inflow tạm thời + trễ chuỗi + giá nhập tăng +5%
        simulation_days = min(max(shocked.simulation_days, 30), 730)
        delay_days = max(1, int(round(shock_magnitude)) if shock_magnitude >= 1 else 14)
        shocked.settlement_inflows = _expand_cashflow_entries(
            shocked.settlement_inflows, simulation_days, "Thu tiền về", clear_recurrence=True
        )
        shocked.purchase_outflows = _expand_cashflow_entries(
            shocked.purchase_outflows, simulation_days, "Thanh toán NCC", clear_recurrence=True
        )
        for po in shocked.purchase_outflows:
            po["amount_vnd"] = int(round(int(po.get("amount_vnd", 0)) * 1.05))
        for inf in shocked.settlement_inflows:
            orig_day = int(inf.get("day", 1))
            orig_amt = int(inf.get("amount_vnd", 0))
            if 1 <= orig_day <= 30:
                inf["amount_vnd"] = int(round(orig_amt * 0.55))
            if orig_day >= 14:
                inf["day"] = orig_day + delay_days

    base_res = compute_runway(base_input)
    shocked_res = compute_runway(shocked)

    days_shifted = shocked_res.runway_days - base_res.runway_days
    abs_shift = abs(days_shifted)
    delta_min_bal = shocked_res.min_balance_vnd - base_res.min_balance_vnd

    if abs_shift >= 60 or delta_min_bal <= -40_000_000:
        severity = "CRITICAL"
    elif abs_shift >= 25 or delta_min_bal <= -20_000_000:
        severity = "SEVERE"
    elif abs_shift >= 7 or delta_min_bal <= -5_000_000:
        severity = "MODERATE"
    else:
        severity = "MILD"

    return ShockResult(
        shock_type=shock_type,
        shock_magnitude=shock_magnitude,
        base_runway_days=base_res.runway_days,
        shocked_runway_days=shocked_res.runway_days,
        days_shifted=days_shifted,
        severity_label=severity,
        shocked_min_balance_vnd=shocked_res.min_balance_vnd,
        delta_min_balance_vnd=delta_min_bal,
        monthly_snapshots=shocked_res.monthly_snapshots,
    )


def run_shock_matrix(
    base_input: RunwayComputeRequest,
    include_compound: bool = False,
) -> ShockMatrixResponse:
    """Chạy ma trận 5 cú sốc đơn biến chuẩn + 2 kịch bản Compound Shocks đa biến thực chiến."""
    shocks = [
        run_shock_test(base_input, "PLATFORM_FEE_INCREASE", 0.15),
        run_shock_test(base_input, "SETTLEMENT_DELAY", 14.0),
        run_shock_test(base_input, "SALES_DECLINE", 0.30),
        run_shock_test(base_input, "COD_RETURN_SURGE", 0.20),
        run_shock_test(base_input, "SUPPLIER_PRICE_HIKE", 0.20),
    ]
    compound_shocks = [
        run_shock_test(base_input, "COMPOUND_RETURN_FREEZE_SLUMP", 0.15),
        run_shock_test(base_input, "BORDER_STOCKOUT_DELAY", 14.0),
    ]
    if include_compound:
        shocks.extend(compound_shocks)

    base_res = compute_runway(base_input)
    extra = (
        {"compound_shocks": compound_shocks}
        if "compound_shocks" in ShockMatrixResponse.model_fields
        else {}
    )
    return ShockMatrixResponse(
        base_runway_days=base_res.runway_days,
        shocks=shocks,
        **extra,
    )
