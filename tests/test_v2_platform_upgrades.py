import io
import json
import sqlite3
import uuid
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient
from PIL import Image

from backend.ai.gemini_gateway import gateway
from backend.ai.schemas import (
    AgentToolResult,
    ChatMessage,
    ChatRequest,
    ChatResponse,
    RawImageQuoteExtraction,
    RawPaymentItem,
    RunwayComputeRequest,
    SkuMarginInput,
    UiNavigationAction,
)
from backend.database.db_manager import DBManager, db
from backend.engines.copilot_agent import CopilotPlannedStep, CopilotToolPlan
from backend.main import _apply_chat_number_guardrail, app
from tests.api_client import TEST_ADMIN_TOKEN


client = TestClient(app)


def _make_png_bytes(width: int = 32, height: int = 32) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (width, height), "white").save(buf, format="PNG")
    return buf.getvalue()


def test_db_migration_telemetry_patterns_and_calibration_summary(tmp_path):
    legacy_db = tmp_path / "legacy_upgrade.db"
    with sqlite3.connect(legacy_db) as conn:
        conn.execute(
            """
            CREATE TABLE market_observations (
                observation_id TEXT PRIMARY KEY,
                observation_key TEXT NOT NULL,
                workspace_id TEXT NOT NULL,
                platform TEXT NOT NULL DEFAULT 'other',
                category TEXT NOT NULL DEFAULT '',
                product_id TEXT NOT NULL DEFAULT '',
                product_name TEXT NOT NULL DEFAULT '',
                seller_id TEXT NOT NULL DEFAULT '',
                seller_name TEXT NOT NULL DEFAULT '',
                metric TEXT NOT NULL,
                metric_value REAL NOT NULL,
                unit TEXT NOT NULL,
                currency TEXT NOT NULL DEFAULT '',
                period_start TEXT NOT NULL,
                period_end TEXT NOT NULL,
                period_granularity TEXT NOT NULL,
                region TEXT NOT NULL DEFAULT '',
                source_ref TEXT NOT NULL,
                source_url TEXT NOT NULL DEFAULT '',
                data_label TEXT NOT NULL,
                provenance TEXT NOT NULL DEFAULT 'user_upload',
                imported_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(workspace_id, observation_key)
            )
            """
        )

    mgr = DBManager(str(legacy_db))
    cols = [c["name"] for c in mgr.execute("PRAGMA table_info(market_observations)")]
    for expected_col in ("shop_type", "variant_name", "list_price_vnd", "promo_type"):
        assert expected_col in cols

    mgr.log_extraction_telemetry(
        quote_id="Q-TEL-1",
        model_id="gemini-3.5-flash-lite",
        ai_suggested_json=json.dumps({"moq": 100, "base_unit_price_vnd": 55000}),
        user_confirmed_json=json.dumps({"moq": 200, "base_unit_price_vnd": 55000}),
        edited_fields_count=1,
        time_to_confirm_ms=1200,
    )
    patterns = mgr.get_telemetry_correction_patterns(limit=10)
    assert len(patterns) == 1
    assert patterns[0]["field_name"] == "moq"
    assert patterns[0]["correction_count"] == 1

    dec_id = mgr.create_decision_record(workspace_id="ws_cal", quote_id="Q-CAL-1", order_date_day=0)
    mgr.add_actual_event(
        decision_id=dec_id,
        event_type="delivery",
        planned_day=10,
        actual_day=15,
        description="Giao hàng trễ biên giới",
    )
    mgr.add_actual_event(
        decision_id=dec_id,
        event_type="inflow",
        planned_day=20,
        actual_day=24,
        planned_amount_vnd=10_000_000,
        actual_amount_vnd=8_800_000,
        description="Đối soát sàn",
    )
    cal = mgr.get_calibration_summary("ws_cal")
    assert cal["has_calibration_data"] is True
    assert cal["avg_delivery_delay_days"] == 5.0
    assert cal["avg_inflow_delay_days"] == 4.0
    assert cal["inflow_realization_rate"] == 0.88
    assert len(cal["summary_notes"]) >= 3


