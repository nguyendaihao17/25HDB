"""Bộ ca đối chứng dùng chung cho kiểm thử và giao diện QA Multi-Engine của VIETBIZ GENESIS."""

import time
from typing import Any, Dict, List

from backend.ai.schemas import CccComputeRequest, RunwayComputeRequest, SkuMarginInput
from backend.database.db_manager import compute_tracking_variance_metrics
from backend.engines.ccc_calculator import compute_ccc
from backend.engines.morphos_engine_b import (
    MorphosInput,
    PriceTier,
    STATUS_CONDITIONAL,
    STATUS_DATA_INCOMPLETE,
    STATUS_REJECTED,
    evaluate_morphos_plan,
)
from backend.engines.runway_engine import compute_runway, run_shock_matrix
from backend.engines.survival_levers import evaluate_survival_levers
from backend.engines.true_margin_calculator import calculate_sku_true_margin


def get_20_cases():
    return [
        {
            "case_id": "TC-01",
            "title": "Trả toàn bộ 60 triệu ở Ngày 0 khi vốn sẵn có chỉ 40 triệu",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=1000, unit="hộp", moq=1000, base_unit_price_vnd=60_000,
                quote_valid_until_day=7, initial_cash_vnd=40_000_000,
                payment_schedule=[(0, 60_000_000, "Thanh toán toàn bộ Ngày 0")],
                expected_inflows=[],
            ),
            "expected_status": STATUS_REJECTED,
            "expected_ending_cash_vnd": -20_000_000,
            "expected_deficit_count": 1,
        },
        {
            "case_id": "TC-02",
            "title": "Chia 2 đợt trả (35tr Ngày 0, 30tr Ngày 14), thu đơn cũ +35tr ở Ngày 10",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=1000, unit="hộp", moq=1000, base_unit_price_vnd=65_000,
                quote_valid_until_day=7, initial_cash_vnd=40_000_000,
                payment_schedule=[(0, 35_000_000, "Thanh toán đợt 1"), (14, 30_000_000, "Thanh toán đợt 2")],
                expected_inflows=[(10, 35_000_000, "Nhận tiền đơn hàng cũ", True)],
                spot_total_price_vnd=60_000_000,
            ),
            "expected_status": STATUS_CONDITIONAL,
            "expected_ending_cash_vnd": 10_000_000,
            "expected_deficit_count": 0,
        },
        {
            "case_id": "TC-03",
            "title": "Kiểm tra độ nhạy thu hồi: Chỉ thu đúng hạn 80% khoản dự kiến (28 triệu)",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=1000, unit="hộp", moq=1000, base_unit_price_vnd=65_000,
                quote_valid_until_day=7, initial_cash_vnd=40_000_000,
                payment_schedule=[(0, 35_000_000, "Thanh toán đợt 1"), (14, 30_000_000, "Thanh toán đợt 2")],
                expected_inflows=[(10, 35_000_000, "Nhận tiền đơn hàng cũ", True)],
                inflow_realization_rate=0.80,
                spot_total_price_vnd=60_000_000,
            ),
            "expected_status": STATUS_CONDITIONAL,
            "expected_ending_cash_vnd": 3_000_000,
            "expected_deficit_count": 0,
        },
        {
            "case_id": "TC-04",
            "title": "Đứt thanh khoản giữa kỳ: Khoản thu 35 triệu về trễ +7 ngày (sau Đợt 2 Ngày 14)",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=1000, unit="hộp", moq=1000, base_unit_price_vnd=65_000,
                quote_valid_until_day=7, initial_cash_vnd=40_000_000,
                payment_schedule=[(0, 35_000_000, "Thanh toán đợt 1"), (14, 30_000_000, "Thanh toán đợt 2")],
                expected_inflows=[(10, 35_000_000, "Nhận tiền đơn hàng cũ", True)],
                inflow_delay_days=7,
            ),
            "expected_status": STATUS_REJECTED,
            "expected_ending_cash_vnd": 10_000_000,
            "expected_deficit_count": 1,
        },
        {
            "case_id": "TC-05",
            "title": "Quy tắc bảo thủ Chi trước Thu sau cùng ngày (Thu +35tr và Chi -30tr cùng Ngày 14)",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=1000, unit="hộp", moq=1000, base_unit_price_vnd=65_000,
                quote_valid_until_day=7, initial_cash_vnd=40_000_000,
                payment_schedule=[(0, 35_000_000, "Thanh toán đợt 1"), (14, 30_000_000, "Thanh toán đợt 2")],
                expected_inflows=[(14, 35_000_000, "Thu tiền cùng Ngày 14", True)],
            ),
            "expected_status": STATUS_REJECTED,
            "expected_ending_cash_vnd": 10_000_000,
            "expected_deficit_count": 1,
        },
        {
            "case_id": "TC-06",
            "title": "Cùng Ngày 14 thu và chi nhưng vốn đầu kỳ 67 triệu (đủ chi trước khi thu)",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=1000, unit="hộp", moq=1000, base_unit_price_vnd=65_000,
                quote_valid_until_day=7, initial_cash_vnd=67_000_000,
                payment_schedule=[(0, 35_000_000, "Thanh toán đợt 1"), (14, 30_000_000, "Thanh toán đợt 2")],
                expected_inflows=[(14, 15_000_000, "Thu tiền cùng Ngày 14", True)],
            ),
            "expected_status": STATUS_CONDITIONAL,
            "expected_ending_cash_vnd": 17_000_000,
            "expected_deficit_count": 0,
        },
        {
            "case_id": "TC-07",
            "title": "Vi phạm MOQ: Đặt 500 hộp trong khi MOQ yêu cầu 1.000 hộp",
            "input": MorphosInput(
                sku="BOX-KRAFT-02", product_name="Hộp Kraft nắp gài",
                quantity=500, unit="hộp", moq=1000, base_unit_price_vnd=50_000,
                quote_valid_until_day=10, initial_cash_vnd=50_000_000,
                payment_schedule=[(0, 25_000_000, "Thanh toán 100%")],
            ),
            "expected_status": STATUS_REJECTED,
            "expected_ending_cash_vnd": 25_000_000,
            "expected_deficit_count": 0,
        },
        {
            "case_id": "TC-08",
            "title": "Báo giá hết hiệu lực trước ngày chấp nhận phương án (Ngày 12 > Ngày 7)",
            "input": MorphosInput(
                sku="BOX-KRAFT-02", product_name="Hộp Kraft nắp gài",
                quantity=1000, unit="hộp", moq=1000, base_unit_price_vnd=50_000,
                quote_valid_until_day=7, acceptance_day=12, initial_cash_vnd=60_000_000,
                payment_schedule=[(0, 50_000_000, "Thanh toán 100%")],
            ),
            "expected_status": STATUS_REJECTED,
            "expected_ending_cash_vnd": 10_000_000,
            "expected_deficit_count": 0,
        },
        {
            "case_id": "TC-09",
            "title": "Bậc giá theo số lượng: Đặt 2.000 hộp hưởng đơn giá bậc 2 (54.000 VND/hộp)",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=2000, unit="hộp", moq=1000, base_unit_price_vnd=60_000,
                price_tiers=[
                    PriceTier(1000, 1999, 60_000),
                    PriceTier(2000, 4999, 54_000),
                    PriceTier(5000, None, 49_000),
                ],
                quote_valid_until_day=15, initial_cash_vnd=120_000_000,
                payment_schedule=[(0, 108_000_000, "Thanh toán lô 2.000 hộp")],
            ),
            "expected_status": STATUS_CONDITIONAL,
            "expected_ending_cash_vnd": 12_000_000,
            "expected_deficit_count": 0,
        },
        {
            "case_id": "TC-10",
            "title": "Bậc giá 5.000 hộp trả 3 đợt, thiếu tiền tại Đợt 2 (Ngày 15) dù cuối kỳ dương",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=5000, unit="hộp", moq=1000, base_unit_price_vnd=60_000,
                price_tiers=[PriceTier(5000, None, 49_000)],
                quote_valid_until_day=15, initial_cash_vnd=100_000_000,
                payment_schedule=[
                    (0, 80_000_000, "Đợt 1 Ngày 0"),
                    (15, 85_000_000, "Đợt 2 Ngày 15"),
                    (30, 80_000_000, "Đợt 3 Ngày 30"),
                ],
                expected_inflows=[
                    (10, 50_000_000, "Thu tiền đợt A", True),
                    (25, 120_000_000, "Thu tiền đợt B", True),
                ],
            ),
            "expected_status": STATUS_REJECTED,
            "expected_ending_cash_vnd": 25_000_000,
            "expected_deficit_count": 1,
        },
        {
            "case_id": "TC-11",
            "title": "Vi phạm ngưỡng dự trữ tiền mặt tối thiểu (Số dư 5 triệu < Dự trữ tối thiểu 8 triệu)",
            "input": MorphosInput(
                sku="BOX-GIFT-03", product_name="Hộp cứng âm dương quà tặng",
                quantity=500, unit="hộp", moq=500, base_unit_price_vnd=90_000,
                quote_valid_until_day=10, initial_cash_vnd=50_000_000, min_reserve_vnd=8_000_000,
                payment_schedule=[(0, 45_000_000, "Thanh toán Ngày 0")],
            ),
            "expected_status": STATUS_REJECTED,
            "expected_ending_cash_vnd": 5_000_000,
            "expected_deficit_count": 1,
        },
        {
            "case_id": "TC-12",
            "title": "Thiếu tiền liên tiếp tại cả 2 mốc thanh toán Ngày 0 và Ngày 14",
            "input": MorphosInput(
                sku="BOX-GIFT-03", product_name="Hộp cứng âm dương quà tặng",
                quantity=1000, unit="hộp", moq=500, base_unit_price_vnd=80_000,
                quote_valid_until_day=10, initial_cash_vnd=20_000_000,
                payment_schedule=[(0, 40_000_000, "Đợt 1"), (14, 40_000_000, "Đợt 2")],
                expected_inflows=[(7, 10_000_000, "Thu nhỏ giữa kỳ", True)],
            ),
            "expected_status": STATUS_REJECTED,
            "expected_ending_cash_vnd": -50_000_000,
            "expected_deficit_count": 2,
        },
        {
            "case_id": "TC-13",
            "title": "Ca biên: Số dư sau từng đợt thanh toán vừa đúng 0 VND (không âm)",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=1000, unit="hộp", moq=1000, base_unit_price_vnd=60_000,
                quote_valid_until_day=7, initial_cash_vnd=30_000_000, min_reserve_vnd=0,
                payment_schedule=[(0, 30_000_000, "Đợt 1"), (14, 30_000_000, "Đợt 2")],
                expected_inflows=[(10, 30_000_000, "Thu tiền Ngày 10", True)],
            ),
            "expected_status": STATUS_CONDITIONAL,
            "expected_ending_cash_vnd": 0,
            "expected_deficit_count": 0,
        },
        {
            "case_id": "TC-14",
            "title": "Thiếu dữ liệu bắt buộc: Bỏ trống trường MOQ",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=1000, unit="hộp", moq=None, base_unit_price_vnd=60_000,
                quote_valid_until_day=7, initial_cash_vnd=40_000_000,
                payment_schedule=[(0, 60_000_000, "Thanh toán Ngày 0")],
            ),
            "expected_status": STATUS_DATA_INCOMPLETE,
            "expected_ending_cash_vnd": None,
            "expected_deficit_count": 0,
        },
        {
            "case_id": "TC-15",
            "title": "Thiếu dữ liệu bắt buộc: Bỏ trống Đơn giá",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=1000, unit="hộp", moq=1000, base_unit_price_vnd=None,
                quote_valid_until_day=7, initial_cash_vnd=40_000_000,
                payment_schedule=[(0, 60_000_000, "Thanh toán Ngày 0")],
            ),
            "expected_status": STATUS_DATA_INCOMPLETE,
            "expected_ending_cash_vnd": None,
            "expected_deficit_count": 0,
        },
        {
            "case_id": "TC-16",
            "title": "Thiếu dữ liệu bắt buộc: Bỏ trống Lịch thanh toán",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=1000, unit="hộp", moq=1000, base_unit_price_vnd=60_000,
                quote_valid_until_day=7, initial_cash_vnd=40_000_000,
                payment_schedule=[],
            ),
            "expected_status": STATUS_DATA_INCOMPLETE,
            "expected_ending_cash_vnd": None,
            "expected_deficit_count": 0,
        },
        {
            "case_id": "TC-17",
            "title": "Thiếu dữ liệu bắt buộc: Chưa nhập Số dư tiền mặt ban đầu",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=1000, unit="hộp", moq=1000, base_unit_price_vnd=60_000,
                quote_valid_until_day=7, initial_cash_vnd=None,
                payment_schedule=[(0, 60_000_000, "Thanh toán Ngày 0")],
            ),
            "expected_status": STATUS_DATA_INCOMPLETE,
            "expected_ending_cash_vnd": None,
            "expected_deficit_count": 0,
        },
        {
            "case_id": "TC-18",
            "title": "Thiếu dữ liệu bắt buộc: Chưa nhập Thời hạn hiệu lực báo giá",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=1000, unit="hộp", moq=1000, base_unit_price_vnd=60_000,
                quote_valid_until_day=None, initial_cash_vnd=70_000_000,
                payment_schedule=[(0, 60_000_000, "Thanh toán Ngày 0")],
            ),
            "expected_status": STATUS_DATA_INCOMPLETE,
            "expected_ending_cash_vnd": None,
            "expected_deficit_count": 0,
        },
        {
            "case_id": "TC-19",
            "title": "Cơ chế Human-in-the-loop: Người dùng chưa xác nhận trường báo giá do AI trích xuất",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=1000, unit="hộp", moq=1000, base_unit_price_vnd=60_000,
                quote_valid_until_day=7, initial_cash_vnd=70_000_000,
                payment_schedule=[(0, 60_000_000, "Thanh toán Ngày 0")],
                all_required_fields_confirmed=False,
                unconfirmed_field_names=["base_unit_price_vnd", "payment_schedule"],
            ),
            "expected_status": STATUS_DATA_INCOMPLETE,
            "expected_ending_cash_vnd": None,
            "expected_deficit_count": 0,
        },
        {
            "case_id": "TC-20",
            "title": "Phương án 3 đợt đầy đủ thuế GTGT và phí vận chuyển, dòng tiền dương tại mọi mốc",
            "input": MorphosInput(
                sku="BOX-KRAFT-02", product_name="Hộp Kraft nắp gài",
                quantity=1500, unit="hộp", moq=1000, base_unit_price_vnd=40_000,
                quote_valid_until_day=10, initial_cash_vnd=30_000_000,
                shipping_fee_vnd=1_200_000, tax_vnd=4_800_000,
                payment_schedule=[
                    (0, 20_000_000, "Đợt 1 Ngày 0"),
                    (10, 20_000_000, "Đợt 2 Ngày 10"),
                    (21, 26_000_000, "Đợt 3 + Thuế & Vận chuyển Ngày 21"),
                ],
                expected_inflows=[
                    (7, 15_000_000, "Thu đơn hàng đợt 1", True),
                    (18, 25_000_000, "Thu đơn hàng đợt 2", True),
                ],
                spot_total_price_vnd=63_000_000,
            ),
            "expected_status": STATUS_CONDITIONAL,
            "expected_ending_cash_vnd": 4_000_000,
            "expected_deficit_count": 0,
        },
    ]


