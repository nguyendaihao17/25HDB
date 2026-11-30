"""
backend/rag/document_ingestor.py — Trích xuất và chia đoạn tài liệu cho RAG.
Hỗ trợ: PDF (có chữ), XLSX, CSV (utf-8-sig), TXT/MD.
Đồng bộ các trường `content_text`, `record_id`, `version_id`, `workspace_id` cho FTS5 BM25.
"""

import os
import io
import json
import uuid
import logging
import datetime
from typing import List, Dict, Any, Tuple, Optional

from pypdf import PdfReader
from backend.config import detect_prompt_injection
from backend.ai.gemini_gateway import gateway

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
        # Sử dụng utf-8-sig để xử lý BOM nếu có
        text = content_bytes.decode("utf-8-sig", errors="replace")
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
        sparse_indices: List[int] = []
        for idx, p in enumerate(reader.pages):
            page_text = p.extract_text() or ""
            stripped_len = len(page_text.strip())
            total_chars += stripped_len
            pages.append({"page": idx + 1, "text": page_text})
            if stripped_len < 20:
                sparse_indices.append(idx)

        if sparse_indices:
            if gateway.api_key and gateway.client is not None:
                from concurrent.futures import ThreadPoolExecutor, as_completed
                from pypdf import PdfWriter

                ocr_pages_done = 0
                ocr_errors = 0
                target_indices = sparse_indices[:20]

                def _ocr_single_page(idx: int) -> Tuple[int, Optional[str], Optional[Exception]]:
                    try:
                        writer = PdfWriter()
                        writer.add_page(reader.pages[idx])
                        page_buf = io.BytesIO()
                        writer.write(page_buf)
                        single_page_bytes = page_buf.getvalue()
                        ocr_text = gateway.generate_multimodal_text(
                            media_bytes=single_page_bytes,
                            mime_type="application/pdf",
                            prompt=(
                                f"Hãy trích xuất toàn bộ nội dung văn bản, bảng biểu và số liệu từ trang {idx + 1} "
                                "của tệp PDF này một cách chính xác, giữ nguyên cấu trúc."
                            ),
                        )
                        return idx, ocr_text, None
                    except Exception as exc:
                        return idx, None, exc

                if target_indices:
                    max_workers = min(4, len(target_indices))
                    with ThreadPoolExecutor(max_workers=max_workers) as pool:
                        futures = [pool.submit(_ocr_single_page, idx) for idx in target_indices]
                        for fut in as_completed(futures):
                            idx, ocr_text, err = fut.result()
                            if err is not None:
                                ocr_errors += 1
                                logger.warning("Gemini OCR for PDF page %s failed: %s", idx + 1, err)
                            elif ocr_text and ocr_text.strip():
                                existing_txt = pages[idx]["text"].strip()
                                pages[idx]["text"] = (
                                    f"{existing_txt}\n{ocr_text.strip()}".strip()
                                    if existing_txt
                                    else ocr_text.strip()
                                )
                                ocr_pages_done += 1

                if total_chars == 0 and ocr_pages_done > 0:
                    disclaimer = (
                        f"Trích xuất văn bản theo từng trang từ PDF scan ({ocr_pages_done}/{len(reader.pages)} trang) "
                        "qua Gemini Multimodal OCR."
                    )
                elif total_chars > 0 and ocr_pages_done > 0:
                    disclaimer = (
                        f"Trích xuất chữ kết hợp Gemini Multimodal OCR cho {ocr_pages_done} trang ảnh trong "
                        f"tổng số {len(reader.pages)} trang PDF lai."
                    )
                elif total_chars == 0 and ocr_errors > 0:
                    disclaimer = (
                        "CẢNH BÁO: PDF scan không có lớp chữ số hóa. Lỗi OCR trên các trang ảnh."
                    )
                elif total_chars == 0:
                    disclaimer = (
                        "CẢNH BÁO: PDF không chứa lớp ký tự số hóa và Gemini OCR không nhận dạng được văn bản."
                    )
                else:
                    disclaimer = f"Trích xuất chữ từ {len(reader.pages)} trang PDF."
            else:
                if total_chars == 0:
                    disclaimer = (
                        "CẢNH BÁO: PDF không chứa lớp ký tự số hóa (có thể là PDF scan/ảnh). "
                        "Vui lòng sử dụng PDF có lớp chữ hoặc cấu hình Gemini API để OCR."
                    )
                else:
                    disclaimer = (
                        f"Trích xuất chữ từ {len(reader.pages)} trang PDF "
                        f"(có {len(sparse_indices)} trang ít chữ/ảnh chưa bật Gemini OCR)."
                    )
        else:
            disclaimer = f"Trích xuất chữ từ {len(reader.pages)} trang PDF."

    elif ext in (".png", ".jpg", ".jpeg"):
        mime = "image/png" if ext == ".png" else "image/jpeg"
        if gateway.api_key and gateway.client is not None:
            try:
                ocr_text = gateway.generate_multimodal_text(
                    media_bytes=content_bytes,
                    mime_type=mime,
                    prompt="Hãy trích xuất toàn bộ nội dung văn bản, bảng biểu và số liệu từ hình ảnh này một cách chính xác, giữ nguyên cấu trúc.",
                )
                if ocr_text and ocr_text.strip():
                    pages.append({"page": 1, "text": ocr_text.strip()})
                    disclaimer = f"Trích xuất văn bản từ ảnh {ext.upper()} qua Gemini Multimodal OCR."
                else:
                    pages.append({"page": 1, "text": ""})
                    disclaimer = f"Không tìm thấy văn bản trong ảnh {ext.upper()}."
            except Exception as e:
                logger.warning("Gemini OCR for image %s failed: %s", filename, e)
                pages.append({"page": 1, "text": ""})
                disclaimer = f"Lỗi OCR nhận dạng ảnh qua Gemini: {e}"
        else:
            pages.append({"page": 1, "text": ""})
            disclaimer = f"CẢNH BÁO: Chưa cấu hình Gemini API để OCR ảnh {ext.upper()}."
    else:
        raise ValueError(
            f"Định dạng '{ext}' chưa được hỗ trợ. Chỉ nhận: .txt, .md, .csv, .xlsx, .pdf, .png, .jpg, .jpeg"
        )

    return pages, disclaimer


