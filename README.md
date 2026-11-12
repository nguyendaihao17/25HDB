# VIETBIZ GENESIS — Trợ lý Phân tích Cơ hội Kinh doanh TMĐT (Gemini-First)

**Dự án:** Cuộc thi AI in Economics 2026 — Vòng 1  
**Đơn vị thực hiện:** Nhóm 25HDB — Trường Đại học Sư phạm Kỹ thuật TP. Hồ Chí Minh (HCMUTE)  
**Nguyên tắc thiết kế bất biến:**  
> *"AI đọc và truy xuất • Mã nguồn thực hiện phép tính (VND nguyên đồng) • Người dùng xác nhận"*

---

## 1. Tầm nhìn & Mục tiêu Sản phẩm

**VIETBIZ GENESIS** hỗ trợ các doanh nghiệp vừa và nhỏ (SME) và nhà bán hàng thương mại điện tử Việt Nam:
1. **Nghiên cứu thị trường có bằng chứng:** Tra cứu số liệu vĩ mô, ngành hàng và đối thủ với nguồn trích dẫn thật (Google Search Grounding hoặc Data Hub nội bộ).
2. **Quản lý & Truy xuất Tài liệu Doanh nghiệp (RAG):** Nạp và lập chỉ mục các tệp văn bản (.txt, .md), bảng tính (.csv, .xlsx) và PDF có lớp chữ (.pdf) với bộ lọc cô lập workspace ở tầng backend.
3. **Soát xét Báo giá (Human-in-the-loop):** AI trích xuất các trường (SKU, MOQ, Đơn giá, Lịch trả) kèm nguyên văn đoạn trích nguồn (`source_snippet`) và luôn gán cờ `confirmed=False` để người dùng kiểm tra trước khi tính toán. Phòng vệ chỉ dẫn độc hại theo OWASP LLM01:2025.
4. **Động cơ Tài chính Xác định MORPHOS (Chức năng B):** Nguồn chân lý tài chính duy nhất. Tính toán dòng tiền trên số nguyên **VND nguyên đồng (`int`)**, áp dụng quy tắc **chi trước - thu sau cùng ngày** để phát hiện mốc thâm hụt tức thời. Trả về đúng 1 trong 3 trạng thái bất biến: `DATA_INCOMPLETE`, `REJECTED`, `CONDITIONAL`.
5. **Biểu đồ Xác định từ Backend:** 100% điểm dữ liệu biểu đồ chuỗi thời gian do backend sinh từ nguồn chính thức (Bộ Công Thương) hoặc động cơ MORPHOS; tuyệt đối không để LLM tự bịa điểm dữ liệu.

---

## 2. Kiến trúc Kỹ thuật

```text
React 18 + TypeScript + Vite + Recharts SPA (Cổng 3000 hoặc /)
        │ HTTPS REST API (/api/v1/...)
        ▼
FastAPI Backend Gateway (Cổng 8000)
   ├── Auth & Tenant Policy (Lọc workspace_id, JWT Bearer, RBAC 4 vai trò)
   ├── Security Layer (Lọc Prompt Injection OWASP LLM01, che PII nhạy cảm)
   ├── Spending Cap Guard (Hạn mức trần chi phí $10/tháng/workspace)
   ├── Gemini Adapter (Official Google GenAI SDK 3.2.0, gemini-3.8-flash, text-embedding-004)
   ├── RAG Vector Store (PostgreSQL + pgvector qua Alembic, SQLite dual fallback)
   ├── MCP Manager (Official MCP SDK 2.3.0 - Báo rõ trạng thái "MCP chưa kết nối")
   ├── Quote Intelligence (Trích xuất kèm đoạn nguồn, cờ confirmed=False)
   └── MORPHOS Engine (100% tất định, VND nguyên đồng, 3 trạng thái chuẩn)
        │
        ▼
PostgreSQL 16 + pgvector (Cổng 5432)
```

---

## 3. Khởi chạy bằng Docker Compose (Khuyên dùng cho Production)

Hệ thống bao gồm đầy đủ cấu hình Docker Compose cho 3 dịch vụ: Frontend (Nginx), Backend (FastAPI), và Database (PostgreSQL 16 + pgvector).

```powershell
# 1. Sao chép biến môi trường
cp .env.example .env

# 2. Khởi động toàn bộ cụm container
docker compose up --build -d
```

Truy cập:
- **Giao diện Web:** `http://localhost:3000` (hoặc `http://localhost:8000`)
- **API Swagger Docs:** `http://localhost:8000/docs`
- **Health & Provider Check:** `http://localhost:8000/health`

---

