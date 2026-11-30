# KIẾN TRÚC HỆ THỐNG VIETBIZ GENESIS (Gemini-First Architecture)

## 1. Sơ đồ Kiến trúc Tổng thể

```text
+-----------------------------------------------------------------------------------+
|                           Trình duyệt Người dùng (Client)                         |
|   React 18 / TypeScript SPA — Giao diện Nghiệp vụ (Desktop 1440px / Mobile 390px) |
|   * Không lưu API Key  * Hiển thị đoạn trích nguồn  * Checkbox duyệt từng trường |
|   * Huy hiệu trạng thái Gemini (DEMO / FALLBACK / GEMINI LIVE / BLOCKED)          |
|   * Phân loại chứng cứ (Data Label: actual/assumption/synthetic/AI-derived)       |
+------------------------------------------+----------------------------------------+
                                           | HTTPS / REST / X-Request-ID
                                           v
+-----------------------------------------------------------------------------------+
|                         FastAPI Backend Application Gateway                       |
|   ├── Request-ID & Correlation Tracing (X-Request-ID gắn trên từng lượt gọi)      |
|   ├── Rate Limiting Middleware (Upload: 10/min, Extract: 20/min, Chat: 30/min)   |
|   ├── Security Layer (Phát hiện Prompt Injection OWASP LLM01, Redact Key an toàn) |
|   ├── HITL Confirmation Snapshot Store (quote_id + SHA256 snapshot tại server)    |
|   └── Audit Logger (Append-only SQLite Trigger, Auto-increment Seq, Actor chuẩn)  |
+--------+------------------+-----------------------+-------------------+-----------+
         |                  |                       |                   |
         v                  v                       v                   v
+-----------------+ +-------------------+ +-------------------+ +-------------------+
| Gemini Adapter  | | Data Hub Service  | | Quote Service     | | MORPHOS Engine    |
| (Official SDK)  | |                   | |                   | | (Deterministic)   |
| - gemini-2.5-fl | | - SQLite (Dev/WAL)| | - Rule-based &    | | - Tính VND        |
| - Structured Out| | - Multi-tenant    | |   ReDoS Safe      | |   nguyên đồng     |
| - Safe Fallback | |   workspace_id    | |   Line Parser     | | - Chi trước - Thu |
| - 6 Allowlist   | | - Provenance:     | | - Tách Đơn giá vs | |   sau cùng ngày   |
|   Tools (MCP)   | |   seed/upload     | |   Giá trả ngay    | | - 3 Trạng thái bất|
| - CircuitBreaker| | - Hybrid RAG:     | | - Server Snapshot | |   biến: INCOMPLETE|
|   & Retry       | |   BM25 + Cosine   | |   Confirmation    | |   REJECTED/COND.  |
+--------+--------+ +---------+---------+ +---------+---------+ +---------+---------+
         |                    |                     |                     |
         v                    v                     v                     v
   Google Gemini API    Local/Cloud DB         Storage Tệp         Chân lý Tài chính
  (Backend call only)  (Tenant Isolated)     (Private Encrypted)  (100% Khớp 20 ca)
```

## 2. Giới hạn Nghiệp vụ & Ranh giới Mô hình (Model Boundaries)
Để tránh quảng bá sai sự thật hoặc vượt quá năng lực đã được kiểm chứng, hệ thống thiết lập các giới hạn cứng trong phiên bản hiện hành:

| Thông số / Phạm vi | Giới hạn Thiết kế | Trạng thái Nghiệp vụ |
|---|---|---|
| **Số lượng SKU trong 1 phương án** | Tối đa **1 SKU** | Hỗ trợ chính thức (Không cho phép gộp nhiều SKU trong 1 kịch bản mua) |
| **Quy mô Doanh nghiệp Mua chung** | **2 – 6 Doanh nghiệp** | Mô hình hóa liên minh mua sỉ |
| **Số lượng Nhà cung cấp mỗi phương án** | Tối đa **1 Nhà cung cấp** | 1 NCC được chọn duyệt trong 1 liên minh |
| **Số lượng Nhà cung cấp so sánh** | Tối đa **10 Nhà cung cấp** | Kho dữ liệu so sánh song song |
| **Số lượng Báo giá quản lý** | Tối đa **30 Báo giá** | Hạn mức tải lên và trích xuất |
| **Cơ chế thanh toán** | Forge (Thanh toán ngay) / Repair (2 đợt nhập tay) | Đã kiểm chứng 100% qua bộ 20 ca |
| **Giao hàng chia đợt** | **CHƯA HỖ TRỢ** | Không được cam kết với người dùng |
| **Xác minh pháp lý nhà cung cấp** | **CHƯA HỖ TRỢ** | Người dùng tự chịu trách nhiệm thẩm định đối tác |
| **Thanh toán hộ / ký quỹ NCC** | **CHƯA HỖ TRỢ** | Không giữ tiền, không phát hành cam kết thanh toán thay doanh nghiệp |
| **Phân quyền kế toán – mua hàng** | **Gói Scale** | Free/Pro dùng workspace cá nhân; Scale mở RBAC theo phòng ban |
| **Xử lý OCR quét ảnh & PDF scan** | **ĐÃ HỖ TRỢ CHÍNH THỨC** | Hỗ trợ PNG, JPG, JPEG và PDF scan (`total_chars == 0`) qua Gemini Multimodal OCR (`backend/rag/document_ingestor.py`) |

## 3. Ranh giới Bất biến giữa AI và Động cơ Tài chính

1. **AI (Gemini):**
   - Đọc và trích xuất dữ liệu thô.
   - Trả về JSON theo schema cố định kèm `source_snippet` (đoạn trích dẫn gốc trong văn bản).
   - Mọi trường dữ liệu do AI trả về đều mang cờ `confirmed: false`.
   - Tìm kiếm bằng chứng thị trường có nguồn (Search Grounding), hiển thị rõ `source_url`, `page_number`, và `data_label`.
   - Giải thích điều kiện cần xác minh hoặc lý do thâm hụt tiền.
   - **CẤM:** Không được tính toán số tiền, không được tự suy diễn doanh thu, không tự động duyệt trạng thái khả thi.

2. **MORPHOS (Mã nguồn Python / Động cơ Toán học):**
   - Tiếp nhận dữ liệu đã được người dùng xác nhận (`confirmed: true`) thông qua snapshot server (`POST /api/quotes/confirm`).
   - Đơn vị tính: `int` (VND nguyên đồng), không dùng số thực để tránh sai số dấu phẩy động.
   - Quy tắc thời gian: Trong cùng 1 ngày, các khoản **CHI** phải được khấu trừ trước khi cộng các khoản **THU** để phát hiện đúng mốc thâm hụt tức thời.
   - Trừ tiền mặt nghiêm ngặt qua `payment_schedule` nhằm tránh tính đôi chi phí vận chuyển/thuế.
   - Trả về đúng 1 trong 3 trạng thái bất biến:
     - `DATA_INCOMPLETE`: Thiếu trường dữ liệu hoặc chưa xác nhận snapshot khớp hash.
     - `REJECTED`: Âm quỹ tiền mặt hoặc vi phạm MOQ/thời hạn báo giá hoặc lệch tổng tiến độ thanh toán.
     - `CONDITIONAL`: Khả thi với các điều kiện giả định được liệt kê minh bạch.

## 4. Cơ chế Bảo mật, HITL Server Snapshot & Rate Limiting

- **Quản lý Khóa API Runtime:** Endpoint `/api/ai/configure-key` không bao giờ ghi đè `.env`, bắt buộc xác thực qua header `X-Admin-Token`. Khóa được che mờ động (chỉ giữ 4 ký tự đầu và 4 ký tự cuối, các mẫu dài chung đều được thay bằng `***REDACTED_KEY***`).
- **Phòng chống ReDoS:** Bộ tách báo giá `extract_quote_fields_rule_based` xử lý từng dòng tuần tự không sử dụng regex lồng `[^:]*`, giới hạn tải đầu vào $\le 20.000$ ký tự, đảm bảo chuỗi bệnh lý 4KB được xử lý trong $< 0.5$ giây.
- **Server Snapshot HITL:** Việc phê duyệt báo giá diễn ra tại server qua `POST /api/quotes/confirm`. Server tính toán `SHA256` của nội dung báo giá và lưu snapshot vào bảng `confirmed_quotes`. Động cơ MORPHOS và MCP tool bắt buộc đối chiếu `quote_id` và mã băm với DB; nếu không khớp, hệ thống trả ngay `DATA_INCOMPLETE`.
- **Phản thực Hợp nhất:** Đòn bẩy 2 và 3 áp dụng thống nhất công thức thiếu hụt lũy kế lớn nhất (`max_shortfall`). Đòn bẩy 1 đề xuất ngày dựa trên mô phỏng dòng thu thực tế; nếu không đủ sẽ thông báo "không đủ khoản thu" thay vì đưa ra ngày giả định vô căn cứ.
- **Rate Limiting:** Sử dụng Middleware cửa sổ trượt (Sliding Window) giới hạn:
  - `/api/rag/upload`: Tối đa 10 requests / 60 giây.
  - `/api/quotes/extract`: Tối đa 20 requests / 60 giây.
  - `/api/ai/chat`: Tối đa 30 requests / 60 giây.
  - Khi vượt ngưỡng, hệ thống trả về mã trạng thái `429 Too Many Requests` kèm header `Retry-After`.

