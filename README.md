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
├── .github/workflows/test.yml           # CI/CD tự động chạy bộ kiểm thử Pytest
├── requirements.txt                     # Ghim phiên bản các thư viện chính thức
├── README.md                            # Tài liệu hướng dẫn & nghiệm thu
├── conftest.py                          # Cấu hình Pytest, cô lập DB tạm, bảo toàn DB gốc
├── backend/
│   ├── main.py                          # FastAPI REST API + Middleware + phục vụ SPA
│   ├── auth.py                           # Xác minh Supabase JWT, membership và role workspace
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
│   │   ├── counterfactual_solver.py     # Bộ giải 4 đòn bẩy phản thực hợp nhất công thức thâm hụt
│   │   └── copilot_agent.py             # AI chọn công cụ; công cụ chỉ dùng dữ liệu workspace đã lưu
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
│           ├── chat/AiAdvisorChatbox.tsx# Chatbox cố vấn có công cụ phân tích được AI lựa chọn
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
7. **Radar Sinh tồn dựa trên giả định do doanh nghiệp khai báo:**
   - Bối cảnh tài chính lưu khoản thu dự kiến, chi phí vận hành lặp theo chu kỳ 30 ngày và lịch thanh toán nhà cung cấp.
   - Khoản thu Ngày 0 được ghi vào số dư đầu kỳ của Runway; khoản thu CSV/XLSX nhận diện VND/CNY theo mã tiền tệ, không suy đoán theo độ lớn số tiền.
   - Mỗi lần nhập hoặc gửi tối đa 100 khoản thu; file vượt giới hạn cần được chia nhỏ.
   - Không tự chèn khoản chi mẫu vào phép tính; chỉ dùng dữ liệu mẫu khi người dùng chủ động nạp preset `SYNTHETIC`.
   - Chưa đủ cả khoản thu lẫn khoản chi thì không chạy Runway, ma trận cú sốc hoặc đòn bẩy.
   - True Margin cho phép nhập chi phí thực tế trên mỗi đơn hoàn; mức 15.000 VND mặc định chỉ là giả định ban đầu.
8. **Bộ Giải Phản Thực Thống Nhất (Counterfactual Solver):**
   - Sử dụng chung công thức thâm hụt tối đa (`max_shortfall`) cho Đòn bẩy 2 và Đòn bẩy 3.
   - Đòn bẩy 1: Dòng tiền thu bổ sung tối thiểu để tránh âm quỹ.
   - Đòn bẩy 2: Ngày sớm nhất có thể thanh toán Đợt 2 an toàn (tính theo dòng tiền thu thực tế).
   - Đòn bẩy 3: Mức thanh toán Đợt 1 tối đa tại Ngày 0.
   - Đòn bẩy 4: Số lượng đặt tối đa doanh nghiệp có thể tự mua bằng vốn hiện có.
   - Trạng thái `DATA_INCOMPLETE` trả về `solver_status = "NOT_APPLICABLE"`.
9. **Nhật Ký Kiểm Toán Bất Biến (Immutable Audit Trail):**
   - Trigger SQLite chặn tuyệt đối thao tác `UPDATE` và `DELETE` trên bảng `audit_events`.
   - Cột `seq INTEGER PRIMARY KEY AUTOINCREMENT` bảo đảm tính tuần tự đơn điệu.
10. **AI Chatbox có dùng công cụ phân tích:**
   - Khi Gemini hoạt động, mô hình chọn công cụ runway/cú sốc theo ý định hội thoại; backend mới là nơi thực thi phép tính.
   - Công cụ chỉ lấy bối cảnh đã lưu trong workspace; thiếu dữ liệu hoặc thiếu mức cú sốc thì không tự điền giá trị mẫu.
   - Khi Gemini chưa cấu hình, chat chuyển sang chế độ ngoại tuyến và không tự chạy các công cụ AI.
   - Phản hồi gắn nhãn **AI soạn nháp**; backend đối chiếu số liệu với nội dung người dùng, ngữ cảnh đã lọc và kết quả công cụ, rồi chặn bản nháp có số chưa đối chiếu.
   - Nhật ký hỏi–đáp được lưu theo workspace trong SQLite của backend; thành viên có quyền ghi mới được xóa nhật ký chung.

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

