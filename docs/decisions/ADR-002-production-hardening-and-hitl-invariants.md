# ADR-002: Chuẩn Hóa Ranh Giới Bảo Mật, Cơ Chế HITL Server Snapshot và Động Cơ Tài Chính Bất Biến

**Trạng thái:** Được chấp thuận (Approved)  
**Ngày:** 2026-11-12  
**Người quyết định:** Nhóm Kỹ sư Cấp cao VIETBIZ GENESIS  
**Tài liệu liên quan:** `ADR-001-gemini-first-architecture.md`, `ARCHITECTURE.md`

---

## 1. Ngữ cảnh (Context)
Trong quá trình đánh giá và thử nghiệm chuyên sâu (Code Review B1–B18), một số rủi ro kỹ thuật và sai lệch kiến trúc đã được nhận diện:
1. **Lỗ hổng bảo mật & ReDoS:** Cơ chế ghi đè API Key runtime có thể làm rò rỉ hoặc ghi đè `.env`; biểu thức regex trích xuất báo giá lồng nhau `[^:]*` có nguy cơ ReDoS khi nhận văn bản bệnh lý; CORS cho phép wildcard đi kèm credentials; đầu vào thiếu giới hạn độ dài/kích thước gây rủi ro từ chối dịch vụ (DoS).
2. **Ảo giác số học và giả mạo HITL:** Việc phụ thuộc vào cờ `confirmed=True` do client gửi lên hoặc do LLM tự nhận diện khiến quy trình xác nhận của con người (Human-in-the-Loop) bị vô hiệu hóa; các số liệu tài chính giả định trong phản hồi chat offline gây hiểu nhầm; thiếu kiểm tra tính khớp giữa tổng tiến độ thanh toán và tổng chi phí đơn hàng.
3. **Bất ổn định Vector & Đa người dùng:** Hàm băm `hash()` Python thay đổi seed theo từng tiến trình khiến vector fallback không tái lập được; dữ liệu tải lên chưa phân tách theo `workspace_id`, thiếu số trang tài liệu thực tế và phân định nhãn nguồn gốc (`provenance`, `data_label`).
4. **Audit Trail có thể bị sửa đổi:** Bảng nhật ký kiểm toán chưa có cơ chế ngăn chặn can thiệp ghi đè hoặc xóa bỏ; các bài test tự động ghi trực tiếp vào cơ sở dữ liệu gốc `data/vietbiz.db`.

---

## 2. Quyết định Kỹ thuật (Decisions)

### 2.1. Bảo mật và Quản trị Khóa
- Endpoint `/api/ai/configure-key` không bao giờ ghi vào `.env`, bắt buộc truyền header `X-Admin-Token` khớp với `ADMIN_TOKEN`.
- CORS đọc danh sách nguồn cho phép từ `ALLOWED_ORIGINS`, cấm tuyệt đối cấu hình `allow_origins=["*"]` đi cùng `allow_credentials=True`.
- Áp dụng hàm che mờ khóa động (`redact_api_key`) xóa bỏ chính xác chuỗi khóa và các mẫu token dài nhạy cảm trước khi xuất log hoặc trả về client.
- Thiết lập giới hạn cứng: văn bản thô $\le 20.000$ ký tự, tệp tải lên $\le 10\text{MB}$, hội thoại tối đa 20 lượt $\times 4.000$ ký tự, `top_k` từ 1..20, `limit` audit từ 1..200.

### 2.2. Bộ Tách Báo Giá Quy Tắc Tuyến Tính (Linear Rule Parser)
- Viết lại hàm `extract_quote_fields_rule_based` quét tuần tự từng dòng văn bản, loại bỏ hoàn toàn regex đệ quy/lồng nhau, kiểm soát thời gian xử lý chuỗi bệnh lý 4KB dưới 0.5 giây.
- Hàm `parse_vnd_int` chuẩn hóa các dạng phân cách nghìn (`1.000`, `1,000`, `65.000.000`), từ chối các định dạng mơ hồ (chuỗi rỗng, dấu chấm đơn lẻ).
- Tách bạch dứt khoát giữa "Đơn giá" (`unit_price_vnd`) và "Giá trả ngay" (`spot_total_price_vnd`).

