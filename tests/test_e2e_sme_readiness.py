"""
tests/test_e2e_sme_readiness.py — Kiểm thử nghiệm thu toàn diện (End-to-End Readiness)
cho hành trình thực tế của doanh nghiệp nhỏ / nhà bán hàng TMĐT Việt Nam qua 4 trụ cột:
1. Phân tích thị trường & sàng lọc ngách (nhập trực tiếp báo cáo wide-table sàn TMĐT, định dạng ngày VN).
2. Bóc tách báo giá Zalo tiếng lóng, rà soát 6 rủi ro điều khoản, xác nhận HITL & so sánh đa NCC.
3. Thẩm định dòng tiền MORPHOS, đối soát sàn, Radar Sinh tồn Đa đòn bẩy & True Margin liên kết định phí thực.
4. Trợ lý AI Copilot 6 công cụ phân tích & Virtual CFO cảnh báo sớm.
"""

from fastapi.testclient import TestClient

from backend.main import app

client = TestClient(app)


def test_full_sme_e2e_journey_across_four_pillars():
    from backend.database.db_manager import db

    headers = {"X-Workspace-Id": "default"}
    original_context = db.get_business_context("default")

    try:
        # =========================================================================
        # TRỤ CỘT 1: THỊ TRƯỜNG & NGÁCH (Wide-table export sàn TMĐT + Ngày tháng VN)
        # =========================================================================
        wide_export_csv = (
            "Tháng,Sàn,Ngành hàng,Mã SP,Tên mặt hàng,Tên shop,Giá bán,Đã bán,Doanh số\n"
            "03/2026,Shopee,Gia dụng,THERMO-316,Bình giữ nhiệt Inox 316,Gia Dụng Bắc Nam,180.000,400,72.000.000\n"
            "04/2026,Shopee,Gia dụng,THERMO-316,Bình giữ nhiệt Inox 316,Gia Dụng Bắc Nam,180.000,520,93.600.000\n"
            "04/2026,TikTok Shop,Gia dụng,THERMO-316,Bình giữ nhiệt Inox 316,HomeStyle Official,175.000,300,52.500.000\n"
        ).encode("utf-8")

        import_res = client.post(
            "/api/market/observations/import",
            headers=headers,
            data={"data_label": "actual"},
            files={"file": ("shopee_tiktok_Q1.csv", wide_export_csv, "text/csv")},
        )
        assert import_res.status_code == 200, import_res.text
        assert import_res.json()["parsed_count"] == 9  # 3 dòng x 3 chỉ số (price, orders, gmv)

        analytics_res = client.get(
            "/api/market/analytics",
            params={"metric": "gmv", "currency": "VND", "granularity": "month"},
            headers=headers,
        )
        assert analytics_res.status_code == 200
        analytics = analytics_res.json()
        assert analytics["kpis"]["total_gmv"] >= 218_100_000
        assert analytics["kpis"]["total_orders"] >= 1220
        assert analytics["concentration"]["tier"] in {"FRAGMENTED", "MODERATE", "CONCENTRATED"}
        assert len(analytics["price_buckets"]) >= 1

        # Sàng lọc ngách 4 tiêu chí
        score_res = client.post(
            "/api/niche/score",
            headers=headers,
            json={
                "sku": "THERMO-316",
                "name": "Bình giữ nhiệt Inox 316",
                "category": "Gia dụng",
                "region": "VN",
                "industry_growth_positive": True,
                "search_trend_non_declining": True,
                "competitor_count": 8,
                "competitor_threshold_defined": True,
                "has_supply_source": True,
                "has_sales_channel": True,
                "moq": 500,
                "unit_price_vnd": 75_000,
                "working_capital_vnd": 80_000_000,
            },
        )
        assert score_res.status_code == 200, score_res.text
        top_niche = score_res.json()
        assert top_niche["all_four_criteria_complete"] is True
        assert top_niche["total_score_out_of_12"] >= 9

        # =========================================================================
        # TRỤ CỘT 2: BÓC TÁCH BÁO GIÁ ZALO, RỦI RO ĐIỀU KHOẢN & SO SÁNH ĐA NCC
        # =========================================================================
        zalo_quote_text = (
            "Sản phẩm: Bình giữ nhiệt Inox 316\n"
            "SKU: THERMO-316\n"
            "Số lượng: 500 bình\n"
            "MOQ: 500\n"
            "Đơn giá: 78k\n"
            "Đặt cọc ngày 0: 20tr\n"
            "Thanh toán sau 10 ngày: 19tr\n"
        )
        extract_res = client.post("/api/quotes/extract", headers=headers, json={"raw_text": zalo_quote_text})
        assert extract_res.status_code == 200, extract_res.text
        extracted = extract_res.json()
        assert all(f["confirmed"] is False for f in extracted["fields"].values())
        assert extracted["cross_check"]["is_consistent"] is True
        assert extracted["cross_check"]["expected_total_vnd"] == 39_000_000
        risk_codes = {r["code"] for r in extracted["clause_risks"]}
        assert "VAT_NOT_MENTIONED" in risk_codes
        assert "NO_WARRANTY_OR_RETURN" in risk_codes

        # Xác nhận HITL cho 2 nhà cung cấp
        for q_payload in (
            {
                "quote_id": "Q-E2E-SUP-A",
                "supplier_name": "Xưởng Inox Minh Phát",
                "sku": "THERMO-316",
                "product_name": "Bình giữ nhiệt Inox 316",
                "quantity": 500,
                "unit": "bình",
                "moq": 500,
                "base_unit_price_vnd": 78_000,
                "quote_valid_until_day": 15,
                "payment_schedule": [
                    {"day": 0, "amount_vnd": 20_000_000, "label": "Cọc ngày 0"},
                    {"day": 10, "amount_vnd": 19_000_000, "label": "Tất toán ngày 10"},
                ],
            },
            {
                "quote_id": "Q-E2E-SUP-B",
                "supplier_name": "Xưởng Gia Dụng Á Châu",
                "sku": "THERMO-316",
                "product_name": "Bình giữ nhiệt Inox 316",
                "quantity": 500,
                "unit": "bình",
                "moq": 500,
                "base_unit_price_vnd": 75_000,
                "quote_valid_until_day": 15,
                "payment_schedule": [
                    {"day": 0, "amount_vnd": 15_000_000, "label": "Cọc 40%"},
                    {"day": 20, "amount_vnd": 22_500_000, "label": "Tất toán sau 20 ngày"},
                ],
            },
        ):
            c_res = client.post("/api/quotes/confirm", headers=headers, json=q_payload)
            assert c_res.status_code == 200, c_res.text

        # =========================================================================
        # TRỤ CỘT 3 & 4: BỐI CẢNH DOANH NGHIỆP, RADAR SINH TỒN & AI COPILOT 6 TOOLS
        # =========================================================================
        ctx_res = client.post(
            "/api/business-context",
            headers=headers,
            json={
                "initial_cash_vnd": 45_000_000,
                "min_reserve_vnd": 10_000_000,
                "target_retail_price_vnd": 180_000,
                "platform_settlement_delay_days": 12,
                "short_term_loan_rate_annual": 0.12,
                "fixed_costs": [
                    {"day": 5, "amount_vnd": 15_000_000, "label": "Thuê kho & nhân sự", "recurs_monthly": True}
                ],
                "purchase_outflows": [
                    {"day": 2, "amount_vnd": 20_000_000, "label": "Cọc lô bình giữ nhiệt"},
                    {"day": 12, "amount_vnd": 19_000_000, "label": "Tất toán lô bình giữ nhiệt"},
                ],
                "expected_inflows": [
                    {"day": 15, "amount_vnd": 28_000_000, "description": "Đối soát Shopee kỳ 1", "is_realized": True},
                    {"day": 28, "amount_vnd": 32_000_000, "description": "Đối soát TikTok kỳ 2", "is_realized": True},
                ],
            },
        )
        assert ctx_res.status_code == 200, ctx_res.text

        # True Margin tự động lấy định phí 15,000,000 VND từ business_context của workspace
        tm_res = client.post(
            "/api/survival/true-margin",
            headers=headers,
            json=[
                {
                    "sku": "THERMO-316",
                    "product_name": "Bình giữ nhiệt Inox 316",
                    "selling_price_vnd": 180_000,
                    "cogs_vnd": 75_000,
                    "platform_fee_pct": 13.5,
                    "tax_rate_pct": 1.5,
                    "shipping_subsidy_vnd": 3_000,
                    "return_rate_pct": 5.0,
                    "return_cost_per_return_vnd": 20_000,
                    "packaging_vnd": 4_000,
                    "ad_spend_per_order_vnd": 20_000,
                }
            ],
        )
        assert tm_res.status_code == 200, tm_res.text
        sku_margin = tm_res.json()["sku_results"][0]
        assert sku_margin["fixed_overhead_used_vnd"] == 15_000_000
        assert sku_margin["tax_per_order_vnd"] == 2_700
        assert sku_margin["roas_breakeven"] is not None
        assert sku_margin["is_profitable"] is True

        # Thực thi cả 6 công cụ AI Copilot qua endpoint /api/copilot/execute-tool
        for tool_call, expected_card in (
            ({"tool_name": "analyze_runway", "arguments": {}}, "runway_result"),
            (
                {
                    "tool_name": "run_shock_test",
                    "arguments": {"shock_type": "SETTLEMENT_DELAY", "shock_magnitude": 7},
                },
                "shock_result",
            ),
            ({"tool_name": "evaluate_survival_levers", "arguments": {}}, "lever_card"),
            ({"tool_name": "calculate_true_margin", "arguments": {"tax_rate_pct": 1.5}}, "margin_card"),
            ({"tool_name": "compare_confirmed_quotes", "arguments": {}}, "quote_comparison_card"),
            ({"tool_name": "analyze_cfo_health", "arguments": {}}, "cfo_health_card"),
        ):
            t_res = client.post("/api/copilot/execute-tool", headers=headers, json=tool_call)
            assert t_res.status_code == 200, t_res.text
            t_body = t_res.json()
            assert t_body["success"] is True, f"Tool {tool_call['tool_name']} failed: {t_body}"
            assert t_body["ui_card_type"] == expected_card

        # Kiểm tra Chatbox ở chế độ ngoại tuyến cho câu hỏi về Runway / True Margin
        chat_res = client.post(
            "/api/chat",
            headers=headers,
            json={"messages": [{"role": "user", "content": "Phân tích runway sinh tồn và true margin hòa vốn"}]},
        )
        assert chat_res.status_code == 200
        assert chat_res.json()["status"] != "BLOCKED_BY_NUMBER_GUARDRAIL"
        assert "Radar Sinh tồn" in chat_res.json()["reply"]
    finally:
        db.execute(
            "DELETE FROM market_observations WHERE workspace_id = ? AND source_ref = ?",
            ("default", "SELLER-EXPORT-shopee_tiktok_Q1.csv"),
        )
        db.execute(
            "DELETE FROM confirmed_quotes WHERE quote_id IN ('Q-E2E-SUP-A', 'Q-E2E-SUP-B')"
        )
        if original_context is None:
            db.execute("DELETE FROM business_context WHERE workspace_id = ?", ("default",))
        else:
            db.save_business_context("default", original_context)