**Triển khai production.** Production luôn bắt buộc xác thực Supabase, kể cả khi
`SUPABASE_AUTH_REQUIRED=false` được cấu hình nhầm. Hãy đặt `SUPABASE_URL` và
`APP_ENV=production`; không mở backend ra mạng công cộng trước khi xác minh luồng
đăng nhập, membership và HTTPS/reverse proxy.

### 3.2. Chạy với Docker
```bash
# Sao chép .env.example thành .env, sau đó cấu hình SUPABASE_URL,
# VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY (publishable/anon key).
docker compose up --build -d

# Xem trạng thái và log
docker compose ps
docker compose logs -f api
```
Ứng dụng mở tại `http://127.0.0.1:8080`; API chỉ bind vào loopback
`127.0.0.1:8000`. Compose bật xác thực production và gắn database vào named
volume `vietbiz-genesis-data`, nên dữ liệu còn nguyên khi thay container. Không
dùng `docker compose down -v` trừ khi chủ động xóa dữ liệu; cần sao lưu volume
định kỳ. Healthcheck của container dùng `/healthz`, không gọi dịch vụ Gemini.

#### Sao lưu và khôi phục SQLite

Backup có kiểm tra `integrity_check`, đọc nhất quán cả WAL và không ghi đè file
backup đã tồn tại. Chọn tên file mới cho mỗi lần sao lưu:

```powershell
docker compose exec -T api python scripts/sqlite_backup.py backup `
  --source /app/data/vietbiz.db `
  --destination /app/backups/vietbiz-backup-20261125T214900Z.sqlite
```

Khôi phục cần dừng API trước. Nếu database đích đã tồn tại, `--overwrite` sẽ
được yêu cầu và công cụ tự tạo bản an toàn của database cũ trước khi thay thế:

```powershell
docker compose stop api
docker compose run --rm --no-deps api python scripts/sqlite_backup.py restore `
  --backup /app/backups/vietbiz-backup-20261125T214900Z.sqlite `
  --target /app/data/vietbiz.db --overwrite
docker compose up -d api web
```

Các file trong `backups/` chứa dữ liệu SQLite chưa mã hóa. Giới hạn quyền truy
cập và mã hóa trước khi sao chép ra khỏi máy; công cụ hiện chưa tự lập lịch,
đẩy backup off-site hay xóa backup cũ.

#### Kiểm tra staging

```powershell
$env:STAGING_API_BASE_URL = "https://staging.example.com"
# Nếu tài khoản có nhiều workspace, chọn workspace cần kiểm tra:
$env:STAGING_WORKSPACE_ID = "workspace-id"
python scripts/staging_smoke_check.py
```

Script kiểm tra liveness, xác nhận API từ chối truy cập ẩn danh và hỏi token
Supabase không hiển thị trên màn hình để thử quyền truy cập đã đăng nhập. Token
chỉ được dùng trong tiến trình kiểm tra, không ghi vào log. `STAGING_WORKSPACE_ID`
là tùy chọn; cần đặt khi access token có nhiều membership.

### 3.3. Thiết lập Frontend (React + Vite)
```powershell
cd frontend
npm ci
npm run build
# hoặc chạy dev server
npm run dev
```

---

## 4. Kiểm Thử Hệ Thống (Test Suite)

Chạy toàn bộ bài kiểm thử tự động với Pytest:
```powershell
pytest -q
```

