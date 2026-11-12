# VIETBIZ GENESIS — Trợ lý Phân tích Cơ hội Kinh doanh TMĐT (Gemini-First)

**Dự án:** Cuộc thi AI in Economics 2026 — Vòng 1  
**Đơn vị thực hiện:** Nhóm 25HDB — Trường Đại học Sư phạm Kỹ thuật TP. Hồ Chí Minh (HCMUTE)  
**Nguyên tắc thiết kế bất biến:**  
> *"AI đọc và truy xuất • Mã nguồn thực hiện phép tính (VND nguyên đồng) • Người dùng xác nhận"*

---

## 1. Tầm nhìn & Mục tiêu Sản phẩm

**VIETBIZ GENESIS** hỗ trợ các doanh nghiệp vừa và nhỏ (SME) và nhà bán hàng thương mại điện tử Việt Nam:
1. **Nghiên cứu thị trường có bằng chứng:** Tra cứu số liệu vĩ mô, ngành hàng và đối thủ với nguồn trích dẫn thật (Google Search Grounding hoặc Data Hub nội bộ).
2. **Quản lý & Truy xuất Tài liệu Doanh nghiệp (RAG):** Nạp và lập chỉ mục các tệp văn bản (.txt, .md), bảng tính (.csv) và PDF có lớp chữ (.pdf) với bộ lọc cô lập workspace ở tầng backend.
3. **Soát xét Báo giá (Human-in-the-loop):** AI trích xuất các trường (SKU, MOQ, Đơn giá, Lịch trả) kèm nguyên văn đoạn trích nguồn (`source_snippet`) và luôn gán cờ `confirmed=False` để người dùng kiểm tra trước khi tính toán. Phòng vệ chỉ dẫn độc hại theo OWASP LLM01:2025.
4. **Động cơ Tài chính Xác định MORPHOS (Chức năng B):** Nguồn chân lý tài chính duy nhất. Tính toán dòng tiền trên số nguyên **VND nguyên đồng (`int`)**, áp dụng quy tắc **chi trước - thu sau cùng ngày** để phát hiện mốc thâm hụt tức thời. Trả về đúng 1 trong 3 trạng thái bất biến: `DATA_INCOMPLETE`, `REJECTED`, `CONDITIONAL`.
5. **Biểu đồ Xác định từ Backend:** 100% điểm dữ liệu biểu đồ chuỗi thời gian do backend sinh từ nguồn chính thức (Bộ Công Thương) hoặc động cơ MORPHOS; tuyệt đối không để LLM tự bịa điểm dữ liệu.

---

## 2. Kiến trúc Kỹ thuật

```text
React / TypeScript SPA (Giao diện web trực quan tại /)
        │ HTTPS REST API (/api/v1/...)
        ▼
FastAPI Backend Gateway
   ├── Auth & Tenant Policy (Lọc workspace_id, RBAC 4 vai trò)
   ├── Security Layer (Lọc Prompt Injection OWASP LLM01, che PII nhạy cảm)
   ├── Spending Cap Guard (Hạn mức trần chi phí $10/tháng/workspace)
   ├── Gemini Adapter (Official Google GenAI SDK, gemini-3.8-flash, text-embedding-004)
   ├── RAG Vector Store (SQLite, chia đoạn, tính Cosine Similarity)
   ├── MCP Manager (Model Context Protocol - Báo rõ trạng thái "MCP chưa kết nối")
   ├── Quote Intelligence (Trích xuất kèm đoạn nguồn, cờ confirmed=False)
   └── MORPHOS Engine (100% tất định, VND nguyên đồng, 3 trạng thái chuẩn)
```

---

## 3. Hướng dẫn Cài đặt & Khởi chạy Cục bộ (Local Run)

### Yêu cầu Tiên quyết:
- Python 3.10+ (Đã kiểm thử trên Python 3.14)
- Trình duyệt web hiện đại (Chrome, Edge, Firefox)

### Bước 1: Thiết lập Môi trường Ảo & Cài đặt Thư viện
```powershell
# Tạo môi trường ảo (nếu chưa có)
python -m venv .venv

# Kích hoạt môi trường ảo
.\.venv\Scripts\Activate.ps1

# Cài đặt các thư viện phụ thuộc
pip install fastapi uvicorn pydantic google-genai pypdf python-multipart requests
```

