"""
Dịch vụ RAG (Retrieval-Augmented Generation) & Lưu trữ Vector Cục bộ.
Thực thi các nguyên tắc từ Đặc tả v0.1 & Đánh giá v0.2:
- Hỗ trợ văn bản (.txt, .md), bảng tính (.csv) và PDF có lớp chữ (text layer qua pypdf).
- Minh bạch: Không tuyên bố OCR hoạt động với PDF scan/ảnh.
- Lưu trữ đầy đủ metadata: document_id, workspace_id, version_id, page_number, start_char, end_char, indexed_at, embedding_model.
- Bộ lọc quyền Workspace bắt buộc ở tầng backend trước khi truy xuất hoặc gửi sang mô hình.
- Tính toán tương đồng Cosine chuẩn xác.
"""

import os
import io
import re
import math
import json
import sqlite3
import datetime
from typing import List, Dict, Optional, Any, Tuple
from pypdf import PdfReader
from backend.app.core.config import settings

SQLITE_DB_PATH = "./vietbiz_data.db"


def compute_cosine_similarity(vec1: List[float], vec2: List[float]) -> float:
    """Tính độ tương đồng Cosine giữa hai vector."""
    if not vec1 or not vec2 or len(vec1) != len(vec2):
        return 0.0
    dot = sum(a * b for a, b in zip(vec1, vec2))
    norm1 = math.sqrt(sum(a * a for a in vec1))
    norm2 = math.sqrt(sum(b * b for b in vec2))
    if norm1 == 0.0 or norm2 == 0.0:
        return 0.0
    return dot / (norm1 * norm2)


def generate_deterministic_fallback_embedding(text: str, dim: int = 64) -> List[float]:
    """
    Sinh vector biểu diễn đặc trưng từ vựng cục bộ khi chưa có API key Gemini
    hoặc khi hoạt động offline. Đảm bảo hệ thống KHÔNG BAO GIỜ bị crash do thiếu mạng.
    """
    words = re.findall(r"\w+", text.lower())
    vec = [0.0] * dim
    for w in words:
        # Băm từ vào các chiều của vector
        idx = hash(w) % dim
        vec[idx] += 1.0
    norm = math.sqrt(sum(x * x for x in vec))
    if norm > 0:
        vec = [x / norm for x in vec]
    return vec


