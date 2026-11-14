"""
tests/test_sourcing_optimizer_and_mcp_integrity.py — Kiểm tra tính toàn vẹn dữ liệu và tính nhất quán giữa Sourcing Optimizer & MCP Server.
Tuân thủ các bài test bắt buộc:
(a) MOQ 1.000, tốc độ bán 1 sp/ngày, tiền mặt 0 -> INFEASIBLE + nêu ràng buộc
(b) Cùng ca đó giá về kho khớp báo giá (13.300 VND/sp, không phải 11.000)
(c) Gọi MCP không có mã báo giá -> Bị từ chối (DATA_INCOMPLETE)
(d) Cùng một kịch bản qua MCP và qua API web cho kết quả giống nhau
"""

import unittest
from fastapi.testclient import TestClient
from backend.main import app
from backend.database.db_manager import db, get_confirmed_quote
from backend.ai.schemas import (
    StandardQuoteRecord,
    SourcingOptimizationInput,
)
from backend.engines.sourcing_optimizer import calculate_sourcing_economics
from backend.engines.quote_validator import compute_quote_hash
from backend.mcp_server.server import (
    evaluate_confirmed_morphos_plan,
    run_confirmed_morphos_simulation,
    compute_counterfactual_adjustments_tool,
)


class TestSourcingOptimizerAndMCPIntegrity(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.ws = "default"

        # Thiết lập một báo giá chuẩn có đầy đủ thuế và phí
        # 1.000 sp x 11.000 đ = 11.000.000 đ
        # Phí ship: 1.000.000 đ, Thuế: 1.100.000 đ, Phí khác: 200.000 đ
        # Tổng thanh toán = 13.300.000 đ -> Đơn giá về kho (Landed Cost) = 13.300 đ/sp
        self.quote_id = "QUOTE-TEST-INTEG-13300"
        self.quote_record = StandardQuoteRecord(
            quote_id=self.quote_id,
            supplier_name="Nhà Cung Cấp Bao Bì A",
            sku="HOP-CARTON-11K",
            product_name="Hộp carton tiêu chuẩn",
            quantity=1000,
            unit="hộp",
            moq=1000,
            base_unit_price_vnd=11000,
            shipping_fee_vnd=1000000,
            tax_vnd=1100000,
            other_cost_vnd=200000,
            quote_valid_until_day=30,
            payment_schedule=[(0, 100)],
            total_payment_vnd=13300000,
            source="extracted",
            confirmed_at="2026-01-01 10:00:00",
        )
        content_hash = compute_quote_hash(self.quote_record.model_dump())
        db.save_confirmed_quote(
            quote_id=self.quote_id,
            content_hash=content_hash,
            confirmed_payload_json=self.quote_record.model_dump_json(),
            workspace_id=self.ws,
        )

    def tearDown(self):
        db.execute("DELETE FROM business_context WHERE workspace_id = ?", (self.ws,))
        db.execute("DELETE FROM confirmed_quotes WHERE quote_id = ?", (self.quote_id,))

    def test_a_moq_1000_velocity_1_cash_0_returns_infeasible_with_constraints(self):
        """
        Ca (a): MOQ 1.000, tốc độ bán 1 sp/ngày, tiền mặt 0
        -> INFEASIBLE + nêu rõ ràng buộc chặn, không trả số lượng đề xuất.
        """
        inp = SourcingOptimizationInput(
            quote_id=self.quote_id,
            retail_price_vnd=25000,
            sales_velocity_units_per_day=1.0,
            initial_cash_vnd=0,
            min_reserve_vnd=0,
        )
        biz_ctx = {
            "initial_cash_vnd": 0,
            "min_reserve_vnd": 0,
            "target_retail_price_vnd": 25000,
            "sales_velocity_units_per_day": 1.0,
        }
        res = calculate_sourcing_economics(self.quote_record, inp, business_context=biz_ctx)

        self.assertEqual(res.status, "INFEASIBLE")
        self.assertIsNone(res.recommended_order_quantity)
        self.assertGreater(len(res.blocking_constraints), 0)

        # Nêu rõ ràng buộc MOQ 1.000 vượt tiền mặt hiện có
        has_moq_cash_constraint = any("MOQ 1.000 vượt tiền mặt hiện có" in c for c in res.blocking_constraints)
        self.assertTrue(
            has_moq_cash_constraint,
            f"Danh sách ràng buộc phải có thông báo 'MOQ 1.000 vượt tiền mặt hiện có', thực tế nhận: {res.blocking_constraints}",
        )

    def test_b_landed_cost_per_unit_matches_13300_not_11000(self):
        """
        Ca (b): Cùng ca đó giá về kho khớp báo giá (13.300 VND/sp, không phải 11.000).
        """
        inp = SourcingOptimizationInput(
            quote_id=self.quote_id,
            retail_price_vnd=25000,
            sales_velocity_units_per_day=1.0,
            initial_cash_vnd=0,
            min_reserve_vnd=0,
        )
        biz_ctx = {
            "initial_cash_vnd": 0,
            "min_reserve_vnd": 0,
        }
        res = calculate_sourcing_economics(self.quote_record, inp, business_context=biz_ctx)

        # Đơn giá về kho phải là 13.300 VND/sp do bao gồm thuế và chi phí ship
        self.assertEqual(res.landed_cost_per_unit_vnd, 13300)
        self.assertNotEqual(res.landed_cost_per_unit_vnd, 11000)

    def test_c_mcp_rejected_without_confirmed_quote_id(self):
        """
        Ca (c): Gọi MCP không có mã báo giá -> Bị từ chối (DATA_INCOMPLETE).
        """
        # 1. evaluate_confirmed_morphos_plan không có quote_id
        res1 = evaluate_confirmed_morphos_plan(
            quote_id="",
            quantity=1000,
            moq=1000,
            unit_price_vnd=11000,
            quote_valid_until_day=30,
        )
        self.assertEqual(res1["status"], "DATA_INCOMPLETE")
        self.assertIn("quote_id", res1.get("missing_fields", []))

        # 2. run_confirmed_morphos_simulation không có quote_id
        res2 = run_confirmed_morphos_simulation({"quantity": 1000, "unit_price_vnd": 11000})
        self.assertEqual(res2["status"], "DATA_INCOMPLETE")

        # 3. compute_counterfactual_adjustments_tool tự gửi morphos_result nhưng thiếu quote_id
        res3 = compute_counterfactual_adjustments_tool(
            plan_data={"quantity": 1000, "unit_price_vnd": 11000},
            morphos_result={"status": "REJECTED", "ending_cash_balance_vnd": -10000000},
        )
        self.assertEqual(res3["status"], "DATA_INCOMPLETE")
        self.assertIn("quote_id", res3.get("missing_fields", []))

        # 4. Gọi với quote_id không tồn tại trong hệ thống
        res4 = evaluate_confirmed_morphos_plan(
            quote_id="NON_EXISTENT_QUOTE_XYZ",
            quantity=1000,
            unit_price_vnd=11000,
        )
        self.assertEqual(res4["status"], "DATA_INCOMPLETE")

    def test_d_mcp_and_web_api_produce_identical_results(self):
        """
        Ca (d): Cùng một kịch bản qua MCP và qua API web cho kết quả giống nhau.
        Cả hai đều dùng chung build_morphos_input và lấy dự trữ tối thiểu theo cấu hình doanh nghiệp.
        """
        # Cấu hình bối cảnh doanh nghiệp với dự trữ tối thiểu 5.000.000 đ
        db.save_business_context(
            workspace_id=self.ws,
            context={
                "initial_cash_vnd": 20000000,
                "min_reserve_vnd": 5000000,
                "short_term_loan_rate_annual": 0.15,
            },
        )

        # 1. Gọi qua Web API
        web_payload = {
            "quote_id": self.quote_id,
            "sku": "HOP-CARTON-11K",
            "quantity": 1000,
            "moq": 1000,
            "base_unit_price_vnd": 11000,
            "initial_cash_vnd": 20000000,
            "min_reserve_vnd": 0,  # Không truyền dự trữ -> Sẽ tự lấy 5.000.000 từ cấu hình doanh nghiệp
            "workspace_id": self.ws,
        }
        web_res = self.client.post("/api/morphos/evaluate", json=web_payload)
        self.assertEqual(web_res.status_code, 200)
        web_data = web_res.json()

        # 2. Gọi qua MCP Server
        mcp_data = evaluate_confirmed_morphos_plan(
            quote_id=self.quote_id,
            sku="HOP-CARTON-11K",
            quantity=1000,
            moq=1000,
            unit_price_vnd=11000,
            initial_cash_vnd=20000000,
            workspace_id=self.ws,
        )

        # Kiểm tra hai bên cho kết quả giống hệt nhau
        self.assertEqual(web_data["status"], mcp_data["status"])
        self.assertEqual(web_data["ending_cash_balance_vnd"], mcp_data["ending_cash_balance_vnd"])
        self.assertEqual(web_data["merchandise_subtotal_vnd"], mcp_data["merchandise_subtotal_vnd"])
        self.assertEqual(web_data["total_scheduled_payment_vnd"], mcp_data["total_scheduled_payment_vnd"])
        self.assertEqual(web_data.get("violations", []), mcp_data.get("violations", []))


if __name__ == "__main__":
    unittest.main()