### Kết quả kiểm thử gần nhất (185 bài đạt, 40 subtests):
- `tests/test_vietbiz_genesis.py`: 6/6 tests passed (Quy trình tích hợp 4 bước chuẩn).
- `tests/test_niche_ai_suggestion.py`: 4/4 tests passed (AI gợi ý ngách từ Data Hub & sàng lọc top 3).
- `tests/test_business_context_and_comparison.py`: 8/8 tests passed (Bối cảnh doanh nghiệp, lịch thu/chi runway, so sánh đa NCC).
- `tests/test_chat_and_config.py`: 16/16 tests passed (Chế độ chat demo không số liệu ảo, lọc injection, quản lý key an toàn).
- `tests/test_counterfactual.py`: 7/7 tests passed (4 đòn bẩy phản thực thống nhất công thức, xử lý an toàn DATA_INCOMPLETE).
- `tests/test_database_schema.py`: 11/11 tests passed (Trigger SQLite chống sửa/xóa audit, migration và lỗi khởi tạo).
- `tests/test_financial_corrections.py`: 9/9 tests passed (VND/CNY, định dạng `15.000`, khoản thu ngày 0, giới hạn đầu vào).
- `tests/test_hybrid_rag.py`: 4/4 tests passed (Cô lập workspace, BM25 + Vector RRF, ngưỡng liên quan).
- `tests/test_morphos_20_cases.py`: 7/7 tests passed, 20 subtests (20/20 benchmark cases đối chứng ĐẠT 100%, chi phí vốn ngầm 364 & 365 ngày).
- `tests/test_negotiation_strategies.py`: 6/6 tests passed (3 chiến thuật đàm phán, bảo mật số dư, kiểm chứng số học).
- `tests/test_order_options.py`: 5/5 tests passed (Tối ưu số lượng nhập, phân tích độ nhạy, tính phí hoàn COD).
- `tests/test_phase8_infra.py`: 6/6 tests passed (X-Request-ID header, Rate Limiter 429, kiểm tra tệp hạ tầng Docker/CI).
- `tests/test_quote_image_and_clause_risks.py`: 8/8 tests passed (Multimodal OCR ảnh/PDF scan, phát hiện rủi ro điều khoản).
- `tests/test_quote_parser.py`: 7/7 tests passed (Parse tuyến tính ReDoS an toàn < 0.5s, parse VND chuẩn hóa, Zalo tự do).
- `tests/test_rag.py`: 8/8 tests passed (Embedding batch, SHA-256 fallback vector deterministic, lọc câu hỏi ngoài ngành).
- `tests/test_security_and_mcp.py`: 7/7 tests passed (Bảo vệ endpoint cấu hình key, Allowlist MCP, đối chiếu số học).
- `tests/test_supabase_auth.py`: 8/8 tests passed (JWT issuer/audience, workspace membership, production auth và local mode).
- `tests/test_stress_matrix.py`: 6/6 tests passed (Stress test ma trận dữ liệu lớn, kiểm thử độ ổn định).
- `tests/test_survival_context.py`: 2/2 tests passed (Lịch nhắc chỉ hiện thu/chi đã khai báo, không sinh dữ liệu mẫu).
- `tests/test_true_margin_calculator.py`: 1/1 tests passed (Chi phí hoàn thực tế được tính theo tỷ lệ hoàn).
- `tests/test_workspace_access.py`: 7/7 tests passed (Kiểm soát quyền truy cập workspace đa người dùng).

> [!NOTE]
> Mọi bài test đều chạy trên cơ sở dữ liệu tạm thời (`temp_vietbiz.db`). Cơ chế đối chứng tự động trong `conftest.py` đảm bảo tuyệt đối không làm thay đổi số dòng dữ liệu trong cơ sở dữ liệu gốc `data/vietbiz.db`.
>
> Supabase Auth/membership đã có nền tảng tích hợp; dữ liệu ứng dụng và RAG hiện vẫn lưu trên SQLite/FTS5. Xem [hướng dẫn thiết lập Supabase](docs/supabase-auth-setup.md); chưa được xem đây là triển khai PostgreSQL production hoàn chỉnh.