def _build_morphos_input_summary(plan: MorphosInput) -> List[str]:
    summary: List[str] = []
    cash_str = f"{plan.initial_cash_vnd:,}đ" if plan.initial_cash_vnd is not None else "Trống"
    moq_str = f"{plan.moq:,}" if plan.moq is not None else "Trống"
    price_str = f"{plan.base_unit_price_vnd:,}đ" if plan.base_unit_price_vnd is not None else "Trống"
    valid_str = f"Ngày {plan.quote_valid_until_day}" if plan.quote_valid_until_day is not None else "Trống"
    summary.append(
        f"Đầu vào: {plan.quantity:,} {plan.unit} (MOQ {moq_str}) · Đơn giá {price_str} · Vốn đầu kỳ {cash_str}"
    )
    if plan.min_reserve_vnd:
        summary.append(f"Dự phòng tối thiểu: {plan.min_reserve_vnd:,}đ · Hiệu lực báo giá: {valid_str} (Chấp nhận: Ngày {plan.acceptance_day})")
    else:
        summary.append(f"Hiệu lực báo giá: {valid_str} · Ngày chấp nhận: Ngày {plan.acceptance_day}")

    if plan.payment_schedule:
        sched_txt = ", ".join(f"Ngày {d}: {amt:,}đ" for d, amt, _ in plan.payment_schedule)
        summary.append(f"Lịch chi ({len(plan.payment_schedule)} đợt): {sched_txt}")
    else:
        summary.append("Lịch chi: Trống (chưa có đợt thanh toán)")

    if plan.expected_inflows:
        inflow_txt = ", ".join(f"Ngày {d}: +{amt:,}đ" for d, amt, _, _ in plan.expected_inflows)
        extra = []
        if plan.inflow_realization_rate < 1.0:
            extra.append(f"tỷ lệ thu {int(round(plan.inflow_realization_rate * 100))}%")
        if plan.inflow_delay_days > 0:
            extra.append(f"trễ +{plan.inflow_delay_days} ngày")
        suffix = f" ({', '.join(extra)})" if extra else ""
        summary.append(f"Khoản thu dự kiến{suffix}: {inflow_txt}")

    if plan.shipping_fee_vnd or plan.tax_vnd:
        summary.append(f"Phí ship: {(plan.shipping_fee_vnd or 0):,}đ · Thuế: {(plan.tax_vnd or 0):,}đ")
    if plan.unconfirmed_field_names:
        summary.append(f"Trường AI chưa được người dùng xác nhận: {', '.join(plan.unconfirmed_field_names)}")
    return summary


