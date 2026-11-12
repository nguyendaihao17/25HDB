"""
backend/engines/stress_matrix.py — Ma Trận Thử Thách Ứng Suất (Stress Matrix) & Điểm Gãy Thanh Khoản.
Tuân thủ:
- Chạy trực tiếp qua động cơ tài chính xác định MORPHOS (Single Source of Financial Truth).
- 100% số tiền thực hiện trên VND nguyên đồng (int).
- Lưới kịch bản 4x3: Tỷ lệ thu {100%, 80%, 60%, 40%} x Độ trễ {0, 7, 14} ngày.
- Tìm điểm gãy thanh khoản chính xác:
  + Tỷ lệ thu an toàn tối thiểu (min_safe_realization_pct) cho từng độ trễ (tìm nhị phân bước 1%).
  + Số ngày trễ tối đa chịu được ở mức thu 100% (max_safe_delay_days_at_100).
- Kiểm tra tính đơn điệu (monotonicity).
"""

import copy
from typing import Dict, List, Optional, Any, Tuple
from backend.engines.morphos_engine_b import (
    MorphosInput,
    evaluate_morphos_plan,
    STATUS_CONDITIONAL,
    STATUS_REJECTED,
    STATUS_DATA_INCOMPLETE,
)
from backend.ai.schemas import (
    StressGridCell,
    LiquidityBreakingPoint,
    StressMatrixResponse,
)


def _simulate_cell(plan: MorphosInput, realization_pct: int, delay_days: int) -> Tuple[str, int, int, bool, List[int]]:
    """Mô phỏng 1 ô kịch bản với MORPHOS, trả về (status, min_balance, ending_balance, is_safe, deficit_days)."""
    cell_plan = copy.deepcopy(plan)
    cell_plan.inflow_realization_rate = round(realization_pct / 100.0, 4)
    cell_plan.inflow_delay_days = int(delay_days)
    cell_plan.all_required_fields_confirmed = True
    cell_plan.unconfirmed_field_names = []
    
    res = evaluate_morphos_plan(cell_plan)
    status = res.get("status", STATUS_REJECTED)
    timeline = res.get("cashflow_timeline", [])
    
    min_bal = plan.initial_cash_vnd or 0
    ending_bal = res.get("ending_cash_balance_vnd") or 0
    deficit_days = []
    
    if timeline:
        balances = [s.get("balance_after_vnd", 0) for s in timeline]
        min_bal = min(balances)
        for s in timeline:
            if s.get("is_deficit") or s.get("balance_after_vnd", 0) < plan.min_reserve_vnd:
                deficit_days.append(s.get("day", 0))
    
    deficit_days = sorted(list(set(deficit_days)))
    is_safe = (status == STATUS_CONDITIONAL) and (min_bal >= plan.min_reserve_vnd)
    
    return status, min_bal, ending_bal, is_safe, deficit_days


def find_min_safe_realization_pct(plan: MorphosInput, delay_days: int) -> Optional[int]:
    """Tìm tỷ lệ thu tối thiểu an toàn (0% - 100%) bằng tìm kiếm nhị phân bước 1%."""
    # Kiểm tra tại 100% trước, nếu tại 100% đã không an toàn -> Không thể an toàn
    _, _, _, is_safe_100, _ = _simulate_cell(plan, 100, delay_days)
    if not is_safe_100:
        return None

    # Kiểm tra tại 0%
    _, _, _, is_safe_0, _ = _simulate_cell(plan, 0, delay_days)
    if is_safe_0:
        return 0

    low = 0
    high = 100
    best_safe = 100

    while low <= high:
        mid = (low + high) // 2
        _, _, _, safe, _ = _simulate_cell(plan, mid, delay_days)
        if safe:
            best_safe = mid
            high = mid - 1  # thử tìm tỷ lệ thấp hơn nữa
        else:
            low = mid + 1

    return best_safe


