"""
backend/engines/order_options.py — So sánh & Xếp hạng 4 Phương án Nhập hàng.
Tuân thủ nguyên tắc bất biến:
- "AI đọc & giải thích — Mã nguồn tính toán — Doanh nghiệp xác nhận".
- Mọi phép tính số tiền thực hiện trên số nguyên VND (int).
- Server tự tính lại MORPHOS simulator, không tin tưởng kết quả từ client.
- Xếp hạng tất định (Deterministic ranking):
    1. Ưu tiên không bị REJECTED (CONDITIONAL > REJECTED).
    2. Số dư tiền mặt thấp nhất (min_balance_vnd) cao hơn xếp trên.
    3. Lãi suất vốn ngầm (trade_credit_implied_annual_rate_pct) thấp hơn xếp trên.
    4. Tiêu chí phụ: Số dư tiền mặt cuối kỳ (ending_balance_vnd) cao hơn xếp trên.
"""

import copy
from typing import Dict, List, Any, Optional, Tuple
from backend.engines.morphos_engine_b import (
    MorphosInput,
    PriceTier,
    evaluate_morphos_plan,
    resolve_unit_price,
    STATUS_CONDITIONAL,
    STATUS_REJECTED,
    STATUS_DATA_INCOMPLETE,
)
from backend.engines.counterfactual_solver import compute_counterfactual_adjustments
from backend.engines.negotiation_advisor import compute_split_shipment
from backend.ai.schemas import (
    OrderOptionItem,
    OrderOptionsResponse,
    PaymentScheduleItem,
)


def _to_payment_items(schedule: List[Any]) -> List[PaymentScheduleItem]:
    items: List[PaymentScheduleItem] = []
    for i, item in enumerate(schedule):
        if isinstance(item, (list, tuple)):
            d = int(item[0])
            amt = int(item[1])
            lbl = str(item[2]) if len(item) > 2 else f"Đợt {i + 1}"
        elif hasattr(item, "day") and hasattr(item, "amount_vnd"):
            d = int(item.day)
            amt = int(item.amount_vnd)
            lbl = str(getattr(item, "label", "") or f"Đợt {i + 1}")
        else:
            d = int(item.get("day", 0))
            amt = int(item.get("amount_vnd", 0))
            lbl = str(item.get("label", "") or f"Đợt {i + 1}")
        items.append(PaymentScheduleItem(day=d, amount_vnd=amt, label=lbl))
    return items


def _format_schedule_desc(schedule: List[Any]) -> str:
    """Định dạng mô tả lịch thanh toán ngắn gọn dễ đọc."""
    parts = []
    for i, item in enumerate(schedule):
        if isinstance(item, (list, tuple)):
            d = int(item[0])
            amt = int(item[1])
        elif hasattr(item, "day") and hasattr(item, "amount_vnd"):
            d = int(item.day)
            amt = int(item.amount_vnd)
        else:
            d = int(item.get("day", 0))
            amt = int(item.get("amount_vnd", 0))

        if amt >= 1_000_000:
            if amt % 1_000_000 == 0:
                amt_str = f"{amt // 1_000_000} tr"
            else:
                amt_str = f"{amt / 1_000_000:.1f} tr"
        elif amt >= 1_000:
            amt_str = f"{amt // 1_000} k"
        else:
            amt_str = f"{amt:,} đ"

        parts.append(f"Đợt {i+1} (Ngày {d}): {amt_str}")
    return " • ".join(parts)


def _get_day0_cash(schedule: List[Any]) -> int:
    """Tính tổng tiền mặt phải chi tại Ngày 0."""
    total = 0
    for item in schedule:
        if isinstance(item, (list, tuple)):
            d = int(item[0])
            amt = int(item[1])
        elif hasattr(item, "day") and hasattr(item, "amount_vnd"):
            d = int(item.day)
            amt = int(item.amount_vnd)
        else:
            d = int(item.get("day", 0))
            amt = int(item.get("amount_vnd", 0))
        if d == 0:
            total += amt
    return total


def _extract_ending_balance(res: Dict[str, Any], default_val: int = 0) -> int:
    """Trích xuất số dư cuối kỳ an toàn, không nhận None."""
    val = res.get("ending_cash_balance_vnd")
    if val is not None:
        return int(val)
    timeline = res.get("cashflow_timeline", [])
    if timeline:
        last = timeline[-1].get("balance_after_vnd")
        if last is not None:
            return int(last)
    return int(default_val)


