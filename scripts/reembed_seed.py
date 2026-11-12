"""
scripts/reembed_seed.py — Tái tạo embedding cho dữ liệu hạt giống (seed data) bằng Gemini Embedding 001.
Nếu chưa cấu hình GEMINI_API_KEY, script sẽ thông báo và giữ embedding là NULL (chạy BM25-only an toàn).
"""

import os
import sys
import json
import logging

# Thêm thư mục gốc vào PYTHONPATH
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from backend.database.db_manager import db
from backend.ai.gemini_gateway import gateway

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("reembed_seed")


def reembed_seed_records():
    if not gateway.client:
        logger.info(
            "GEMINI_API_KEY chưa được cấu hình trên Backend. "
            "Dữ liệu hạt giống (seed data) sẽ tiếp tục ở trạng thái embedding NULL (hệ thống tự động dùng BM25-only)."
        )
        return

    conn = db._get_connection()
    try:
        cur = conn.cursor()
        rows = cur.execute(
            """
            SELECT record_id, content_text
            FROM market_chunks
            WHERE provenance = 'seed'
            """
        ).fetchall()

        if not rows:
            logger.info("Không tìm thấy bản ghi seed nào cần nhúng lại.")
            return

        record_ids = [r[0] for r in rows]
        texts = [r[1] for r in rows]

        logger.info(f"Đang sinh vector nhúng cho {len(texts)} bản ghi seed...")
        vectors = gateway.embed_texts(texts, task_type="RETRIEVAL_DOCUMENT")
        model_name = getattr(gateway, "embedding_model_id", "gemini-embedding-001")

        with db.transaction() as tx_conn:
            for rec_id, vec in zip(record_ids, vectors):
                tx_conn.execute(
                    """
                    UPDATE market_chunks
                    SET embedding_json = ?, embedding_model = ?
                    WHERE record_id = ?
                    """,
                    (json.dumps(vec), model_name, rec_id),
                )

        logger.info(f"Đã tái tạo embedding thành công cho {len(record_ids)} bản ghi seed với model {model_name}.")
    except Exception as exc:
        logger.error(f"Lỗi khi tái tạo embedding: {exc}")
    finally:
        conn.close()


if __name__ == "__main__":
    reembed_seed_records()