## 5. Dữ liệu & Tìm kiếm Lai (Hybrid RAG)

- **Cô lập Đa Workspace:** Bảng `market_chunks` lưu trữ `workspace_id`, `provenance` (`seed` | `user_upload`), `page_number`, và `embedding_model`. Mọi truy vấn chỉ quét trong workspace hiện tại và dữ liệu toàn cục `global`.
- **Embedding Nhất quán:** Sử dụng hàm băm ổn định `hashlib.sha256` cho vector fallback thay thế hàm `hash()` không ổn định giữa các tiến trình. Chỉ tính toán tương đồng cosine giữa các vector cùng model embedding.
- **Lọc Nhiễu Ngưỡng cao:** Kết hợp điểm BM25 và Vector Cosine qua RRF với ngưỡng liên quan (`RAG_COSINE_THRESHOLD = 0.40`) và bộ lọc chồng lấn từ khóa. Các truy vấn không liên quan (ví dụ: "giá vàng bitcoin") trả về rỗng, kích hoạt trạng thái an toàn `DATA_INCOMPLETE`.

## 6. Audit Trail Bất biến (Immutable Audit Log)

- Bảng `audit_events` được bảo vệ bằng Trigger SQLite (`audit_events_no_update` và `audit_events_no_delete`) phát sinh ngoại lệ `RAISE(ABORT, 'Audit log is append-only')` khi có bất kỳ thao tác sửa/xóa nào.
- Trình tự sự kiện được đảm bảo tuần tự nhờ cột khóa chính tự tăng `seq INTEGER PRIMARY KEY AUTOINCREMENT`.
- Kết nối DB theo cơ chế khởi tạo lười (Lazy initialization), không tạo side-effect khi import module. Toàn bộ test suite chạy trên DB tạm trong bộ nhớ/thư mục tạm và kiểm tra đối chứng tự động tính bất biến của `data/vietbiz.db`.

## 7. Phễu Gói & Lộ trình Scale

| Giai đoạn | Kiến trúc | Phạm vi |
|---|---|---|
| **Free** | SQLite + engine tất định | Tối đa 2 kịch bản/tháng, 1 workspace, mô phỏng đơn lẻ |
| **Pro Shop** | SQLite + Gemini G2.1 | OCR đa ảnh/PDF, Auto-Project 365 ngày, so sánh NCC, Plan vs Actual |
| **Scale / Enterprise** | Postgres + pgvector + RBAC | Đa gian hàng, đa SKU, kế toán – mua hàng, API ERP/POS |

Thứ tự sản phẩm: (**1**) SQLite + CSV đã kiểm chứng lõi toán học, (**2**) Postgres/pgvector khi cần tenant và RAG quy mô, (**3**) PayOS/VNPay/VietQR/SePay, (**4**) Shopee/TikTok Seller API và KiotViet/Sapo, (**5**) dịch vụ tài chính/thanh toán hộ chỉ sau khi có hợp đồng đối tác, quy trình KYC/AML và bút toán kiểm toán.

## 8. Triển khai & Kiểm thử Tự động

- **Docker Container:** Dockerfile tối ưu trên nền `python:3.12-slim`, tích hợp healthcheck endpoint `/api/ai/health`.
- **CI/CD:** GitHub Actions workflow `.github/workflows/test.yml` tự động kiểm thử toàn bộ test suite mỗi lần push/pull request.
- **Quy mô Kiểm thử:** 67 ca kiểm thử tự động đạt 100% tỷ lệ pass.