def _build_morphos_simulation_payload(plan: MorphosInput) -> Dict[str, Any] | None:
    if (
        plan.quantity is None
        or plan.moq is None
        or plan.base_unit_price_vnd is None
        or plan.quote_valid_until_day is None
        or plan.initial_cash_vnd is None
        or not plan.payment_schedule
    ):
        return None
    return {
        "manual_scenario": True,
        "sku": plan.sku,
        "product_name": plan.product_name,
        "quantity": plan.quantity,
        "unit": plan.unit,
        "moq": plan.moq,
        "base_unit_price_vnd": plan.base_unit_price_vnd,
        "price_tiers": [
            {"min_qty": t.min_qty, "max_qty": t.max_qty, "unit_price_vnd": t.unit_price_vnd}
            for t in (plan.price_tiers or [])
        ],
        "quote_valid_until_day": plan.quote_valid_until_day,
        "acceptance_day": plan.acceptance_day,
        "initial_cash_vnd": plan.initial_cash_vnd,
        "min_reserve_vnd": plan.min_reserve_vnd,
        "payment_schedule": [
            {"day": d, "amount_vnd": amt, "label": lbl}
            for d, amt, lbl in plan.payment_schedule
        ],
        "expected_inflows": [
            {"day": d, "amount_vnd": amt, "label": lbl, "is_uncertain": unc}
            for d, amt, lbl, unc in (plan.expected_inflows or [])
        ],
        "inflow_realization_rate": plan.inflow_realization_rate,
        "inflow_delay_days": plan.inflow_delay_days,
        "shipping_fee_vnd": plan.shipping_fee_vnd or 0,
        "tax_vnd": plan.tax_vnd or 0,
        "user_confirmed_all_fields": True,
        "unconfirmed_field_names": [],
    }


