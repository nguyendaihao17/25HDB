# VIETBIZ GENESIS — Greenfield Rebuild

> **Trợ lý AI phân tích cơ hội kinh doanh cho doanh nghiệp thương mại điện tử Việt Nam**  
> **Nguyên tắc bất biến:** *"AI đọc & giải thích — Mã nguồn tính toán — Doanh nghiệp xác nhận."*  
> **Đơn vị tính toán tài chính:** VND nguyên đồng (`int`).

---

## 1. Tổng quan Kiến trúc

```
AE/
├── .env.example                         # Cấu hình mẫu môi trường
├── .gitignore                           # Loại trừ venv, dist, *.db, cache
├── .dockerignore                        # Loại trừ khi đóng gói container
├── Dockerfile                           # Docker container hóa backend (Python 3.12-slim)
├── .github/workflows/test.yml           # CI/CD tự động chạy toàn bộ 118 bài kiểm thử
├── requirements.txt                     # Ghim phiên bản các thư viện chính thức
├── README.md                            # Tài liệu hướng dẫn & nghiệm thu
├── conftest.py                          # Cấu hình Pytest, cô lập DB tạm, bảo toàn DB gốc
├── backend/
│   ├── main.py                          # FastAPI REST API + Middleware + phục vụ SPA
│   ├── config.py                        # Model ID validation, Key redaction, DB path, Limits
│   ├── middleware.py                    # Request-ID tracing & Rate limiting middleware
│   ├── database/
│   │   ├── schema.sql                   # Schema SQLite + FTS5 + Triggers chống sửa/xóa audit
│   │   └── db_manager.py                # Lazy connection manager, snapshot handler
│   ├── rag/
│   │   ├── document_ingestor.py         # Trích xuất PDF, XLSX, CSV, TXT & line chunking an toàn
│   │   ├── gemini_embedder.py           # Embed batch trước transaction, SHA-256 fallback vector
│   │   └── hybrid_retriever.py          # BM25 (FTS5) + Cosine Vector + RRF + Ngưỡng tương đồng
│   ├── mcp_server/
│   │   ├── server.py                    # FastMCP Server (Allowlist 6 công cụ an toàn)
│   │   └── mcp_client_bridge.py         # Cầu nối điều phối công cụ, xác thực quote_id
│   ├── engines/
│   │   ├── market_screener_a.py         # Chức năng A: Sàng lọc ngách 4 tiêu chí
│   │   ├── quote_validator.py           # Bộ tách báo giá tuyến tính chống ReDoS, kiểm tra số học
│   │   ├── morphos_engine_b.py          # Động cơ MORPHOS xác định (Chi trước - Thu sau)
│   │   └── counterfactual_solver.py     # Bộ giải 4 đòn bẩy phản thực hợp nhất công thức thâm hụt
│   └── ai/
│       ├── gemini_gateway.py            # GeminiProductionGateway (google-genai SDK chuẩn)
│       ├── schemas.py                   # Pydantic v2 schemas xác thực chặt chẽ đầu vào
│       └── prompts.py                   # System prompt 5 bước & hướng dẫn bọc dữ liệu
├── frontend/
│   ├── package.json                     # React 18, Vite, Tailwind CSS, Recharts
│   └── src/
│       ├── App.tsx                      # Điều hướng 4 bước công việc
│       ├── types.ts                     # Kiểu dữ liệu TypeScript đồng bộ
│       ├── services/api.ts              # REST client gọi FastAPI, xử lý lỗi an toàn
│       └── components/
│           ├── layout/Header.tsx        # 4 trạng thái Gemini badge & nút verify
│           ├── chat/AiAdvisorChatbox.tsx# Chatbox với 4 huy hiệu trạng thái (DEMO/FALLBACK/LIVE/BLOCKED)
│           ├── step1_market/            # Data Hub upload, RAG query, Evidence Data Label & Provenance
│           ├── step2_quote/             # Giao diện chia đôi màn hình, xác nhận snapshot HITL tại server
│           ├── step3_morphos/           # Biểu đồ bước dòng tiền, chi phí vốn ngầm, đòn bẩy phản thực
│           └── validation_lab/          # Phòng thử nghiệm 20 ca đối chứng
└── tests/
    ├── test_vietbiz_genesis.py          # Kiểm thử tích hợp tổng thể
    ├── test_chat_and_config.py          # Kiểm thử Chat an toàn, lọc ngữ cảnh, che mờ key
    ├── test_counterfactual.py           # Kiểm thử 4 đòn bẩy phản thực thống nhất
    ├── test_database_schema.py          # Kiểm thử Trigger SQLite append-only và khởi tạo lười
    ├── test_hybrid_rag.py               # Kiểm thử RAG cô lập workspace, ngưỡng lọc, citation
    ├── test_morphos_20_cases.py         # 20 ca benchmark đối chứng + kiểm tra chi phí vốn ngầm
    ├── test_quote_parser.py             # Kiểm thử ReDoS < 0.5s, parse VND, tách đơn giá vs trả ngay
    ├── test_rag.py                      # Kiểm thử embedding batch, SHA-256 fallback, reembed
    ├── test_security_and_mcp.py         # Kiểm thử bảo mật endpoint, Allowlist MCP, chống prompt injection
    └── test_phase8_infra.py             # Kiểm thử Request-ID header, Rate Limiting 429 và tệp hạ tầng
```

