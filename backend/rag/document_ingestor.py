"""
backend/rag/document_ingestor.py — Trích xuất và chia đoạn tài liệu cho RAG.
Hỗ trợ: PDF (có chữ), XLSX, CSV, TXT/MD.
Đồng bộ các trường `content_text`, `record_id`, `version_id` cho FTS5 BM25.
"""

import os
import io
import json
import logging
import datetime
from typing import List, Dict, Any, Tuple, Optional

from pypdf import PdfReader
from backend.rag.hybrid_retriever import _generate_fallback_768_vector

logger = logging.getLogger(__name__)

CHUNK_SIZE = 400
CHUNK_OVERLAP = 80


def parse_file(filename: str, content_bytes: bytes) -> Tuple[List[Dict[str, Any]], str]:
    """
    Trích xuất văn bản theo từng trang/khối.
    Trả về: (danh sách [{page, text}], disclaimer)
    """
    ext = os.path.splitext(filename)[1].lower()
    pages: List[Dict[str, Any]] = []
    disclaimer = "Trích xuất từ tệp văn bản chuẩn."

    if ext in (".txt", ".md", ".json"):
        text = content_bytes.decode("utf-8", errors="replace")
        pages.append({"page": 1, "text": text})

    elif ext == ".csv":
        text = content_bytes.decode("utf-8", errors="replace")
        lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
        pages.append({"page": 1, "text": "\n".join(lines)})
        disclaimer = f"Dữ liệu CSV ({len(lines)} dòng)."

    elif ext in (".xlsx", ".xls"):
        try:
            from openpyxl import load_workbook
            wb = load_workbook(io.BytesIO(content_bytes), read_only=True, data_only=True)
            for sheet_idx, ws in enumerate(wb.worksheets):
                rows_text = []
                for row in ws.iter_rows(values_only=True):
                    cells = [str(c) if c is not None else "" for c in row]
                    rows_text.append(" | ".join(cells))
                page_text = "\n".join(rows_text)
                if page_text.strip():
                    pages.append({"page": sheet_idx + 1, "text": page_text})
            wb.close()
            disclaimer = f"Trích xuất từ bảng tính XLSX ({len(pages)} sheet)."
        except Exception as e:
            raise ValueError(f"Lỗi đọc file XLSX: {e}")

    elif ext == ".pdf":
        reader = PdfReader(io.BytesIO(content_bytes))
        total_chars = 0
        for idx, p in enumerate(reader.pages):
            page_text = p.extract_text() or ""
            total_chars += len(page_text.strip())
            pages.append({"page": idx + 1, "text": page_text})

        if total_chars == 0:
            disclaimer = (
                "CẢNH BÁO: PDF không chứa lớp ký tự số hóa (có thể là PDF scan/ảnh). "
                "Vui lòng sử dụng PDF có lớp chữ."
            )
        else:
            disclaimer = f"Trích xuất chữ từ {len(reader.pages)} trang PDF."
    else:
        raise ValueError(
            f"Định dạng '{ext}' chưa được hỗ trợ. Chỉ nhận: .txt, .md, .csv, .xlsx, .pdf"
        )

    return pages, disclaimer


def chunk_text(text: str, chunk_size: int = CHUNK_SIZE, overlap: int = CHUNK_OVERLAP) -> List[str]:
    """Chia văn bản thành các đoạn với overlap."""
    if len(text) <= chunk_size:
        return [text] if text.strip() else []

    chunks = []
    start = 0
    while start < len(text):
        end = min(start + chunk_size, len(text))
        chunk = text[start:end].strip()
        if len(chunk) >= 20:
            chunks.append(chunk)
        start += chunk_size - overlap
    return chunks


def ingest_document(
    db_manager,
    workspace_id: str,
    filename: str,
    content_bytes: bytes,
    embedding_fn=None,
    version_id: str = "v1.0-production",
) -> Dict[str, Any]:
    """
    Tiếp nhận tài liệu, chia đoạn, tính embedding và lưu vào SQLite (đồng bộ FTS5).
    """
    pages, disclaimer = parse_file(filename, content_bytes)
    doc_id = f"DOC-{int(datetime.datetime.now().timestamp())}-{abs(hash(filename)) % 10000}"

    all_text = " ".join(p["text"] for p in pages)
    char_count = len(all_text)
    page_count = len(pages)
    now_iso = datetime.datetime.now().isoformat()
    embedding_model = "gemini-embedding-001" if embedding_fn else "deterministic-768d"

    chunk_count = 0
    insert_sql = """
        INSERT INTO market_chunks
        (record_id, version_id, workspace_id, document_id, filename, page_number, data_label,
         topic, metric, content, content_text, embedding_json, source_ref, source_url, source_date,
         period, region, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'actual', ?, 'Trích xuất văn bản', ?, ?, ?, ?, '', ?, '2026', 'Việt Nam', ?)
    """

    with db_manager.transaction() as conn:
        for p_info in pages:
            page_num = p_info["page"]
            p_text = p_info["text"]
            if not p_text.strip():
                continue

            for chunk_text_part in chunk_text(p_text):
                chunk_count += 1
                rec_id = f"{doc_id}-C{chunk_count}"

                # Sinh embedding
                vec = []
                if embedding_fn:
                    try:
                        vecs = embedding_fn([chunk_text_part])
                        vec = vecs[0] if vecs else []
                    except Exception as e:
                        logger.warning(f"Embedding failed: {e}")
                        vec = _generate_fallback_768_vector(chunk_text_part).tolist()
                else:
                    vec = _generate_fallback_768_vector(chunk_text_part).tolist()

                conn.execute(insert_sql, (
                    rec_id, version_id, workspace_id, doc_id, filename, page_num,
                    filename, chunk_text_part, chunk_text_part, json.dumps(vec),
                    filename, now_iso, now_iso,
                ))

    return {
        "document_id": doc_id,
        "workspace_id": workspace_id,
        "filename": filename,
        "chunks_created": chunk_count,
        "page_count": page_count,
        "char_count": char_count,
        "embedding_model": embedding_model,
        "disclaimer": disclaimer,
    }