### Bước 2: Thiết lập Biến Môi trường
Sao chép tệp `.env.example` thành `.env`:
```powershell
cp .env.example .env
```
Mở `.env` và điền `GEMINI_API_KEY` của bạn (được cấp từ Google AI Studio):
```env
GEMINI_API_KEY=your_actual_api_key_here
GEMINI_MODEL_ID=gemini-3.8-flash
GEMINI_EMBEDDING_MODEL_ID=text-embedding-004
WORKSPACE_SPENDING_CAP_USD=10.00
```
*(Lưu ý: Nếu chưa có key hoặc chạy offline, hệ thống tự động kích hoạt chế độ Rule-assisted & Fallback an toàn, cho phép nạp tài liệu và chạy 100% tính toán MORPHOS bình thường).*

### Bước 3: Khởi chạy Máy chủ Backend & Giao diện Web
```powershell
uvicorn backend.app.main:app --reload --port 8000
```
Truy cập ứng dụng tại:
- **Giao diện Web Trực quan:** [http://localhost:8000/](http://localhost:8000/)
- **Tài liệu API Swagger:** [http://localhost:8000/docs](http://localhost:8000/docs)
- **Kiểm tra Sức khỏe Hệ thống:** [http://localhost:8000/health](http://localhost:8000/health)

---

## 4. Chạy Kiểm thử Tự động (Automated Test Suites)

Hệ thống bao gồm 3 bộ kiểm thử toàn diện với **20 bài test** đạt chuẩn 100%:
```powershell
# Chạy toàn bộ 20 bài kiểm thử backend
python -m unittest discover -s backend/tests -v

# Chạy kiểm thử đối chứng 20 tình huống nghiệp vụ gốc
python -m unittest test_vietbiz_genesis.py
```

### Kết quả Kiểm thử Nghiệm thu:
1. `backend/tests/test_contracts_and_security.py` (8 tests):
   - Che mờ API key tuyệt đối (`get_masked_key()`).
   - Phân biệt 5 trạng thái provider rõ ràng.
   - Cô lập tenant giữa các workspace.
   - Phòng vệ Prompt Injection (*OWASP LLM01*).
   - Chặn trường chưa duyệt không cho đi vào MORPHOS.
   - Ép buộc Allowlist 6 công cụ (từ chối lệnh hệ thống/giao dịch).
   - Che mờ PII nhạy cảm (SĐT, STK, email).
   - Bảo toàn cấu trúc 5 bước của System Prompt v0.2.
2. `backend/tests/test_morphos_core.py` (6 tests):
   - Đạt 100% trên các ca đối chứng tiền mặt, MOQ, hiệu lực báo giá, và bẫy chi trước - thu sau cùng ngày.
3. `backend/tests/test_rag_and_analytics.py` (6 tests):
   - Ingestion và chia đoạn tệp TXT, CSV, PDF có text layer.
   - Cô lập truy xuất RAG theo workspace.
   - Trả về `DATA_INCOMPLETE` khi không có bằng chứng đủ dùng.
   - Báo "MCP chưa kết nối" trung thực khi chưa cấu hình server MCP ngoài.
   - Toàn vẹn cấu trúc biểu đồ xác định và dữ liệu chuỗi thời gian.

---

## 5. Giới hạn Hiện hành & Cam kết Trách nhiệm

1. **Phạm vi mô hình:** Hỗ trợ 1 SKU, 2–6 doanh nghiệp mua chung, tối đa 1 nhà cung cấp trong mỗi phương án. Chưa hỗ trợ chia đợt giao hàng hay gộp nhiều SKU.
2. **Xử lý PDF:** Chỉ hỗ trợ tệp PDF có lớp ký tự số hóa (text layer). Tệp PDF scan hoặc ảnh thuần túy chưa được hỗ trợ OCR trong phiên bản này.
3. **Cô lập Workspace:** Phiên bản MVP hiện tại chạy cục bộ một người dùng / đơn workspace (`default_workspace`). Chưa có phân quyền đăng nhập đa doanh nghiệp thực tế trên production.
4. **Trách nhiệm Quyết định:** AI chỉ đóng vai trò trợ lý đọc hiểu và truy xuất. Doanh nghiệp tự chịu trách nhiệm về tính chính xác của dữ liệu đầu vào và quyết định kinh doanh cuối cùng.
