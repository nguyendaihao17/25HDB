import unittest

from pydantic import ValidationError

from backend.ai.schemas import (
    BusinessContextInput,
    CfoInsightsRequest,
    MorphosEvaluationRequest,
    RunwayComputeRequest,
    SourcingOptimizationInput,
)
from backend.engines.morphos_engine_b import evaluate_morphos_plan
from backend.engines.morphos_input_builder import build_morphos_input

MAX_SAFE_INTEGER = 9007199254740991


class TestOpeningCashSafeInteger(unittest.TestCase):
    def request_models(self, value):
        return (
            MorphosEvaluationRequest(initial_cash_vnd=value),
            BusinessContextInput(initial_cash_vnd=value, min_reserve_vnd=0),
            CfoInsightsRequest(initial_cash_vnd=value),
            RunwayComputeRequest(initial_cash_vnd=value),
            SourcingOptimizationInput(initial_cash_vnd=value),
        )

    def test_accepts_maximum_safe_integer(self):
        for request in self.request_models(MAX_SAFE_INTEGER):
            self.assertEqual(request.initial_cash_vnd, MAX_SAFE_INTEGER)

    def test_rejects_values_above_maximum_safe_integer(self):
        for request_model in (
            MorphosEvaluationRequest,
            BusinessContextInput,
            CfoInsightsRequest,
            RunwayComputeRequest,
            SourcingOptimizationInput,
        ):
            with self.subTest(model=request_model.__name__):
                with self.assertRaises(ValidationError):
                    if request_model is BusinessContextInput:
                        request_model(initial_cash_vnd=MAX_SAFE_INTEGER + 1, min_reserve_vnd=0)
                    else:
                        request_model(initial_cash_vnd=MAX_SAFE_INTEGER + 1)


class TestMorphosManualScenario(unittest.TestCase):
    def manual_request(self, **overrides):
        request = {
            "manual_scenario": True,
            "quote_id": None,
            "workspace_id": "morphos-manual-scenario-test",
            "sku": "TEST-UI-01",
            "product_name": "Kịch bản kiểm tra sản phẩm mẫu",
            "quantity": 10,
            "unit": "sản phẩm",
            "moq": 10,
            "base_unit_price_vnd": 1000,
            "quote_valid_until_day": 30,
            "initial_cash_vnd": 50000,
            "min_reserve_vnd": 0,
            "payment_schedule": [{"day": 0, "amount_vnd": 10000, "label": "Đợt 1"}],
            "expected_inflows": [],
        }
        request.update(overrides)
        return request

    def test_manual_scenario_runs_without_a_saved_quote_and_is_labeled_conditional(self):
        plan = build_morphos_input(self.manual_request())

        self.assertTrue(plan.all_required_fields_confirmed)
        self.assertEqual(plan.unconfirmed_field_names, [])

        result = evaluate_morphos_plan(plan)
        self.assertEqual(result["status"], "CONDITIONAL")
        self.assertEqual(result["ending_cash_balance_vnd"], 40000)
        self.assertTrue(any("kịch bản tự nhập" in note.lower() for note in result["conditional_notes"]))
        self.assertTrue(any("thuế/phí vận chuyển" in note.lower() for note in result["conditional_notes"]))

    def test_request_without_manual_scenario_flag_still_requires_a_confirmed_quote(self):
        request = self.manual_request(manual_scenario=False)
        plan = build_morphos_input(request)

        result = evaluate_morphos_plan(plan)

        self.assertEqual(result["status"], "DATA_INCOMPLETE")
        self.assertTrue(any("quote_id" in field for field in result["missing_fields"]))

    def test_manual_flag_does_not_allow_an_unknown_quote_id(self):
        plan = build_morphos_input(self.manual_request(quote_id="NOT-A-SAVED-QUOTE"))

        result = evaluate_morphos_plan(plan)

        self.assertEqual(result["status"], "DATA_INCOMPLETE")
        self.assertTrue(any("NOT-A-SAVED-QUOTE" in field for field in result["missing_fields"]))


if __name__ == "__main__":
    unittest.main()