class RAGVectorStore:
    def __init__(self, db_path: str = SQLITE_DB_PATH):
        self.db_path = db_path
        self._init_db()

    def _get_connection(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self) -> None:
        with self._get_connection() as conn:
            cur = conn.cursor()
            # Bảng tài liệu đã tải lên
            cur.execute("""
                CREATE TABLE IF NOT EXISTS rag_documents (
                    document_id TEXT PRIMARY KEY,
                    workspace_id TEXT NOT NULL,
                    filename TEXT NOT NULL,
                    file_type TEXT NOT NULL,
                    version_id TEXT NOT NULL,
                    page_count INTEGER NOT NULL,
                    char_count INTEGER NOT NULL,
                    uploaded_at TEXT NOT NULL,
                    ocr_disclaimer TEXT NOT NULL
                )
            """)
            # Bảng các đoạn văn bản (chunks) và vector embedding
            cur.execute("""
                CREATE TABLE IF NOT EXISTS rag_chunks (
                    chunk_id TEXT PRIMARY KEY,
                    document_id TEXT NOT NULL,
                    workspace_id TEXT NOT NULL,
                    version_id TEXT NOT NULL,
                    page_number INTEGER NOT NULL,
                    start_char INTEGER NOT NULL,
                    end_char INTEGER NOT NULL,
                    content TEXT NOT NULL,
                    embedding TEXT NOT NULL,
                    indexed_at TEXT NOT NULL,
                    embedding_model TEXT NOT NULL,
                    FOREIGN KEY(document_id) REFERENCES rag_documents(document_id)
                )
            """)
            conn.commit()

    # =========================================================================
    # 1. TRÍCH XUẤT VĂN BẢN TỪ TỆP NGUỒN (TXT, CSV, PDF CÓ CHỮ)
    # =========================================================================

    def parse_file(self, filename: str, content_bytes: bytes) -> Tuple[List[Dict[str, Any]], str]:
        """
        Trích xuất văn bản theo từng trang/khối.
        Trả về: (Danh sách các trang [{"page": int, "text": str}], ghi chú disclaimer)
        """
        ext = os.path.splitext(filename)[1].lower()
        pages = []
        disclaimer = "Trích xuất từ tệp văn bản/dữ liệu chuẩn."

        if ext in [".txt", ".md", ".json"]:
            text = content_bytes.decode("utf-8", errors="replace")
            pages.append({"page": 1, "text": text})

        elif ext == ".csv":
            text = content_bytes.decode("utf-8", errors="replace")
            # Định dạng CSV thành các dòng rõ ràng
            lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
            formatted_text = "\n".join(lines)
            pages.append({"page": 1, "text": formatted_text})
            disclaimer = f"Dữ liệu bảng tính CSV ({len(lines)} dòng)."

        elif ext == ".pdf":
            reader = PdfReader(io.BytesIO(content_bytes))
            num_pages = len(reader.pages)
            total_chars = 0
            for idx, p in enumerate(reader.pages):
                page_text = p.extract_text() or ""
                total_chars += len(page_text.strip())
                pages.append({"page": idx + 1, "text": page_text})
            
            if total_chars == 0:
                disclaimer = (
                    "CẢNH BÁO: Tệp PDF không chứa lớp ký tự số hóa (có thể là PDF scan dạng ảnh). "
                    "Hệ thống hiện tại chưa hỗ trợ OCR ảnh; vui lòng sử dụng PDF có lớp chữ."
                )
            else:
                disclaimer = f"Đã trích xuất chữ thành công từ {num_pages} trang PDF (text layer)."

        else:
            raise ValueError(f"Định dạng tệp '{ext}' chưa được hỗ trợ. Chỉ nhận .txt, .md, .csv, .pdf có chữ.")

        return pages, disclaimer

    # =========================================================================
    # 2. CHIA ĐOẠN (CHUNKING) VÀ LẬP CHỈ MỤC EMBEDDING
    # =========================================================================

    def ingest_document(
        self,
        workspace_id: str,
        filename: str,
        content_bytes: bytes,
        version_id: str = "v1.0-user-uploaded",
        embedding_generator=None,
    ) -> Dict[str, Any]:
        """
        Tiếp nhận tài liệu, chia đoạn, tính embedding và lưu chỉ mục vào SQLite.
        """
        pages, disclaimer = self.parse_file(filename, content_bytes)
        doc_id = f"DOC-{int(datetime.datetime.now().timestamp())}-{abs(hash(filename)) % 10000}"
        
        all_text = " ".join(p["text"] for p in pages)
        char_count = len(all_text)
        page_count = len(pages)
        now_iso = datetime.datetime.now().isoformat()

        # Lưu tài liệu gốc
        with self._get_connection() as conn:
            cur = conn.cursor()
            cur.execute("""
                INSERT INTO rag_documents
                (document_id, workspace_id, filename, file_type, version_id, page_count, char_count, uploaded_at, ocr_disclaimer)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                doc_id, workspace_id, filename, os.path.splitext(filename)[1].lower(),
                version_id, page_count, char_count, now_iso, disclaimer
            ))

            # Chia đoạn (Chunking) theo kích thước ~400 ký tự với overlap 50 ký tự
            chunk_records = []
            chunk_idx = 0
            model_used = settings.gemini_embedding_model_id if embedding_generator else "deterministic-lexical-64d"

            for p_info in pages:
                page_num = p_info["page"]
                p_text = p_info["text"]
                if not p_text.strip():
                    continue

                # Cắt đoạn
                step = 350
                overlap = 50
                for start_pos in range(0, len(p_text), step - overlap):
                    end_pos = min(len(p_text), start_pos + step)
                    chunk_text = p_text[start_pos:end_pos].strip()
                    if len(chunk_text) < 20:
                        continue

                    chunk_idx += 1
                    c_id = f"{doc_id}-p{page_num}-c{chunk_idx}"

                    # Sinh vector embedding
                    vec = None
                    if embedding_generator:
                        try:
                            vec = embedding_generator(chunk_text)
                        except Exception:
                            vec = None
                    if vec is None:
                        vec = generate_deterministic_fallback_embedding(chunk_text)

                    cur.execute("""
                        INSERT INTO rag_chunks
                        (chunk_id, document_id, workspace_id, version_id, page_number, start_char, end_char, content, embedding, indexed_at, embedding_model)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """, (
                        c_id, doc_id, workspace_id, version_id, page_num,
                        start_pos, end_pos, chunk_text, json.dumps(vec), now_iso, model_used
                    ))

            conn.commit()

        return {
            "document_id": doc_id,
            "workspace_id": workspace_id,
            "filename": filename,
            "chunks_created": chunk_idx,
            "page_count": page_count,
            "char_count": char_count,
            "embedding_model": model_used,
            "disclaimer": disclaimer,
        }

    # =========================================================================
    # 3. TRUY XUẤT CÓ BỘ LỌC QUYỀN WORKSPACE (RETRIEVAL)
    # =========================================================================

    def search_chunks(
        self,
        workspace_id: str,
        query: str,
        top_k: int = 4,
        embedding_generator=None,
    ) -> List[Dict[str, Any]]:
        """
        Truy xuất ngữ nghĩa có lọc workspace_id.
        Chỉ trả về các đoạn thuộc workspace của người dùng hiện tại.
        """
        with self._get_connection() as conn:
            cur = conn.cursor()
            cur.execute("""
                SELECT c.chunk_id, c.document_id, d.filename, c.page_number, 
                       c.start_char, c.end_char, c.content, c.embedding, c.version_id, c.indexed_at
                FROM rag_chunks c
                JOIN rag_documents d ON c.document_id = d.document_id
                WHERE c.workspace_id = ?
            """, (workspace_id,))
            rows = cur.fetchall()

        if not rows:
            return []

        # Sinh vector truy vấn
        query_vec = None
        if embedding_generator:
            try:
                query_vec = embedding_generator(query)
            except Exception:
                query_vec = None
        if query_vec is None:
            query_vec = generate_deterministic_fallback_embedding(query)

        scored_results = []
        for r in rows:
            chunk_vec = json.loads(r["embedding"])
            # Tính Cosine Similarity
            sim = compute_cosine_similarity(query_vec, chunk_vec)
            
            # Thêm điểm cộng cho từ khóa xuất hiện trực tiếp (Hybrid keyword boost)
            kw_matches = sum(1 for w in query.lower().split() if w in r["content"].lower())
            final_score = round(sim * 0.7 + (kw_matches / max(1, len(query.split()))) * 0.3, 4)

            scored_results.append({
                "chunk_id": r["chunk_id"],
                "document_id": r["document_id"],
                "filename": r["filename"],
                "page_number": r["page_number"],
                "position_snippet": f"Trang {r['page_number']}, ký tự {r['start_char']}–{r['end_char']}",
                "content": r["content"],
                "version_id": r["version_id"],
                "indexed_at": r["indexed_at"],
                "similarity_score": final_score,
            })

        # Sắp xếp theo độ tương đồng giảm dần
        scored_results.sort(key=lambda x: x["similarity_score"], reverse=True)
        return scored_results[:top_k]

    def list_documents(self, workspace_id: str) -> List[Dict[str, Any]]:
        """Liệt kê các tài liệu đã nạp trong workspace."""
        with self._get_connection() as conn:
            cur = conn.cursor()
            cur.execute("""
                SELECT document_id, workspace_id, filename, file_type, version_id, page_count, char_count, uploaded_at, ocr_disclaimer
                FROM rag_documents
                WHERE workspace_id = ?
                ORDER BY uploaded_at DESC
            """, (workspace_id,))
            return [dict(r) for r in cur.fetchall()]


rag_store = RAGVectorStore()
