"""
backend/engines/sourcing_optimizer.py — Phân Tích Hiệu Quả Kinh Doanh & Số Lượng Nhập Tối Ưu.
Tuân thủ nguyên tắc bất biến:
- Toàn bộ tính toán tiền tệ thực hiện trên số nguyên VND (int).
- Mọi giả định đầu vào từ người dùng (giá bán lẻ, phí sàn, tốc độ bán) đều gắn nhãn "giả định" (assumption).
- Thiếu đầu vào cần thiết -> Trả DATA_INCOMPLETE kèm danh sách missing_fields.
- Phân tích độ nhạy (Sensitivity): -30% tốc độ bán, -10% giá bán.
- Kiểm tra ràng buộc (MOQ, lịch thanh toán, ngưỡng dự phòng tiền mặt): phương án vi phạm bị loại.
  Nếu mọi phương án đều vi phạm -> Trả INFEASIBLE kèm danh sách blocking_constraints, không trả số lượng.
"""

import math
from typing import Dict, List, Any, Optional, Union
from backend.engines.morphos_engine_b import (
    STATUS_CONDITIONAL,
    STATUS_REJECTED,
    STATUS_DATA_INCOMPLETE,
)
from backend.ai.schemas import (
    StandardQuoteRecord,
    SourcingOptimizationInput,
    SourcingOptimizationResponse,
    SensitivityScenario,
)
from backend.database.db_manager import get_confirmed_quote


def _compute_unit_economics_for_price(
    price_vnd: int,
    landed_cost_per_unit_vnd: int,
    platform_fee_pct: float,
    operating_cost_per_unit_vnd: int,
    ad_spend_per_order_vnd: int,
    tax_rate_pct: float,
    fixed_fee_per_order_vnd: int,
    cod_return_rate: float,
    return_shipping_cost_vnd: int,
    damage_rate_on_return: float,
) -> Dict[str, Any]:
    """Tính toán đồng nhất doanh thu thuần kỳ vọng và biên gộp/đơn có hoàn COD, ads, thuế và tỷ lệ hư hỏng hàng hoàn."""
    success_rate = 1.0 - cod_return_rate
    platform_fee_vnd = int(round(price_vnd * platform_fee_pct)) + fixed_fee_per_order_vnd
    tax_vnd = int(round(price_vnd * (tax_rate_pct / 100.0)))
    net_rev_delivered = price_vnd - platform_fee_vnd - tax_vnd
    expected_net_rev_per_unit = (
        int(round(success_rate * net_rev_delivered))
        - operating_cost_per_unit_vnd
        - ad_spend_per_order_vnd
        - int(round(cod_return_rate * return_shipping_cost_vnd))
    )
    effective_cogs_per_unit = int(
        round(landed_cost_per_unit_vnd * (success_rate + cod_return_rate * damage_rate_on_return))
    )
    unit_gross_margin = expected_net_rev_per_unit - effective_cogs_per_unit
    gross_margin_pct = round((unit_gross_margin / price_vnd) * 100, 2) if price_vnd > 0 else 0.0
    return {
        "expected_net_rev_per_unit": expected_net_rev_per_unit,
        "effective_cogs_per_unit": effective_cogs_per_unit,
        "unit_gross_margin": unit_gross_margin,
        "gross_margin_pct": gross_margin_pct,
    }


