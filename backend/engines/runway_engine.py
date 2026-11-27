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


def compute_runway(inp: RunwayComputeRequest) -> RunwayResult:
    """Mô phỏng dòng tiền từng ngày từ ngày 1 đến simulation_days.
    Nguyên tắc vàng: CHI TRƯỚC - THU SAU.
    """
    simulation_days = min(max(inp.simulation_days, 30), 730)

    # 1. Mở rộng chi phí cố định (nếu có chu kỳ lặp lại hàng tháng)
    expanded_costs: List[Dict[str, Any]] = []
    for fc in inp.fixed_costs:
        day = fc.get("day", 1)
        amt = int(fc.get("amount_vnd", 0))
        label = str(fc.get("label", "Chi phí cố định"))
        recurs = bool(fc.get("recurs_monthly", False))
        if amt <= 0:
            continue
        expanded_costs.append({"day": day, "amount_vnd": amt, "label": label})
        if recurs:
            curr_day = day + 30
            while curr_day <= simulation_days:
                expanded_costs.append({"day": curr_day, "amount_vnd": amt, "label": label})
                curr_day += 30

    # 2. Chuẩn bị các khoản chi mua hàng
    expanded_purchases: List[Dict[str, Any]] = []
    for po in inp.purchase_outflows:
        amt = int(po.get("amount_vnd", 0))
        if amt > 0:
            expanded_purchases.append({
                "day": po.get("day", 1),
                "amount_vnd": amt,
                "label": str(po.get("label", "Thanh toán NCC")),
            })

    # 3. Chuẩn bị các khoản thu từ sàn / khách
    expanded_inflows: List[Dict[str, Any]] = []
    for inf in inp.settlement_inflows:
        amt = int(inf.get("amount_vnd", 0))
        if amt > 0:
            expanded_inflows.append({
                "day": inf.get("day", 1),
                "amount_vnd": amt,
                "label": str(inf.get("label", "Thu tiền về")),
            })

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
        # Hoàn hàng COD tăng đột biến -> Bổ sung chi phí bồi hoàn mỗi 30 ngày
        total_inflow = sum(inf.get("amount_vnd", 0) for inf in base_input.settlement_inflows)
        monthly_penalty = int((total_inflow * shock_magnitude) / 12)
        for m in range(1, (base_input.simulation_days // 30) + 1):
            shocked.purchase_outflows.append({
                "day": m * 30,
                "amount_vnd": monthly_penalty,
                "label": f"Tổn thất hoàn hàng COD tháng {m}",
            })

    base_res = compute_runway(base_input)
    shocked_res = compute_runway(shocked)

    days_shifted = shocked_res.runway_days - base_res.runway_days
    abs_shift = abs(days_shifted)

    if abs_shift >= 60:
        severity = "CRITICAL"
    elif abs_shift >= 25:
        severity = "SEVERE"
    elif abs_shift >= 7:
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
    )


def run_shock_matrix(base_input: RunwayComputeRequest) -> ShockMatrixResponse:
    """Chạy ma trận 4 kịch bản cú sốc thực tế nhất của thương mại điện tử Việt Nam."""
    shocks = [
        run_shock_test(base_input, "PLATFORM_FEE_INCREASE", 0.15),
        run_shock_test(base_input, "SETTLEMENT_DELAY", 14.0),
        run_shock_test(base_input, "SALES_DECLINE", 0.30),
        run_shock_test(base_input, "COD_RETURN_SURGE", 0.20),
    ]
    base_res = compute_runway(base_input)
    return ShockMatrixResponse(
        base_runway_days=base_res.runway_days,
        shocks=shocks,
    )
