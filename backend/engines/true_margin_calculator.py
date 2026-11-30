"""
backend/engines/true_margin_calculator.py — Bộ tính biên lợi nhuận đóng góp thực tế (True Contribution Margin) theo từng SKU.
Bóc tách toàn bộ chi phí ngầm: Phí sàn (% + phí cố định/đơn), Phí hoàn hàng COD (mất doanh thu hoàn + hư hỏng + ship hoàn),
Đóng gói, Thuế (HKD NĐ 117/2025 vs Doanh nghiệp) và Chi phí quảng cáo trên mỗi đơn hàng.
Toàn bộ số tiền là VND nguyên (int).
"""

import math
from typing import List, Optional
from backend.ai.schemas import (
    SkuMarginInput,
    SkuMarginResult,
    TrueMarginResponse,
)


def _tax_regime_note(
    tax_regime: str,
    has_input_vat_invoice: bool = True,
    vat_rate_pct: float = 8.0,
) -> str:
    if tax_regime == "enterprise":
        if has_input_vat_invoice:
            return (
                f"Doanh nghiệp (Chính ngạch có HĐ đầu vào): Khấu trừ GTGT {vat_rate_pct:g}% "
                "(đầu ra − đầu vào) + 20% thuế TNDN trên lợi nhuận trước thuế."
            )
        return (
            f"Doanh nghiệp (Tiểu ngạch KHÔNG HĐ đầu vào): Phải nộp đủ GTGT đầu ra {vat_rate_pct:g}% "
            "(không được khấu trừ) + 20% thuế TNDN (rủi ro chi phí giá vốn bị xuất toán khi quyết toán)."
        )
    return "Hộ/Cá nhân KD (NĐ 117/2025): Sàn khấu trừ tại nguồn 1.5% (1% GTGT + 0.5% TNCN) trên doanh thu thành công."


def estimate_recommended_max_cogs(
    selling_price_vnd: int,
    platform_fee_pct: float,
    tax_rate_pct: float = 1.5,
    fixed_fee_per_order_vnd: int = 3000,
    return_rate_pct: float = 5.5,
    return_cost_per_return_vnd: int = 18000,
    damage_rate_on_return_pct: float = 15.0,
    packaging_vnd: int = 3000,
    ad_spend_per_order_vnd: Optional[int] = None,
    target_margin_pct: float = 20.0,
) -> int:
    """Ước tính giá vốn trần (VND/sp) qua công thức True Margin thực tế (kể cả hoàn COD, phí cố định và thuế)."""
    price = max(0, int(selling_price_vnd))
    if price <= 0:
        return 0

    ret_rate = max(0.0, min(100.0, float(return_rate_pct))) / 100.0
    success_rate = 1.0 - ret_rate
    damage_rate = max(0.0, min(100.0, float(damage_rate_on_return_pct))) / 100.0
    ads_vnd = int(round(price * 0.10)) if ad_spend_per_order_vnd is None else max(0, int(ad_spend_per_order_vnd))

    expected_gross_rev = price * success_rate
    platform_fee = price * (max(0.0, float(platform_fee_pct)) / 100.0) * success_rate + max(0, int(fixed_fee_per_order_vnd))
    tax_vnd = price * (max(0.0, float(tax_rate_pct)) / 100.0) * success_rate
    return_shipping = max(0, int(return_cost_per_return_vnd)) * ret_rate
    target_profit = price * (max(0.0, float(target_margin_pct)) / 100.0)

    allowable_cogs_cost = (
        expected_gross_rev
        - platform_fee
        - tax_vnd
        - max(0, int(packaging_vnd))
        - ads_vnd
        - return_shipping
        - target_profit
    )
    cogs_factor = success_rate + (ret_rate * damage_rate)
    if allowable_cogs_cost <= 0 or cogs_factor <= 0:
        return 0
    return max(0, int(round(allowable_cogs_cost / cogs_factor)))


