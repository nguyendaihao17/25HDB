"""
backend/rag/hybrid_retriever.py — Hybrid RAG: FTS5 BM25 + Gemini Vector Embedding (001) + RRF.
Tuân thủ lớp HybridMarketRetriever kết hợp tìm kiếm từ vựng và ngữ nghĩa qua Reciprocal Rank Fusion (k=60).
"""

import json
import sqlite3
import numpy as np
import re
from typing import List, Dict, Any, Optional

from backend.database.db_manager import db
from backend.ai.gemini_gateway import gateway


def _generate_fallback_768_vector(text: str) -> np.ndarray:
    """Sinh vector giả lập 768 chiều chuẩn hóa L2 khi hoạt động ngoại tuyến hoặc chưa có key."""
    words = re.findall(r"\w+", text.lower())
    vec = np.zeros(768, dtype=np.float32)
    for w in words:
        idx = hash(w) % 768
        vec[idx] += 1.0
    norm = np.linalg.norm(vec)
    if norm > 0:
        vec = vec / norm
    return vec


class HybridMarketRetriever:
    """
    Kết hợp tìm kiếm từ vựng chính xác (SQLite FTS5 BM25) và tìm kiếm ngữ nghĩa
    (Gemini Embedding 001 Cosine Similarity) thông qua Reciprocal Rank Fusion (RRF).
    """

    def __init__(self, conn: sqlite3.Connection, gemini_gateway: Any) -> None:
        self.conn = conn
        self.gemini = gemini_gateway

    def search(self, query: str, version_id: str = "v1.0-production", top_k: int = 5) -> Dict[str, Any]:
        cur = self.conn.cursor()

        # Chuẩn hóa chuỗi truy vấn FTS5 (escape ký tự đặc biệt)
        words = re.findall(r"[\w]+", query.strip().lower())
        fts_query = " OR ".join(f'"{w}"' for w in words) if words else f'"{query.strip()}"'

        # 1. Lexical Search via SQLite FTS5 (BM25)
        try:
            fts_rows = cur.execute(
                """
                SELECT c.record_id, bm25(market_chunks_fts) AS bm25_score
                FROM market_chunks_fts f
                JOIN market_chunks c ON f.rowid = c.rowid
                WHERE market_chunks_fts MATCH ? AND c.version_id = ?
                ORDER BY bm25_score ASC
                LIMIT 25
                """,
                (fts_query, version_id),
            ).fetchall()
        except Exception:
            fts_rows = []

        bm25_ranks = {row[0]: idx + 1 for idx, row in enumerate(fts_rows)}

        # 2. Semantic Vector Search via Gemini Embedding 001
        try:
            if hasattr(self.gemini, "embed_texts") and getattr(self.gemini, "_client", None) is not None:
                query_vec = np.array(
                    self.gemini.embed_texts([query], task_type="RETRIEVAL_QUERY")[0],
                    dtype=np.float32,
                )
            else:
                query_vec = _generate_fallback_768_vector(query)
        except Exception:
            query_vec = _generate_fallback_768_vector(query)

        all_rows = cur.execute(
            """
            SELECT record_id, topic, metric, content_text, source_ref, source_url,
                   period, region, data_label, embedding_json
            FROM market_chunks
            WHERE version_id = ? AND embedding_json IS NOT NULL
            """,
            (version_id,),
        ).fetchall()

        scored_vec = []
        records_by_id: Dict[str, Dict[str, Any]] = {}
        for r in all_rows:
            rec_id = r[0]
            records_by_id[rec_id] = {
                "record_id": rec_id,
                "topic": r[1],
                "metric": r[2],
                "verbatim_quote": r[3],
                "source_ref": r[4],
                "source_url": r[5],
                "period": r[6],
                "region": r[7],
                "data_label": r[8],
            }
            try:
                doc_vec = np.array(json.loads(r[9]), dtype=np.float32)
                if doc_vec.shape[0] != query_vec.shape[0]:
                    cosine_sim = 0.0
                else:
                    cosine_sim = float(np.dot(query_vec, doc_vec))
            except Exception:
                cosine_sim = 0.0
            scored_vec.append((rec_id, cosine_sim))

        scored_vec.sort(key=lambda x: x[1], reverse=True)
        vec_ranks = {rec_id: idx + 1 for idx, (rec_id, _) in enumerate(scored_vec[:25])}

        # 3. Reciprocal Rank Fusion (RRF, k = 60)
        candidate_ids = set(bm25_ranks.keys()) | set(vec_ranks.keys())
        rrf_results = []
        for rec_id in candidate_ids:
            r_bm25 = bm25_ranks.get(rec_id, 1000)
            r_vec = vec_ranks.get(rec_id, 1000)
            rrf_score = (1.0 / (60.0 + r_bm25)) + (1.0 / (60.0 + r_vec))
            if rec_id in records_by_id:
                item = dict(records_by_id[rec_id])
                item["rrf_score"] = round(rrf_score, 6)
                item["bm25_rank"] = bm25_ranks.get(rec_id)
                item["vector_rank"] = vec_ranks.get(rec_id)
                rrf_results.append(item)

        rrf_results.sort(key=lambda x: x["rrf_score"], reverse=True)
        top_records = rrf_results[:top_k]

        return {
            "evidence_status": "EVIDENCE_FOUND" if top_records else "NO_EVIDENCE_FOUND",
            "version_id": version_id,
            "matched_count": len(top_records),
            "records": top_records,
        }


def hybrid_search(
    workspace_id: str = "default",
    query: str = "",
    top_k: int = 5,
    version_id: str = "v1.0-production",
) -> List[Dict[str, Any]]:
    """
    Hàm tiện ích tương thích với REST API và MCP Server.
    Gọi HybridMarketRetriever và trả về định dạng chunk chuẩn.
    """
    conn = db._get_connection()
    try:
        retriever = HybridMarketRetriever(conn, gateway)
        res = retriever.search(query=query, version_id=version_id, top_k=top_k)

        chunks = []
        for r in res["records"]:
            chunks.append({
                "chunk_id": r["record_id"],
                "document_id": r["record_id"],
                "filename": r["source_ref"],
                "page_number": 1,
                "content": r["verbatim_quote"],
                "topic": r["topic"],
                "metric": r["metric"],
                "period": r["period"],
                "region": r["region"],
                "data_label": r["data_label"],
                "bm25_rank": r.get("bm25_rank"),
                "vector_rank": r.get("vector_rank"),
                "rrf_score": r.get("rrf_score", 0.0),
            })
        return chunks
    finally:
        conn.close()