---

## 2. Các Ranh giới Kỹ thuật Bắt buộc

1. **SDK Gemini Chính Thức:** Sử dụng SDK mới `google-genai` (`from google import genai`), không sử dụng SDK cũ `google-generativeai`.
2. **Model Cấu Hình Chuẩn:**
   - Generation: `gemini-3.5-flash-lite` (mặc định tối ưu độ trễ và triệt tiêu lỗi 404).
   - Embeddings: `gemini-embedding-001` (768 chiều, chuẩn hóa L2).
   - Tự động chặn và chuyển đổi an toàn các model deprecated (`gemini-2.0-flash`, `gemini-2.0-flash-001`, `gemini-2.0-flash-lite`).
3. **4 Trạng Thái Kết Nối Gemini:**
   - `UNCONFIGURED`: Chưa có key.
   - `KEY_CONFIGURED_UNVERIFIED`: Đã cấu hình key nhưng chưa kiểm tra.
   - `CONNECTION_VERIFIED`: Đã xác thực kết nối thật tới Google AI Studio.
   - `CONNECTION_ERROR`: Lỗi xác thực hoặc hết hạn mức.
4. **Hybrid RAG & Cô Lập Workspace:**
   - Kết hợp SQLite FTS5 BM25 với Cosine Similarity qua công thức Reciprocal Rank Fusion (RRF):
     $$\text{RRF Score} = \frac{1}{60 + \text{rank}_{\text{BM25}}} + \frac{1}{60 + \text{rank}_{\text{Vector}}}$$
   - Cô lập theo `workspace_id`. Dữ liệu hạt giống gắn nhãn `global` và `provenance='seed'`.
   - Ngưỡng tương đồng `RAG_COSINE_THRESHOLD = 0.40`. Câu hỏi ngoài ngành (ví dụ: vàng, bitcoin) tự động trả về rỗng, đưa trạng thái về `DATA_INCOMPLETE`.
5. **Cơ chế Human-In-The-Loop (HITL) Server Snapshot:**
   - AI trích xuất chỉ trả về `confirmed=False`.
   - Người dùng bấm nút xác nhận -> gửi `POST /api/quotes/confirm` để server lưu snapshot (`quote_id` + SHA256 hash nội dung).
   - Động cơ MORPHOS và MCP bắt buộc kiểm tra snapshot hợp lệ từ DB trước khi chạy.
6. **Động cơ MORPHOS Xác Định (VND nguyên đồng):**
   - 100% tính toán trên số nguyên (`int`).
   - Quy tắc Chi trước — Thu sau cùng ngày để phát hiện thâm hụt tức thời.
   - Khấu trừ tiền mặt nghiêm ngặt qua lịch thanh toán để tránh tính đôi chi phí.
   - 3 trạng thái kết luận: `DATA_INCOMPLETE`, `REJECTED`, `CONDITIONAL`.
7. **Bộ Giải Phản Thực Thống Nhất (Counterfactual Solver):**
   - Sử dụng chung công thức thâm hụt tối đa (`max_shortfall`) cho Đòn bẩy 2 và Đòn bẩy 3.
   - Đòn bẩy 1: Dòng tiền thu bổ sung tối thiểu để tránh âm quỹ.
   - Đòn bẩy 2: Ngày sớm nhất có thể thanh toán Đợt 2 an toàn (tính theo dòng tiền thu thực tế).
   - Đòn bẩy 3: Mức thanh toán Đợt 1 tối đa tại Ngày 0.
   - Đòn bẩy 4: Số lượng đặt tối đa doanh nghiệp có thể tự mua bằng vốn hiện có.
   - Trạng thái `DATA_INCOMPLETE` trả về `solver_status = "NOT_APPLICABLE"`.
8. **Nhật Ký Kiểm Toán Bất Biến (Immutable Audit Trail):**
   - Trigger SQLite chặn tuyệt đối thao tác `UPDATE` và `DELETE` trên bảng `audit_events`.
   - Cột `seq INTEGER PRIMARY KEY AUTOINCREMENT` bảo đảm tính tuần tự đơn điệu.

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
# Cấu hình Gemini trong .env nếu cần

