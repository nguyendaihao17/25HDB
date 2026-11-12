"""
backend/rag/hybrid_retriever.py — Hybrid RAG: BM25 (FTS5) + Cosine Vector + RRF Fusion.
"""

import json
import math
import logging
from typing import List, Dict, Any, Optional

from backend.database.db_manager import db
from backend.rag.document_ingestor import _fallback_embedding

logger = logging.getLogger(__name__)


def cosine_similarity(vec1: List[float], vec2: List[float]) -> float:
    """Tính độ tương đồng cosine giữa hai vector."""
    if not vec1 or not vec2 or len(vec1) != len(vec2):
        return 0.0
    dot = sum(a * b for a, b in zip(vec1, vec2))
    norm1 = math.sqrt(sum(a * a for a in vec1))
    norm2 = math.sqrt(sum(b * b for b in vec2))
    if norm1 == 0.0 or norm2 == 0.0:
        return 0.0
    return dot / (norm1 * norm2)


def _bm25_search(workspace_id: str, query: str, limit: int = 20) -> List[Dict[str, Any]]:
    """Tìm kiếm BM25 qua FTS5."""
    # Escape FTS5 query - wrap each word in quotes
    words = query.strip().split()
    if not words:
        return []
    fts_query = " OR ".join(f'"{w}"' for w in words if w.strip())

    try:
        rows = db.execute(
            """
            SELECT mc.id, mc.workspace_id, mc.document_id, mc.filename,
                   mc.page_number, mc.content, mc.embedding_json,
                   mc.topic, mc.data_label,
                   bm25(market_chunks_fts) as bm25_score
            FROM market_chunks_fts fts
            JOIN market_chunks mc ON fts.rowid = mc.id
            WHERE market_chunks_fts MATCH ?
              AND mc.workspace_id = ?
            ORDER BY bm25_score
            LIMIT ?
            """,
            (fts_query, workspace_id, limit),
        )
        return rows
    except Exception as e:
        logger.warning(f"FTS5 search error: {e}")
        return []


def _vector_search(
    workspace_id: str,
    query_vec: List[float],
    limit: int = 20,
) -> List[Dict[str, Any]]:
    """Tìm kiếm vector cosine similarity."""
    all_rows = db.execute(
        """
        SELECT id, workspace_id, document_id, filename,
               page_number, content, embedding_json,
               topic, data_label
        FROM market_chunks
        WHERE workspace_id = ?
        """,
        (workspace_id,),
    )

    scored = []
    for row in all_rows:
        try:
            stored_vec = json.loads(row["embedding_json"])
        except (json.JSONDecodeError, TypeError):
            continue
        sim = cosine_similarity(query_vec, stored_vec)
        scored.append({**row, "cosine_score": sim})

    scored.sort(key=lambda x: x["cosine_score"], reverse=True)
    return scored[:limit]


def hybrid_search(
    workspace_id: str,
    query: str,
    query_vec: Optional[List[float]] = None,
    top_k: int = 5,
) -> List[Dict[str, Any]]:
    """
    Hybrid RAG: BM25 (FTS5) + Cosine Vector → Reciprocal Rank Fusion (RRF).
    RRF score = 1/(60 + rank_bm25) + 1/(60 + rank_vector)
    """
    # Sinh query vector nếu chưa có
    if query_vec is None:
        try:
            from backend.rag.gemini_embedder import embed_query
            query_vec = embed_query(query)
        except Exception:
            pass
        if query_vec is None:
            query_vec = _fallback_embedding(query)

    # Tìm kiếm BM25
    bm25_results = _bm25_search(workspace_id, query, limit=top_k * 4)
    # Tìm kiếm vector
    vector_results = _vector_search(workspace_id, query_vec, limit=top_k * 4)

    # Tạo bảng rank
    bm25_rank = {r["id"]: idx for idx, r in enumerate(bm25_results)}
    vector_rank = {r["id"]: idx for idx, r in enumerate(vector_results)}

    # Gộp tất cả chunk ID
    all_ids = set(bm25_rank.keys()) | set(vector_rank.keys())

    # Tính RRF score
    k = 60  # Hằng số RRF
    rrf_scores = {}
    for chunk_id in all_ids:
        score = 0.0
        if chunk_id in bm25_rank:
            score += 1.0 / (k + bm25_rank[chunk_id])
        if chunk_id in vector_rank:
            score += 1.0 / (k + vector_rank[chunk_id])
        rrf_scores[chunk_id] = score

    # Sắp xếp theo RRF giảm dần
    sorted_ids = sorted(rrf_scores.keys(), key=lambda x: rrf_scores[x], reverse=True)[:top_k]

    # Lấy chi tiết chunk
    all_chunks = {r["id"]: r for r in bm25_results}
    all_chunks.update({r["id"]: r for r in vector_results})

    results = []
    for chunk_id in sorted_ids:
        chunk = all_chunks.get(chunk_id)
        if chunk:
            results.append({
                "chunk_id": f"chunk-{chunk['id']}",
                "document_id": chunk.get("document_id", ""),
                "filename": chunk.get("filename", ""),
                "page_number": chunk.get("page_number", 1),
                "content": chunk.get("content", ""),
                "bm25_rank": bm25_rank.get(chunk_id),
                "vector_rank": vector_rank.get(chunk_id),
                "rrf_score": round(rrf_scores[chunk_id], 6),
            })

    return results
