from fastapi.testclient import TestClient

from backend.database.db_manager import compute_tracking_variance_metrics
from backend.main import app


client = TestClient(app)


def test_decision_days_and_actual_values_reject_negative_inputs():
    negative_order_day = client.post(
        "/api/decisions",
        json={"quote_id": "VALIDATION-TEST", "order_date_day": -1},
    )
    assert negative_order_day.status_code == 422

    negative_schedule_day = client.post(
        "/api/decisions",
        json={
            "quote_id": "VALIDATION-TEST",
            "planned_payment_schedule": [{"day_offset": -1, "amount_vnd": 10_000}],
        },
    )
    assert negative_schedule_day.status_code == 422

    decision = client.post(
        "/api/decisions",
        json={"quote_id": "VALIDATION-TEST", "order_date_day": 0},
    )
    assert decision.status_code == 200
    decision_id = decision.json()["decision_id"]

    negative_day = client.post(
        f"/api/decisions/{decision_id}/actuals",
        json={"event_type": "payment", "actual_day": -1, "actual_amount_vnd": 100_000},
    )
    negative_amount = client.post(
        f"/api/decisions/{decision_id}/actuals",
        json={"event_type": "payment", "actual_day": 1, "actual_amount_vnd": -100_000},
    )
    assert negative_day.status_code == 422
    assert negative_amount.status_code == 422

    summary = client.get(f"/api/decisions/{decision_id}/variance")
    assert summary.status_code == 200
    assert summary.json()["total_actual_outflow_vnd"] == 0
    assert summary.json()["outflow_variance_vnd"] == 0
    assert client.delete(f"/api/decisions/{decision_id}").status_code == 200


def test_legacy_negative_actuals_do_not_create_false_savings():
    summary = compute_tracking_variance_metrics(
        "legacy-negative",
        [
            {
                "event_id": "invalid",
                "event_type": "payment",
                "planned_day": 0,
                "actual_day": 0,
                "planned_amount_vnd": 100_000,
                "actual_amount_vnd": -50_000,
            }
        ],
    )

    assert summary["events"][0]["variance_amount_vnd"] is None
    assert summary["total_actual_outflow_vnd"] == 0
    assert summary["outflow_variance_vnd"] == -100_000


def test_currency_conversion_requires_positive_amount_and_rate():
    zero_amount = client.post(
        "/api/currency/convert",
        json={"amount_foreign": 0, "currency": "CNY", "rate_vnd_per_unit": 3_650},
    )
    zero_rate = client.post(
        "/api/currency/convert",
        json={"amount_foreign": 1_000, "currency": "CNY", "rate_vnd_per_unit": 0},
    )

    assert zero_amount.status_code == 422
    assert zero_rate.status_code == 422
    assert zero_amount.json()["detail"][0]["loc"][-1] == "amount_foreign"
    assert zero_rate.json()["detail"][0]["loc"][-1] == "rate_vnd_per_unit"

    valid = client.post(
        "/api/currency/convert",
        json={
            "amount_foreign": 1_000,
            "currency": "CNY",
            "rate_vnd_per_unit": 3_650,
            "transfer_fee_vnd": 50_000,
        },
    )
    assert valid.status_code == 200
    assert valid.json()["amount_vnd"] == 3_700_000
    assert "3.650 VND/CNY" in valid.json()["breakdown"]
    assert "3.700.000 VND" in valid.json()["breakdown"]

    fractional = client.post(
        "/api/currency/convert",
        json={"amount_foreign": 1.5, "currency": "CNY", "rate_vnd_per_unit": 3_650.5},
    )
    assert fractional.status_code == 200
    assert fractional.json()["amount_vnd"] == 5_476
    assert "1,5 CNY × 3.650,5 VND/CNY" in fractional.json()["breakdown"]