# Khởi chạy server FastAPI
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
```
API Documentation có tại: `http://localhost:8000/docs`

**Truy cập ứng dụng.** Mở `http://localhost:8000` để vào workspace `default`.
Ứng dụng mở trực tiếp, gồm các báo giá đã lưu trong workspace này. Dùng địa chỉ
loopback khi chạy cục bộ. Nếu triển khai qua mạng, hãy giới hạn quyền truy cập
ở tầng mạng hoặc reverse proxy.

**Quản trị.** Đặt `ADMIN_TOKEN` thành một khóa ngẫu nhiên riêng, tối thiểu 32 ký tự.
Các API cấu hình Gemini, nhật ký và telemetry dùng `X-Admin-Token`.
MCP chạy bằng stdio và đọc workspace `default`.

### 3.2. Chạy với Docker
```bash
# Build Docker image cho Backend
docker build -t vietbiz-genesis-backend:latest .

# Chạy container
docker run -d -p 127.0.0.1:8000:8000 --name vietbiz-api \
  --env-file .env \
  vietbiz-genesis-backend:latest
```

### 3.3. Thiết lập Frontend (React + Vite)
```powershell
cd frontend
npm install
npm run build
# hoặc chạy dev server
npm run dev
```

---

## 4. Kiểm Thử Hệ Thống (Test Suite)

Chạy toàn bộ **118 bài kiểm thử tự động** (kèm 40 subtests) với Pytest:
```powershell
pytest -q
```

### Kết quả kiểm thử (118/118 bài ĐẠT 100%):
- `tests/test_vietbiz_genesis.py`: 6/6 tests passed (Quy trình tích hợp 4 bước chuẩn).
- `tests/test_niche_ai_suggestion.py`: 4/4 tests passed (AI gợi ý ngách từ Data Hub & sàng lọc top 3).
- `tests/test_business_context_and_comparison.py`: 6/6 tests passed (Bối cảnh doanh nghiệp, so sánh đa NCC, trễ đối soát).
- `tests/test_chat_and_config.py`: 16/16 tests passed (Chế độ chat demo không số liệu ảo, lọc injection, quản lý key an toàn).
- `tests/test_counterfactual.py`: 7/7 tests passed (4 đòn bẩy phản thực thống nhất công thức, xử lý an toàn DATA_INCOMPLETE).
- `tests/test_database_schema.py`: 9/9 tests passed (Trigger SQLite chống sửa/xóa audit, khởi tạo lười DBManager).
- `tests/test_hybrid_rag.py`: 4/4 tests passed (Cô lập workspace, BM25 + Vector RRF, ngưỡng liên quan).
- `tests/test_morphos_20_cases.py`: 7/7 tests passed, 20 subtests (20/20 benchmark cases đối chứng ĐẠT 100%, chi phí vốn ngầm 364 & 365 ngày).
- `tests/test_negotiation_strategies.py`: 6/6 tests passed (3 chiến thuật đàm phán, bảo mật số dư, kiểm chứng số học).
- `tests/test_order_options.py`: 5/5 tests passed (Tối ưu số lượng nhập, phân tích độ nhạy, tính phí hoàn COD).
- `tests/test_phase8_infra.py`: 5/5 tests passed (X-Request-ID header, Rate Limiter 429, kiểm tra tệp hạ tầng Docker/CI).
- `tests/test_quote_image_and_clause_risks.py`: 8/8 tests passed (Multimodal OCR ảnh/PDF scan, phát hiện rủi ro điều khoản).
- `tests/test_quote_parser.py`: 7/7 tests passed (Parse tuyến tính ReDoS an toàn < 0.5s, parse VND chuẩn hóa, Zalo tự do).
- `tests/test_rag.py`: 8/8 tests passed (Embedding batch, SHA-256 fallback vector deterministic, lọc câu hỏi ngoài ngành).
- `tests/test_security_and_mcp.py`: 7/7 tests passed (Bảo vệ endpoint cấu hình key, Allowlist MCP, đối chiếu số học).
- `tests/test_stress_matrix.py`: 6/6 tests passed (Stress test ma trận dữ liệu lớn, kiểm thử độ ổn định).
- `tests/test_workspace_access.py`: 7/7 tests passed (Kiểm soát quyền truy cập workspace đa người dùng).

> [!NOTE]
> Mọi bài test đều chạy trên cơ sở dữ liệu tạm thời (`temp_vietbiz.db`). Cơ chế đối chứng tự động trong `conftest.py` đảm bảo tuyệt đối không làm thay đổi số dòng dữ liệu trong cơ sở dữ liệu gốc `data/vietbiz.db`.