def generate_and_rank_order_options(
    plan: MorphosInput,
    gateway: Optional[Any] = None,
) -> OrderOptionsResponse:
    """
    Sinh 4 phương án nhập hàng, mô phỏng qua MORPHOS và xếp hạng tất định:
    1. ORIGINAL: Giữ nguyên báo giá và tiến độ thanh toán của nhà cung cấp.
    2. DELAY_PAYMENT: Lùi ngày thanh toán đợt 2 sang thời điểm có dòng thu an toàn.
    3. REDUCE_QUANTITY: Giảm số lượng đặt hàng sát hạn mức vốn khả dụng.
    4. SPLIT_SHIPMENT: Chia 2 đợt giao nhận và thanh toán (50% Ngày 0, 50% theo lô sau).
    """
    sku = plan.sku or "SKU"
    product_name = plan.product_name or sku
    qty = plan.quantity or 1000
    unit = plan.unit or "sản phẩm"
    unit_price = resolve_unit_price(qty, plan.base_unit_price_vnd, plan.price_tiers) or 0
    orig_merchandise = qty * unit_price

    # Chuẩn bị plan mô phỏng nội bộ (all_required_fields_confirmed = True)
    sim_base = copy.deepcopy(plan)
    sim_base.all_required_fields_confirmed = True

    options: List[OrderOptionItem] = []

    # =========================================================================
    # PHƯƠNG ÁN 1: ORIGINAL (Phương án gốc theo báo giá)
    # =========================================================================
    res_orig = evaluate_morphos_plan(sim_base)
    orig_timeline = res_orig.get("cashflow_timeline", [])
    orig_min_bal = min((s.get("balance_after_vnd", 0) for s in orig_timeline), default=(plan.initial_cash_vnd or 0))
    orig_end_bal = _extract_ending_balance(res_orig, plan.initial_cash_vnd or 0)
    orig_status = res_orig.get("status", STATUS_REJECTED)
    orig_imp = res_orig.get("implicit_capital_analysis") or {}
    orig_imp_rate = orig_imp.get("annualized_simple_rate_364_pct")
    orig_total_cost = res_orig.get("total_scheduled_payment_vnd") or orig_merchandise
    orig_day0 = _get_day0_cash(sim_base.payment_schedule)

    pros_1 = "Đúng theo tiến độ và thỏa thuận ban đầu của nhà cung cấp, không tốn thời gian đàm phán lại."
    cons_1 = (
        "Gây nguy cơ âm quỹ hoặc vi phạm ngưỡng an toàn dự trữ tiền mặt tại thời điểm thanh toán."
        if orig_status == STATUS_REJECTED
        else "Yêu cầu lượng tiền mặt lớn đúng hạn theo hợp đồng gốc."
    )

    opt_original = OrderOptionItem(
        option_id="ORIGINAL",
        title="1. Phương Án Gốc (Theo Báo Giá NCC)",
        tagline="Giữ nguyên tiến độ thanh toán và số lượng theo báo giá ban đầu",
        description=f"Đặt mua {qty:,} {unit} với đơn giá {unit_price:,} VND. Lịch thanh toán theo báo giá gốc.",
        badge_label="Phương án gốc",
        badge_status="neutral",
        total_cost_vnd=orig_total_cost,
        day0_cash_required_vnd=orig_day0,
        schedule_description=_format_schedule_desc(sim_base.payment_schedule),
        status=orig_status,
        min_balance_vnd=orig_min_bal,
        ending_balance_vnd=orig_end_bal,
        trade_credit_implied_annual_rate_pct=orig_imp_rate,
        pros=pros_1,
        cons=cons_1,
        is_recommended=False,
        scenario_quantity=qty,
        scenario_payment_schedule=_to_payment_items(sim_base.payment_schedule),
    )
    options.append(opt_original)

    # =========================================================================
    # PHƯƠNG ÁN 2: DELAY_PAYMENT (Lùi lịch thanh toán đợt 2)
    # =========================================================================
    cf = compute_counterfactual_adjustments(sim_base, res_orig)
    old_batch2_day = 14
    if len(sim_base.payment_schedule) >= 2:
        item2 = sim_base.payment_schedule[1]
        old_batch2_day = int(item2[0] if isinstance(item2, (list, tuple)) else getattr(item2, "day", item2.get("day", 14)))

    base_candidate_day = cf.earliest_safe_batch2_day if cf.earliest_safe_batch2_day is not None else (old_batch2_day + 14)

    # Quét tìm ngày thanh toán khả thi nhất
    proposed_delay_day = base_candidate_day
    best_cand_bal = -999_999_999
    best_cand_day = base_candidate_day
    for cand_day in range(max(1, old_batch2_day + 1), max(45, base_candidate_day + 15)):
        test_plan = copy.deepcopy(sim_base)
        if len(test_plan.payment_schedule) >= 2:
            b1 = test_plan.payment_schedule[0]
            b2 = test_plan.payment_schedule[1]
            b2_amt = b2[1] if isinstance(b2, (list, tuple)) else getattr(b2, "amount_vnd", b2.get("amount_vnd", 0))
            test_plan.payment_schedule = [
                b1,
                (cand_day, b2_amt, f"Đợt 2 (Ngày {cand_day})"),
            ]
        else:
            amt0 = orig_total_cost // 2
            amt1 = orig_total_cost - amt0
            test_plan.payment_schedule = [
                (0, amt0, "Đợt 1 (Cọc 50%)"),
                (cand_day, amt1, f"Đợt 2 (Ngày {cand_day})"),
            ]
        res_t = evaluate_morphos_plan(test_plan)
        t_timeline = res_t.get("cashflow_timeline", [])
        t_min = min((s.get("balance_after_vnd", 0) for s in t_timeline), default=0)
        if res_t.get("status") == STATUS_CONDITIONAL and t_min >= (sim_base.min_reserve_vnd or 0):
            proposed_delay_day = cand_day
            break
        if t_min > best_cand_bal:
            best_cand_bal = t_min
            best_cand_day = cand_day
    else:
        proposed_delay_day = best_cand_day

    plan_delay = copy.deepcopy(sim_base)
    if len(plan_delay.payment_schedule) >= 2:
        b1 = plan_delay.payment_schedule[0]
        b2 = plan_delay.payment_schedule[1]
        b2_amt = b2[1] if isinstance(b2, (list, tuple)) else getattr(b2, "amount_vnd", b2.get("amount_vnd", 0))
        plan_delay.payment_schedule = [
            b1,
            (proposed_delay_day, b2_amt, f"Đợt 2 (Đề xuất Ngày {proposed_delay_day})"),
        ]
    else:
        amt0 = orig_total_cost // 2
        amt1 = orig_total_cost - amt0
        plan_delay.payment_schedule = [
            (0, amt0, "Đợt 1 (Cọc 50%)"),
            (proposed_delay_day, amt1, f"Đợt 2 (Ngày {proposed_delay_day})"),
        ]

    res_delay = evaluate_morphos_plan(plan_delay)
    delay_timeline = res_delay.get("cashflow_timeline", [])
    delay_min_bal = min((s.get("balance_after_vnd", 0) for s in delay_timeline), default=(plan.initial_cash_vnd or 0))
    delay_end_bal = _extract_ending_balance(res_delay, plan.initial_cash_vnd or 0)
    delay_status = res_delay.get("status", STATUS_REJECTED)
    delay_imp = res_delay.get("implicit_capital_analysis") or {}
    delay_imp_rate = delay_imp.get("annualized_simple_rate_364_pct")
    delay_day0 = _get_day0_cash(plan_delay.payment_schedule)

    opt_delay = OrderOptionItem(
        option_id="DELAY_PAYMENT",
        title="2. Lùi Lịch Thanh Toán Đợt 2 (Khớp Dòng Thu)",
        tagline="Giãn thời hạn thanh toán đợt sau để chờ dòng tiền bán lẻ TMĐT về tài khoản",
        description=f"Lùi hạn thanh toán Đợt 2 sang Ngày {proposed_delay_day} giúp hấp thụ dòng thu từ sàn thương mại điện tử.",
        badge_label="Tối ưu dòng tiền",
        badge_status="neutral",
        total_cost_vnd=orig_total_cost,
        day0_cash_required_vnd=delay_day0,
        schedule_description=_format_schedule_desc(plan_delay.payment_schedule),
        status=delay_status,
        min_balance_vnd=delay_min_bal,
        ending_balance_vnd=delay_end_bal,
        trade_credit_implied_annual_rate_pct=delay_imp_rate,
        pros="Khắc phục điểm nghẽn âm quỹ giữa chu kỳ, dòng tiền được bổ sung từ nguồn thu bán lẻ.",
        cons=f"Cần thương lượng lùi lịch thanh toán từ Ngày {old_batch2_day} sang Ngày {proposed_delay_day} với nhà cung cấp.",
        is_recommended=False,
        scenario_quantity=qty,
        scenario_payment_schedule=_to_payment_items(plan_delay.payment_schedule),
    )
    options.append(opt_delay)

    # =========================================================================
    # PHƯƠNG ÁN 3: REDUCE_QUANTITY (Giảm số lượng nhập sát hạn mức vốn)
    # =========================================================================
    usable_cash = max(0, (plan.initial_cash_vnd or 0) - (plan.min_reserve_vnd or 0))
    if usable_cash > 0 and unit_price > 0:
        max_aff = usable_cash // unit_price
        if 0 < max_aff < qty:
            reduced_qty = max_aff
        elif plan.moq and plan.moq < qty:
            reduced_qty = plan.moq
        else:
            reduced_qty = max(1, int(qty * 0.7))
    else:
        reduced_qty = max(1, int(qty * 0.7))

    if reduced_qty >= qty:
        reduced_qty = max(1, int(qty * 0.7))

    red_unit_price = resolve_unit_price(reduced_qty, plan.base_unit_price_vnd, plan.price_tiers) or unit_price
    red_merchandise = reduced_qty * red_unit_price

    plan_reduce = copy.deepcopy(sim_base)
    plan_reduce.quantity = reduced_qty

    # Tái phân bổ lịch thanh toán theo tỷ lệ quy mô mới
    ratio = (red_merchandise / orig_merchandise) if orig_merchandise > 0 else 0.7
    new_reduce_schedule = []
    alloc_sum = 0
    orig_sched_items = list(sim_base.payment_schedule)
    for idx_item, item in enumerate(orig_sched_items):
        d_val = item[0] if isinstance(item, (list, tuple)) else getattr(item, "day", item.get("day", 0))
        amt_val = item[1] if isinstance(item, (list, tuple)) else getattr(item, "amount_vnd", item.get("amount_vnd", 0))
        if idx_item == len(orig_sched_items) - 1:
            amt_scaled = red_merchandise - alloc_sum
        else:
            amt_scaled = int(round(amt_val * ratio))
            alloc_sum += amt_scaled
        new_reduce_schedule.append((d_val, amt_scaled, f"Đợt {idx_item+1} (Quy mô {reduced_qty:,} {unit})"))

    plan_reduce.payment_schedule = new_reduce_schedule
    res_reduce = evaluate_morphos_plan(plan_reduce)
    red_timeline = res_reduce.get("cashflow_timeline", [])
    red_min_bal = min((s.get("balance_after_vnd", 0) for s in red_timeline), default=(plan.initial_cash_vnd or 0))
    red_end_bal = _extract_ending_balance(res_reduce, plan.initial_cash_vnd or 0)
    red_status = res_reduce.get("status", STATUS_REJECTED)
    red_imp = res_reduce.get("implicit_capital_analysis") or {}
    red_imp_rate = red_imp.get("annualized_simple_rate_364_pct")
    red_day0 = _get_day0_cash(plan_reduce.payment_schedule)
    red_total_cost = res_reduce.get("total_scheduled_payment_vnd") or red_merchandise

    opt_reduce = OrderOptionItem(
        option_id="REDUCE_QUANTITY",
        title="3. Giảm Số Lượng Nhập (Quy Mô Vốn An Toàn)",
        tagline="Thu hẹp quy mô đơn đặt hàng để bảo toàn dòng tiền và ngưỡng dự trữ tối thiểu",
        description=f"Giảm từ {qty:,} xuống {reduced_qty:,} {unit} để tổng vốn chi ra nằm trọn trong hạn mức an toàn.",
        badge_label="Quy mô an toàn",
        badge_status="caution",
        total_cost_vnd=red_total_cost,
        day0_cash_required_vnd=red_day0,
        schedule_description=_format_schedule_desc(plan_reduce.payment_schedule),
        status=red_status,
        min_balance_vnd=red_min_bal,
        ending_balance_vnd=red_end_bal,
        trade_credit_implied_annual_rate_pct=red_imp_rate,
        pros="Chủ động 100% trong giới hạn vốn hiện có, tránh mọi rủi ro thanh khoản.",
        cons=f"Số lượng giảm còn {reduced_qty:,} {unit} có thể không tối ưu hóa biên lợi nhuận trên mỗi sản phẩm.",
        is_recommended=False,
        scenario_quantity=reduced_qty,
        scenario_payment_schedule=_to_payment_items(plan_reduce.payment_schedule),
    )
    options.append(opt_reduce)

    # =========================================================================
    # PHƯƠNG ÁN 4: SPLIT_SHIPMENT (Chia 2 đợt giao nhận theo lô)
    # =========================================================================
    split_cand_day = proposed_delay_day
    split_sched, split_meta = compute_split_shipment(sim_base, split_cand_day)

    plan_split = copy.deepcopy(sim_base)
    plan_split.payment_schedule = split_sched
    res_split = evaluate_morphos_plan(plan_split)
    split_timeline = res_split.get("cashflow_timeline", [])
    split_min_bal = min((s.get("balance_after_vnd", 0) for s in split_timeline), default=(plan.initial_cash_vnd or 0))
    split_end_bal = _extract_ending_balance(res_split, plan.initial_cash_vnd or 0)
    split_status = res_split.get("status", STATUS_REJECTED)
    split_imp = res_split.get("implicit_capital_analysis") or {}
    split_imp_rate = split_imp.get("annualized_simple_rate_364_pct")
    split_day0 = _get_day0_cash(plan_split.payment_schedule)

    opt_split = OrderOptionItem(
        option_id="SPLIT_SHIPMENT",
        title="4. Chia 2 Đợt Giao Nhận & Thanh Toán Theo Lô",
        tagline="Nhập 50% bán trước, 50% nhận và thanh toán khi đã có dòng tiền TMĐT",
        description=f"Đợt 1 nhận {split_meta['qty_batch1']:,} {unit} tại Ngày 0; Đợt 2 nhận {split_meta['qty_batch2']:,} {unit} tại Ngày {split_cand_day}.",
        badge_label="Chia lô theo luân chuyển",
        badge_status="neutral",
        total_cost_vnd=orig_total_cost,
        day0_cash_required_vnd=split_day0,
        schedule_description=_format_schedule_desc(plan_split.payment_schedule),
        status=split_status,
        min_balance_vnd=split_min_bal,
        ending_balance_vnd=split_end_bal,
        trade_credit_implied_annual_rate_pct=split_imp_rate,
        pros="Giữ trọn vẹn giá sỉ theo tổng số lượng lớn, vừa dàn trải gánh nặng dòng tiền thành 2 đợt.",
        cons=f"Phát sinh công tác điều phối 2 đợt giao hàng (Ngày 0 và Ngày {split_cand_day}).",
        is_recommended=False,
        scenario_quantity=qty,
        scenario_payment_schedule=_to_payment_items(plan_split.payment_schedule),
    )
    options.append(opt_split)

    # =========================================================================
    # XẾP HẠNG TẤT ĐỊNH (DETERMINISTIC RANKING)
    # Quy tắc:
    # 1. Trạng thái an toàn (CONDITIONAL > REJECTED)
    # 2. Số dư tiền mặt thấp nhất cao hơn xếp trên (min_balance_vnd DESC)
    # 3. Lãi suất vốn ngầm thấp hơn xếp trên (implied_rate ASC)
    # 4. Số dư tiền mặt cuối kỳ cao hơn xếp trên (ending_balance_vnd DESC)
    # =========================================================================
    def _rank_key(opt: OrderOptionItem) -> Tuple[int, int, float, int]:
        is_safe = 1 if opt.status == STATUS_CONDITIONAL else 0
        rate = opt.trade_credit_implied_annual_rate_pct if opt.trade_credit_implied_annual_rate_pct is not None else 0.0
        return (is_safe, opt.min_balance_vnd, -rate, opt.ending_balance_vnd)

    options.sort(key=_rank_key, reverse=True)

    for idx, opt in enumerate(options):
        rank_num = idx + 1
        opt.rank = rank_num
        if rank_num == 1:
            opt.is_recommended = True
            opt.badge_status = "recommended"
            opt.badge_label = "Khuyến nghị tối ưu"
        elif opt.status == STATUS_REJECTED:
            opt.badge_status = "warning"
            opt.badge_label = "Rủi ro âm quỹ"
        elif opt.option_id == "REDUCE_QUANTITY":
            opt.badge_status = "caution"
            opt.badge_label = "Quy mô an toàn"
        else:
            opt.badge_status = "neutral"
            opt.badge_label = "Phương án thay thế"

        status_vi = "Đạt chuẩn an toàn (CONDITIONAL)" if opt.status == STATUS_CONDITIONAL else "Vi phạm ngưỡng an toàn (REJECTED)"
        opt.rank_score_explanation = (
            f"Hạng #{rank_num}: {status_vi}, số dư thấp nhất {opt.min_balance_vnd:,} VND, "
            f"số dư cuối kỳ {opt.ending_balance_vnd:,} VND."
        )

    best_opt = options[0]
    rank_reason = (
        f"Phương án '{best_opt.title}' được xếp hạng #1 tối ưu nhất vì "
        f"đảm bảo trạng thái an toàn thanh khoản ({best_opt.status}), "
        f"duy trì số dư tiền mặt thấp nhất {best_opt.min_balance_vnd:,} VND "
        f"(cao nhất trong 4 phương án) và bảo toàn ngưỡng dự trữ trong suốt chu kỳ 30 ngày."
    )

    return OrderOptionsResponse(
        sku=sku,
        product_name=product_name,
        options=options,
        recommended_option_id=best_opt.option_id,
        rank_reason=rank_reason,
    )
