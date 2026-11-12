# VIETBIZ GENESIS — Greenfield Rebuild

> **Trợ lý AI phân tích cơ hội kinh doanh cho doanh nghiệp thương mại điện tử Việt Nam**  
> **Nguyên tắc bất biến:** *"AI đọc & giải thích — Mã nguồn tính toán — Doanh nghiệp xác nhận."*  
> **Đơn vị tính toán tài chính:** VND nguyên đồng (`int`).

---

## 1. Tổng quan Kiến trúc

```
AE/
├── .env.example                         # Cấu hình mẫu môi trường
├── .gitignore                           # Loại trừ venv, dist, *.db
├── README.md                            # Tài liệu hướng dẫn & nghiệm thu
├── backend/
│   ├── main.py                          # FastAPI REST API + phục vụ SPA
│   ├── config.py                        # Model ID validation, Key redaction, DB path
│   ├── database/
│   │   ├── schema.sql                   # Schema SQLite + FTS5 full-text search
│   │   └── db_manager.py                # WAL connection manager, transaction handler
│   ├── rag/
│   │   ├── document_ingestor.py         # Trích xuất PDF, XLSX, CSV, TXT & chunking
│   │   ├── gemini_embedder.py           # Gọi gemini-embedding-001 (768 chiều, L2 norm)
│   │   └── hybrid_retriever.py          # BM25 (FTS5) + Cosine Vector + RRF Fusion
│   ├── mcp_server/
│   │   ├── server.py                    # FastMCP / MCPServer (4 công cụ trong Allowlist)
│   │   └── mcp_client_bridge.py         # Cầu nối điều phối công cụ an toàn
│   ├── engines/
│   │   ├── market_screener_a.py         # Chức năng A: Sàng lọc ngách 4 tiêu chí
│   │   ├── quote_validator.py           # QuoteCrossValidator kiểm tra số học
│   │   ├── morphos_engine_b.py          # Động cơ MORPHOS xác định (Chi trước - Thu sau)
│   │   └── counterfactual_solver.py     # Bộ giải 4 đòn bẩy phản thực
│   └── ai/
│       ├── gemini_gateway.py            # GeminiProductionGateway (google-genai SDK)
│       ├── schemas.py                   # Pydantic v2 schemas
│       └── prompts.py                   # System prompt 5 bước & trích xuất báo giá
├── frontend/
│   ├── package.json                     # React 18, Vite, Tailwind CSS, Recharts
│   └── src/
│       ├── App.tsx                      # Điều hướng 4 bước công việc
│       ├── types.ts                     # Kiểu dữ liệu TypeScript
│       ├── services/api.ts              # REST client gọi FastAPI
│       └── components/
│           ├── layout/Header.tsx        # 4 trạng thái Gemini badge & nút verify
│           ├── step1_market/            # Data Hub upload, RAG query, Niche radar/bar
│           ├── step2_quote/             # Giao diện chia đôi màn hình, xác nhận từng trường
│           ├── step3_morphos/           # Biểu đồ bước dòng tiền, chi phí vốn ngầm, đòn bẩy
│           └── validation_lab/          # Phòng thử nghiệm 20 ca đối chứng
└── tests/
    ├── test_morphos_20_cases.py         # 20 ca benchmark đối chứng + kiểm tra chi phí vốn ngầm
    ├── test_counterfactual.py           # Kiểm thử 4 đòn bẩy phản thực
    └── test_security_and_mcp.py         # Che mờ key, chặn model cũ, chống prompt injection, MCP
```

---

## 2. Các Ranh giới Kỹ thuật Bắt buộc

1. **SDK Gemini Chính Thức:** Sử dụng SDK mới `google-genai` (`from google import genai`), không sử dụng SDK cũ `google-generativeai`.
2. **Model Cấu Hình Chuẩn:**
   - Generation: `gemini-2.5-flash-lite` (hoặc `gemini-3.5-flash-lite`).
   - Embeddings: `gemini-embedding-001` (768 chiều, chuẩn hóa L2).
   - Tự động chặn và chuyển đổi an toàn các model deprecated (`gemini-2.0-flash`, `gemini-2.0-flash-001`, `gemini-2.0-flash-lite`).
