# KIẾN TRÚC HỆ THỐNG VIETBIZ GENESIS (Gemini-First Architecture)

## 1. Sơ đồ Kiến trúc Tổng thể

```text
+-----------------------------------------------------------------------------------+
|                           Trình duyệt Người dùng (Client)                         |
|   React 18 / TypeScript SPA — Giao diện Nghiệp vụ (Desktop 1440px / Mobile 390px) |
|   * Không lưu API Key  * Hiển thị đoạn trích nguồn  * Checkbox duyệt từng trường |
+------------------------------------------+----------------------------------------+
                                           | HTTPS / Session / JWT Bearer
                                           v
+-----------------------------------------------------------------------------------+
|                         FastAPI Backend Application Gateway                       |
|   ├── Auth & Tenant Policy (Xác thực, kiểm tra workspace_id, RBAC 4 vai trò)      |
|   ├── Spending Cap & Quota Guard (Hard limit chi phí, rate-limit theo workspace)   |
|   ├── Security Layer (Phát hiện Prompt Injection OWASP LLM01, PII Masking)        |
|   └── Audit Logger (Lưu snapshot: model, prompt_ver, schema, token, latency)      |
+--------+------------------+-----------------------+-------------------+-----------+
         |                  |                       |                   |
         v                  v                       v                   v
+-----------------+ +-------------------+ +-------------------+ +-------------------+
| Gemini Adapter  | | Data Hub Service  | | Quote Service     | | MORPHOS Engine    |
| (Official SDK)  | |                   | |                   | | (Deterministic)   |
| - gemini-3.8-fl | | - SQLite (Dev)    | | - Parser văn bản/ | | - Tính VND        |
| - Structured Out| | - PostgreSQL(Prod)| |   PDF có chữ      | |   nguyên đồng     |
| - Grounding Web | | - Phân loại nhãn: | | - Gemini Schema   | | - Chi trước - Thu |
| - 6 Safe Tools  | |   actual,         | |   Extraction      | |   sau cùng ngày   |
|   (Read-only)   | |   assumption,     | | - Human-in-the-   | | - 3 Trạng thái bất|
| - CircuitBreaker| |   synthetic,      | |   loop review     | |   biến: INCOMPLETE|
|   & Retry       | |   AI-derived      | |   (confirmed=F)   | |   REJECTED/COND.  |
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
| **Xử lý OCR quét ảnh phức tạp** | **CHƯA HỖ TRỢ CHÍNH THỨC** | Ưu tiên PDF có text, TXT, văn bản sao chép; OCR chỉ thử nghiệm sau benchmark riêng |

## 3. Ranh giới Bất biến giữa AI và Động cơ Tài chính

1. **AI (Gemini):**
   - Đọc và trích xuất dữ liệu thô.
   - Trả về JSON theo schema cố định kèm `source_snippet` (đoạn trích dẫn gốc trong văn bản).
   - Mọi trường dữ liệu do AI trả về đều mang cờ `confirmed: false`.
   - Tìm kiếm bằng chứng thị trường có nguồn (Search Grounding), hiển thị rõ `source_url` và ngày truy cập.
   - Giải thích điều kiện cần xác minh hoặc lý do thâm hụt tiền.
   - **CẤM:** Không được tính toán số tiền, không được tự suy diễn doanh thu, không tự động duyệt trạng thái khả thi.

2. **MORPHOS (Mã nguồn Python / Động cơ Toán học):**
   - Tiếp nhận dữ liệu đã được người dùng xác nhận (`confirmed: true`).
   - Đơn vị tính: `int` (VND nguyên đồng), không dùng số thực để tránh sai số dấu phẩy động.
   - Quy tắc thời gian: Trong cùng 1 ngày, các khoản **CHI** phải được khấu trừ trước khi cộng các khoản **THU** để phát hiện đúng mốc thâm hụt tức thời.
   - Trả về đúng 1 trong 3 trạng thái bất biến:
     - `DATA_INCOMPLETE`: Thiếu trường dữ liệu hoặc chưa xác nhận.
     - `REJECTED`: Âm quỹ tiền mặt hoặc vi phạm MOQ/thời hạn báo giá.
     - `CONDITIONAL`: Khả thi với các điều kiện giả định được liệt kê minh bạch.