def calculate_sku_true_margin(item: SkuMarginInput) -> SkuMarginResult:
    """Tính toán biên lợi nhuận bóc tách chi tiết cho 1 SKU."""
    price = item.selling_price_vnd
    cogs = item.cogs_vnd
    fee_pct = float(item.platform_fee_pct)
    fixed_fee = max(0, int(getattr(item, "fixed_fee_per_order_vnd", 0) or 0))
    tax_regime = str(getattr(item, "tax_regime", "hkd") or "hkd").strip().lower()
    if tax_regime not in {"hkd", "enterprise"}:
        tax_regime = "hkd"
    damage_pct = getattr(item, "damage_rate_on_return_pct", None)

    ret_rate = max(0.0, min(100.0, float(item.return_rate_pct))) / 100.0
    success_rate = 1.0 - ret_rate

    fields_set = getattr(item, "model_fields_set", set())
    if "tax_rate_pct" in fields_set:
        eff_tax_pct = float(item.tax_rate_pct)
    elif damage_pct is not None and tax_regime == "hkd":
        eff_tax_pct = 1.5
    else:
        eff_tax_pct = float(item.tax_rate_pct)

    eff_damage_rate = (
        max(0.0, min(100.0, float(damage_pct))) / 100.0
        if damage_pct is not None
        else 0.0
    )
    return_loss_per_order = int(round(
        ret_rate * (
            item.return_cost_per_return_vnd
            + (cogs * eff_damage_rate)
            + item.ad_spend_per_order_vnd
            + item.packaging_vnd
            + item.shipping_subsidy_vnd
        )
    ))

    affiliate_pct = max(0.0, float(getattr(item, "affiliate_fee_pct", 0.0) or 0.0))
    shop_voucher = max(0, int(getattr(item, "shop_voucher_per_order_vnd", 0) or 0))
    has_input_vat = bool(getattr(item, "has_input_vat_invoice", True))
    vat_rate_pct = max(0.0, float(getattr(item, "vat_rate_pct", 8.0) or 0.0))
    use_enterprise_vat_cit = (
        tax_regime == "enterprise"
        and "tax_rate_pct" not in fields_set
    )

    vat_payable_vnd = 0
    cit_tax_vnd = 0

    if damage_pct is not None:
        # Mô hình hoàn COD thực tế trên 1 đơn xuất bán: mất doanh thu phần hoàn (1 - return_rate),
        # hoàn hàng không hỏng quay lại kho, chỉ mất tỷ lệ hư hỏng + chi phí ship hoàn + ads/đóng gói đã chi.
        effective_gross_rev = int(round(price * success_rate))
        platform_fee_vnd = int(round(price * (fee_pct / 100.0) * success_rate)) + fixed_fee
        affiliate_fee_vnd = int(round(price * (affiliate_pct / 100.0) * success_rate))
        shop_voucher_vnd = int(round(shop_voucher * success_rate))
        effective_cogs = int(round(cogs * (success_rate + ret_rate * eff_damage_rate)))
        return_shipping_cost = int(round(item.return_cost_per_return_vnd * ret_rate))
        damage_cogs_cost = int(round(cogs * ret_rate * eff_damage_rate))
        return_penalty_per_order = return_shipping_cost + damage_cogs_cost

        pre_tax_var_costs = (
            effective_cogs
            + platform_fee_vnd
            + affiliate_fee_vnd
            + shop_voucher_vnd
            + item.shipping_subsidy_vnd
            + item.packaging_vnd
            + item.ad_spend_per_order_vnd
            + return_shipping_cost
        )
        if use_enterprise_vat_cit:
            vat_r = vat_rate_pct / 100.0
            vat_factor = (vat_r / (1.0 + vat_r)) if vat_r > 0 else 0.0
            output_vat = int(round(effective_gross_rev * vat_factor))
            deductible_input_base = (
                effective_cogs + platform_fee_vnd + item.packaging_vnd + item.ad_spend_per_order_vnd
                if has_input_vat
                else (platform_fee_vnd + item.ad_spend_per_order_vnd)
            )
            input_vat = int(round(deductible_input_base * vat_factor))
            vat_payable_vnd = max(0, output_vat - input_vat)
            pre_cit_profit = effective_gross_rev - pre_tax_var_costs - vat_payable_vnd
            cit_tax_vnd = int(round(max(0, pre_cit_profit) * 0.20))
            tax_per_order_vnd = vat_payable_vnd + cit_tax_vnd
        else:
            tax_per_order_vnd = int(round(price * (eff_tax_pct / 100.0) * success_rate))

        total_var_costs = pre_tax_var_costs + tax_per_order_vnd
        net_revenue = effective_gross_rev - platform_fee_vnd - tax_per_order_vnd
        gross_margin = effective_gross_rev - effective_cogs
        net_contrib = effective_gross_rev - total_var_costs
        max_allowable_ad_spend = effective_gross_rev - (total_var_costs - item.ad_spend_per_order_vnd)
        roas_breakeven = (
            round(effective_gross_rev / max_allowable_ad_spend, 2)
            if max_allowable_ad_spend > 0
            else None
        )
        cash_be_contrib = net_contrib
    else:
        # Chế độ tương thích ngược khi chưa truyền damage_rate_on_return_pct
        platform_fee_vnd = int(price * (fee_pct / 100.0)) + fixed_fee
        affiliate_fee_vnd = int(round(price * (affiliate_pct / 100.0)))
        shop_voucher_vnd = shop_voucher
        return_penalty_per_order = int(item.return_cost_per_return_vnd * ret_rate)
        pre_tax_var_costs = (
            cogs
            + platform_fee_vnd
            + affiliate_fee_vnd
            + shop_voucher_vnd
            + item.shipping_subsidy_vnd
            + item.packaging_vnd
            + item.ad_spend_per_order_vnd
            + return_penalty_per_order
        )
        if use_enterprise_vat_cit:
            vat_r = vat_rate_pct / 100.0
            vat_factor = (vat_r / (1.0 + vat_r)) if vat_r > 0 else 0.0
            output_vat = int(round(price * vat_factor))
            deductible_input_base = (
                cogs + platform_fee_vnd + item.packaging_vnd + item.ad_spend_per_order_vnd
                if has_input_vat
                else (platform_fee_vnd + item.ad_spend_per_order_vnd)
            )
            input_vat = int(round(deductible_input_base * vat_factor))
            vat_payable_vnd = max(0, output_vat - input_vat)
            pre_cit_profit = price - pre_tax_var_costs - vat_payable_vnd
            cit_tax_vnd = int(round(max(0, pre_cit_profit) * 0.20))
            tax_per_order_vnd = vat_payable_vnd + cit_tax_vnd
        else:
            tax_per_order_vnd = int(price * (eff_tax_pct / 100.0))

        total_var_costs = pre_tax_var_costs + tax_per_order_vnd
        net_revenue = price - platform_fee_vnd - tax_per_order_vnd
        gross_margin = price - cogs
        net_contrib = price - total_var_costs
        max_allowable_ad_spend = price - (total_var_costs - item.ad_spend_per_order_vnd)
        roas_breakeven = (
            round(price / max_allowable_ad_spend, 2)
            if max_allowable_ad_spend > 0
            else None
        )
        realistic_rev = int(round(price * success_rate))
        realistic_fee = int(round(price * (fee_pct / 100.0) * success_rate)) + fixed_fee
        realistic_aff = int(round(price * (affiliate_pct / 100.0) * success_rate))
        realistic_voucher = int(round(shop_voucher * success_rate))
        realistic_tax = tax_per_order_vnd if use_enterprise_vat_cit else int(round(price * (eff_tax_pct / 100.0) * success_rate))
        realistic_cogs = int(round(cogs * success_rate))
        cash_be_contrib = realistic_rev - (
            realistic_cogs
            + realistic_fee
            + realistic_aff
            + realistic_voucher
            + realistic_tax
            + item.shipping_subsidy_vnd
            + item.packaging_vnd
            + item.ad_spend_per_order_vnd
            + return_penalty_per_order
        )

    gross_margin_pct = round((gross_margin / max(price, 1)) * 100.0, 1)
    net_contrib_pct = round((net_contrib / max(price, 1)) * 100.0, 1)

    fixed_overhead = (
        int(item.monthly_fixed_overhead_vnd)
        if item.monthly_fixed_overhead_vnd is not None and int(item.monthly_fixed_overhead_vnd) >= 0
        else 10_000_000
    )
    if fixed_overhead == 0:
        be_units = 0
        be_revenue = 0
        cash_be_units = 0
    else:
        be_units = max(1, math.ceil(fixed_overhead / net_contrib)) if net_contrib > 0 else 99999
        be_revenue = be_units * price if net_contrib > 0 else 0
        cash_be_units = max(1, math.ceil(fixed_overhead / cash_be_contrib)) if cash_be_contrib > 0 else 99999

    improvements = []
    if net_contrib_pct >= 25.0:
        status = "EXCELLENT"
        improvements.append("SKU chủ lực sinh lời cao: Đẩy mạnh ngân sách quảng cáo để tăng doanh số.")
    elif net_contrib_pct >= 12.0:
        status = "HEALTHY"
        improvements.append("SKU an toàn: Tối ưu thêm đóng gói hoặc thương lượng giảm 3-5% giá nhập để tăng biên.")
    elif net_contrib_pct > 0.0:
        status = "RISKY"
        improvements.append("CẢNH BÁO BIÊN MỎNG: Rất dễ lỗ nếu tỷ lệ hoàn hàng tăng hoặc sàn tăng phí.")
        improvements.append("Cần tăng giá bán thêm 5-10% hoặc cắt bớt chi phí quảng cáo trực tiếp.")
    else:
        status = "LOSS_MAKING"
        improvements.append("BÁN LỖ ẢO: Tưởng có lãi vì giá bán > giá nhập, nhưng sau phí sàn và chi phí hoàn thì bị âm tiền.")
        improvements.append("Cần ngưng chạy quảng cáo ngay lập tức và tái cấu trúc giá bán hoặc bỏ SKU này.")

    regime_note = _tax_regime_note(
        tax_regime,
        has_input_vat_invoice=has_input_vat,
        vat_rate_pct=vat_rate_pct,
    )
    if item.return_rate_pct >= 10.0 or damage_pct is not None:
        improvements.append(
            f"Thất thoát kỳ vọng do hoàn COD: ~{return_loss_per_order:,} đ/đơn xuất bán; điểm hòa vốn tiền mặt: {cash_be_units:,} đơn/tháng."
        )

    extra_fields = {
        "cash_break_even_units": cash_be_units,
        "return_loss_per_order_vnd": return_loss_per_order,
        "fixed_fee_per_order_vnd": fixed_fee,
        "tax_regime": tax_regime,
        "tax_regime_note": regime_note,
        "affiliate_fee_vnd": affiliate_fee_vnd,
        "shop_voucher_vnd": shop_voucher_vnd,
        "vat_payable_vnd": vat_payable_vnd,
        "cit_tax_vnd": cit_tax_vnd,
    }
    filtered_extra = {k: v for k, v in extra_fields.items() if k in SkuMarginResult.model_fields}

    return SkuMarginResult(
        sku=item.sku,
        product_name=item.product_name,
        selling_price_vnd=price,
        net_revenue_vnd=net_revenue,
        total_variable_costs_vnd=total_var_costs,
        expected_return_cost_per_order_vnd=return_penalty_per_order,
        tax_per_order_vnd=tax_per_order_vnd,
        gross_margin_vnd=gross_margin,
        gross_margin_pct=gross_margin_pct,
        net_contribution_margin_vnd=net_contrib,
        net_contribution_margin_pct=net_contrib_pct,
        break_even_units=be_units,
        break_even_revenue_vnd=be_revenue,
        fixed_overhead_used_vnd=fixed_overhead,
        roas_breakeven=roas_breakeven,
        is_profitable=net_contrib > 0,
        status_label=status,
        improvement_levers=improvements,
        **filtered_extra,
    )


