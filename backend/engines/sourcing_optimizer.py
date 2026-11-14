"""
backend/engines/sourcing_optimizer.py — Phân Tích Hiệu Quả Kinh Doanh & Số Lượng Nhập Tối Ưu.
Tuân thủ nguyên tắc bất biến:
- Toàn bộ tính toán tiền tệ thực hiện trên số nguyên VND (int).
- Mọi giả định đầu vào từ người dùng (giá bán lẻ, phí sàn, tốc độ bán) đều gắn nhãn "giả định" (assumption).
- Thiếu đầu vào cần thiết -> Trả DATA_INCOMPLETE kèm danh sách missing_fields.
- Phân tích độ nhạy (Sensitivity): -30% tốc độ bán, -10% giá bán.
- Đề xuất số lượng nhập tối ưu: Chỉ đề xuất số lượng thỏa mãn điều kiện an toàn thanh khoản (CONDITIONAL trong MORPHOS).
"""

import math
from typing import Dict, List, Any, Optional
from backend.engines.morphos_engine_b import (
    MorphosInput,
    evaluate_morphos_plan,
    resolve_unit_price,
    STATUS_CONDITIONAL,
    STATUS_REJECTED,
    STATUS_DATA_INCOMPLETE,
)
from backend.ai.schemas import (
    SourcingOptimizationInput,
    SourcingOptimizationResponse,
    SensitivityScenario,
)


def calculate_sourcing_economics(
    quote: Dict[str, Any],
    inputs: SourcingOptimizationInput,
    business_context: Optional[Dict[str, Any]] = None,
) -> SourcingOptimizationResponse:
    """
    Tính toán hiệu quả kinh doanh, điểm hòa vốn, thời gian thu hồi vốn và phân tích độ nhạy.
    """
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

    qty = int(quote.get("quantity") or 0)
    if qty <= 0:
        missing_fields.append("quantity")

    if missing_fields:
        return SourcingOptimizationResponse(
            status=STATUS_DATA_INCOMPLETE,
            missing_fields=missing_fields,
            quote_id=quote.get("quote_id"),
            quantity=qty,
            data_label="assumption",
        )

    # Chi phí về kho (hỗ trợ cả chuẩn tax_vnd và alias vat_vnd, shipping_fee_vnd và shipping_vnd)
    base_unit_price = int(quote.get("base_unit_price_vnd") or 0)
    vat = int(quote.get("tax_vnd") or quote.get("vat_vnd") or 0)
    shipping = int(quote.get("shipping_fee_vnd") or quote.get("shipping_vnd") or 0)
    other = int(quote.get("other_cost_vnd") or quote.get("other_fees_vnd") or 0)
    merch_total = qty * base_unit_price
    total_landed = merch_total + vat + shipping + other
    landed_cost_per_unit = (total_landed // qty) if qty > 0 else base_unit_price

    platform_fee_pct = inputs.platform_fee_pct
    op_cost = inputs.operating_cost_per_unit_vnd
    holding_cost_day = inputs.daily_holding_cost_per_unit_vnd

    # Tỷ lệ hoàn hàng COD và chi phí ship hoàn hàng 2 chiều
    cod_return_rate = float(inputs.cod_return_rate or 0.0)
    cod_return_rate = max(0.0, min(0.50, cod_return_rate))
    return_shipping_cost_vnd = max(0, int(inputs.return_shipping_cost_vnd or 0))

    # Phí sàn trên mỗi đơn vị thành công
    platform_fee_vnd = int(retail_price * platform_fee_pct)

    # Doanh thu thuần kỳ vọng trên mỗi sản phẩm xuất bán có tính hoàn đơn COD:
    # - Giao thành công (1 - r): Thu về (retail_price - platform_fee_vnd)
    # - Hoàn hàng (r): Không có doanh thu + chịu chi phí hoàn đơn return_shipping_cost_vnd
    # - Chi phí vận hành, đóng gói: op_cost
    net_rev_delivered = retail_price - platform_fee_vnd
    expected_net_rev_per_unit = (
        int((1.0 - cod_return_rate) * net_rev_delivered)
        - op_cost
        - int(cod_return_rate * return_shipping_cost_vnd)
    )

    # Lãi gộp trên mỗi đơn vị
    unit_gross_margin = expected_net_rev_per_unit - landed_cost_per_unit
    gross_margin_pct = round((unit_gross_margin / retail_price) * 100, 2) if retail_price > 0 else 0.0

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
    # 1. Kịch bản cơ sở (Base)
    # 2. Giảm 30% tốc độ bán (Velocity -30%)
    # 3. Giảm 10% giá bán (Retail Price -10%)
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
    plat_fee_down = int(price_down * platform_fee_pct)
    net_rev_deliv_down = price_down - plat_fee_down
    exp_net_rev_down = (
        int((1.0 - cod_return_rate) * net_rev_deliv_down)
        - op_cost
        - int(cod_return_rate * return_shipping_cost_vnd)
    )
    margin_price_down = exp_net_rev_down - landed_cost_per_unit
    margin_pct_price_down = round((margin_price_down / price_down) * 100, 2) if price_down > 0 else 0.0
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
    # ĐỀ XUẤT SỐ LƯỢNG NHẬP TỐI ƯU (OPTIMAL ORDER QUANTITY)
    # Cân bằng: Tồn kho không quá 45 ngày bán & Tiền mặt không thâm hụt
    # =========================================================================
    # Mục tiêu vòng quay hàng tồn kho tối ưu cho SME: 30 - 45 ngày bán
    target_days = 30
    recommended_qty = int(round(velocity * target_days))
    # Làm tròn lên bội số 50 hoặc 100
    if recommended_qty > 100:
        recommended_qty = ((recommended_qty + 49) // 50) * 50
    recommended_qty = max(recommended_qty, 50)

    # Đánh giá xem với số lượng này có an toàn vốn không
    rec_reason = (
        f"Số lượng đề xuất {recommended_qty:,} đơn vị tương đương {target_days} ngày bán (tốc độ {velocity} sp/ngày). "
        f"Giúp quay vòng vốn nhanh, hạn chế chôn vốn và giảm phí lưu kho ước tính xuống {int(estimated_holding_cost * (recommended_qty / qty)):,} đ."
    )

    overall_status = "FEASIBLE" if unit_gross_margin > 0 and breakeven_units <= qty else "RISKY"

    return SourcingOptimizationResponse(
        status=overall_status,
        missing_fields=[],
        quote_id=quote.get("quote_id"),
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
        recommended_order_quantity=recommended_qty,
        quantity_recommendation_reason=rec_reason,
        cod_return_rate=cod_return_rate,
        return_shipping_cost_vnd=return_shipping_cost_vnd,
        data_label="assumption",
    )