def _extract_morphos_diagnostics(result: Dict[str, Any]) -> List[str]:
    notes: List[str] = []
    for m in result.get("missing_fields") or []:
        notes.append(f"Thiếu/chưa xác nhận: {m}")
    for v in result.get("violations") or []:
        notes.append(f"Vi phạm: {v}")
    for nm in result.get("negative_milestones") or []:
        if isinstance(nm, dict):
            notes.append(
                f"Mốc thiếu tiền Ngày {nm.get('day')}: số dư {nm.get('balance_vnd', 0):,}đ "
                f"(hụt {nm.get('shortfall_vnd', 0):,}đ so với dự phòng)"
            )
    for cn in result.get("conditional_notes") or []:
        notes.append(f"Lưu ý: {cn}")
    return notes


def benchmark_cases(run: bool = False):
    results = []
    for case in get_20_cases():
        plan = case.pop("input")
        case["engine_group"] = "morphos"
        case["input_summary"] = _build_morphos_input_summary(plan)
        case["simulation_payload"] = _build_morphos_simulation_payload(plan)
        if run:
            t0 = time.perf_counter()
            plan.all_required_fields_confirmed = not plan.unconfirmed_field_names
            result = evaluate_morphos_plan(plan)
            elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
            actual_cash = result.get("ending_cash_balance_vnd")
            actual_deficits = len(result["negative_milestones"])
            case.update(
                actual_status=result["status"],
                actual_ending_cash_vnd=actual_cash,
                actual_deficit_count=actual_deficits,
                diagnostics=_extract_morphos_diagnostics(result),
                elapsed_ms=elapsed_ms,
                passed=(
                    result["status"] == case["expected_status"]
                    and actual_cash == case["expected_ending_cash_vnd"]
                    and actual_deficits == case["expected_deficit_count"]
                ),
            )
        results.append(case)
    return results


