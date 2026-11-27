import unittest
import uuid
from datetime import date

from fastapi.testclient import TestClient

from backend.database.db_manager import db
from backend.main import app


client = TestClient(app)


class TestMarketIntelligenceApi(unittest.TestCase):
    def setUp(self):
        suffix = uuid.uuid4().hex
        self.workspace = "default"
        self.region = f"TestRegion-{suffix}"
        self.topic = f"TestTopic-{suffix}"
        self.marker = f"market-evidence-{suffix}"
        self.headers = {"X-Workspace-Id": self.workspace}

        labels = ("actual", "actual", "synthetic")
        for index, label in enumerate(labels):
            db.execute(
                """
                INSERT INTO market_chunks (
                    record_id, version_id, workspace_id, topic, metric, content_text,
                    unit, period, region, source_ref, source_url, source_date,
                    data_label, provenance
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    f"TEST-{suffix}-{index}",
                    f"VERSION-{suffix}",
                    self.workspace,
                    self.topic,
                    f"Metric {index}",
                    f"{self.marker}-{index}",
                    "text",
                    str(date.today().year),
                    self.region,
                    f"Source-{suffix}",
                    "https://example.test/market",
                    date.today().isoformat(),
                    label,
                    "user_upload",
                ),
            )

    def tearDown(self):
        db.execute(
            "DELETE FROM market_chunks WHERE region = ?",
            (self.region,),
        )

    def test_records_are_filtered_and_paginated(self):
        response = client.get(
            "/api/market/intelligence",
            params={"region": self.region, "limit": 2, "offset": 1},
            headers=self.headers,
        )

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["coverage"]["record_count"], 3, payload)
        self.assertEqual(payload["coverage"]["actual_count"], 2)
        self.assertEqual(payload["coverage"]["fresh_source_count"], 1)
        self.assertEqual(payload["records_total"], 3)
        self.assertEqual(len(payload["records"]), 2)
        self.assertEqual(payload["pagination"], {"limit": 2, "offset": 1})

    def test_table_search_and_label_filter_are_applied(self):
        response = client.get(
            "/api/market/intelligence",
            params={
                "region": self.region,
                "search": f"{self.marker}-2",
                "topic": self.topic,
                "data_label": "synthetic",
            },
            headers=self.headers,
        )

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["records_total"], 1)
        self.assertEqual(payload["records"][0]["data_label"], "synthetic")
        self.assertIn(f"{self.marker}-2", payload["records"][0]["content"])

    def test_invalid_data_label_is_rejected(self):
        response = client.get(
            "/api/market/intelligence",
            params={"region": self.region, "data_label": "unverified"},
            headers=self.headers,
        )

        self.assertEqual(response.status_code, 400)


if __name__ == "__main__":
    unittest.main()