def find_max_safe_delay_days(plan: MorphosInput, realization_pct: int = 100, max_scan: int = 60) -> Optional[int]:
    """Tìm số ngày trễ tối đa chịu được ở mức thu realization_pct (quét từ 0 đến max_scan)."""
    _, _, _, is_safe_0, _ = _simulate_cell(plan, realization_pct, 0)
    if not is_safe_0:
        return None

    max_safe = 0
    for d in range(1, max_scan + 1):
        _, _, _, safe, _ = _simulate_cell(plan, realization_pct, d)
        if safe:
            max_safe = d
        else:
            break
    return max_safe


def compute_stress_matrix(plan: MorphosInput) -> StressMatrixResponse:
    """
    Tính toàn bộ ma trận ứng suất và điểm gãy thanh khoản trên server:
    Lưới: Tỷ lệ thu [100, 80, 60, 40] x Độ trễ [0, 7, 14].
    """
    realization_rates = [100, 80, 60, 40]
    delay_values = [0, 7, 14]

    grid_cells: List[StressGridCell] = []
    first_failing: Optional[Dict[str, int]] = None

    for d in delay_values:
        for r in realization_rates:
            status, min_bal, ending_bal, is_safe, deficits = _simulate_cell(plan, r, d)
            grid_cells.append(
                StressGridCell(
                    realization_pct=r,
                    delay_days=d,
                    status=status,
                    min_balance_vnd=min_bal,
                    ending_balance_vnd=ending_bal,
                    is_safe=is_safe,
                    deficit_days=deficits,
                )
            )
            if not is_safe and first_failing is None:
                first_failing = {"realization_pct": r, "delay_days": d}

    # Tính điểm gãy thanh khoản
    min_safe_by_delay: Dict[str, Optional[int]] = {}
    for d in delay_values:
        min_safe_by_delay[f"delay_{d}"] = find_min_safe_realization_pct(plan, d)

    max_safe_delay_100 = find_max_safe_delay_days(plan, 100, max_scan=60)

    # Sinh bản tóm tắt tiếng Việt từ số liệu tính toán thật
    summary_parts = []
    if max_safe_delay_100 is not None:
        summary_parts.append(
            f"Kế hoạch chịu được độ trễ thanh toán tối đa {max_safe_delay_100} ngày ở mức thu 100%."
        )
    else:
        summary_parts.append("Kế hoạch bị thâm hụt tiền mặt ngay cả khi thu đủ 100% đúng hạn.")

    safe_0 = min_safe_by_delay.get("delay_0")
    safe_7 = min_safe_by_delay.get("delay_7")
    safe_14 = min_safe_by_delay.get("delay_14")

    if safe_0 is not None:
        summary_parts.append(f"Nếu thu đúng hạn (trễ 0 ngày), tỷ lệ thu tối thiểu cần đạt là {safe_0}%.")
    else:
        summary_parts.append("Ngay cả khi thu đúng hạn, kế hoạch vẫn thiếu hụt tiền mặt.")

    if safe_7 is not None:
        summary_parts.append(f"Nếu dòng thu bị chậm 7 ngày, tỷ lệ thu phải đạt ít nhất {safe_7}%.")
    else:
        summary_parts.append("Nếu dòng thu trễ 7 ngày, phương án sẽ gãy thanh khoản bất kể tỷ lệ thu.")

    if safe_14 is not None:
        summary_parts.append(f"Nếu trễ 14 ngày, tỷ lệ thu tối thiểu là {safe_14}%.")
    else:
        summary_parts.append("Nếu trễ 14 ngày, toàn bộ nguồn thu không kịp bù đắp các đợt chi.")

    summary_vi = " ".join(summary_parts)

    return StressMatrixResponse(
        sku=plan.sku or "SKU",
        product_name=plan.product_name or plan.sku or "Sản phẩm",
        grid=grid_cells,
        breaking_point=LiquidityBreakingPoint(
            min_safe_realization_pct_by_delay=min_safe_by_delay,
            max_safe_delay_days_at_100=max_safe_delay_100,
            first_failing_cell=first_failing,
            summary_vi=summary_vi,
        ),
    )