def test_smart_number_guardrail_allows_illustrative_tags_and_tool_results():
    # Câu trả lời bịa số không gắn nhãn vẫn bị chặn
    blocked = _apply_chat_number_guardrail(
        ChatResponse(reply="Doanh thu tháng tới của bạn đạt 99,000,000 VND.", model_id="m", status="SUCCESS_GEMINI_LIVE"),
        [ChatMessage(role="user", content="Dự báo doanh thu giúp tôi.")],
        {},
    )
    assert blocked.status == "BLOCKED_BY_NUMBER_GUARDRAIL"

    # Dòng gắn nhãn [Số minh họa] / *(minh họa)* không bị chặn oan
    allowed_example = _apply_chat_number_guardrail(
        ChatResponse(
            reply=(
                "Công thức True Margin tính sau phí sàn và hoàn COD.\n"
                "[Số minh họa] Ví dụ bán 200,000 VND với giá vốn 80,000 VND."
            ),
            model_id="m",
            status="SUCCESS_GEMINI_LIVE",
        ),
        [ChatMessage(role="user", content="Giải thích cách tính True Margin.")],
        {},
    )
    assert allowed_example.status == "SUCCESS_GEMINI_LIVE"

    # Số từ tool_results đa bước được tin cậy
    allowed_tool = _apply_chat_number_guardrail(
        ChatResponse(
            reply="SKU có lợi nhuận ròng 42,500 VND/đơn.",
            model_id="m",
            status="SUCCESS_GEMINI_LIVE",
            tool_results=[
                AgentToolResult(
                    tool_name="calculate_true_margin",
                    success=True,
                    data={"net_contribution_margin_vnd": 42500},
                    summary_for_user="Lãi ròng 42,500 VND",
                )
            ],
        ),
        [ChatMessage(role="user", content="Tính biên lãi SKU.")],
        {},
    )
    assert allowed_tool.status == "SUCCESS_GEMINI_LIVE"


def test_chat_multistep_tools_citations_model_tier_and_calibration():
    ws = "default"
    orig_ctx = db.get_business_context(ws)
    db.save_business_context(
        ws,
        {
            "initial_cash_vnd": 80_000_000,
            "min_reserve_vnd": 15_000_000,
            "fixed_costs": [{"day": 10, "amount_vnd": 10_000_000, "label": "Thuê kho", "recurs_monthly": True}],
            "purchase_outflows": [],
            "expected_inflows": [{"day": 14, "amount_vnd": 45_000_000, "description": "Đối soát Shopee"}],
        },
    )
    dec_id = f"DEC-TEST-{uuid.uuid4().hex[:8]}"
    db.create_decision_record(workspace_id=ws, quote_id="Q-1", order_date_day=0, decision_id=dec_id)
    ev_id = db.add_actual_event(
        decision_id=dec_id,
        event_type="delivery",
        planned_day=7,
        actual_day=12,
        description="Trễ xưởng",
    )

    plan = CopilotToolPlan(
        tool_name="analyze_runway",
        steps=[
            CopilotPlannedStep(tool_name="analyze_runway"),
            CopilotPlannedStep(
                tool_name="navigate_workspace",
                target_step="survival",
                intent_action="RUN_SURVIVAL_RADAR",
                auto_navigate=True,
            ),
        ],
    )

    try:
        with patch.object(gateway, "api_key", "test-key"), \
             patch.object(gateway, "_client", MagicMock()), \
             patch.object(gateway, "generate_structured", return_value=plan), \
             patch.object(gateway, "generate_chat_text", return_value="Runway đang ở mức an toàn [REF-1].") as mock_chat:
            resp = client.post(
                "/api/chat",
                json={
                    "messages": [{"role": "user", "content": "Kiểm tra runway và mở Radar Sinh tồn giúp tôi"}],
                    "model_tier": "VietBiz G3 Pro",
                },
            )

        assert resp.status_code == 200, resp.text
        body = resp.json()
        assert body["status"] == "SUCCESS_GEMINI_LIVE"
        assert len(body["tool_results"]) == 2
        assert body["tool_results"][0]["tool_name"] == "analyze_runway"
        assert body["tool_results"][1]["tool_name"] == "navigate_workspace"
        assert any(act["type"] == "RUN_SURVIVAL_RADAR" and act["auto_navigate"] is False for act in body["ui_actions"])
        assert "model_tier" in mock_chat.call_args.kwargs
        assert mock_chat.call_args.kwargs["model_tier"] == "VietBiz G3 Pro"
        assert "<lich_su_hieu_chuan_thuc_te>" in mock_chat.call_args.kwargs["messages"][-1]["content"]
        assert body["citations"] == [] or all("source_id" in c for c in body["citations"])
    finally:
        db.execute("DELETE FROM actual_events WHERE event_id = ?", (ev_id,))
        db.execute("DELETE FROM decision_records WHERE decision_id = ?", (dec_id,))
        if orig_ctx is None:
            db.execute("DELETE FROM business_context WHERE workspace_id = ?", (ws,))
        else:
            db.save_business_context(ws, orig_ctx)


