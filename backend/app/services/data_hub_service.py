"""
Dịch vụ Data Hub & Quản lý Bằng chứng Thị trường
Hỗ trợ cô lập workspace, phân loại nhãn dữ liệu (actual, assumption, synthetic, ai_derived)
và truy xuất nguồn dẫn có kiểm toán.
"""

import sqlite3
import re
from typing import Dict, List, Optional, Any
from backend.app.models.schemas import MarketRecordSchema, DataLabel, EvidenceCitation


class DataHubService:
    def __init__(self, db_path: str = ":memory:"):
        self.conn = sqlite3.connect(db_path, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self._init_schema()
        self._seed_default_grounded_records()

    def _init_schema(self) -> None:
        cur = self.conn.cursor()
        cur.execute("""
            CREATE TABLE IF NOT EXISTS market_records (
                record_id TEXT PRIMARY KEY,
                workspace_id TEXT NOT NULL,
                version_id TEXT NOT NULL,
                topic TEXT NOT NULL,
                metric TEXT NOT NULL,
                value TEXT NOT NULL,
                unit TEXT NOT NULL,
                period TEXT NOT NULL,
                region TEXT NOT NULL,
                source_ref TEXT NOT NULL,
                source_url TEXT NOT NULL,
                source_date TEXT NOT NULL,
                data_label TEXT NOT NULL
            )
        """)
        self.conn.commit()

    def _seed_default_grounded_records(self) -> None:
        defaults = [
            MarketRecordSchema(
                record_id="MKT-001",
                version_id="v1.0-grounded-2026",
                topic="Quy mô TMĐT B2C",
                metric="Doanh thu TMĐT B2C Việt Nam",
                value="31",
                unit="tỷ USD (+25,5% YoY, chiếm ~11% tổng bán lẻ)",
                period="Năm 2025",
                region="Việt Nam",
                source_ref="Bộ Công Thương / VnBusiness [1]",
                source_url="https://vnbusiness.vn/doanh-thu-thuong-mai-dien-tu-lan-dau-vuot-moc-31-ty-usd.html",
                source_date="2026-01-29",
                data_label=DataLabel.ACTUAL,
            ),
            MarketRecordSchema(
                record_id="MKT-002",
                version_id="v1.0-grounded-2026",
                topic="Ràng buộc vốn & MOQ",
                metric="Tác động của MOQ lên vốn lưu động",
                value="Giữ vốn trong tồn kho trước khi thu tiền bán hàng",
                unit="Định tính",
                period="2020-2026",
                region="Thương mại điện tử",
                source_ref="Flexport Editorial [2]",
                source_url="https://www.flexport.com/blog/the-importance-of-moq-an-overview-for-ecommerce-sellers/",
                source_date="2020-02-12",
                data_label=DataLabel.ACTUAL,
            ),
            MarketRecordSchema(
                record_id="MKT-003",
                version_id="v1.0-grounded-2026",
                topic="Tiếp cận tài chính doanh nghiệp",
                metric="Tỷ lệ DN coi tiếp cận tài chính là trở ngại đáng kể thứ 2",
                value="21",
                unit="% doanh nghiệp khảo sát",
                period="Khảo sát WB 2023 / Báo cáo 2025-2026",
                region="Việt Nam",
                source_ref="OECD Economic Surveys: Viet Nam 2025 [3] & FiinGroup [4]",
                source_url="https://fiingroup.vn/vi/bao-cao-doanh-nghiep-sme-tai-viet-nam-2026-sau-sang-loc-du-dia-tang-truong-dang-nam-o-dau.html",
                source_date="2026-08-21",
                data_label=DataLabel.ACTUAL,
            ),
            MarketRecordSchema(
                record_id="MKT-004",
                version_id="v1.0-grounded-2026",
                topic="Độ trễ dòng tiền & Phí sàn",
                metric="Rủi ro nhận tiền muộn sau giao hàng và áp lực phí sàn tăng",
                value="Ảnh hưởng vòng quay vốn nhập lô tiếp theo và biên lợi nhuận",
                unit="Phản ánh thực tế",
                period="2024-2025",
                region="TP.HCM & Việt Nam",
                source_ref="Pháp Luật TP.HCM [5] & Vietstock [6]",
                source_url="https://plo.vn/nguoi-ban-hang-buc-xuc-vi-bi-giam-tien-shopee-noi-se-phan-hoi-cu-the-post782305.html",
                source_date="2025-03-17",
                data_label=DataLabel.ACTUAL,
            ),
            MarketRecordSchema(
                record_id="MKT-005",
                version_id="v1.0-grounded-2026",
                topic="Hộp bao bì TMĐT (Bộ dữ liệu đối chứng Mục 4.4)",
                metric="Báo giá tham chiếu hộp bao bì đóng gói bán lại",
                value="60.000",
                unit="VND/hộp (MOQ 1.000 hộp = 60.000.000 VND)",
                period="Tháng 11/2026",
                region="TP.HCM (Khu thử nghiệm)",
                source_ref="Tình huống đối chứng Mục 4.4 - Thuyết minh 25HDB",
                source_url="local://vietbiz-genesis/synthetic-case-4.4",
                source_date="2026-11-09",
                data_label=DataLabel.SYNTHETIC,
            ),
        ]
        for r in defaults:
            self.upsert_record("default_workspace", r)

    def upsert_record(self, workspace_id: str, record: MarketRecordSchema) -> None:
        cur = self.conn.cursor()
        cur.execute("""
            INSERT OR REPLACE INTO market_records
            (record_id, workspace_id, version_id, topic, metric, value, unit, period, region, source_ref, source_url, source_date, data_label)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            record.record_id,
            workspace_id,
            record.version_id,
            record.topic,
            record.metric,
            record.value,
            record.unit,
            record.period,
            record.region,
            record.source_ref,
            record.source_url,
            record.source_date,
            record.data_label.value,
        ))
        self.conn.commit()

    def search(
        self,
        workspace_id: str,
        query: str,
        version_id: str = "v1.0-grounded-2026"
    ) -> List[MarketRecordSchema]:
        """Tìm kiếm dữ liệu được cô lập chặt chẽ theo workspace_id và version_id."""
        cur = self.conn.cursor()
        # Lấy bản ghi thuộc workspace hiện tại HOẶC bản ghi hệ thống mặc định (default_workspace)
        cur.execute("""
            SELECT * FROM market_records 
            WHERE (workspace_id = ? OR workspace_id = 'default_workspace')
              AND version_id = ?
        """, (workspace_id, version_id))
        rows = cur.fetchall()

        q_norm = query.strip().lower()
        if not q_norm:
            return [MarketRecordSchema(**dict(r)) for r in rows]

        keywords = [k for k in re.split(r"\s+", q_norm) if len(k) >= 2]
        matched = []
        for r in rows:
            haystack = f"{r['topic']} {r['metric']} {r['value']} {r['region']} {r['source_ref']}".lower()
            if any(k in haystack for k in keywords):
                matched.append(MarketRecordSchema(**dict(r)))
        return matched


data_hub = DataHubService()
