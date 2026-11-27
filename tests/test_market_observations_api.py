import unittest
import uuid
from io import BytesIO

from fastapi.testclient import TestClient
from openpyxl import Workbook

from backend.database.db_manager import db
from backend.main import app


client = TestClient(app)


class TestMarketObservationsApi(unittest.TestCase):
    def setUp(self):
        self.source_ref = f"market-observation-test-{uuid.uuid4().hex}"
        self.headers = {"X-Workspace-Id": "default"}
        self.csv_bytes = (
            "period,metric,value,currency,platform,region,category,product_id,product_name,source_ref,data_label\n"
            f"2026-01,gmv,1200000,VND,TikTok Shop,VN,Home,SKU-1,Product One,{self.source_ref},actual\n"
            f"2026-02,gmv,1500000,VND,TikTok Shop,VN,Home,SKU-1,Product One,{self.source_ref},actual\n"
            f"2026-02,orders,12,,TikTok Shop,VN,Home,SKU-1,Product One,{self.source_ref},actual\n"
        ).encode("utf-8")

    def tearDown(self):
        db.execute(
            "DELETE FROM market_observations WHERE workspace_id = ? AND source_ref = ?",
            ("default", self.source_ref),
        )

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
        self.assertEqual(first.json()["inserted_count"], 3)

        repeated = self._upload()
        self.assertEqual(repeated.status_code, 200, repeated.text)
        self.assertEqual(repeated.json()["inserted_count"], 0)
        self.assertEqual(repeated.json()["unchanged_count"], 3)

        response = client.get(
            "/api/market/analytics",
            params={"metric": "gmv", "currency": "VND", "granularity": "month"},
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
            ("default", self.source_ref),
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


if __name__ == "__main__":
    unittest.main()