def _additional_engine_benchmarks(run: bool = False) -> List[Dict[str, Any]]:
    """Các ca kiểm chứng cho Radar Sinh tồn, Thuế HKD 1.5%, True Margin, CCC và Đối soát Thu/Chi."""
    extra_cases: List[Dict[str, Any]] = []

    # 1. Radar Sinh tồn & Đa cú sốc & Đòn bẩy
    def _eval_sr_01():
        req = RunwayComputeRequest(
            initial_cash_vnd=40_000_000,
            min_reserve_vnd=10_000_000,
            fixed_costs=[{"day": 15, "amount_vnd": 35_000_000, "label": "Thuê mặt bằng & Lương"}],
            purchase_outflows=[{"day": 5, "amount_vnd": 12_000_000, "label": "Nhập hàng bổ sung"}],
            settlement_inflows=[{"day": 30, "amount_vnd": 25_000_000, "label": "Tiền sàn T+30"}],
            simulation_days=60,
        )
        res = compute_runway(req)
        ok = (not res.survived_full_period) and res.runway_days == 15 and res.min_balance_vnd == -7_000_000
        return (
            STATUS_REJECTED if not res.survived_full_period else STATUS_CONDITIONAL,
            res.min_balance_vnd,
            1 if res.min_balance_vnd < req.min_reserve_vnd else 0,
            ok,
            f"Gãy tại Ngày {res.runway_days}, đáy {res.min_balance_vnd:,}đ",
            [f"Tốc độ đốt ròng TB: {res.burn_rate_per_day_vnd:,}đ/ngày; ngày chạm dự phòng: Ngày {res.runway_days}."],
        )

    extra_cases.append({
        "case_id": "SR-01",
        "engine_group": "survival",
        "title": "Radar Runway: Đứt thanh khoản tại Ngày 15 khi tiền sàn về muộn Ngày 30",
        "expected_status": STATUS_REJECTED,
        "expected_ending_cash_vnd": -7_000_000,
        "expected_deficit_count": 1,
        "expected_summary_text": "Gãy tại Ngày 15, đáy -7,000,000đ",
        "input_summary": [
            "Vốn đầu kỳ: 40,000,000đ · Dự phòng: 10,000,000đ · Mô phỏng 60 ngày",
            "Chi nhập Ngày 5: -12,000,000đ · Chi cố định Ngày 15: -35,000,000đ",
            "Thu sàn Ngày 30: +25,000,000đ (về sau ngày trả chi cố định)",
        ],
        "_runner": _eval_sr_01,
    })

    def _eval_sr_02():
        req = RunwayComputeRequest(
            initial_cash_vnd=60_000_000,
            min_reserve_vnd=10_000_000,
            fixed_costs=[{"day": 20, "amount_vnd": 20_000_000, "label": "Chi phí vận hành"}],
            purchase_outflows=[{"day": 5, "amount_vnd": 32_000_000, "label": "Nhập hàng"}],
            settlement_inflows=[{"day": 14, "amount_vnd": 35_000_000, "label": "Đối soát sàn"}],
            simulation_days=60,
        )
        shocks = run_shock_matrix(req, include_compound=True)
        compound = next((s for s in shocks.shocks if s.shock_type == "COMPOUND_RETURN_FREEZE_SLUMP"), None)
        ok = compound is not None and compound.shocked_runway_days < shocks.base_runway_days
        return (
            STATUS_REJECTED if compound and compound.severity_label in ("CRITICAL", "SEVERE") else STATUS_CONDITIONAL,
            compound.shocked_min_balance_vnd if compound else None,
            1 if compound and (compound.shocked_min_balance_vnd or 0) < req.min_reserve_vnd else 0,
            ok,
            f"Runway tụt {shocks.base_runway_days} → {compound.shocked_runway_days if compound else '?'} ngày",
            [f"Kịch bản gốc {shocks.base_runway_days} ngày; gặp Đa cú sốc (Hoàn tăng + Giam ví + Tụt đơn) tụt còn {compound.shocked_runway_days if compound else '?'} ngày ({compound.severity_label if compound else ''})."],
        )

    extra_cases.append({
        "case_id": "SR-02",
        "engine_group": "survival",
        "title": "Radar Đa Cú Sốc: Hoàn hàng tăng + Giam ví COD + Tụt đơn làm sụt giảm Runway",
        "expected_status": STATUS_REJECTED,
        "expected_ending_cash_vnd": None,
        "expected_deficit_count": 1,
        "expected_summary_text": "Cú sốc kép làm Runway thấp hơn kịch bản gốc",
        "input_summary": [
            "Vốn đầu kỳ: 60,000,000đ · Dự phòng: 10,000,000đ",
            "Chi Ngày 5: 32,000,000đ · Thu sàn Ngày 14: 35,000,000đ · Định phí Ngày 20: 20,000,000đ",
            "Kích hoạt ma trận Compound Shocks (Hoàn tăng + Giam ví + Tụt đơn)",
        ],
        "_runner": _eval_sr_02,
    })

    def _eval_sr_03():
        req = RunwayComputeRequest(
            initial_cash_vnd=45_000_000,
            min_reserve_vnd=10_000_000,
            fixed_costs=[{"day": 20, "amount_vnd": 25_000_000, "label": "Thuê kho & lương"}],
            purchase_outflows=[{"day": 5, "amount_vnd": 35_000_000, "label": "Nhập hàng đợt 1"}],
            settlement_inflows=[{"day": 25, "amount_vnd": 40_000_000, "label": "Tiền sàn về"}],
            simulation_days=60,
        )
        levers = evaluate_survival_levers(req)
        top = levers.levers[0] if levers.levers else None
        ok = top is not None and top.cash_freed_vnd > 0
        return (
            STATUS_CONDITIONAL if ok else STATUS_REJECTED,
            top.cash_freed_vnd if top else 0,
            0,
            ok,
            f"Giải phóng +{top.cash_freed_vnd:,}đ ({top.delta_days_survived:+} ngày)" if top else "Không có đòn bẩy",
            [f"Đòn bẩy tốt nhất: {top.action_title} (+{top.delta_days_survived} ngày sống sót, giải phóng {top.cash_freed_vnd:,}đ)." if top else "Không tìm thấy đòn bẩy khả thi."],
        )

    extra_cases.append({
        "case_id": "SR-03",
        "engine_group": "survival",
        "title": "Đòn bẩy Cứu nguy Dòng tiền: Đề xuất giải phóng vốn dương khi sắp gãy Runway",
        "expected_status": STATUS_CONDITIONAL,
        "expected_ending_cash_vnd": None,
        "expected_deficit_count": 0,
        "expected_summary_text": "Tìm được đòn bẩy giải phóng tiền mặt > 0đ",
        "input_summary": [
            "Vốn đầu kỳ: 45,000,000đ · Dự phòng: 10,000,000đ",
            "Nhập hàng Ngày 5: 35,000,000đ · Định phí Ngày 20: 25,000,000đ · Tiền về Ngày 25: 40,000,000đ",
        ],
        "_runner": _eval_sr_03,
    })

    def _eval_sr_04():
        hkd_item = SkuMarginInput(
            sku="HKD-TAX-01",
            product_name="Áo thun cotton 250g (Chế độ HKD NĐ 117/2025)",
            selling_price_vnd=200_000,
            cogs_vnd=70_000,
            platform_fee_pct=12.0,
            fixed_fee_per_order_vnd=3_000,
            return_rate_pct=0.0,
            packaging_vnd=3_000,
            ad_spend_per_order_vnd=20_000,
            tax_rate_pct=1.5,
        )
        res = calculate_sku_true_margin(hkd_item)
        # Thuế HKD 1.5% * 200,000 = 3,000đ
        ok = res.tax_per_order_vnd == 3_000 and res.net_contribution_margin_vnd > 0
        return (
            STATUS_CONDITIONAL if res.net_contribution_margin_vnd > 0 else STATUS_REJECTED,
            res.net_contribution_margin_vnd,
            0 if res.net_contribution_margin_vnd > 0 else 1,
            ok,
            f"Thuế HKD {res.tax_per_order_vnd:,}đ · Lãi ròng {res.net_contribution_margin_vnd:,}đ/đơn",
            [f"Chế độ HKD NĐ 117/2025 (1.5% doanh thu): Thuế {res.tax_per_order_vnd:,}đ/đơn; Biến phí tổng {res.total_variable_costs_vnd:,}đ; Lãi thực {res.net_contribution_margin_vnd:,}đ ({res.net_contribution_margin_pct:.1f}%)."],
        )

    extra_cases.append({
        "case_id": "SR-04",
        "engine_group": "survival",
        "title": "Thuế Hộ Kinh Doanh 1.5% (NĐ 117/2025): Khấu trừ đúng 3.000đ trên đơn 200.000đ",
        "expected_status": STATUS_CONDITIONAL,
        "expected_ending_cash_vnd": None,
        "expected_deficit_count": 0,
        "expected_summary_text": "Thuế 3,000đ/đơn (1.5% doanh thu)",
        "input_summary": [
            "Giá bán: 200,000đ · Giá vốn: 70,000đ · Phí sàn 12% + 3,000đ/đơn · Ads: 20,000đ",
            "Chế độ thuế: HKD (1% GTGT + 0.5% TNCN = 1.5%), tỷ lệ hoàn 0%",
        ],
        "_runner": _eval_sr_04,
    })

    # 2. True Margin SKU & Chu kỳ tiền mặt CCC
    def _eval_tm_01():
        loss_sku = SkuMarginInput(
            sku="LOSS-TRAP-01",
            product_name="Máy xay mini (Lãi ảo - Lỗ thực vì Ads + Hoàn COD cao)",
            selling_price_vnd=150_000,
            cogs_vnd=85_000,
            platform_fee_pct=14.0,
            return_rate_pct=15.0,
            return_cost_per_return_vnd=20_000,
            packaging_vnd=4_000,
            ad_spend_per_order_vnd=38_000,
            tax_rate_pct=1.5,
        )
        res = calculate_sku_true_margin(loss_sku)
        ok = res.net_contribution_margin_vnd < 0 and res.status_label == "LOSS_MAKING"
        return (
            STATUS_REJECTED if res.net_contribution_margin_vnd < 0 else STATUS_CONDITIONAL,
            res.net_contribution_margin_vnd,
            1 if res.net_contribution_margin_vnd < 0 else 0,
            ok,
            f"Lỗ thực {res.net_contribution_margin_vnd:,}đ/đơn ({res.net_contribution_margin_pct:.1f}%)",
            [f"Chênh giá bán - giá vốn tưởng lãi +65,000đ nhưng trừ sàn, Ads, hoàn 15% & thuế còn {res.net_contribution_margin_vnd:,}đ/đơn ({res.status_label})."],
        )

    extra_cases.append({
        "case_id": "TM-01",
        "engine_group": "margin_ccc",
        "title": "Bẫy Lãi ảo: Giá bán 150k - Vốn 85k vẫn LỖ RÒNG sau Ads & Hoàn COD 15%",
        "expected_status": STATUS_REJECTED,
        "expected_ending_cash_vnd": None,
        "expected_deficit_count": 1,
        "expected_summary_text": "Lãi ròng âm (LOSS_MAKING)",
        "input_summary": [
            "Giá bán: 150,000đ · Giá vốn: 85,000đ · Phí sàn 14% · Đóng gói: 4,000đ",
            "Ads/đơn: 38,000đ · Hoàn COD 15% (20,000đ/đơn hoàn) · Thuế 1.5%",
        ],
        "_runner": _eval_tm_01,
    })

    def _eval_tm_02():
        good_sku = SkuMarginInput(
            sku="WIN-SKU-02",
            product_name="Bình giữ nhiệt Inox 316",
            selling_price_vnd=240_000,
            cogs_vnd=82_000,
            platform_fee_pct=12.0,
            fixed_fee_per_order_vnd=3_000,
            return_rate_pct=4.0,
            return_cost_per_return_vnd=18_000,
            packaging_vnd=4_000,
            ad_spend_per_order_vnd=25_000,
            tax_rate_pct=1.5,
            monthly_fixed_overhead_vnd=15_000_000,
        )
        res = calculate_sku_true_margin(good_sku)
        ok = res.net_contribution_margin_vnd > 0 and res.break_even_units > 0
        return (
            STATUS_CONDITIONAL,
            res.net_contribution_margin_vnd,
            0,
            ok,
            f"Lãi {res.net_contribution_margin_vnd:,}đ/đơn · Hòa vốn {res.break_even_units} đơn/tháng",
            [f"Biên thực {res.net_contribution_margin_pct:.1f}% ({res.net_contribution_margin_vnd:,}đ/đơn); với định phí 15,000,000đ/tháng cần {res.break_even_units} đơn thành công để hòa vốn."],
        )

    extra_cases.append({
        "case_id": "TM-02",
        "engine_group": "margin_ccc",
        "title": "Điểm hòa vốn SKU: Tính đúng sản lượng hòa vốn theo định phí tháng 15 triệu",
        "expected_status": STATUS_CONDITIONAL,
        "expected_ending_cash_vnd": None,
        "expected_deficit_count": 0,
        "expected_summary_text": "Lãi ròng dương & có điểm hòa vốn định phí",
        "input_summary": [
            "Giá bán: 240,000đ · Giá vốn: 82,000đ · Phí sàn 12% + 3,000đ · Ads: 25,000đ",
            "Hoàn COD 4% · Định phí tháng thực tế: 15,000,000đ",
        ],
        "_runner": _eval_tm_02,
    })

    def _eval_tm_03():
        ccc = compute_ccc(CccComputeRequest(dio_days=45, dso_days=14, dpo_days=7))
        ok = ccc.ccc_days == 52.0
        return (
            STATUS_REJECTED if ccc.ccc_days > 45 else STATUS_CONDITIONAL,
            int(ccc.ccc_days),
            1 if ccc.ccc_days > 45 else 0,
            ok,
            f"CCC = {ccc.ccc_days:g} ngày (Đọng vốn)",
            [f"DIO 45 + DSO 14 - DPO 7 = {ccc.ccc_days:g} ngày đọng vốn ({ccc.interpretation})."],
        )

    extra_cases.append({
        "case_id": "TM-03",
        "engine_group": "margin_ccc",
        "title": "Chu kỳ tiền mặt CCC dương cao (52 ngày): Đọng vốn tồn kho 45d + Sàn giữ 14d",
        "expected_status": STATUS_REJECTED,
        "expected_ending_cash_vnd": None,
        "expected_deficit_count": 1,
        "expected_summary_text": "CCC = 52 ngày",
        "input_summary": ["Tồn kho DIO = 45 ngày · Sàn giữ tiền DSO = 14 ngày · Nợ NCC DPO = 7 ngày"],
        "_runner": _eval_tm_03,
    })

    def _eval_tm_04():
        ccc = compute_ccc(CccComputeRequest(dio_days=15, dso_days=7, dpo_days=30))
        ok = ccc.ccc_days == -8.0
        return (
            STATUS_CONDITIONAL,
            int(ccc.ccc_days),
            0,
            ok,
            f"CCC = {ccc.ccc_days:g} ngày (Vốn âm tối ưu)",
            [f"DIO 15 + DSO 7 - DPO 30 = {ccc.ccc_days:g} ngày — thu tiền trước khi trả NCC 8 ngày."],
        )

    extra_cases.append({
        "case_id": "TM-04",
        "engine_group": "margin_ccc",
        "title": "Chu kỳ tiền mặt CCC âm (-8 ngày): Đàm phán công nợ NCC 30 ngày dùng vốn miễn phí",
        "expected_status": STATUS_CONDITIONAL,
        "expected_ending_cash_vnd": None,
        "expected_deficit_count": 0,
        "expected_summary_text": "CCC = -8 ngày",
        "input_summary": ["Tồn kho DIO = 15 ngày · Sàn giữ tiền DSO = 7 ngày · Công nợ NCC DPO = 30 ngày"],
        "_runner": _eval_tm_04,
    })

    # 3. Đối soát Thu / Chi Ròng WF-6
    def _eval_tr_01():
        v = compute_tracking_variance_metrics(
            "QA-TR-01",
            [
                {
                    "event_type": "inflow",
                    "planned_day": 15,
                    "actual_day": 18,
                    "planned_amount_vnd": 100_000_000,
                    "actual_amount_vnd": 80_000_000,
                },
                {
                    "event_type": "payment",
                    "planned_day": 0,
                    "actual_day": 0,
                    "planned_amount_vnd": 50_000_000,
                    "actual_amount_vnd": 70_000_000,
                },
            ],
        )
        ok = (
            v["inflow_variance_vnd"] == -20_000_000
            and v["outflow_variance_vnd"] == 20_000_000
            and v["net_cashflow_variance_vnd"] == -40_000_000
        )
        return (
            STATUS_REJECTED if v["net_cashflow_variance_vnd"] < 0 else STATUS_CONDITIONAL,
            v["net_cashflow_variance_vnd"],
            1 if v["net_cashflow_variance_vnd"] < 0 else 0,
            ok,
            f"Thu {v['inflow_variance_vnd']:+,}đ · Chi {v['outflow_variance_vnd']:+,}đ → Ròng {v['net_cashflow_variance_vnd']:+,}đ",
            [v["ai_summary_note"]],
        )

    extra_cases.append({
        "case_id": "TR-01",
        "engine_group": "tracking",
        "title": "Đối soát Thu thiếu -20tr + Chi vượt +20tr → Báo thâm hụt ròng -40tr (không triệt tiêu 0đ)",
        "expected_status": STATUS_REJECTED,
        "expected_ending_cash_vnd": -40_000_000,
        "expected_deficit_count": 1,
        "expected_summary_text": "Chênh lệch ròng -40,000,000đ",
        "input_summary": [
            "Khoản Thu (inflow): Kế hoạch 100,000,000đ → Thực tế 80,000,000đ (-20,000,000đ)",
            "Khoản Chi (payment): Kế hoạch 50,000,000đ → Thực tế 70,000,000đ (+20,000,000đ)",
        ],
        "_runner": _eval_tr_01,
    })

    def _eval_tr_02():
        v = compute_tracking_variance_metrics(
            "QA-TR-02",
            [
                {
                    "event_type": "other",
                    "planned_day": None,
                    "actual_day": 10,
                    "planned_amount_vnd": None,
                    "actual_amount_vnd": 5_000_000,
                },
                {
                    "event_type": "delivery",
                    "planned_day": 7,
                    "actual_day": 9,
                    "planned_amount_vnd": 50_000_000,
                    "actual_amount_vnd": 50_000_000,
                },
            ],
        )
        unplanned_ev = v["events"][0]
        ok = (
            unplanned_ev["variance_days"] is None
            and unplanned_ev["variance_amount_vnd"] is None
            and v["total_actual_outflow_vnd"] == 5_000_000
            and v["avg_delivery_delay_days"] == 2.0
        )
        return (
            STATUS_CONDITIONAL,
            -5_000_000,
            0,
            ok,
            f"Phát sinh giữ None · Delivery trễ +{v['avg_delivery_delay_days']}d tách khỏi dòng tiền",
            ["Sự kiện phát sinh không có planned_day/amount trả variance=None; giá trị lô delivery 50tr không bị cộng nhầm vào tổng Thực chi."],
        )

    extra_cases.append({
        "case_id": "TR-02",
        "engine_group": "tracking",
        "title": "Khoản phát sinh giữ nguyên None & sự kiện Giao hàng không cộng nhầm vào Thực chi",
        "expected_status": STATUS_CONDITIONAL,
        "expected_ending_cash_vnd": -5_000_000,
        "expected_deficit_count": 0,
        "expected_summary_text": "variance=None cho phát sinh; Thực chi = 5,000,000đ",
        "input_summary": [
            "Chi phát sinh ngoài KH: actual_day=10, actual_amount=5,000,000đ (planned=None)",
            "Giao hàng (delivery): Ngày 7 → Ngày 9, giá trị lô 50,000,000đ",
        ],
        "_runner": _eval_tr_02,
    })

    for item in extra_cases:
        runner = item.pop("_runner")
        if run:
            t0 = time.perf_counter()
            act_status, act_cash, act_def, ok, act_text, diags = runner()
            elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
            item.update(
                actual_status=act_status,
                actual_ending_cash_vnd=act_cash,
                actual_deficit_count=act_def,
                actual_summary_text=act_text,
                diagnostics=diags,
                elapsed_ms=elapsed_ms,
                passed=ok,
            )
    return extra_cases


def run_multi_engine_benchmark_suite(run: bool = False) -> Dict[str, Any]:
    """Chạy toàn bộ 30 ca kiểm chứng đa động cơ: MORPHOS (20) + Radar (4) + Margin/CCC (4) + Tracking (2)."""
    t_start = time.perf_counter()
    cases = benchmark_cases(run) + _additional_engine_benchmarks(run)
    total_ms = round((time.perf_counter() - t_start) * 1000, 2)
    passed = sum(1 for c in cases if c.get("passed") is True)
    failed = sum(1 for c in cases if c.get("passed") is False)
    pending = len(cases) - passed - failed
    return {
        "total_cases": len(cases),
        "passed_count": passed,
        "failed_count": failed,
        "pending_count": pending,
        "elapsed_ms": total_ms if run else 0.0,
        "cases": cases,
    }
