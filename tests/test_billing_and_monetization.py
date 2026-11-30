"""
tests/test_billing_and_monetization.py — Kiểm thử Mô hình Kinh doanh, AI Credits & Kinh tế Đơn vị.
Xác minh:
1. Bảng gói /api/billing/plans phân tầng rõ ràng (Free/Plus/Pro/Enterprise) kèm credit_costs, topup_packs, unit_economics.
2. Gói Enterprise có danh sách features thực thụ, không chứa nội dung 'chưa được xác định'.
3. Chuyển gói (/api/billing/select-plan) & nạp thêm AI Credits (/api/billing/topup) lưu bền vững trong SQLite.
4. Ledger AI Credits ghi nhận chi phí khi Gemini chạy và chặn HTTP 402 khi BILLING_ENFORCE_QUOTA=1 & hết quota,
   trong khi các công cụ tất định (MORPHOS, Radar) vẫn hoạt động miễn phí.
5. Form đăng ký tư vấn Enterprise lưu vào bảng enterprise_leads.
"""

from fastapi.testclient import TestClient

from backend.ai.gemini_gateway import gateway
from backend.database.db_manager import db
from backend.main import app


client = TestClient(app)


def _reset_workspace_billing(ws: str = "default") -> None:
    conn = db._get_connection()
    try:
        conn.execute("DELETE FROM ai_usage_ledger WHERE workspace_id = ?", (ws,))
        conn.execute("DELETE FROM workspace_subscriptions WHERE workspace_id = ?", (ws,))
        conn.execute("DELETE FROM enterprise_leads WHERE workspace_id = ?", (ws,))
        conn.commit()
    finally:
        conn.close()


def test_billing_catalog_economics_and_differentiation():
    res = client.get("/api/billing/plans")
    assert res.status_code == 200
    data = res.json()
    assert data["billing_model"] == "subscription"

    plans = {p["id"]: p for p in data["plans"]}
    assert set(plans.keys()) == {"free", "pro_monthly", "pro_quarterly", "enterprise"}

    # Hạn mức & tính năng phải phân tầng rõ ràng
    assert plans["free"]["monthly_credits"] < plans["pro_monthly"]["monthly_credits"]
    assert plans["pro_monthly"]["monthly_credits"] < plans["pro_quarterly"]["monthly_credits"]
    assert plans["pro_quarterly"]["monthly_credits"] < plans["enterprise"]["monthly_credits"]

    for pid, plan in plans.items():
        assert len(plan["features"]) >= 3, f"Gói {pid} phải có >= 3 tính năng rõ ràng"
        joined = " ".join(plan["features"]).lower()
        assert "chưa được xác định" not in joined

    assert len(data["credit_costs"]) >= 4
    assert len(data["topup_packs"]) >= 2
    assert data["unit_economics"]["gross_margin_target_pct"] >= 70
    assert data["unit_economics"]["free_tier_deterministic_cost_vnd"] == 0


def test_workspace_plan_selection_topup_and_enterprise_lead():
    ws = "default"
    _reset_workspace_billing(ws)

    # Mặc định ban đầu: free 25 credits
    u0 = client.get("/api/billing/usage")
    assert u0.status_code == 200
    u0_data = u0.json()
    assert u0_data["plan_id"] == "free"
    assert u0_data["monthly_credits_limit"] == 25
    assert u0_data["credits_remaining"] == 25

    # Chuyển sang pro_monthly -> 200 credits
    u1 = client.post("/api/billing/select-plan", json={"plan_id": "pro_monthly"})
    assert u1.status_code == 200
    assert u1.json()["plan_id"] == "pro_monthly"
    assert u1.json()["monthly_credits_limit"] == 200
    assert u1.json()["credits_remaining"] == 200

    # Nạp thêm gói 200 credits -> tổng 400 credits
    u2 = client.post("/api/billing/topup", json={"pack_id": "PACK_200"})
    assert u2.status_code == 200
    assert u2.json()["bonus_credits"] == 200
    assert u2.json()["total_credits_available"] == 400
    assert u2.json()["credits_remaining"] == 400

    # Gửi yêu cầu tư vấn Enterprise -> lưu DB thật
    lead_res = client.post(
        "/api/billing/enterprise-lead",
        json={
            "company_name": "Chuỗi Gia Dụng Phương Đông",
            "contact_note": "Cần kết nối 4 shop Shopee/TikTok và phân quyền phòng mua hàng.",
            "team_size": "15 nhân sự",
            "monthly_gmv_tier": "2–5 tỷ/tháng",
        },
    )
    assert lead_res.status_code == 200
    lead_body = lead_res.json()
    assert lead_body["lead_id"].startswith("ENT-")
    assert lead_body["status"] == "received"

    saved_leads = db.list_enterprise_leads(ws)
    assert any(item["lead_id"] == lead_body["lead_id"] for item in saved_leads)
    _reset_workspace_billing(ws)


