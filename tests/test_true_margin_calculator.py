from backend.ai.schemas import SkuMarginInput
from backend.engines.true_margin_calculator import calculate_sku_true_margin


def test_actual_return_cost_per_return_is_weighted_by_return_rate():
    result = calculate_sku_true_margin(
        SkuMarginInput(
            sku="SKU-RETURN",
            product_name="Return-cost test",
            selling_price_vnd=100_000,
            cogs_vnd=30_000,
            platform_fee_pct=10,
            return_rate_pct=25,
            return_cost_per_return_vnd=40_000,
            shipping_subsidy_vnd=0,
            packaging_vnd=0,
            ad_spend_per_order_vnd=0,
        )
    )

    assert result.expected_return_cost_per_order_vnd == 10_000
    assert result.total_variable_costs_vnd == 50_000
    assert result.net_contribution_margin_vnd == 50_000
