"""
backend/engines/morphos_engine_b.py — Động cơ Tài chính Xác định MORPHOS (Chức năng B).
Chân lý tài chính duy nhất (Single Source of Financial Truth) của VIETBIZ GENESIS.

Nguyên tắc bất biến:
- 100% phép tính thực hiện trên số nguyên VND (int).
- Quy tắc trong cùng một ngày: CHI TRƯỚC - THU SAU để phát hiện đúng mốc thiếu tiền tức thời.
- Chỉ nhận dữ liệu đã được người dùng xác nhận (confirmed=True).
- Đúng 3 trạng thái kết luận: DATA_INCOMPLETE, REJECTED, CONDITIONAL.
- Tuyệt đối không có trạng thái AI "đã duyệt" hoặc "chắc chắn khả thi".
"""

from typing import Dict, List, Optional, Any, Tuple
from dataclasses import dataclass, field

STATUS_DATA_INCOMPLETE = "DATA_INCOMPLETE"
STATUS_REJECTED = "REJECTED"
STATUS_CONDITIONAL = "CONDITIONAL"


@dataclass
class PriceTier:
    min_qty: int
    max_qty: Optional[int]
    unit_price_vnd: int


@dataclass
class CashEvent:
    day: int
    event_type: str  # "outflow" | "inflow"
    amount_vnd: int
    label: str
    is_uncertain: bool = False
    confirmed: bool = True


@dataclass
class MorphosInput:
    sku: str
    product_name: str
    quantity: Optional[int]
    unit: str = "hộp"
    moq: Optional[int] = None
    base_unit_price_vnd: Optional[int] = None
    price_tiers: List[PriceTier] = field(default_factory=list)
    quote_valid_until_day: Optional[int] = None
    acceptance_day: int = 0
    initial_cash_vnd: Optional[int] = None
    min_reserve_vnd: int = 0
    payment_schedule: List[Tuple[int, int, str]] = field(default_factory=list)  # (day, amount_vnd, label)
    expected_inflows: List[Tuple[int, int, str, bool]] = field(default_factory=list)  # (day, amount_vnd, label, is_uncertain)
    inflow_realization_rate: float = 1.0
    inflow_delay_days: int = 0
    shipping_fee_vnd: Optional[int] = None
    tax_vnd: Optional[int] = None
    other_cost_vnd: Optional[int] = None
    all_required_fields_confirmed: bool = False
    unconfirmed_field_names: List[str] = field(default_factory=list)
    manual_scenario: bool = False
    spot_total_price_vnd: Optional[int] = None
    spot_payment_day: int = 0
    short_term_loan_rate_annual: float = 0.15


def resolve_unit_price(quantity: int, base_price: Optional[int], tiers: List[PriceTier]) -> Optional[int]:
    """Xác định đơn giá VND nguyên đồng theo bậc số lượng (nếu có)."""
    for tier in tiers:
        if quantity >= tier.min_qty and (tier.max_qty is None or quantity <= tier.max_qty):
            return int(tier.unit_price_vnd)
    return int(base_price) if base_price is not None else None