def compute_portfolio_margins(items: List[SkuMarginInput]) -> TrueMarginResponse:
    """Tính toán biên lợi nhuận cho toàn bộ danh mục sản phẩm."""
    if not items:
        # Dữ liệu mặc định mẫu để trải nghiệm
        sample_items = [
            SkuMarginInput(
                sku="SAMPLE-A",
                product_name="Bình giữ nhiệt Inox 316 (Mẫu)",
                selling_price_vnd=189000,
                cogs_vnd=75000,
                platform_fee_pct=13.5,
                shipping_subsidy_vnd=5000,
                return_rate_pct=4.0,
                packaging_vnd=3000,
                ad_spend_per_order_vnd=25000,
                tax_rate_pct=1.5,
            ),
            SkuMarginInput(
                sku="SAMPLE-B",
                product_name="Cốc uống nước gốm sứ (Mẫu)",
                selling_price_vnd=69000,
                cogs_vnd=35000,
                platform_fee_pct=14.0,
                shipping_subsidy_vnd=2000,
                return_rate_pct=12.0,
                packaging_vnd=4000,
                ad_spend_per_order_vnd=15000,
                tax_rate_pct=1.5,
            ),
        ]
        items = sample_items

    results = [calculate_sku_true_margin(it) for it in items]
    avg_pct = round(sum(r.net_contribution_margin_pct for r in results) / max(len(results), 1), 1)

    return TrueMarginResponse(
        sku_results=results,
        portfolio_avg_margin_pct=avg_pct,
    )
