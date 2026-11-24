"""Single-inflow delay sensitivity using the deterministic MORPHOS engine."""

from typing import Any, Dict, List

from backend.ai.schemas import InflowSensitivityItem, InflowSensitivityResponse
from backend.engines.morphos_engine_b import MorphosInput, evaluate_morphos_plan


def _cash_safety(result: Dict[str, Any]) -> tuple[bool, List[Dict[str, Any]]]:
    timeline = result.get("cashflow_timeline", [])
    unsafe = [step for step in timeline if step.get("is_deficit")]
    return result.get("status") != "DATA_INCOMPLETE" and not unsafe, unsafe


def analyze_inflow_sensitivity(
    plan: MorphosInput,
    max_delay_days: int = 60,
) -> InflowSensitivityResponse:
    """Delay each expected inflow independently and stop at its first unsafe day.

    All other plan inputs stay fixed. "Safe" means every MORPHOS timeline
    balance remains at or above the configured minimum reserve.
    """
    max_delay_days = max(0, min(int(max_delay_days), 180))
    baseline_result = evaluate_morphos_plan(plan)
    baseline_safe, _ = _cash_safety(baseline_result)
    can_analyze = baseline_result.get("status") != "DATA_INCOMPLETE" and baseline_safe
    items: List[InflowSensitivityItem] = []

    for index, (day, amount, label, _uncertain) in enumerate(plan.expected_inflows):
        planned_day = int(day) + int(plan.inflow_delay_days)
        if not can_analyze:
            items.append(InflowSensitivityItem(
                inflow_index=index,
                label=str(label),
                planned_day=planned_day,
                amount_vnd=int(amount),
                max_safe_delay_days=0,
            ))
            continue

        results_by_delay: Dict[int, tuple[Dict[str, Any], bool, List[Dict[str, Any]]]] = {
            0: (baseline_result, True, [])
        }

        def evaluate_delay(delay: int) -> tuple[Dict[str, Any], bool, List[Dict[str, Any]]]:
            if delay in results_by_delay:
                return results_by_delay[delay]
            scenario = MorphosInput(**{
                **plan.__dict__,
                "expected_inflows": list(plan.expected_inflows),
            })
            scenario.expected_inflows[index] = (
                int(day) + delay,
                int(amount),
                str(label),
                bool(_uncertain),
            )
            result = evaluate_morphos_plan(scenario)
            safe, unsafe_steps = _cash_safety(result)
            results_by_delay[delay] = (result, safe, unsafe_steps)
            return results_by_delay[delay]

        max_safe = max_delay_days
        first_failure = None
        first_failure_day = None
        first_shortfall = None
        if max_delay_days > 0:
            _, safe_at_limit, _ = evaluate_delay(max_delay_days)
            if not safe_at_limit:
                # Moving one positive inflow later cannot increase any balance
                # between its old and new dates. Cash safety is therefore
                # monotone over delay, so binary search finds the exact break.
                safe_delay = 0
                unsafe_delay = max_delay_days
                while unsafe_delay - safe_delay > 1:
                    midpoint = (safe_delay + unsafe_delay) // 2
                    _, midpoint_safe, _ = evaluate_delay(midpoint)
                    if midpoint_safe:
                        safe_delay = midpoint
                    else:
                        unsafe_delay = midpoint

                max_safe = safe_delay
                first_failure = unsafe_delay
                _, _, unsafe_steps = evaluate_delay(first_failure)
                if unsafe_steps:
                    first_failure_day = int(unsafe_steps[0].get("day", 0))
                    lowest_balance = min(int(step.get("balance_after_vnd", 0)) for step in unsafe_steps)
                    first_shortfall = max(0, int(plan.min_reserve_vnd) - lowest_balance)

        items.append(InflowSensitivityItem(
            inflow_index=index,
            label=str(label),
            planned_day=planned_day,
            amount_vnd=int(amount),
            max_safe_delay_days=max_safe,
            first_failing_delay_days=first_failure,
            first_failure_day=first_failure_day,
            shortfall_vnd=first_shortfall,
            limit_reached=first_failure is None and max_safe == max_delay_days,
        ))

    items.sort(key=lambda item: (item.max_safe_delay_days, item.inflow_index))
    return InflowSensitivityResponse(
        can_analyze=can_analyze,
        baseline_cash_safe=baseline_safe,
        max_delay_days_scanned=max_delay_days,
        items=items,
        message=None if can_analyze else "Cần đủ dữ liệu và một phương án hiện tại không dưới mức dự phòng trước khi phân tích độ trễ.",
    )
