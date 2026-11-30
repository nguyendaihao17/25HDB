from backend.ai.schemas import SkuMarginInput
from backend.engines.true_margin_calculator import calculate_sku_true_margin


def test_default_sample_skus_apply_hkd_tax_rate():
    from backend.engines.true_margin_calculator import compute_portfolio_margins

    result = compute_portfolio_margins([])

    assert [sku.tax_per_order_vnd for sku in result.sku_results] == [2_835, 1_035]
    assert all("1.5%" in sku.tax_regime_note for sku in result.sku_results)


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


def test_true_margin_with_tax_custom_fixed_overhead_and_breakeven_roas():
    from backend.ai.schemas import CfoInsightsRequest, RunwayComputeRequest
    from backend.engines.cfo_advisor import analyze_cfo_insights
    from backend.engines.survival_levers import evaluate_survival_levers

    result = calculate_sku_true_margin(
        SkuMarginInput(
            sku="SKU-TAX-01",
            product_name="Bình giữ nhiệt có thuế khoán",
            selling_price_vnd=200_000,
            cogs_vnd=80_000,
            platform_fee_pct=13.5,
            tax_rate_pct=1.5,
            return_rate_pct=5.0,
            return_cost_per_return_vnd=20_000,
            shipping_subsidy_vnd=4_000,
            packaging_vnd=5_000,
            ad_spend_per_order_vnd=20_000,
            monthly_fixed_overhead_vnd=30_000_000,
        )
    )

    assert result.tax_per_order_vnd == 3_000
    assert result.fixed_overhead_used_vnd == 30_000_000
    assert result.roas_breakeven is not None and result.roas_breakeven > 1.0
    assert result.break_even_units == 30_000_000 // result.net_contribution_margin_vnd

    # Kiểm tra Tổ hợp Đa đòn bẩy sinh tồn (LEVER_COMBO_SURVIVAL)
    levers_res = evaluate_survival_levers(
        RunwayComputeRequest(
            initial_cash_vnd=50_000_000,
            min_reserve_vnd=10_000_000,
            fixed_costs=[{"day": 10, "amount_vnd": 16_000_000, "label": "Thuê kho", "recurs_monthly": True}],
            purchase_outflows=[{"day": 5, "amount_vnd": 40_000_000, "label": "Nhập lô 1"}],
            settlement_inflows=[{"day": 20, "amount_vnd": 35_000_000, "label": "Đối soát Shopee"}],
            simulation_days=180,
        )
    )
    combo = next((lv for lv in levers_res.levers if lv.lever_id == "LEVER_COMBO_SURVIVAL"), None)
    assert combo is not None
    assert combo.is_combo is True
    assert "LEVER_SPLIT_BATCH" in combo.combined_lever_ids

    # Kiểm tra cảnh báo CFO cho áp lực 30 ngày tới & độ trễ đối soát sàn
    cfo_res = analyze_cfo_insights(
        CfoInsightsRequest(
            initial_cash_vnd=40_000_000,
            min_reserve_vnd=10_000_000,
            platform_settlement_delay_days=14,
            upcoming_outflows_30d_vnd=45_000_000,
        )
    )
    insight_ids = {item.insight_id for item in cfo_res.insights}
    assert "CFO_UPCOMING_30D_PRESSURE" in insight_ids
    assert "CFO_SETTLEMENT_DELAY_RISK" in insight_ids


def test_enterprise_vat_cit_affiliate_voucher_and_closed_loop_calibration():
    # 1. Chính ngạch (có HĐ đầu vào) vs Tiểu ngạch (không HĐ đầu vào) + Affiliate & Voucher
    chinh_ngach = calculate_sku_true_margin(
        SkuMarginInput(
            sku="ENT-01",
            product_name="Máy xay sinh tố",
            selling_price_vnd=300_000,
            cogs_vnd=120_000,
            platform_fee_pct=13.5,
            fixed_fee_per_order_vnd=3_000,
            return_rate_pct=5.0,
            damage_rate_on_return_pct=15.0,
            ad_spend_per_order_vnd=25_000,
            affiliate_fee_pct=8.0,
            shop_voucher_per_order_vnd=10_000,
            tax_regime="enterprise",
            has_input_vat_invoice=True,
            vat_rate_pct=8.0,
        )
    )
    tieu_ngach = calculate_sku_true_margin(
        SkuMarginInput(
            sku="ENT-01",
            product_name="Máy xay sinh tố",
            selling_price_vnd=300_000,
            cogs_vnd=120_000,
            platform_fee_pct=13.5,
            fixed_fee_per_order_vnd=3_000,
            return_rate_pct=5.0,
            damage_rate_on_return_pct=15.0,
            ad_spend_per_order_vnd=25_000,
            affiliate_fee_pct=8.0,
            shop_voucher_per_order_vnd=10_000,
            tax_regime="enterprise",
            has_input_vat_invoice=False,
            vat_rate_pct=8.0,
        )
    )
    assert chinh_ngach.affiliate_fee_vnd > 0
    assert chinh_ngach.shop_voucher_vnd > 0
    assert chinh_ngach.vat_payable_vnd > 0
    assert chinh_ngach.cit_tax_vnd > 0
    assert tieu_ngach.vat_payable_vnd > chinh_ngach.vat_payable_vnd
    assert tieu_ngach.net_contribution_margin_vnd < chinh_ngach.net_contribution_margin_vnd

    # 2. Closed-loop calibration endpoint
    from fastapi.testclient import TestClient
    from backend.main import app

    client = TestClient(app)
    res = client.get("/api/tracking/calibration")
    assert res.status_code == 200
    body = res.json()
    assert "has_calibration_data" in body
    assert "summary_notes" in body
