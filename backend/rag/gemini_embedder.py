"""
backend/rag/gemini_embedder.py — Thin wrapper gọi GeminiProductionGateway.embed_texts().
"""

import logging
from typing import List, Optional

logger = logging.getLogger(__name__)


def get_embedding_fn():
    """
    Trả về hàm embedding sử dụng Gemini Gateway.
    Nếu gateway chưa khởi tạo hoặc không có key, trả về None.
    """
    try:
        from backend.ai.gemini_gateway import gateway
        if gateway.client is None:
            return None

        def embed_fn(
            texts: List[str],
            task_type: str = "RETRIEVAL_DOCUMENT",
        ) -> List[List[float]]:
            return gateway.embed_texts(texts, task_type=task_type)

        return embed_fn
    except Exception as e:
        logger.warning(f"Không thể khởi tạo embedding function: {e}")
        return None


def embed_query(text: str) -> Optional[List[float]]:
    """Sinh embedding cho câu truy vấn (dùng task_type RETRIEVAL_QUERY)."""
    try:
        from backend.ai.gemini_gateway import gateway
        if gateway.client is None:
            return None
        vecs = gateway.embed_texts([text], task_type="RETRIEVAL_QUERY")
        return vecs[0] if vecs else None
    except Exception:
        return None