### 2.3. Quy trình HITL Server Snapshot Bất biến
- Bổ sung endpoint `POST /api/quotes/confirm` lưu trữ snapshot xác nhận gồm `quote_id` và mã băm `SHA256` của nội dung báo giá vào cơ sở dữ liệu server.
- Mọi trường trích xuất từ AI mặc định `confirmed = False`.
- Các endpoint phân tích (`/api/morphos/evaluate`, `/api/morphos/counterfactual`) và công cụ MCP bắt buộc yêu cầu `quote_id` và đối chiếu mã băm với snapshot tại server; nếu không có bản ghi xác nhận trùng khớp, hệ thống lập tức trả về trạng thái `DATA_INCOMPLETE`.
- Loại bỏ hoàn toàn cờ `user_confirmed_all_fields` do LLM tự biên soạn trong các lời gọi công cụ.

### 2.4. Tính Toán Tài Chính và Đòn Bẩy Phản Thực Thống Nhất
- Bắt buộc kiểm tra tính hợp lệ: $\sum \text{payment\_schedule} = \text{merchandise} + \text{shipping} + \text{tax} + \text{other}$. Mọi sự sai lệch đều dẫn tới trạng thái `REJECTED`.
- Tiền mặt được khấu trừ chặt chẽ qua lịch thanh toán để tránh tính lặp hai lần chi phí.
- Thống nhất công thức tính thâm hụt tối đa (`max_shortfall`) giữa Đòn bẩy 2 và Đòn bẩy 3 trong bộ giải phản thực. Khi ở trạng thái `DATA_INCOMPLETE`, bộ giải phản thực trả về `solver_status = "NOT_APPLICABLE"`.

### 2.5. RAG Phân Tầng, Vector Deterministic & Ngưỡng Lọc
- Sử dụng `hashlib.sha256` tạo vector fallback determinism tuyệt đối qua mọi tiến trình và môi trường.
- Thêm các trường `workspace_id`, `provenance`, `page_number`, `embedding_model` vào bảng `market_chunks`. Mọi truy vấn cô lập theo workspace.
- Thiết lập ngưỡng liên quan (`RAG_COSINE_THRESHOLD = 0.40`) kết hợp kiểm tra độ trùng khớp từ khóa. Các câu hỏi ngoài phạm vi (như giá vàng, bitcoin) trả về tập chunk rỗng, kích hoạt trạng thái an toàn `DATA_INCOMPLETE`.

### 2.6. Nhật Ký Kiểm Toán Bất Biến (Append-only Audit Log)
- Tạo SQLite Trigger kích hoạt `RAISE(ABORT, 'Audit log is append-only')` ngăn chặn toàn bộ thao tác `UPDATE` và `DELETE` trên bảng `audit_events`.
- Sử dụng cột `seq INTEGER PRIMARY KEY AUTOINCREMENT` để đảm bảo thứ tự thời gian tuần tự tuyệt đối.
- Toàn bộ test suite được cách ly bằng cơ sở dữ liệu tạm thời, có cơ chế đối chứng tự động bảo toàn số dòng trong `data/vietbiz.db`.

### 2.7. Hạ Tầng Sản Xuất & Điều Tiết Lưu Lượng
- Áp dụng Middleware `RequestIDMiddleware` tự động sinh mã hoặc kế thừa `X-Request-ID` cho mọi phản hồi và log giao dịch.
- Áp dụng Middleware `RateLimitMiddleware` theo cơ chế Sliding Window: giới hạn upload (10 req/min), extract (20 req/min), chat (30 req/min), trả về HTTP 429 khi vi phạm.
- Cung cấp `Dockerfile` container hóa backend và GitHub Actions workflow `.github/workflows/test.yml` chạy tự động bộ 67 bài test.

---

## 3. Hệ Quả (Consequences)
- **Tích cực:** Toàn bộ 18 điểm khiếm khuyết (B1–B18) được khắc phục triệt để. Hệ thống đạt độ tin cậy toán học tuyệt đối, bảo vệ người dùng SME trước các quyết định tài chính dựa trên dữ liệu giả hoặc ảo giác AI.
- **Tuân thủ:** Đảm bảo 100% nguyên tắc cốt lõi: *"AI đọc & giải thích — Mã nguồn tính toán — Doanh nghiệp xác nhận"*.
