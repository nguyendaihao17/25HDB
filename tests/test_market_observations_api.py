import unittest
import uuid
from io import BytesIO

from fastapi.testclient import TestClient
from openpyxl import Workbook

from backend.auth import WorkspacePrincipal, get_workspace_principal
from backend.database.db_manager import db
from backend.main import app


client = TestClient(app)


class TestMarketObservationsApi(unittest.TestCase):
    def setUp(self):
        self.source_ref = f"market-observation-test-{uuid.uuid4().hex}"
        self.platform = f"MarketTest-{uuid.uuid4().hex}"
        self.workspace_id = f"market-test-{uuid.uuid4().hex}"
        self.headers = {"X-Workspace-Id": self.workspace_id}
        app.dependency_overrides[get_workspace_principal] = lambda: WorkspacePrincipal(
            "market-test-user",
            self.workspace_id,
            "Market test",
            "owner",
        )
        self.csv_bytes = (
            "period,metric,value,currency,platform,region,category,product_id,product_name,source_ref,data_label\n"
            f"2026-01,gmv,1200000,VND,{self.platform},VN,Home,SKU-1,Product One,{self.source_ref},actual\n"
            f"2026-01,orders,8,,{self.platform},VN,Home,SKU-1,Product One,{self.source_ref},actual\n"
            f"2026-02,gmv,1500000,VND,{self.platform},VN,Home,SKU-1,Product One,{self.source_ref},actual\n"
            f"2026-02,orders,12,,{self.platform},VN,Home,SKU-1,Product One,{self.source_ref},actual\n"
        ).encode("utf-8")

    def tearDown(self):
        db.execute(
            "DELETE FROM market_observations WHERE workspace_id = ?",
            (self.workspace_id,),
        )
        app.dependency_overrides.pop(get_workspace_principal, None)

    def _upload(self, content=None, filename="market.csv"):
        return client.post(
            "/api/market/observations/import",
            headers=self.headers,
            data={"data_label": "assumption"},
            files={
                "file": (
                    filename,
                    content if content is not None else self.csv_bytes,
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    if filename.endswith(".xlsx") else "text/csv",
                )
            },
        )

    def test_import_is_idempotent_and_analytics_are_grouped_by_period(self):
        first = self._upload()
        self.assertEqual(first.status_code, 200, first.text)
        self.assertEqual(first.json()["inserted_count"], 4)

        repeated = self._upload()
        self.assertEqual(repeated.status_code, 200, repeated.text)
        self.assertEqual(repeated.json()["inserted_count"], 0)
        self.assertEqual(repeated.json()["unchanged_count"], 4)

        response = client.get(
            "/api/market/analytics",
            params={"metric": "gmv", "currency": "VND", "granularity": "month", "platform": self.platform},
            headers=self.headers,
        )
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["summary"]["observation_count"], 2)
        self.assertEqual(payload["records_total"], 2)
        self.assertEqual([row["value"] for row in payload["series"]], [1200000.0, 1500000.0])

    def test_xlsx_file_is_imported(self):
        workbook = Workbook()
        worksheet = workbook.active
        worksheet.append(["period", "metric", "value", "currency", "platform", "source_ref"])
        worksheet.append(["2026-03", "gmv", 2400000, "VND", "Shopee", self.source_ref])
        content = BytesIO()
        workbook.save(content)

        response = self._upload(content.getvalue(), "market.xlsx")
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["inserted_count"], 1)

    def test_invalid_file_is_rejected_without_partial_import(self):
        invalid_csv = (
            "period,metric,value,currency,platform,source_ref\n"
            f"2026-01,gmv,1200000,VND,Shopee,{self.source_ref}\n"
            "2026-02,orders,not-a-number,,Shopee,\n"
        ).encode("utf-8")
        response = self._upload(invalid_csv)

        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json()["detail"]["errors"][0]["row"], 3)
        count = db.execute(
            "SELECT COUNT(*) AS count FROM market_observations WHERE workspace_id = ? AND source_ref = ?",
            (self.workspace_id, self.source_ref),
        )[0]["count"]
        self.assertEqual(count, 0)

    def test_gmv_requires_currency_filter_in_data(self):
        invalid_csv = (
            "period,metric,value,source_ref\n"
            f"2026-01,gmv,1200000,{self.source_ref}\n"
        ).encode("utf-8")
        response = self._upload(invalid_csv)

        self.assertEqual(response.status_code, 422)
        self.assertIn("mã tiền tệ ISO-4217", response.json()["detail"]["errors"][0]["message"])

    def test_sample_import_extended_kpis_concentration_buckets_and_clear(self):
        # Cleanup any leftover sample rows first
        client.delete("/api/market/observations/sample", headers=self.headers)

        sample_res = client.post("/api/market/observations/sample", headers=self.headers)
        self.assertEqual(sample_res.status_code, 200, sample_res.text)
        sample_body = sample_res.json()
        self.assertGreater(sample_body["parsed_count"], 20)
        self.assertEqual(sample_body["inserted_count"], sample_body["parsed_count"])

        # Repeated sample import is idempotent
        repeat_res = client.post("/api/market/observations/sample", headers=self.headers)
        self.assertEqual(repeat_res.status_code, 200)
        self.assertEqual(repeat_res.json()["inserted_count"], 0)
        self.assertEqual(repeat_res.json()["unchanged_count"], sample_body["parsed_count"])

        analytics = client.get(
            "/api/market/analytics",
            params={"metric": "gmv", "currency": "VND", "granularity": "month"},
            headers=self.headers,
        )
        self.assertEqual(analytics.status_code, 200)
        payload = analytics.json()

        self.assertIn("kpis", payload)
        self.assertGreater(payload["kpis"]["total_gmv"], 0)
        self.assertGreater(payload["kpis"]["total_orders"], 0)
        self.assertIsNotNone(payload["kpis"]["aov"])
        self.assertEqual(payload["kpis"]["aov_currency"], "VND")
        self.assertIsNotNone(payload["kpis"]["growth_pct"])
        self.assertIsNotNone(payload["kpis"].get("cagr_pct"))
        self.assertIsNotNone(payload["kpis"].get("projected_next_value"))
        self.assertIsNotNone(payload["kpis"].get("peak_period"))
        self.assertIsNotNone(payload["kpis"].get("pareto_top20_sku_share_pct"))
        self.assertIsNotNone(payload["kpis"].get("sweet_spot_price_band"))
        self.assertTrue(len(payload["kpis"].get("strategic_takeaways", [])) >= 2)

        self.assertTrue(len(payload.get("category_scorecards", [])) >= 3)
        top_cat = payload["category_scorecards"][0]
        self.assertIsNone(top_cat["opportunity_score"])
        self.assertIsNone(top_cat["cr4_pct"])
        self.assertIn("bcg_counts", payload)

        self.assertIn("concentration", payload)
        self.assertGreaterEqual(payload["concentration"]["seller_count"], 5)
        self.assertIsNotNone(payload["concentration"]["cr4_pct"])
        self.assertIsNotNone(payload["concentration"].get("cr4_velocity_pct"))
        self.assertIn(payload["concentration"]["tier"], {"FRAGMENTED", "MODERATE", "CONCENTRATED"})

        # Quant Engine P0 & Traffic Mix P1 assertions
        self.assertTrue(len(payload.get("forecast_fan", [])) >= 2)
        fan0 = payload["forecast_fan"][0]
        self.assertEqual(fan0["period_start"], "2026-07")
        self.assertLessEqual(fan0["p10"], fan0["p50"])
        self.assertLessEqual(fan0["p50"], fan0["p90"])
        pv = payload["kpis"].get("price_volume_decomposition")
        self.assertIsNotNone(pv)
        self.assertIn(pv["dominant_driver"], {"DEMAND_PULL", "PRICE_WAR", "PREMIUMIZATION", "CONTRACTION", "STABLE"})
        self.assertIsNotNone(payload.get("traffic_mix"))
        self.assertTrue(len(payload["traffic_mix"]["channels"]) >= 2)
        self.assertGreater(payload["traffic_mix"]["total_creators"], 0)

        self.assertTrue(len(payload["price_buckets"]) >= 1)
        self.assertTrue(any(b.get("total_gmv", 0) > 0 for b in payload["price_buckets"]))
        self.assertTrue(len(payload["top_products"]) >= 1)
        first_prod = payload["top_products"][0]
        self.assertIn(first_prod.get("bcg_quadrant"), {"STAR", "CASH_COW", "RISING_NICHE", "SATURATED"})
        self.assertIsNotNone(first_prod.get("recommended_max_cogs"))
        self.assertIsNotNone(first_prod.get("est_net_revenue_per_unit"))
        self.assertIsNotNone(first_prod.get("risk_adjusted_score"))
        self.assertTrue(len(payload["top_sellers"]) >= 1)
        self.assertTrue(all(p["share_pct"] is not None for p in payload["platforms"]))
        self.assertTrue(all(p.get("take_rate_pct") is not None for p in payload["platforms"]))

        brief_res = client.post(
            "/api/market/ai-brief",
            json={"query": "Phân tích ngành hàng và sản phẩm nên nhập nhất", "top_k": 4},
            headers=self.headers,
        )
        self.assertEqual(brief_res.status_code, 200, brief_res.text)
        brief = brief_res.json()
        self.assertTrue(brief["has_market_data"])
        self.assertIn(brief["mode"], {"gemini_live", "deterministic"})
        self.assertTrue(len(brief["recommended_actions"]) >= 1)
        self.assertIsNotNone(brief["metrics_snapshot"].get("traffic_mix"))
        self.assertTrue(brief["insights"])
        self.assertTrue(all(
            {"conclusion", "evidence", "scope", "confidence", "action"} <= set(insight)
            for insight in brief["insights"]
        ))

        clear_res = client.delete("/api/market/observations/sample", headers=self.headers)
        self.assertEqual(clear_res.status_code, 200)
        self.assertEqual(clear_res.json()["deleted_count"], sample_body["parsed_count"])

    def test_wide_table_seller_center_export_is_unpivoted_automatically(self):
        wide_csv = (
            "Tháng,Sàn,Ngành hàng,Mã SP,Tên mặt hàng,Tên shop,Giá bán,Đã bán,Doanh số,Kênh traffic,Số KOC,Hoa hồng (%),Chi phí Ads,Nguồn\n"
            f"2026-03,Shopee,Gia dụng,SP-WIDE-01,Ấm siêu tốc Inox,Shop Gia Dụng Việt,250.000,120,30.000.000,Livestream,14,10.5,2500000,{self.source_ref}\n"
        ).encode("utf-8")
        res = self._upload(wide_csv, "shopee_seller_export.csv")
        self.assertEqual(res.status_code, 200, res.text)
        body = res.json()
        # 1 dòng wide-table chứa Giá bán + Đã bán + Doanh số -> tự tách thành 3 quan sát (price, orders, gmv)
        self.assertEqual(body["parsed_count"], 3)
        self.assertEqual(body["inserted_count"], 3)

    def test_macro_rows_are_excluded_from_sku_kpis_channels_and_trend_series(self):
        csv_bytes = (
            "period,metric,value,currency,platform,region,category,product_id,product_name,seller_id,seller_name,source_ref,traffic_channel,creator_count,data_label\n"
            f"2026-01,gmv,1000000,VND,Shopee,VN,{self.source_ref},SKU-MIX-1,SKU Product,SELLER-1,Shop One,{self.source_ref},video,4,actual\n"
            f"2026-01,orders,10,,Shopee,VN,{self.source_ref},SKU-MIX-1,SKU Product,SELLER-1,Shop One,{self.source_ref},video,4,actual\n"
            f"2026-02,gmv,1500000,VND,Shopee,VN,{self.source_ref},SKU-MIX-1,SKU Product,SELLER-1,Shop One,{self.source_ref},video,4,actual\n"
            f"2026-02,orders,12,,Shopee,VN,{self.source_ref},SKU-MIX-1,SKU Product,SELLER-1,Shop One,{self.source_ref},video,4,actual\n"
            f"2026-01,gmv,100000000,VND,Shopee,VN,{self.source_ref},,,,,{self.source_ref},,,actual\n"
            f"2026-02,gmv,200000000,VND,Shopee,VN,{self.source_ref},,,,,{self.source_ref},,,actual\n"
            f"2026-02,price,999999,VND,Shopee,VN,{self.source_ref},,,,,{self.source_ref},,,actual\n"
        ).encode("utf-8")
        upload = self._upload(csv_bytes)
        self.assertEqual(upload.status_code, 200, upload.text)

        response = client.get(
            "/api/market/analytics",
            params={
                "metric": "gmv",
                "currency": "VND",
                "granularity": "month",
                "category": self.source_ref,
            },
            headers=self.headers,
        )
        self.assertEqual(response.status_code, 200, response.text)
        payload = response.json()
        kpis = payload["kpis"]
        self.assertEqual(kpis["total_gmv"], 2500000)
        self.assertEqual(kpis["total_orders"], 22)
        self.assertEqual(kpis["aov"], round(2500000 / 22, 2))
        self.assertTrue(kpis["has_macro_rows"])
        self.assertEqual(kpis["macro_summary"]["gmv_total"], 300000000)
        self.assertEqual(sum(point["value"] for point in kpis["sku_series"]), 2500000)
        self.assertEqual(
            sum(channel["gmv_total"] for channel in payload["traffic_mix"]["channels"]),
            2500000,
        )

        price_response = client.get(
            "/api/market/analytics",
            params={
                "metric": "price",
                "currency": "VND",
                "granularity": "month",
                "category": self.source_ref,
            },
            headers=self.headers,
        )
        self.assertEqual(price_response.status_code, 200, price_response.text)
        price_payload = price_response.json()
        self.assertTrue(price_payload["series"])
        self.assertEqual(price_payload["kpis"]["sku_series"], [])

    def test_invalid_product_gmv_is_flagged_excluded_and_category_aliases_are_merged(self):
        csv_bytes = (
            "period,metric,value,currency,platform,category,product_id,product_name,seller_id,seller_name,source_ref\n"
            f"2026-01,gmv,120000,VND,{self.platform},Nhà cửa - Đời sống,SKU-A,Product A,SHOP-A,Shop A,{self.source_ref}\n"
            f"2026-01,orders,2,,{self.platform},Nhà cửa - Đời sống,SKU-A,Product A,SHOP-A,Shop A,{self.source_ref}\n"
            f"2026-01,gmv,80000,VND,{self.platform},Nhà cửa & Đời sống,SKU-B,Product B,SHOP-B,Shop B,{self.source_ref}\n"
            f"2026-01,orders,4,,{self.platform},Nhà cửa & Đời sống,SKU-B,Product B,SHOP-B,Shop B,{self.source_ref}\n"
            f"2026-01,gmv,9000000,VND,{self.platform},Nhà cửa & Đời sống,SKU-BAD,Product Invalid,SHOP-C,Shop C,{self.source_ref}\n"
        ).encode("utf-8")
        upload = self._upload(csv_bytes)
        self.assertEqual(upload.status_code, 200, upload.text)

        response = client.get(
            "/api/market/analytics",
            params={"metric": "gmv", "currency": "VND", "granularity": "month", "platform": self.platform},
            headers=self.headers,
        )
        self.assertEqual(response.status_code, 200, response.text)
        payload = response.json()
        self.assertEqual(payload["kpis"]["total_gmv"], 200000)
        self.assertEqual(payload["kpis"]["total_orders"], 6)
        self.assertEqual(payload["kpis"]["aov"], round(200000 / 6, 2))
        self.assertGreaterEqual(payload["data_quality"]["invalid_gmv_without_orders"], 1)
        self.assertEqual(payload["records_total"], 3)
        self.assertEqual(len(payload["categories"]), 1)
        self.assertEqual(payload["categories"][0]["category"], "Nhà cửa & Đời sống")
        invalid_record = next(row for row in payload["records"] if row["product_id"] == "SKU-BAD")
        self.assertIn("gmv_without_orders", invalid_record["quality_flags_json"])

    def test_aov_is_withheld_when_market_gmv_has_no_matching_orders(self):
        csv_bytes = (
            "period,metric,value,currency,platform,category,product_id,product_name,seller_id,seller_name,source_ref\n"
            f"2026-01,gmv,120000,VND,{self.platform},Gia dụng,SKU-A,Product A,SHOP-A,Shop A,{self.source_ref}\n"
        ).encode("utf-8")
        upload = self._upload(csv_bytes)
        self.assertEqual(upload.status_code, 200, upload.text)

        response = client.get(
            "/api/market/analytics",
            params={"metric": "gmv", "currency": "VND", "granularity": "month", "platform": self.platform},
            headers=self.headers,
        )
        self.assertEqual(response.status_code, 200, response.text)
        payload = response.json()
        self.assertEqual(payload["kpis"]["total_orders"], 0)
        self.assertIsNone(payload["kpis"]["aov"])
        self.assertGreaterEqual(payload["data_quality"]["invalid_gmv_without_orders"], 1)

    def test_concentration_is_withheld_when_fewer_than_five_sellers_are_observed(self):
        csv_bytes = (
            "period,metric,value,currency,platform,category,product_id,product_name,seller_id,seller_name,source_ref\n"
            f"2026-01,gmv,120000,VND,{self.platform},Gia dụng,SKU-A,Product A,SHOP-A,Shop A,{self.source_ref}\n"
            f"2026-01,orders,2,,{self.platform},Gia dụng,SKU-A,Product A,SHOP-A,Shop A,{self.source_ref}\n"
            f"2026-01,gmv,80000,VND,{self.platform},Gia dụng,SKU-B,Product B,SHOP-B,Shop B,{self.source_ref}\n"
            f"2026-01,orders,4,,{self.platform},Gia dụng,SKU-B,Product B,SHOP-B,Shop B,{self.source_ref}\n"
        ).encode("utf-8")
        upload = self._upload(csv_bytes)
        self.assertEqual(upload.status_code, 200, upload.text)

        response = client.get(
            "/api/market/analytics",
            params={"metric": "gmv", "currency": "VND", "granularity": "month", "platform": self.platform},
            headers=self.headers,
        )
        self.assertEqual(response.status_code, 200, response.text)
        payload = response.json()
        self.assertEqual(payload["concentration"]["seller_count"], 2)
        self.assertIsNone(payload["concentration"]["cr4_pct"])
        self.assertIsNone(payload["concentration"]["hhi"])

    def test_multi_currency_analytics_are_hidden_until_a_currency_is_selected(self):
        csv_bytes = (
            "period,metric,value,currency,platform,category,product_id,product_name,seller_id,seller_name,source_ref\n"
            f"2026-01,gmv,120000,VND,{self.platform},Gia dụng,SKU-VND,Product VND,SHOP-VND,Shop VND,{self.source_ref}\n"
            f"2026-01,orders,2,,{self.platform},Gia dụng,SKU-VND,Product VND,SHOP-VND,Shop VND,{self.source_ref}\n"
            f"2026-01,gmv,100,USD,{self.platform},Gia dụng,SKU-USD,Product USD,SHOP-USD,Shop USD,{self.source_ref}\n"
            f"2026-01,orders,3,,{self.platform},Gia dụng,SKU-USD,Product USD,SHOP-USD,Shop USD,{self.source_ref}\n"
        ).encode("utf-8")
        upload = self._upload(csv_bytes)
        self.assertEqual(upload.status_code, 200, upload.text)

        mixed = client.get(
            "/api/market/analytics",
            params={"metric": "gmv", "granularity": "month", "platform": self.platform},
            headers=self.headers,
        )
        self.assertEqual(mixed.status_code, 200, mixed.text)
        mixed_payload = mixed.json()
        self.assertTrue(mixed_payload["data_quality"]["ambiguous_currency"])
        self.assertEqual(mixed_payload["series"], [])
        self.assertIsNone(mixed_payload["kpis"]["total_gmv"])
        self.assertEqual(mixed_payload["top_products"], [])
        self.assertEqual(mixed_payload["top_sellers"], [])

        selected = client.get(
            "/api/market/analytics",
            params={"metric": "gmv", "currency": "VND", "granularity": "month", "platform": self.platform},
            headers=self.headers,
        )
        self.assertEqual(selected.status_code, 200, selected.text)
        selected_payload = selected.json()
        self.assertFalse(selected_payload["data_quality"]["ambiguous_currency"])
        self.assertEqual(selected_payload["kpis"]["total_gmv"], 120000)
        self.assertEqual(selected_payload["kpis"]["aov"], 60000)


if __name__ == "__main__":
    unittest.main()