3. **4 Trạng Thái Kết Nối Gemini:**
   - `UNCONFIGURED`: Chưa có key.
   - `KEY_CONFIGURED_UNVERIFIED`: Đã cấu hình key nhưng chưa kiểm tra.
   - `CONNECTION_VERIFIED`: Đã xác thực kết nối thật tới Google AI Studio.
   - `CONNECTION_ERROR`: Lỗi xác thực hoặc hết hạn mức.
4. **Hybrid RAG:** Kết hợp SQLite FTS5 BM25 với Cosine Similarity qua công thức Reciprocal Rank Fusion (RRF):
   $$\text{RRF Score} = \frac{1}{60 + \text{rank}_{\text{BM25}}} + \frac{1}{60 + \text{rank}_{\text{Vector}}}$$
5. **Cơ chế Human-In-The-Loop:** AI trích xuất chỉ trả về `confirmed=False`. Người dùng bắt buộc tích xác nhận từng trường trước khi đưa dữ liệu vào động cơ MORPHOS.
6. **Động cơ MORPHOS Xác Định (VND nguyên đồng):**
   - 100% tính toán trên số nguyên (`int`).
   - Quy tắc Chi trước — Thu sau cùng ngày để phát hiện thâm hụt tức thời.
   - 3 trạng thái kết luận: `DATA_INCOMPLETE`, `REJECTED`, `CONDITIONAL`.
7. **Bộ Giải Phản Thực (Counterfactual Solver):**
   - Đòn bẩy 1: Mức thanh toán Đợt 1 tối đa tại Ngày 0 (`max_day0_payment`).
   - Đòn bẩy 2: Ngày sớm nhất có thể thanh toán Đợt 2 an toàn (`earliest_safe_batch2_day`).
   - Đòn bẩy 3: Dòng tiền thu bổ sung tối thiểu để tránh âm quỹ (`min_required_inflow`).
   - Đòn bẩy 4: Số lượng đặt tối đa doanh nghiệp có thể tự mua bằng vốn hiện có (`max_affordable_qty`).

---

## 3. Hướng Dẫn Cài Đặt & Chạy Hệ Thống

### 3.1. Thiết lập Backend (Python 3.12+)
```powershell
# Kích hoạt virtualenv
.\.venv\Scripts\Activate.ps1

# Cài đặt các gói phụ thuộc từ requirements.txt đã ghim phiên bản
pip install -r requirements.txt

# Cài đặt biến môi trường
Copy-Item .env.example .env
# Điền GEMINI_API_KEY vào .env (nếu có)

# Khởi chạy server FastAPI
python -m uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
```
API Documentation có tại: `http://localhost:8000/docs`

### 3.2. Thiết lập Frontend (React + Vite)
```powershell
cd frontend
npm install
npm run build
# hoặc chạy dev server
npm run dev
```

---

## 4. Kiểm Thử Hệ Thống (Test Suite)

Chạy toàn bộ 30+ bài kiểm thử tự động (bao gồm 20 tình huống đối chứng):
```powershell
python -m unittest discover -s tests -p "test_*.py" -v
```

Kết quả kiểm thử:
- `test_morphos_20_cases.py`: 20/20 benchmark cases ĐẠT 100%. Phép tính chi phí vốn ngầm 364 & 365 ngày khớp tuyệt đối.
- `test_counterfactual.py`: 4/4 đòn bẩy điều chỉnh ĐẠT 100%.
- `test_security_and_mcp.py`: Che mờ key, chặn model cũ, phát hiện prompt injection, đối chiếu số học QuoteCrossValidator, và MCP Allowlist ĐẠT 100%.