## 4. Hướng dẫn Cài đặt & Khởi chạy Cục bộ (Local Run)

### Yêu cầu Tiên quyết:
- Python 3.10+ (Đã kiểm thử trên Python 3.14)
- Node.js 18+ (Đã kiểm thử trên Node v24.21.0 & npm 11.19.0)
- Trình duyệt web hiện đại (Chrome, Edge, Firefox)

### Bước 1: Khởi tạo Backend
```powershell
# Tạo môi trường ảo
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# Cài đặt phụ thuộc backend đã ghim phiên bản
pip install -r backend/requirements.txt

# Chạy di chuyển cấu trúc cơ sở dữ liệu (Alembic)
alembic upgrade head
```

### Bước 2: Thiết lập Biến Môi trường
Sao chép tệp `.env.example` thành `.env` và cấu hình:
```env
GEMINI_API_KEY=your_actual_api_key_here
GEMINI_MODEL=gemini-3.8-flash
EMBEDDING_MODEL=text-embedding-004
DATABASE_URL=sqlite:///./vietbiz_data.db
WORKSPACE_SPENDING_CAP_USD=10.00
```
*(Nếu chưa cấu hình `GEMINI_API_KEY`, hệ thống hoạt động ở chế độ an toàn Fallback RAG, không làm gián đoạn việc tải tài liệu và chạy mô phỏng MORPHOS).*

### Bước 3: Khởi tạo Frontend (React + TypeScript + Vite)
```powershell
cd frontend
npm install
npm run build
cd ..
```

### Bước 4: Khởi chạy Máy chủ Backend
```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --reload --port 8000
```

---

## 5. Kiểm thử Tự động Toàn diện (Test Suites)

Toàn bộ hệ thống được bảo vệ bởi 28 bài kiểm thử đơn vị và 20 trường hợp kiểm thử chuẩn (benchmark):

```powershell
# Chạy 28 bài kiểm thử chuyên sâu (Bảo mật, Hợp đồng, MORPHOS, RAG, Endpoints v1)
.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v

# Chạy bộ benchmark 20 kịch bản tính toán dòng tiền MORPHOS
.\.venv\Scripts\python.exe test_vietbiz_genesis.py
```

### Kết quả Kiểm thử:
- **`backend/tests/test_contracts_and_security.py`**: 8/8 bài kiểm tra tiêu chuẩn kiến trúc (che mờ API key, trạng thái unconfigured, cô lập tenant, chống prompt injection, khóa dữ liệu chưa xác nhận, allowlist 6 công cụ, che PII, 5 bước system prompt).
- **`backend/tests/test_morphos_core.py`**: 6/6 bài kiểm tra thuật toán dòng tiền (tình huống chuẩn Mục 4.4, bẫy cùng ngày, vi phạm MOQ, quá hạn báo giá, chặn trường chưa xác nhận).
- **`backend/tests/test_rag_and_analytics.py`**: 6/6 bài kiểm tra RAG (nạp TXT/CSV/PDF text-layer, cô lập workspace, biểu đồ xác định, MCP chưa kết nối).
- **`backend/tests/test_v1_endpoints.py`**: 8/8 bài kiểm tra API v1 (đăng ký/đăng nhập JWT, quản lý workspace, upload đa định dạng, cô lập truy xuất RAG, trích xuất báo giá an toàn, kiểm định MORPHOS, toàn vẹn biểu đồ).
- **Tổng cộng: 28/28 Unit Tests Passed (100% OK).**

---

## 6. Giới hạn Phạm vi Mô hình (MVP Model Boundaries)

Để đảm bảo tính chính xác và an toàn tuyệt đối, phiên bản MVP xác định rõ các ranh giới:
1. **Phạm vi mua sắm:** 1 SKU, 1 nhà cung cấp duy nhất cho mỗi kế hoạch.
2. **Nhóm mua chung:** Áp dụng cho nhóm từ 2 đến 6 doanh nghiệp cùng ngành.
3. **Tiền tệ:** 100% dòng tiền tính bằng số nguyên VND (`int`).
4. **Quy tắc cùng ngày:** Ưu tiên thanh toán dòng tiền ra trước khi ghi nhận dòng tiền vào cùng ngày.
5. **Trích xuất văn bản:** Chỉ trích xuất từ **lớp chữ (text-layer)** của tài liệu TXT, CSV, PDF, XLSX. Chưa hỗ trợ OCR quét hình ảnh/scan trong phiên bản này.
6. **Xác nhận con người:** Báo giá trích xuất bắt buộc phải được người dùng tick xác nhận trước khi đưa vào mô hình tài chính.
