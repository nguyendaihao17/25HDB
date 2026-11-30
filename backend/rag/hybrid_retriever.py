"""
backend/rag/hybrid_retriever.py — Hybrid RAG: FTS5 BM25 + Gemini Vector Embedding (001) + RRF.
Tuân thủ lớp HybridMarketRetriever kết hợp tìm kiếm từ vựng và ngữ nghĩa qua Reciprocal Rank Fusion (k=60).
"""

import json
import sqlite3
import hashlib
import numpy as np
import re
from typing import List, Dict, Any, Optional

from backend.config import RAG_COSINE_THRESHOLD
from backend.database.db_manager import db
from backend.ai.gemini_gateway import gateway


STOP_WORDS = {
    "và", "hoặc", "của", "các", "cho", "là", "trong", "về", "có", "được",
    "giá", "ở", "khi", "tại", "những", "này", "đó", "với", "như", "đã", "sẽ",
    "the", "a", "an", "and", "or", "of", "in", "on", "at", "to", "for"
}


def _generate_fallback_768_vector(text: str) -> np.ndarray:
    """Sinh vector giả lập 768 chiều chuẩn hóa L2 có tính ổn định giữa các tiến trình (deterministic)."""
    words = re.findall(r"\w+", text.lower())
    vec = np.zeros(768, dtype=np.float32)
    for w in words:
        h = int(hashlib.sha256(w.encode("utf-8")).hexdigest(), 16)
        idx = h % 768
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

    def search(
        self,
        query: str,
        workspace_id: str = "default",
        version_id: str = "v1.0-production",
        top_k: int = 5,
    ) -> Dict[str, Any]:
        cur = self.conn.cursor()

        # Chuẩn hóa chuỗi truy vấn FTS5 (loại bỏ stop words để tránh match giả như 'giá')
        words = re.findall(r"[\w]+", query.strip().lower())
        if not words:
            return {
                "evidence_status": "NO_EVIDENCE_FOUND",
                "version_id": version_id,
                "matched_count": 0,
                "records": [],
            }

        filtered_words = [w for w in words if w not in STOP_WORDS]
        search_terms = filtered_words if filtered_words else words
        fts_query = " OR ".join(f'"{w}"' for w in search_terms)

        # 1. Lexical Search via SQLite FTS5 (BM25) lọc theo workspace_id và global
        valid_fts_rows = []
        try:
            fts_rows = cur.execute(
                """
                SELECT c.record_id, bm25(market_chunks_fts) AS bm25_score, c.topic, c.content_text
                FROM market_chunks_fts f
                JOIN market_chunks c ON f.rowid = c.rowid
                WHERE market_chunks_fts MATCH ? 
                  AND (c.workspace_id = ? OR (c.workspace_id = 'global' AND c.provenance = 'seed'))
                  AND c.version_id = ?
                ORDER BY bm25_score ASC
                LIMIT 25
                """,
                (fts_query, workspace_id, version_id),
            ).fetchall()

            for row in fts_rows:
                rec_id, score, topic, content = row
                doc_text = f"{topic} {content}".lower()
                matched_count = sum(1 for w in search_terms if w in doc_text)
                min_required = 1 if len(search_terms) <= 1 else 2
                if matched_count >= min_required or (matched_count / len(search_terms) >= 0.5):
                    valid_fts_rows.append((rec_id, score))
        except Exception:
            valid_fts_rows = []

        bm25_ranks = {row[0]: idx + 1 for idx, row in enumerate(valid_fts_rows)}

        # 2. Semantic Vector Search via Gemini Embedding
        # Chỉ chạy vector search khi có client thật; không dùng vector giả để tính cosine
        can_embed = (
            hasattr(self.gemini, "embed_texts")
            and getattr(self.gemini, "client", None) is not None
        )
        query_vec = None
        query_model = None

        if can_embed:
            try:
                query_vec = np.array(
                    self.gemini.embed_texts([query], task_type="RETRIEVAL_QUERY")[0],
                    dtype=np.float32,
                )
                query_model = getattr(self.gemini, "embedding_model_id", "gemini-embedding-001")
            except Exception:
                query_vec = None
                query_model = None

        scored_vec = []
        if query_vec is not None and query_model is not None:
            all_rows = cur.execute(
                """
                SELECT record_id, embedding_json
                FROM market_chunks
                WHERE (workspace_id = ? OR (workspace_id = 'global' AND provenance = 'seed'))
                  AND version_id = ?
                  AND embedding_model = ?
                  AND embedding_json IS NOT NULL
                """,
                (workspace_id, version_id, query_model),
            ).fetchall()

            for r in all_rows:
                rec_id = r[0]
                try:
                    doc_vec = np.array(json.loads(r[1]), dtype=np.float32)
                    if doc_vec.shape[0] == query_vec.shape[0]:
                        cosine_sim = float(np.dot(query_vec, doc_vec))
                        if cosine_sim >= RAG_COSINE_THRESHOLD:
                            scored_vec.append((rec_id, cosine_sim))
                except Exception:
                    continue

            scored_vec.sort(key=lambda x: x[1], reverse=True)

        vec_ranks = {rec_id: idx + 1 for idx, (rec_id, _) in enumerate(scored_vec[:25])}

        # 3. Reciprocal Rank Fusion (RRF, k = 60)
        candidate_ids = set(bm25_ranks.keys()) | set(vec_ranks.keys())
        if not candidate_ids:
            return {
                "evidence_status": "NO_EVIDENCE_FOUND",
                "version_id": version_id,
                "matched_count": 0,
                "records": [],
            }

        placeholders = ",".join("?" for _ in candidate_ids)
        sql_candidates = f"""
            SELECT record_id, topic, metric, content_text, source_ref, source_url,
                   period, region, data_label, provenance, page_number
            FROM market_chunks
            WHERE record_id IN ({placeholders})
              AND (workspace_id = ? OR (workspace_id = 'global' AND provenance = 'seed'))
        """
        c_params = list(candidate_ids) + [workspace_id]
        rows = cur.execute(sql_candidates, c_params).fetchall()

        records_by_id: Dict[str, Dict[str, Any]] = {}
        for r in rows:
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
                "provenance": r[9],
                "page_number": r[10] or 1,
            }

        rrf_results = []
        for rec_id in candidate_ids:
            if rec_id in records_by_id:
                r_bm25 = bm25_ranks.get(rec_id)
                r_vec = vec_ranks.get(rec_id)
                rrf_score = (
                    (1.0 / (60.0 + r_bm25) if r_bm25 is not None else 0.0)
                    + (1.0 / (60.0 + r_vec) if r_vec is not None else 0.0)
                )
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
        res = retriever.search(query=query, workspace_id=workspace_id, version_id=version_id, top_k=top_k)

        chunks = []
        for r in res["records"]:
            chunks.append({
                "chunk_id": r["record_id"],
                "document_id": r["record_id"],
                "filename": r["source_ref"],
                "page_number": r.get("page_number", 1),
                "content": r["verbatim_quote"],
                "topic": r["topic"],
                "metric": r["metric"],
                "period": r.get("period", ""),
                "region": r.get("region", ""),
                "data_label": r["data_label"],
                "provenance": r.get("provenance", "user_upload"),
                "bm25_rank": r.get("bm25_rank"),
                "vector_rank": r.get("vector_rank"),
                "rrf_score": r.get("rrf_score", 0.0),
            })
        return chunks
    finally:
        conn.close()
