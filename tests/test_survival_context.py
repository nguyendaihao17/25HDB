from fastapi.testclient import TestClient
from backend.main import app
from backend.engines.ccc_calculator import generate_upcoming_reminders
from backend.engines.runway_engine import run_shock_matrix
from backend.engines.survival_levers import evaluate_survival_levers
from backend.ai.schemas import RunwayComputeRequest

client = TestClient(app)


def test_reminders_are_empty_without_saved_cashflow_events():
    response = generate_upcoming_reminders()

    assert response.reminders == []
    assert response.total_upcoming_due_vnd == 0


def test_reminders_reflect_only_configured_events_within_first_30_days():
    response = generate_upcoming_reminders(
        purchase_outflows=[
            {"day": 15, "amount_vnd": 7000000, "label": "Đợt 2 nhà cung cấp"},
            {"day": 31, "amount_vnd": 9000000, "label": "Ngoài kỳ nhắc"},
        ],
        fixed_costs=[
            {"day": 5, "amount_vnd": 2000000, "label": "Thuê kho"},
        ],
        expected_inflows=[
            {"day": 7, "amount_vnd": 5000000, "description": "Đối soát sàn"},
        ],
    )

    assert [item.due_day for item in response.reminders] == [5, 7, 15]
    assert {item.category for item in response.reminders} == {
        "FIXED_COST",
        "SETTLEMENT",
        "SUPPLIER_PAYMENT",
    }
    assert response.total_upcoming_due_vnd == 9000000
    assert all("thuế" not in item.title.lower() for item in response.reminders)


def test_survival_shock_trajectories_levers_and_ai_brief():
    req_payload = {
        "initial_cash_vnd": 120_000_000,
        "min_reserve_vnd": 25_000_000,
        "fixed_costs": [
            {"day": 1, "amount_vnd": 18_000_000, "label": "Thuê kho", "recurs_monthly": True},
            {"day": 15, "amount_vnd": 16_000_000, "label": "Nhân sự & Ads", "recurs_monthly": True},
        ],
        "purchase_outflows": [
            {"day": 5, "amount_vnd": 45_000_000, "label": "Đợt 1"},
            {"day": 25, "amount_vnd": 35_000_000, "label": "Đợt 2"},
            {"day": 65, "amount_vnd": 40_000_000, "label": "Nhập bổ sung"},
        ],
        "settlement_inflows": [
            {"day": 10, "amount_vnd": 42_000_000, "label": "Shopee kỳ 1"},
            {"day": 24, "amount_vnd": 48_000_000, "label": "TikTok kỳ 2"},
            {"day": 45, "amount_vnd": 55_000_000, "label": "Tháng 2"},
            {"day": 75, "amount_vnd": 36_000_000, "label": "Tháng 3"},
        ],
        "simulation_days": 365,
    }
    model_req = RunwayComputeRequest(**req_payload)

    # 1. Ma trận 5 cú sốc (bao gồm SUPPLIER_PRICE_HIKE) có monthly_snapshots thật và delta_min_balance_vnd
    matrix = run_shock_matrix(model_req)
    assert len(matrix.shocks) == 5
    assert any(s.shock_type == "SUPPLIER_PRICE_HIKE" for s in matrix.shocks)
    assert all(len(s.monthly_snapshots) == 12 for s in matrix.shocks)
    assert all(s.shocked_min_balance_vnd is not None and s.delta_min_balance_vnd is not None for s in matrix.shocks)

    # 2. Đòn bẩy sinh tồn có monthly_snapshots thật và kéo dài Runway
    levers = evaluate_survival_levers(model_req)
    assert len(levers.levers) >= 4
    top = levers.levers[0]
    assert len(top.monthly_snapshots) == 12
    assert top.delta_days_survived >= 0

    # 3. API /survival/apply-lever và /survival/ai-brief
    applied = client.post(f"/api/survival/apply-lever?lever_id={top.lever_id}", json=req_payload)
    assert applied.status_code == 200
    applied_body = applied.json()
    assert applied_body["runway_days"] == matrix.base_runway_days + top.delta_days_survived

    brief_resp = client.post("/api/survival/ai-brief", json=req_payload)
    assert brief_resp.status_code == 200
    brief_body = brief_resp.json()
    assert brief_body["risk_level"] in {"CRITICAL", "WARNING", "HEALTHY"}
    assert len(brief_body["priority_actions"]) == 3
    assert brief_body["recommended_lever_id"] == top.lever_id