def chunk_tabular_text(text: str, max_chunk_size: int = CHUNK_SIZE) -> List[str]:
    """Chia văn bản bảng biểu (CSV/XLSX) theo từng dòng, lặp lại dòng tiêu đề ở mỗi chunk và không cắt giữa dòng hoặc số."""
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    if not lines:
        return []

    header = lines[0] if len(lines) > 1 else ""
    can_repeat_header = bool(header) and len(header) < max(60, max_chunk_size // 2)

    chunks: List[str] = []
    current_lines: List[str] = []
    current_len = 0

    for idx, line in enumerate(lines):
        if current_len + len(line) + 1 > max_chunk_size and current_lines:
            chunks.append("\n".join(current_lines))
            if can_repeat_header and idx > 0 and len(header) + len(line) + 1 <= max_chunk_size:
                current_lines = [header, line]
                current_len = len(header) + len(line) + 1
            else:
                current_lines = [line]
                current_len = len(line)
        else:
            current_lines.append(line)
            current_len += len(line) + 1

    if current_lines:
        chunks.append("\n".join(current_lines))
    return chunks


def chunk_prose_text(text: str, chunk_size: int = CHUNK_SIZE, overlap: int = CHUNK_OVERLAP) -> List[str]:
    """Chia văn bản đoạn văn (PDF, TXT, MD) có bảo toàn ranh giới câu/đoạn và áp dụng overlap."""
    if len(text) <= chunk_size:
        return [text] if text.strip() else []

    eff_overlap = max(0, min(overlap, chunk_size // 2))
    paragraphs = [p.strip() for p in text.split("\n\n") if p.strip()]
    if not paragraphs:
        paragraphs = [text.strip()]

    # Cắt nhỏ các đoạn/dòng vượt quá chunk_size trước khi gom nhóm
    atomic_units: List[str] = []
    for para in paragraphs:
        if len(para) <= chunk_size:
            atomic_units.append(para)
        else:
            for ln in [ln.strip() for ln in para.split("\n") if ln.strip()]:
                if len(ln) <= chunk_size:
                    atomic_units.append(ln)
                else:
                    step = max(1, chunk_size - eff_overlap)
                    for i in range(0, len(ln), step):
                        part = ln[i : i + chunk_size].strip()
                        if part:
                            atomic_units.append(part)

    chunks: List[str] = []
    current_chunk = ""
    for unit in atomic_units:
        if not current_chunk:
            current_chunk = unit
        elif len(current_chunk) + len(unit) + 2 <= chunk_size:
            current_chunk = f"{current_chunk}\n\n{unit}".strip()
        else:
            chunks.append(current_chunk)
            tail = current_chunk[-eff_overlap:].strip() if eff_overlap > 0 else ""
            if tail and len(tail) + len(unit) + 2 <= chunk_size:
                current_chunk = f"{tail}\n{unit}".strip()
            else:
                current_chunk = unit

    if current_chunk and current_chunk not in chunks:
        chunks.append(current_chunk)

    return [c for c in chunks if len(c) >= 20]


def ingest_document(
    db_manager,
    workspace_id: str,
    filename: str,
    content_bytes: bytes,
    embedding_fn=None,
    data_label: str = "assumption",
    version_id: str = "v1.0-production",
) -> Dict[str, Any]:
    """
    Tiếp nhận tài liệu, chia đoạn, tính batch embedding trước và lưu vào SQLite (đồng bộ FTS5).
    """
    pages, disclaimer = parse_file(filename, content_bytes)
    doc_id = f"DOC-{uuid.uuid4()}"

    ext = os.path.splitext(filename)[1].lower()
    is_tabular = ext in (".csv", ".xlsx", ".xls")

    if data_label not in ("actual", "assumption", "synthetic"):
        data_label = "assumption"

    all_text = " ".join(p["text"] for p in pages)
    char_count = len(all_text)
    page_count = len(pages)
    now_iso = datetime.datetime.now().isoformat()

    chunks_to_insert: List[Dict[str, Any]] = []
    chunk_counter = 0

    for p_info in pages:
        page_num = p_info["page"]
        p_text = p_info["text"]
        if not p_text.strip():
            continue

        raw_chunks = chunk_tabular_text(p_text) if is_tabular else chunk_prose_text(p_text)
        for part in raw_chunks:
            chunk_counter += 1
            rec_id = f"{doc_id}-C{chunk_counter}"
            sec_warnings = detect_prompt_injection(part)
            if sec_warnings:
                logger.warning(f"Cảnh báo prompt injection trong chunk {rec_id}: {sec_warnings}")

            chunks_to_insert.append({
                "chunk_id": rec_id,
                "page": page_num,
                "text": part,
                "security_flags": sec_warnings,
            })

    # Tính embedding theo batch TRƯỚC KHI mở transaction DB
    embedding_model = None
    vectors: List[Optional[List[float]]] = [None] * len(chunks_to_insert)

    if embedding_fn and chunks_to_insert:
        try:
            texts = [c["text"] for c in chunks_to_insert]
            computed_vectors = embedding_fn(texts)
            if computed_vectors and len(computed_vectors) == len(chunks_to_insert):
                vectors = computed_vectors
                embedding_model = getattr(gateway, "embedding_model_id", "gemini-embedding-001")
        except Exception as e:
            logger.warning(f"Batch embedding thất bại, chuyển sang lưu không vector: {e}")
            vectors = [None] * len(chunks_to_insert)
            embedding_model = None

    insert_sql = """
        INSERT INTO market_chunks
        (record_id, version_id, workspace_id, topic, metric, content_text, unit, period, region,
         source_ref, source_url, source_date, data_label, provenance, page_number, embedding_model, security_flags, embedding_json)
        VALUES (?, ?, ?, ?, 'Trích xuất văn bản', ?, 'text', '', '', ?, '', ?, ?, 'user_upload', ?, ?, ?, ?)
    """

    with db_manager.transaction() as conn:
        for idx, c in enumerate(chunks_to_insert):
            vec = vectors[idx]
            vec_json = json.dumps(vec) if vec is not None else None
            sec_flags_json = json.dumps(c["security_flags"], ensure_ascii=False) if c["security_flags"] else None

            conn.execute(
                insert_sql,
                (
                    c["chunk_id"],
                    version_id,
                    workspace_id,
                    filename,
                    c["text"],
                    filename,
                    now_iso,
                    data_label,
                    c["page"],
                    embedding_model,
                    sec_flags_json,
                    vec_json,
                ),
            )

    return {
        "document_id": doc_id,
        "workspace_id": workspace_id,
        "filename": filename,
        "chunks_created": len(chunks_to_insert),
        "page_count": page_count,
        "char_count": char_count,
        "data_label": data_label,
        "embedding_model": embedding_model or "none",
        "disclaimer": disclaimer,
    }