def test_quotes_extract_media_multicurrency_and_pdf_support():
    png_bytes = _make_png_bytes()
    pdf_bytes = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< >>\n%%EOF\n"
    mock_raw = RawImageQuoteExtraction(
        supplier_name="Xưởng Quảng Châu A",
        sku="SKU-1688-01",
        product_name="Bình giữ nhiệt 500ml",
        quantity=500,
        unit="chiếc",
        moq=100,
        base_unit_price_vnd=85_000,
        quote_valid_until_day=15,
        currency="CNY",
        exchange_rate_to_vnd=3600,
        incoterms="EXW",
        price_tiers=[{"min_qty": 100, "unit_price_vnd": 90000}, {"min_qty": 500, "unit_price_vnd": 85000}],
        payment_schedule=[
            RawPaymentItem(day=0, amount_vnd=15_000_000, label="Cọc 35%"),
            RawPaymentItem(day=15, amount_vnd=27_500_000, label="Tất toán"),
        ],
        has_vat_clause=False,
        has_shipping_clause=False,
    )

    with patch.object(gateway, "api_key", "test-key"), \
         patch.object(gateway, "_client", MagicMock()), \
         patch.object(gateway, "generate_structured_multimodal_batch", return_value=mock_raw) as batch_mock:
        resp = client.post(
            "/api/quotes/extract-media",
            files=[
                ("files", ("page1.png", png_bytes, "image/png")),
                ("files", ("quote.pdf", pdf_bytes, "application/pdf")),
            ],
        )

    assert resp.status_code == 200, resp.text
    assert batch_mock.called
    sent_items = batch_mock.call_args.kwargs["media_items"]
    assert len(sent_items) == 2
    assert sent_items[0][1] == "image/png"
    assert sent_items[1][1] == "application/pdf"

    fields = resp.json()["fields"]
    assert fields["currency"]["value"] == "CNY"
    assert fields["exchange_rate_to_vnd"]["value"] == 3600
    assert fields["incoterms"]["value"] == "EXW"
    assert len(fields["price_tiers"]["value"]) == 2
    assert all(v["confirmed"] is False for v in fields.values())


def test_market_analytics_enterprise_fit_and_extended_columns():
    ws = "default"
    orig_ctx = db.get_business_context(ws)
    src_ref = f"fit-src-{uuid.uuid4().hex[:8]}"
    db.save_business_context(
        ws,
        {
            "initial_cash_vnd": 120_000_000,
            "min_reserve_vnd": 20_000_000,
            "fixed_costs": [{"day": 1, "amount_vnd": 8_000_000, "label": "Thuê kho", "recurs_monthly": True}],
            "purchase_outflows": [],
            "expected_inflows": [],
            "platform_settlement_delay_days": 7,
        },
    )
    csv_bytes = (
        "period,metric,value,currency,platform,region,category,product_id,product_name,shop_type,variant_name,list_price_vnd,promo_type,source_ref,data_label\n"
        f"2026-01,gmv,45000000,VND,Shopee,Hà Nội,Gia dụng,SKU-FIT-1,Nồi chiên mini,mall,Đen 3L,650000,flash_sale,{src_ref},actual\n"
        f"2026-02,gmv,62000000,VND,Shopee,Hà Nội,Gia dụng,SKU-FIT-1,Nồi chiên mini,mall,Đen 3L,650000,flash_sale,{src_ref},actual\n"
        f"2026-02,orders,120,,Shopee,Hà Nội,Gia dụng,SKU-FIT-1,Nồi chiên mini,mall,Đen 3L,650000,flash_sale,{src_ref},actual\n"
    ).encode("utf-8")

    try:
        imp = client.post(
            "/api/market/observations/import",
            data={"data_label": "actual"},
            files={"file": ("mkt.csv", csv_bytes, "text/csv")},
        )
        assert imp.status_code == 200, imp.text

        res = client.get(
            "/api/market/analytics",
            params={"metric": "gmv", "currency": "VND", "granularity": "month", "search": src_ref},
        )
        assert res.status_code == 200, res.text
        payload = res.json()
        assert payload.get("enterprise_fit") is not None
        assert payload["enterprise_fit"]["available_capital_vnd"] == 100_000_000
        assert payload["records"][0]["shop_type"] == "mall"
        assert payload["records"][0]["variant_name"] == "Đen 3L"
    finally:
        db.execute("DELETE FROM market_observations WHERE workspace_id = ? AND source_ref = ?", (ws, src_ref))
        if orig_ctx is None:
            db.execute("DELETE FROM business_context WHERE workspace_id = ?", (ws,))
        else:
            db.save_business_context(ws, orig_ctx)