def calculate_sourcing_economics(
    quote: Union[StandardQuoteRecord, Dict[str, Any], str],
    inputs: SourcingOptimizationInput,
    business_context: Optional[Dict[str, Any]] = None,
    workspace_id: str = "default",
) -> SourcingOptimizationResponse:
    """
    Tính toán hiệu quả kinh doanh, điểm hòa vốn, thời gian thu hồi vốn, phân tích độ nhạy
    và xếp hạng số lượng nhập tối ưu có kiểm tra ràng buộc (MOQ, lịch thanh toán, ngưỡng tiền mặt).
    """
    # 1. Đọc báo giá chuẩn qua một hàm duy nhất get_confirmed_quote (Single Source of Truth)
    quote_record: Optional[StandardQuoteRecord] = None
    if isinstance(quote, StandardQuoteRecord):
        quote_record = quote
    elif isinstance(quote, str):
        quote_record = get_confirmed_quote(quote, workspace_id)
        if not quote_record:
            return SourcingOptimizationResponse(
                status=STATUS_DATA_INCOMPLETE,
                missing_fields=[f"Mã báo giá '{quote}' không tồn tại hoặc chưa xác nhận."],
                data_label="assumption",
            )
    elif isinstance(quote, dict):
        qid = quote.get("quote_id")
        if qid:
            quote_record = get_confirmed_quote(str(qid), workspace_id)
        if not quote_record:
            try:
                quote_record = StandardQuoteRecord(**quote)
            except Exception:
                quote_record = None

    if not quote_record:
        return SourcingOptimizationResponse(
            status=STATUS_DATA_INCOMPLETE,
            missing_fields=["quote (Báo giá hợp lệ đã xác nhận)"],
            data_label="assumption",
        )

    missing_fields: List[str] = []
    retail_price = inputs.retail_price_vnd
    if (retail_price is None or retail_price <= 0) and business_context:
        retail_price = business_context.get("target_retail_price_vnd")
    if retail_price is None or retail_price <= 0:
        missing_fields.append("retail_price_vnd (Giá bán lẻ dự kiến)")

    velocity = inputs.sales_velocity_units_per_day
    if (velocity is None or velocity <= 0) and business_context:
        velocity = business_context.get("sales_velocity_units_per_day")
    if velocity is None or velocity <= 0:
        missing_fields.append("sales_velocity_units_per_day (Tốc độ bán hàng / ngày)")

    qty = int(quote_record.quantity or 0)
    if qty <= 0:
        missing_fields.append("quantity")

    if missing_fields:
        return SourcingOptimizationResponse(
            status=STATUS_DATA_INCOMPLETE,
            missing_fields=missing_fields,
            quote_id=quote_record.quote_id,
            quantity=qty,
            data_label="assumption",
        )

    # 2. Chi phí về kho dùng schema báo giá chuẩn (bỏ hoàn toàn vat_vnd, shipping_vnd, other_fees_vnd)
    base_unit_price = int(quote_record.base_unit_price_vnd)
    tax = int(quote_record.tax_vnd)
    shipping = int(quote_record.shipping_fee_vnd)
    other = int(quote_record.other_cost_vnd)
    merch_total = qty * base_unit_price
    total_landed = merch_total + tax + shipping + other
    landed_cost_per_unit = (total_landed // qty) if qty > 0 else base_unit_price

    platform_fee_pct = inputs.platform_fee_pct
    op_cost = inputs.operating_cost_per_unit_vnd
    holding_cost_day = inputs.daily_holding_cost_per_unit_vnd
    ad_spend = max(
        0,
        int(
            getattr(inputs, "ad_spend_per_order_vnd", 0)
            or (business_context.get("ad_spend_per_order_vnd") if business_context else 0)
            or 0
        ),
    )
    tax_rate_pct = max(
        0.0,
        float(
            getattr(inputs, "tax_rate_pct", 0.0)
            or (business_context.get("tax_rate_pct") if business_context else 0.0)
            or 0.0
        ),
    )
    fixed_fee = max(
        0,
        int(
            getattr(inputs, "fixed_fee_per_order_vnd", 0)
            or (business_context.get("fixed_fee_per_order_vnd") if business_context else 0)
            or 0
        ),
    )

    # Tỷ lệ hoàn hàng COD, chi phí ship hoàn 2 chiều và tỷ lệ hàng hoàn hư hỏng không bán lại được
    cod_return_rate = float(inputs.cod_return_rate or 0.0)
    cod_return_rate = max(0.0, min(0.50, cod_return_rate))
    return_shipping_cost_vnd = max(0, int(inputs.return_shipping_cost_vnd or 0))
    raw_damage_pct = getattr(inputs, "damage_rate_on_return_pct", None)
    if raw_damage_pct is None and business_context:
        raw_damage_pct = business_context.get("damage_rate_on_return_pct")
    damage_rate = max(0.0, min(1.0, float(raw_damage_pct or 0.0) / 100.0))

    base_econ = _compute_unit_economics_for_price(
        price_vnd=retail_price,
        landed_cost_per_unit_vnd=landed_cost_per_unit,
        platform_fee_pct=platform_fee_pct,
        operating_cost_per_unit_vnd=op_cost,
        ad_spend_per_order_vnd=ad_spend,
        tax_rate_pct=tax_rate_pct,
        fixed_fee_per_order_vnd=fixed_fee,
        cod_return_rate=cod_return_rate,
        return_shipping_cost_vnd=return_shipping_cost_vnd,
        damage_rate_on_return=damage_rate,
    )
    expected_net_rev_per_unit = base_econ["expected_net_rev_per_unit"]
    unit_gross_margin = base_econ["unit_gross_margin"]
    gross_margin_pct = base_econ["gross_margin_pct"]

    # Thời gian bán hết lô (ngày)
    days_to_sell = int(math.ceil(qty / velocity)) if velocity > 0 else 0

    # Chi phí lưu kho ước tính (khoản tồn kho bình quân = qty / 2)
    estimated_holding_cost = int(round((qty / 2.0) * holding_cost_day * days_to_sell))

    # Điểm hòa vốn (số sản phẩm cần bán để thu hồi toàn bộ vốn bỏ ra)
    if expected_net_rev_per_unit > 0:
        breakeven_units = int(math.ceil(total_landed / expected_net_rev_per_unit))
    else:
        breakeven_units = qty

    # Thời gian thu hồi vốn (ngày)
    payback_days = int(math.ceil(breakeven_units / velocity)) if velocity > 0 else 0

    # =========================================================================
    # PHÂN TÍCH ĐỘ NHẠY (SENSITIVITY ANALYSIS)
    # =========================================================================
    scenarios: List[SensitivityScenario] = []

    # 1. Base
    scenarios.append(
        SensitivityScenario(
            name="BASE",
            label="Kịch bản cơ sở",
            velocity_units_per_day=velocity,
            retail_price_vnd=retail_price,
            unit_gross_margin_vnd=unit_gross_margin,
            gross_margin_pct=gross_margin_pct,
            days_to_sell_out=days_to_sell,
            total_revenue_vnd=int(retail_price * qty * (1.0 - cod_return_rate)),
            total_gross_profit_vnd=unit_gross_margin * qty,
            payback_days=payback_days,
            morphos_status=STATUS_CONDITIONAL if unit_gross_margin > 0 else STATUS_REJECTED,
        )
    )

    # 2. Giảm 30% tốc độ bán
    vel_down = max(0.1, round(velocity * 0.7, 2))
    days_vel_down = int(math.ceil(qty / vel_down))
    payback_vel_down = int(math.ceil(breakeven_units / vel_down))
    scenarios.append(
        SensitivityScenario(
            name="VELOCITY_DOWN_30",
            label="Tốc độ bán giảm 30%",
            velocity_units_per_day=vel_down,
            retail_price_vnd=retail_price,
            unit_gross_margin_vnd=unit_gross_margin,
            gross_margin_pct=gross_margin_pct,
            days_to_sell_out=days_vel_down,
            total_revenue_vnd=int(retail_price * qty * (1.0 - cod_return_rate)),
            total_gross_profit_vnd=unit_gross_margin * qty,
            payback_days=payback_vel_down,
            morphos_status=STATUS_CONDITIONAL if payback_vel_down <= 90 else STATUS_REJECTED,
        )
    )

    # 3. Giảm 10% giá bán
    price_down = int(retail_price * 0.90)
    down_econ = _compute_unit_economics_for_price(
        price_vnd=price_down,
        landed_cost_per_unit_vnd=landed_cost_per_unit,
        platform_fee_pct=platform_fee_pct,
        operating_cost_per_unit_vnd=op_cost,
        ad_spend_per_order_vnd=ad_spend,
        tax_rate_pct=tax_rate_pct,
        fixed_fee_per_order_vnd=fixed_fee,
        cod_return_rate=cod_return_rate,
        return_shipping_cost_vnd=return_shipping_cost_vnd,
        damage_rate_on_return=damage_rate,
    )
    exp_net_rev_down = down_econ["expected_net_rev_per_unit"]
    margin_price_down = down_econ["unit_gross_margin"]
    margin_pct_price_down = down_econ["gross_margin_pct"]
    be_units_down = int(math.ceil(total_landed / exp_net_rev_down)) if exp_net_rev_down > 0 else qty
    payback_price_down = int(math.ceil(be_units_down / velocity)) if velocity > 0 else 0

    scenarios.append(
        SensitivityScenario(
            name="PRICE_DOWN_10",
            label="Giá bán giảm 10%",
            velocity_units_per_day=velocity,
            retail_price_vnd=price_down,
            unit_gross_margin_vnd=margin_price_down,
            gross_margin_pct=margin_pct_price_down,
            days_to_sell_out=days_to_sell,
            total_revenue_vnd=int(price_down * qty * (1.0 - cod_return_rate)),
            total_gross_profit_vnd=margin_price_down * qty,
            payback_days=payback_price_down,
            morphos_status=STATUS_CONDITIONAL if margin_price_down > 0 else STATUS_REJECTED,
        )
    )

    # =========================================================================
    # KIỂM TRA RÀNG BUỘC (CONSTRAINTS) TRƯỚC KHI XẾP HẠNG SỐ LƯỢNG NHẬP
    # Ràng buộc: MOQ, lịch thanh toán, ngưỡng dự phòng tiền mặt.
    # Phương án vi phạm bị loại. Nếu mọi phương án đều vi phạm -> INFEASIBLE.
    # =========================================================================
    initial_cash = 0
    min_reserve = 0
    if business_context:
        initial_cash = int(business_context.get("initial_cash_vnd") or 0)
        min_reserve = int(business_context.get("min_reserve_vnd") or 0)
    if getattr(inputs, "initial_cash_vnd", None) is not None:
        initial_cash = int(inputs.initial_cash_vnd)
    if getattr(inputs, "min_reserve_vnd", None) is not None:
        min_reserve = int(inputs.min_reserve_vnd)

    available_cash = initial_cash - min_reserve
    moq = max(1, int(quote_record.moq or 1))

    # Tỷ lệ thanh toán đợt đầu (Day 0)
    day0_pct = 100.0
    if quote_record.payment_schedule:
        total_sched_amt = 0.0
        day0_sched_amt = 0.0
        explicit_pct_found = False
        for s in quote_record.payment_schedule:
            d = getattr(s, "day", s.get("day") if isinstance(s, dict) else (s[0] if isinstance(s, (list, tuple)) else 0))
            p = getattr(s, "percent", s.get("percent") if isinstance(s, dict) else None)
            amt = getattr(s, "amount_vnd", s.get("amount_vnd") if isinstance(s, dict) else (s[1] if isinstance(s, (list, tuple)) and len(s) >= 2 else 0))
            total_sched_amt += float(amt or 0)
            if int(d or 0) == 0:
                if p is not None and float(p) > 0:
                    day0_pct = float(p)
                    explicit_pct_found = True
                    break
                day0_sched_amt += float(amt or 0)
        if not explicit_pct_found:
            if total_sched_amt > 0:
                day0_pct = round((day0_sched_amt / total_sched_amt) * 100.0, 2)
            elif any(
                int(getattr(s, "day", s.get("day") if isinstance(s, dict) else (s[0] if isinstance(s, (list, tuple)) else 0)) or 0) > 0
                for s in quote_record.payment_schedule
            ):
                day0_pct = 0.0

    # Tính toán chi phí và dòng tiền cần thiết cho MOQ
    cost_moq = moq * landed_cost_per_unit
    day0_needed_moq = int(round(cost_moq * (day0_pct / 100.0)))

    # Tạo tập các phương án số lượng ứng viên (candidates)
    target_30 = int(round(velocity * 30))
    target_45 = int(round(velocity * 45))
    target_60 = int(round(velocity * 60))
    raw_candidates = set([target_30, target_45, target_60, qty, moq])

    feasible_candidates: List[int] = []
    blocking_constraints: List[str] = []

    for c_qty in sorted(raw_candidates):
        # 1. Ràng buộc MOQ: số lượng phải >= MOQ
        if c_qty < moq:
            continue

        # 2. Ràng buộc tiền mặt & lịch thanh toán
        cost_c = c_qty * landed_cost_per_unit
        day0_needed_c = int(round(cost_c * (day0_pct / 100.0)))

        # Tiền mặt khả dụng phải đủ thanh toán đợt 1 mà không phạm vào dự phòng tối thiểu
        if day0_needed_c > available_cash:
            continue

        # 3. Ràng buộc tồn kho: thời gian bán hết không vượt quá 60 ngày
        days_c = c_qty / velocity if velocity > 0 else 999
        if days_c > 60:
            continue

        # 4. Ràng buộc lợi nhuận: lãi gộp đơn vị phải dương
        if unit_gross_margin <= 0:
            continue

        feasible_candidates.append(c_qty)

    if not feasible_candidates:
        # Toàn bộ phương án vi phạm -> Xác định danh sách ràng buộc đang chặn
        if day0_needed_moq > available_cash:
            blocking_constraints.append(
                f"MOQ {moq:,} vượt tiền mặt hiện có (Cần thanh toán tối thiểu {day0_needed_moq:,} đ, tiền mặt khả dụng: {max(0, available_cash):,} đ)".replace(",", ".")
            )
        if available_cash <= 0 and min_reserve > 0:
            blocking_constraints.append(
                f"Tiền mặt hiện có ({initial_cash:,} đ) không đáp ứng ngưỡng dự phòng tối thiểu ({min_reserve:,} đ)".replace(",", ".")
            )
        if (moq / velocity) > 45:
            blocking_constraints.append(
                f"Thời gian bán hết MOQ {moq:,} sp với tốc độ {velocity} sp/ngày là {int(math.ceil(moq / velocity))} ngày, vượt xa ngưỡng quay vòng vốn an toàn (45 ngày)".replace(",", ".")
            )
        if unit_gross_margin <= 0:
            blocking_constraints.append(
                f"Biên lãi gộp âm ({unit_gross_margin:,} đ/sp), phương án kinh doanh bị lỗ".replace(",", ".")
            )

        return SourcingOptimizationResponse(
            status="INFEASIBLE",
            missing_fields=[],
            blocking_constraints=blocking_constraints,
            quote_id=quote_record.quote_id,
            quantity=qty,
            landed_cost_per_unit_vnd=landed_cost_per_unit,
            retail_price_vnd=retail_price,
            unit_gross_margin_vnd=unit_gross_margin,
            gross_margin_pct=gross_margin_pct,
            days_to_sell_out=days_to_sell,
            estimated_holding_cost_vnd=estimated_holding_cost,
            breakeven_units=breakeven_units,
            payback_days=payback_days,
            scenarios=scenarios,
            recommended_order_quantity=None,
            quantity_recommendation_reason=f"Không có phương án số lượng nhập nào khả thi: {'; '.join(blocking_constraints)}",
            cod_return_rate=cod_return_rate,
            return_shipping_cost_vnd=return_shipping_cost_vnd,
            data_label="assumption",
        )

    # Nếu có phương án khả thi -> Chọn phương án gần 30 ngày bán nhất và làm tròn xuống an toàn không vượt trần
    feasible_candidates.sort(key=lambda c: (abs(c - target_30), -c))
    best_qty = feasible_candidates[0]
    if best_qty > 100:
        rounded_down = (best_qty // 50) * 50
        if rounded_down >= moq:
            best_qty = rounded_down
    best_qty = max(best_qty, moq)

    rec_reason = (
        f"Số lượng đề xuất {best_qty:,} đơn vị tương đương {int(round(best_qty / velocity))} ngày bán "
        f"(tốc độ {velocity} sp/ngày), thỏa mãn ràng buộc MOQ ({moq:,}) và an toàn thanh khoản."
    ).replace(",", ".")

    overall_status = "FEASIBLE" if unit_gross_margin > 0 and breakeven_units <= qty else "RISKY"

    return SourcingOptimizationResponse(
        status=overall_status,
        missing_fields=[],
        blocking_constraints=[],
        quote_id=quote_record.quote_id,
        quantity=qty,
        landed_cost_per_unit_vnd=landed_cost_per_unit,
        retail_price_vnd=retail_price,
        unit_gross_margin_vnd=unit_gross_margin,
        gross_margin_pct=gross_margin_pct,
        days_to_sell_out=days_to_sell,
        estimated_holding_cost_vnd=estimated_holding_cost,
        breakeven_units=breakeven_units,
        payback_days=payback_days,
        scenarios=scenarios,
        recommended_order_quantity=best_qty,
        quantity_recommendation_reason=rec_reason,
        cod_return_rate=cod_return_rate,
        return_shipping_cost_vnd=return_shipping_cost_vnd,
        data_label="assumption",
    )