def evaluate_morphos_plan(plan: MorphosInput) -> Dict[str, Any]:
    """
    Thực hiện toàn bộ phép kiểm MORPHOS trên đơn vị VND nguyên đồng (int):
    1. Kiểm tra dữ liệu bắt buộc và trạng thái xác nhận của người dùng -> DATA_INCOMPLETE.
    2. Kiểm tra ràng buộc MOQ, thời hạn hiệu lực báo giá, tổng lịch thanh toán khớp tiền hàng.
    3. Mô phỏng dòng tiền theo quy tắc THU - CHI CÙNG NGÀY (Mục 4.3):
       Xử lý tất cả các khoản CHI trước các khoản THU trong cùng một ngày để kiểm tra số dư thấp nhất.
    4. Tính Chi phí vốn ngầm (Implicit Capital Cost - Mục 4.4) và đối chiếu với phương án vay ngắn hạn.
    5. Trả về đúng 1 trong 3 trạng thái: DATA_INCOMPLETE, REJECTED, hoặc CONDITIONAL.
    """
    missing_fields: List[str] = []
    violations: List[str] = []
    conditional_notes: List[str] = []
    if plan.manual_scenario:
        conditional_notes.append(
            "Kịch bản tự nhập chưa được đối chiếu với báo giá hoặc chứng từ gốc của nhà cung cấp."
        )

    if not plan.sku or not str(plan.sku).strip():
        missing_fields.append("sku (Mã sản phẩm)")
    if plan.quantity is None or plan.quantity <= 0:
        missing_fields.append("quantity (Số lượng đặt > 0)")
    if plan.moq is None or plan.moq <= 0:
        missing_fields.append("moq (Số lượng đặt tối thiểu MOQ)")
    if plan.initial_cash_vnd is None or plan.initial_cash_vnd < 0:
        missing_fields.append("initial_cash_vnd (Tiền mặt sẵn có ban đầu)")
    if plan.quote_valid_until_day is None:
        missing_fields.append("quote_valid_until_day (Thời hạn hiệu lực báo giá)")
    if not plan.payment_schedule:
        missing_fields.append("payment_schedule (Lịch thanh toán)")

    unit_price_vnd = None
    if plan.quantity is not None and plan.quantity > 0:
        unit_price_vnd = resolve_unit_price(plan.quantity, plan.base_unit_price_vnd, plan.price_tiers)
    if unit_price_vnd is None or unit_price_vnd <= 0:
        missing_fields.append("unit_price_vnd (Đơn giá hợp lệ)")

    if not plan.all_required_fields_confirmed or plan.unconfirmed_field_names:
        for f_name in plan.unconfirmed_field_names:
            missing_fields.append(f"Chưa xác nhận trường báo giá: {f_name}")
        if not plan.unconfirmed_field_names:
            missing_fields.append("Người dùng chưa xác nhận đầy đủ các trường báo giá trích xuất")

    if missing_fields:
        return {
            "status": STATUS_DATA_INCOMPLETE,
            "sku": plan.sku,
            "product_name": plan.product_name,
            "missing_fields": missing_fields,
            "violations": [],
            "conditional_notes": conditional_notes + [
                "Hệ thống yêu cầu bổ sung hoặc xác nhận đầy đủ các trường bắt buộc trước khi tính toán kết luận."
            ],
            "merchandise_subtotal_vnd": None,
            "total_scheduled_payment_vnd": None,
            "ending_cash_balance_vnd": None,
            "cashflow_timeline": [],
            "negative_milestones": [],
            "implicit_capital_analysis": None,
        }

    # Đã đủ dữ liệu bắt buộc -> Thực hiện phép tính VND nguyên đồng
    assert plan.quantity is not None
    assert plan.moq is not None
    assert unit_price_vnd is not None
    assert plan.initial_cash_vnd is not None
    assert plan.quote_valid_until_day is not None

    merchandise_subtotal_vnd = int(plan.quantity) * int(unit_price_vnd)
    shipping_vnd = int(plan.shipping_fee_vnd) if plan.shipping_fee_vnd is not None and plan.shipping_fee_vnd > 0 else 0
    tax_vnd = int(plan.tax_vnd) if plan.tax_vnd is not None and plan.tax_vnd > 0 else 0
    other_vnd = int(plan.other_cost_vnd) if plan.other_cost_vnd is not None and plan.other_cost_vnd > 0 else 0
    total_modeled_cost_vnd = merchandise_subtotal_vnd + shipping_vnd + tax_vnd + other_vnd

    scheduled_payment_sum_vnd = sum(int(amt) for _, amt, _ in plan.payment_schedule)
    total_extra_fees = shipping_vnd + tax_vnd + other_vnd
    extra_fee_events: List[CashEvent] = []

    # Kiểm tra xem các khoản phí phát sinh đã nằm trong payment_schedule chưa
    if total_extra_fees > 0:
        if scheduled_payment_sum_vnd == total_modeled_cost_vnd:
            # Lịch thanh toán đã bao gồm toàn bộ tiền hàng + thuế + vận chuyển
            pass
        elif scheduled_payment_sum_vnd == merchandise_subtotal_vnd or (scheduled_payment_sum_vnd + total_extra_fees == total_modeled_cost_vnd):
            # Lịch thanh toán chỉ cho tiền hàng -> tự động tạo CashEvent outflow cho các khoản phí
            fee_day = int(plan.acceptance_day or 0)
            if shipping_vnd > 0:
                extra_fee_events.append(
                    CashEvent(day=fee_day, event_type="outflow", amount_vnd=shipping_vnd, label="Phí vận chuyển", is_uncertain=False)
                )
            if tax_vnd > 0:
                extra_fee_events.append(
                    CashEvent(day=fee_day, event_type="outflow", amount_vnd=tax_vnd, label="Thuế VAT", is_uncertain=False)
                )
            if other_vnd > 0:
                extra_fee_events.append(
                    CashEvent(day=fee_day, event_type="outflow", amount_vnd=other_vnd, label="Chi phí khác", is_uncertain=False)
                )
        else:
            if plan.shipping_fee_vnd is None or plan.tax_vnd is None:
                violations.append(
                    f"Lệch tổng thanh toán: Tổng lịch thanh toán ({scheduled_payment_sum_vnd:,} VND) "
                    f"không khớp với tiền hàng ({merchandise_subtotal_vnd:,} VND)."
                )
            else:
                violations.append(
                    f"Lệch tổng thanh toán: Tổng lịch thanh toán ({scheduled_payment_sum_vnd:,} VND) "
                    f"không khớp với tiền hàng ({merchandise_subtotal_vnd:,} VND) hay tổng chi phí ({total_modeled_cost_vnd:,} VND)."
                )
    else:
        if scheduled_payment_sum_vnd != merchandise_subtotal_vnd:
            violations.append(
                f"Lệch tổng thanh toán: Tổng lịch thanh toán ({scheduled_payment_sum_vnd:,} VND) "
                f"không khớp với tiền hàng ({merchandise_subtotal_vnd:,} VND)."
            )

    if plan.shipping_fee_vnd is None or plan.tax_vnd is None:
        conditional_notes.append(
            "Chưa có dữ liệu đầy đủ về thuế/phí vận chuyển; kết quả hiện chỉ phản ánh chi phí trong phạm vi đầu vào, không phải tổng chi phí cuối cùng."
        )

    # 1. Kiểm tra MOQ
    if plan.quantity < plan.moq:
        violations.append(
            f"Vi phạm MOQ: Số lượng đặt ({plan.quantity:,} {plan.unit}) thấp hơn MOQ của nhà cung cấp ({plan.moq:,} {plan.unit})."
        )

    # 2. Kiểm tra hiệu lực báo giá
    if plan.acceptance_day > plan.quote_valid_until_day:
        violations.append(
            f"Báo giá hết hiệu lực: Ngày chấp nhận phương án (Ngày {plan.acceptance_day}) vượt quá thời hạn hiệu lực báo giá (Ngày {plan.quote_valid_until_day})."
        )

    # 3. Mô phỏng dòng tiền: trong cùng 1 ngày CHI trước THU sau
    events_by_day: Dict[int, Dict[str, List[CashEvent]]] = {}

    for day, amt, lbl in plan.payment_schedule:
        d = int(day)
        events_by_day.setdefault(d, {"outflows": [], "inflows": []})
        events_by_day[d]["outflows"].append(
            CashEvent(day=d, event_type="outflow", amount_vnd=int(amt), label=lbl, is_uncertain=False)
        )

    # Đưa các sự kiện chi phí phát sinh ngoài lịch thanh toán vào events_by_day
    for fee_ev in extra_fee_events:
        d = fee_ev.day
        events_by_day.setdefault(d, {"outflows": [], "inflows": []})
        events_by_day[d]["outflows"].append(fee_ev)

    for day, amt, lbl, uncertain in plan.expected_inflows:
        effective_day = int(day) + int(plan.inflow_delay_days)
        effective_amt = int(round(int(amt) * float(plan.inflow_realization_rate)))
        events_by_day.setdefault(effective_day, {"outflows": [], "inflows": []})
        display_lbl = f"{lbl} (chưa chắc)" if uncertain else lbl
        events_by_day[effective_day]["inflows"].append(
            CashEvent(
                day=effective_day,
                event_type="inflow",
                amount_vnd=effective_amt,
                label=f"{display_lbl} (Tỷ lệ thu: {plan.inflow_realization_rate*100:.0f}%, trễ: {plan.inflow_delay_days} ngày)",
                is_uncertain=uncertain,
            )
        )
        if uncertain:
            conditional_notes.append(
                f"Khoản thu dự kiến '{lbl}' ({effective_amt:,} VND tại Ngày {effective_day}) là giả định kịch bản, chưa phải tiền mặt chắc chắn."
            )

    sorted_days = sorted(events_by_day.keys())
    current_balance = int(plan.initial_cash_vnd)
    timeline: List[Dict[str, Any]] = [
        {
            "day": 0,
            "phase": "OPENING",
            "description": "Tiền sẵn có đầu ngày 0",
            "delta_vnd": 0,
            "balance_after_vnd": current_balance,
            "is_deficit": current_balance < plan.min_reserve_vnd,
        }
    ]
    negative_milestones: List[Dict[str, Any]] = []

    for d in sorted_days:
        day_bucket = events_by_day[d]
        # BƯỚC A: Xử lý toàn bộ các khoản CHI trong ngày d trước
        for out_ev in day_bucket["outflows"]:
            current_balance -= out_ev.amount_vnd
            is_def = current_balance < plan.min_reserve_vnd
            step_record = {
                "day": d,
                "phase": "OUTFLOW_FIRST",
                "description": out_ev.label,
                "delta_vnd": -out_ev.amount_vnd,
                "balance_after_vnd": current_balance,
                "is_deficit": is_def,
            }
            timeline.append(step_record)
            if is_def:
                negative_milestones.append(step_record)
                violations.append(
                    f"Thiếu hụt dòng tiền tại Ngày {d} ({out_ev.label}): Số dư sau chi là {current_balance:,} VND (thấp hơn mức tối thiểu {plan.min_reserve_vnd:,} VND)."
                )

        # BƯỚC B: Xử lý các khoản THU trong ngày d sau khi đã trừ khoản chi
        for in_ev in day_bucket["inflows"]:
            current_balance += in_ev.amount_vnd
            is_def = current_balance < plan.min_reserve_vnd
            step_record = {
                "day": d,
                "phase": "INFLOW_SECOND",
                "description": in_ev.label,
                "delta_vnd": in_ev.amount_vnd,
                "balance_after_vnd": current_balance,
                "is_deficit": is_def,
            }
            timeline.append(step_record)

    # 4. Tính Chi phí vốn ngầm (Implicit Capital Cost)
    implicit_capital_analysis: Optional[Dict[str, Any]] = None
    if plan.spot_total_price_vnd is not None and plan.spot_total_price_vnd > 0 and len(plan.payment_schedule) >= 2:
        spot_price = int(plan.spot_total_price_vnd)
        installment_total = scheduled_payment_sum_vnd
        extra_cost_vnd = installment_total - spot_price
        extra_cost_pct_vs_spot = (extra_cost_vnd / spot_price) * 100.0

        day0_paid = sum(amt for d, amt, _ in plan.payment_schedule if d == plan.spot_payment_day)
        retained_principal_vnd = spot_price - day0_paid
        last_payment_day = max(d for d, _, _ in plan.payment_schedule)
        deferral_days = max(1, last_payment_day - plan.spot_payment_day)

        if retained_principal_vnd > 0:
            period_rate = extra_cost_vnd / retained_principal_vnd
            annualized_simple_364 = period_rate * (364.0 / deferral_days) * 100.0
            annualized_simple_365 = period_rate * (365.0 / deferral_days) * 100.0
        else:
            period_rate = 0.0
            annualized_simple_364 = 0.0
            annualized_simple_365 = 0.0

        shortfall_at_day0_vnd = max(0, spot_price - int(plan.initial_cash_vnd))
        loan_interest_365_vnd = int(
            round(shortfall_at_day0_vnd * plan.short_term_loan_rate_annual * (deferral_days / 365.0))
        )
        net_saving_with_loan_vnd = extra_cost_vnd - loan_interest_365_vnd

        implicit_capital_analysis = {
            "spot_total_price_vnd": spot_price,
            "installment_total_price_vnd": installment_total,
            "extra_cost_vnd": extra_cost_vnd,
            "extra_cost_pct_vs_spot": round(extra_cost_pct_vs_spot, 2),
            "day0_installment_paid_vnd": day0_paid,
            "retained_principal_vnd": retained_principal_vnd,
            "deferral_days": deferral_days,
            "implicit_period_cost_pct": round(period_rate * 100.0, 2),
            "annualized_simple_rate_364_pct": round(annualized_simple_364, 2),
            "annualized_simple_rate_365_pct": round(annualized_simple_365, 2),
            "shortfall_at_day0_for_spot_vnd": shortfall_at_day0_vnd,
            "assumed_bank_loan_rate_annual_pct": round(plan.short_term_loan_rate_annual * 100.0, 2),
            "estimated_bank_loan_interest_vnd": loan_interest_365_vnd,
            "net_saving_if_borrow_and_pay_spot_vnd": net_saving_with_loan_vnd,
            "assumptions": "Giả định: kỳ trả chậm tính đến ngày thanh toán cuối cùng; lãi suất tính trên phần tiền thiếu hụt nếu trả ngay.",
        }

    conditional_notes.append(
        "Kết quả CONDITIONAL không phải là phê duyệt giao dịch; cần nhà cung cấp xác nhận điều khoản và chủ shop tự quyết định."
    )

    final_status = STATUS_REJECTED if violations else STATUS_CONDITIONAL

    return {
        "status": final_status,
        "sku": plan.sku,
        "product_name": plan.product_name,
        "quantity": plan.quantity,
        "unit": plan.unit,
        "moq": plan.moq,
        "applied_unit_price_vnd": unit_price_vnd,
        "merchandise_subtotal_vnd": merchandise_subtotal_vnd,
        "total_modeled_cost_vnd": total_modeled_cost_vnd,
        "total_scheduled_payment_vnd": scheduled_payment_sum_vnd,
        "ending_cash_balance_vnd": current_balance,
        "missing_fields": [],
        "violations": violations,
        "conditional_notes": conditional_notes,
        "cashflow_timeline": timeline,
        "negative_milestones": negative_milestones,
        "implicit_capital_analysis": implicit_capital_analysis,
    }