def test_survival_compound_shocks_brief_settlement_projection_and_true_margin():
    req_payload = {
        "initial_cash_vnd": 90_000_000,
        "min_reserve_vnd": 15_000_000,
        "fixed_costs": [
            {"day": 5, "amount_vnd": 12_000_000, "label": "Trả góp vay vốn", "recurs_monthly": True, "can_cut": False, "cost_category": "loan"},
            {"day": 10, "amount_vnd": 10_000_000, "label": "Thuê kho", "recurs_monthly": True, "can_cut": True, "cost_category": "warehouse"},
        ],
        "purchase_outflows": [{"day": 3, "amount_vnd": 45_000_000, "label": "Nhập lô 1"}],
        "settlement_inflows": [{"day": 18, "amount_vnd": 50_000_000, "label": "Tiền sàn T1"}],
        "simulation_days": 180,
        "tax_regime": "hkd",
        "prepaid_ads_wallet_vnd": 5_000_000,
    }
    matrix_res = client.post("/api/runway/shock-matrix", json=req_payload)
    assert matrix_res.status_code == 200, matrix_res.text
    matrix_body = matrix_res.json()
    assert len(matrix_body["shocks"]) == 5
    assert len(matrix_body["compound_shocks"]) == 2
    compound_types = {s["shock_type"] for s in matrix_body["compound_shocks"]}
    assert compound_types == {"COMPOUND_RETURN_FREEZE_SLUMP", "BORDER_STOCKOUT_DELAY"}

    brief_res = client.post("/api/survival/ai-brief", json=req_payload)
    assert brief_res.status_code == 200, brief_res.text
    assert "SUPPLIER_PRICE_HIKE" not in brief_res.json()["shock_defense_note"]

    # Settlement aggregation >100 rows
    rows = ["Ngày hoàn thành,Tổng tiền thanh toán"]
    for i in range(150):
        day = (i % 10) + 1
        rows.append(f"2026-03-{day:02d},150000")
    csv_settle = "\n".join(rows).encode("utf-8")
    settle_res = client.post(
        "/api/settlement/upload",
        files={"file": ("shopee_orders.csv", csv_settle, "text/csv")},
    )
    assert settle_res.status_code == 200, settle_res.text
    s_body = settle_res.json()
    assert s_body["total_rows"] == 150
    assert s_body["aggregated_count"] == 10
    assert s_body["estimated_daily_net_vnd"] > 0
    assert len(s_body["projected_inflows"]) > 0

    # True Margin với chế độ thuế HKD + phí cố định 3.000đ + damage rate
    tm_res = client.post(
        "/api/survival/true-margin",
        json=[
            {
                "sku": "SKU-TM-2026",
                "product_name": "Sản phẩm mẫu 2026",
                "selling_price_vnd": 200_000,
                "cogs_vnd": 80_000,
                "platform_fee_pct": 12.0,
                "fixed_fee_per_order_vnd": 3000,
                "tax_regime": "hkd",
                "tax_rate_pct": 1.5,
                "return_rate_pct": 10.0,
                "return_cost_per_return_vnd": 20_000,
                "damage_rate_on_return_pct": 20.0,
                "packaging_vnd": 3000,
                "ad_spend_per_order_vnd": 20_000,
            }
        ],
    )
    assert tm_res.status_code == 200, tm_res.text
    sku_res = tm_res.json()["sku_results"][0]
    assert sku_res["fixed_fee_per_order_vnd"] == 3000
    assert sku_res["tax_regime"] == "hkd"
    assert sku_res["return_loss_per_order_vnd"] is not None and sku_res["return_loss_per_order_vnd"] > 0
    assert sku_res["cash_break_even_units"] is not None

    # Workspace telemetry route works for workspace editor, while admin route remains protected
    ws_tel = client.post(
        "/api/ws/default/telemetry/extraction",
        json={
            "quote_id": "Q-WS-1",
            "ai_suggested_json": "{}",
            "user_confirmed_json": "{}",
            "edited_fields_count": 0,
            "time_to_confirm_ms": 500,
        },
    )
    assert ws_tel.status_code == 200
    assert client.post("/api/telemetry/extraction", json={"quote_id": "Q-1", "ai_suggested_json": "{}", "user_confirmed_json": "{}"}).status_code == 401
    assert client.get("/api/telemetry/extraction", headers={"X-Admin-Token": TEST_ADMIN_TOKEN}).status_code == 200
