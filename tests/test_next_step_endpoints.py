from backend.ai.schemas import MorphosEvaluationRequest, NextStepRunRequest
from backend.main import get_next_step, run_next_step


def plan_payload():
    return {
        "manual_scenario": True,
        "workspace_id": "default",
        "sku": "TEST-CASHFLOW",
        "product_name": "Kịch bản kiểm thử",
        "quantity": 1,
        "unit": "sản phẩm",
        "moq": 1,
        "base_unit_price_vnd": 35_000_000,
        "quote_valid_until_day": 30,
        "initial_cash_vnd": 30_000_000,
        "min_reserve_vnd": 5_000_000,
        "payment_schedule": [
            {"day": 0, "amount_vnd": 20_000_000, "label": "Đợt 1"},
            {"day": 5, "amount_vnd": 15_000_000, "label": "Đợt 2"},
        ],
        "expected_inflows": [
            {"day": 2, "amount_vnd": 10_000_000, "label": "Thu sỉ", "is_uncertain": True},
            {"day": 3, "amount_vnd": 5_000_000, "label": "Đối soát", "is_uncertain": False},
        ],
        "shipping_fee_vnd": 0,
        "tax_vnd": 0,
        "other_cost_vnd": 0,
        "all_required_fields_confirmed": True,
    }


def test_next_step_api_returns_labeled_rule_fallback_without_gemini():
    response = get_next_step(MorphosEvaluationRequest(**plan_payload()), "default")

    assert response.status == "READY"
    assert response.source == "MORPHOS_RULES"
    assert response.guard_status == "PASS"
    assert response.proposal.candidate_id in {item.candidate_id for item in response.candidates}


def test_run_next_step_rebuilds_and_calculates_server_candidate():
    response = run_next_step(
        NextStepRunRequest(
            candidate_id="MOVE_SECOND_PAYMENT",
            plan=MorphosEvaluationRequest(**plan_payload()),
        ),
        "default",
    )

    assert response.guard_status == "PASS"
    assert response.scenario_plan.manual_scenario is True
    assert response.scenario_plan.quote_id == ""
    assert response.evaluation.status in {"CONDITIONAL", "REJECTED"}


def test_run_next_step_rejects_unknown_candidate_without_a_result():
    response = run_next_step(
        NextStepRunRequest(
            candidate_id="AI_INVENTED_SCENARIO",
            plan=MorphosEvaluationRequest(**plan_payload()),
        ),
        "default",
    )

    assert response.guard_status == "BLOCKED"
    assert response.evaluation is None