def test_ai_credit_metering_and_402_enforcement(monkeypatch):
    ws = "default"
    _reset_workspace_billing(ws)

    monkeypatch.setenv("BILLING_ENFORCE_QUOTA", "1")
    monkeypatch.setattr(gateway, "_client", object())
    monkeypatch.setattr(gateway, "api_key", "AIzaSyFakeKeyForBillingTest1234567890")
    monkeypatch.setattr(gateway, "generate_chat_text", lambda **kwargs: "Phân tích nhanh: tập trung bảo toàn vòng quay vốn.")
    monkeypatch.setattr(
        "backend.main.plan_and_execute_copilot_turn",
        lambda **kwargs: {
            "tool_result": None,
            "tool_results": [],
            "ui_actions": [],
            "chart_spec": None,
            "web_sources": [],
        },
    )

    # Trừ 24 credits trước để chỉ còn 1 credit trong gói Free (25)
    db.record_ai_credit_usage(ws, "quote_ocr_media", 24, model_tier="VietBiz G2.1", estimated_vnd_cost=4000, quota_enforced=True)
    u_before = client.get("/api/billing/usage").json()
    assert u_before["credits_remaining"] == 1

    # Lượt chat G1 (1 credit) phải thành công và trừ về 0 credit
    chat_ok = client.post(
        "/api/chat",
        json={"messages": [{"role": "user", "content": "Phân tích nhanh dòng tiền hôm nay"}], "model_tier": "G1"},
    )
    assert chat_ok.status_code == 200
    chat_json = chat_ok.json()
    assert chat_json["credits_charged"] == 1
    assert chat_json["credits_remaining"] == 0

    # Lượt chat tiếp theo khi còn 0 credit phải bị chặn với 402 Payment Required
    chat_blocked = client.post(
        "/api/chat",
        json={"messages": [{"role": "user", "content": "Hỏi thêm câu nữa"}], "model_tier": "G1"},
    )
    assert chat_blocked.status_code == 402
    assert "AI Credits" in chat_blocked.json()["detail"]

    # Công cụ tất định (Chu kỳ tiền mặt CCC) vẫn chạy 0đ bình thường không bị 402
    det_res = client.post(
        "/api/survival/ccc",
        json={"dio_days": 30, "dso_days": 14, "dpo_days": 10},
    )
    assert det_res.status_code == 200
    assert det_res.json()["ccc_days"] == 34.0
    _reset_workspace_billing(ws)


def test_production_billing_guard_and_telemetry_isolation(monkeypatch):
    # 1. Production mode blocks unauthenticated self-service plan upgrade / topup
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("ADMIN_TOKEN", "prod-admin-token-at-least-32-chars-long")
    monkeypatch.delenv("BILLING_ALLOW_SELF_SERVICE", raising=False)

    # Bypass JWT auth via dependency override to isolate billing guard check
    from backend.auth import WorkspacePrincipal, get_workspace_principal
    app.dependency_overrides[get_workspace_principal] = lambda: WorkspacePrincipal(
        user_id="u1", workspace_id="ws-alpha", workspace_name="Alpha", role="owner"
    )
    try:
        blocked_plan = client.post("/api/billing/select-plan", json={"plan_id": "enterprise"})
        assert blocked_plan.status_code == 403
        blocked_topup = client.post("/api/billing/topup", json={"pack_id": "PACK_500"})
        assert blocked_topup.status_code == 403

        # With valid X-Admin-Token it succeeds
        ok_plan = client.post(
            "/api/billing/select-plan",
            json={"plan_id": "pro_monthly"},
            headers={"X-Admin-Token": "prod-admin-token-at-least-32-chars-long"},
        )
        assert ok_plan.status_code == 200
        assert ok_plan.json()["plan_id"] == "pro_monthly"
    finally:
        app.dependency_overrides.pop(get_workspace_principal, None)
        _reset_workspace_billing("ws-alpha")

    # 2. Telemetry workspace isolation
    db.log_extraction_telemetry(
        quote_id="Q-SECRET-A",
        model_id="gemini-3.5-flash-lite",
        ai_suggested_json='{"base_unit_price_vnd": 99000}',
        user_confirmed_json='{"base_unit_price_vnd": 88000}',
        edited_fields_count=1,
        time_to_confirm_ms=1200,
        workspace_id="ws-tenant-a",
    )
    patterns_b = db.get_telemetry_correction_patterns(workspace_id="ws-tenant-b")
    assert all(
        ex.get("quote_id") != "Q-SECRET-A"
        for p in patterns_b
        for ex in p.get("examples", [])
    )

    # 3. Atomic credit reserve + refund
    _reset_workspace_billing("ws-atomic")
    reserved = db.reserve_ai_credits("ws-atomic", "quote_ocr_media", 25, quota_enforced=True)
    assert reserved is not None and reserved["credits_remaining"] == 0
    over = db.reserve_ai_credits("ws-atomic", "chat_quick", 1, quota_enforced=True)
    assert over is None
    refunded = db.refund_ai_credits("ws-atomic", "quote_ocr_media", 25, quota_enforced=True)
    assert refunded["credits_remaining"] == 25
    _reset_workspace_billing("ws-atomic")
