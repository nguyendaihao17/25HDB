import unittest

from backend.ai.schemas import (
    MorphosEvaluationRequest,
    NextStepScenario,
    NextStepSelection,
    ScenarioFingerprint,
)
from backend.engines.morphos_engine_b import MorphosInput, evaluate_morphos_plan
from backend.engines.next_step_advisor import (
    build_next_step_candidates,
    select_next_step,
)


def make_request():
    return MorphosEvaluationRequest(
        manual_scenario=True,
        quote_id="",
        workspace_id="next-step-test",
        sku="TEST-CASHFLOW",
        product_name="Kịch bản kiểm thử",
        quantity=1,
        unit="sản phẩm",
        moq=1,
        base_unit_price_vnd=35_000_000,
        quote_valid_until_day=30,
        initial_cash_vnd=30_000_000,
        min_reserve_vnd=5_000_000,
        payment_schedule=[
            {"day": 0, "amount_vnd": 20_000_000, "label": "Đợt 1"},
            {"day": 5, "amount_vnd": 15_000_000, "label": "Đợt 2"},
        ],
        expected_inflows=[
            {"day": 2, "amount_vnd": 10_000_000, "label": "Thu khách sỉ", "is_uncertain": True},
            {"day": 3, "amount_vnd": 5_000_000, "label": "Đối soát sàn", "is_uncertain": False},
        ],
        shipping_fee_vnd=0,
        tax_vnd=0,
        other_cost_vnd=0,
        all_required_fields_confirmed=True,
    )


def make_plan():
    return MorphosInput(
        sku="TEST-CASHFLOW",
        product_name="Kịch bản kiểm thử",
        quantity=1,
        unit="sản phẩm",
        moq=1,
        base_unit_price_vnd=35_000_000,
        quote_valid_until_day=30,
        initial_cash_vnd=30_000_000,
        min_reserve_vnd=5_000_000,
        payment_schedule=[(0, 20_000_000, "Đợt 1"), (5, 15_000_000, "Đợt 2")],
        expected_inflows=[
            (2, 10_000_000, "Thu khách sỉ", True),
            (3, 5_000_000, "Đối soát sàn", False),
        ],
        shipping_fee_vnd=0,
        tax_vnd=0,
        other_cost_vnd=0,
        all_required_fields_confirmed=True,
    )


class StubGateway:
    def __init__(self, output):
        self.output = output

    def generate_structured(self, **_kwargs):
        return self.output


class TestNextStepAdvisor(unittest.TestCase):
    def setUp(self):
        self.request = make_request()
        self.plan = make_plan()
        self.baseline = evaluate_morphos_plan(self.plan)
        self.candidates = build_next_step_candidates(self.request, self.plan, self.baseline)

    def test_candidates_are_prechecked_by_morphos_and_unlinked_as_manual_scenarios(self):
        self.assertEqual(
            {candidate.candidate_id for candidate in self.candidates},
            {"DELAY_CRITICAL_INFLOW", "MOVE_SECOND_PAYMENT"},
        )
        delay = next(c for c in self.candidates if c.candidate_id == "DELAY_CRITICAL_INFLOW")
        self.assertEqual(delay.to_day, 5)
        self.assertTrue(delay.scenario_plan.manual_scenario)
        self.assertEqual(delay.scenario_plan.quote_id, "")
        self.assertEqual(delay.fingerprint.status, "REJECTED")
        self.assertEqual(delay.fingerprint.deficit_days, [5])

    def test_ai_can_only_select_a_server_created_candidate(self):
        result = select_next_step(
            self.candidates,
            self.baseline,
            StubGateway({"candidate_id": "MOVE_SECOND_PAYMENT", "reason_code": "COMPARE_PAYMENT_TERMS"}),
        )

        self.assertEqual(result.status, "READY")
        self.assertEqual(result.source, "GEMINI")
        self.assertEqual(result.proposal.candidate_id, "MOVE_SECOND_PAYMENT")
        self.assertEqual(result.guard_status, "PASS")

    def test_invalid_candidate_or_numeric_claim_is_blocked(self):
        invalid_id = select_next_step(
            self.candidates,
            self.baseline,
            StubGateway({"candidate_id": "MOVE_SECOND_PAYMENT_17", "reason_code": "COMPARE_PAYMENT_TERMS"}),
        )
        numeric_claim = select_next_step(
            self.candidates,
            self.baseline,
            StubGateway({"candidate_id": "MOVE_SECOND_PAYMENT", "reason_code": "COMPARE_PAYMENT_TERMS", "amount_vnd": 25_000_000}),
        )

        self.assertEqual(invalid_id.status, "BLOCKED")
        self.assertIsNone(invalid_id.proposal)
        self.assertEqual(numeric_claim.status, "BLOCKED")
        self.assertIsNone(numeric_claim.proposal)

    def test_missing_gemini_uses_a_labeled_rule_based_fallback(self):
        result = select_next_step(self.candidates, self.baseline, gateway=None)

        self.assertEqual(result.status, "READY")
        self.assertEqual(result.source, "MORPHOS_RULES")
        self.assertEqual(result.guard_status, "PASS")
        self.assertIsNotNone(result.proposal)


if __name__ == "__main__":
    unittest.main()