def generate_markdown_report(result: Dict[str, Any]) -> str:
    """Xuất báo cáo kiểm tra phương án nhập hàng ra định dạng Markdown."""
    lines = [
        "# BÁO CÁO KIỂM TRA PHƯƠNG ÁN NHẬP HÀNG — VIETBIZ GENESIS (MORPHOS)",
        "",
        f"- **Mã SKU**: `{result.get('sku', 'N/A')}`",
        f"- **Sản phẩm**: {result.get('product_name', 'N/A')}",
        f"- **Trạng thái kiểm tra nội bộ**: **{result.get('status')}** *(Lưu ý: Không đồng nghĩa với quyết định phê duyệt của nhà cung cấp hay ngân hàng)*",
        "",
    ]
    if result["status"] == STATUS_DATA_INCOMPLETE:
        lines.append("## 1. Các trường dữ liệu bắt buộc bị thiếu hoặc chưa xác nhận")
        for mf in result.get("missing_fields", []):
            lines.append(f"- [ ] {mf}")
        return "\n".join(lines)

    lines.extend([
        "## 1. Tóm tắt thông số phương án",
        f"- Số lượng đặt: {result.get('quantity', 0):,} {result.get('unit', 'hộp')}",
        f"- Đơn giá áp dụng: {result.get('applied_unit_price_vnd', 0):,} VND",
        f"- Tiền hàng (tạm tính): {result.get('merchandise_subtotal_vnd', 0):,} VND",
        f"- Tổng lịch thanh toán mô hình: {result.get('total_scheduled_payment_vnd', 0):,} VND",
        f"- Số dư tiền mặt cuối kỳ: {result.get('ending_cash_balance_vnd', 0):,} VND",
        "",
    ])

    if result.get("violations"):
        lines.append("## 2. Rào cản vi phạm nghiêm trọng (REJECTED)")
        for v in result["violations"]:
            lines.append(f"- :x: {v}")
        lines.append("")

    if result.get("negative_milestones"):
        lines.append("## 3. Các mốc thâm hụt tiền mặt tức thời (Quy tắc Chi trước - Thu sau)")
        for m in result["negative_milestones"]:
            lines.append(f"- **Ngày {m['day']}**: {m['description']} -> Số dư sau chi: {m['balance_after_vnd']:,} VND")
        lines.append("")

    if result.get("implicit_capital_analysis"):
        ica = result["implicit_capital_analysis"]
        lines.extend([
            "## 4. Phân tích Chi phí vốn ngầm (Trade Credit vs. Vay ngắn hạn)",
            f"- Trả góp cao hơn trả ngay: {ica['extra_cost_vnd']:,} VND ({ica['extra_cost_pct_vs_spot']}%)",
            f"- Lãi suất danh nghĩa kỳ ({ica['deferral_days']} ngày): {ica['implicit_period_cost_pct']}%",
            f"- Lãi suất quy đổi năm (chuẩn 364 ngày): {ica['annualized_simple_rate_364_pct']}%/năm",
            f"- Lãi suất quy đổi năm (chuẩn 365 ngày): {ica['annualized_simple_rate_365_pct']}%/năm",
            f"- Giả định vay ngân hàng ngắn hạn ({ica['assumed_bank_loan_rate_annual_pct']}%/năm) để trả ngay: Tiết kiệm ròng {ica['net_saving_if_borrow_and_pay_spot_vnd']:,} VND",
            "",
        ])

    lines.append("## 5. Ghi chú điều kiện & Khuyến cáo")
    for cn in result.get("conditional_notes", []):
        lines.append(f"- :warning: {cn}")

    return "\n".join(lines)
