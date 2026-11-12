# ADR-001: Chuyển dịch Kiến trúc sang Gemini-First & Giữ nguyên Động cơ Xác định MORPHOS

**Trạng thái:** Được chấp thuận (Approved)  
**Ngày:** 2026-11-12  
**Người quyết định:** Nhóm Kiến trúc & Kỹ thuật VIETBIZ GENESIS (25HDB)  
**Thay thế:** Quyết định Local-only / Ollama thuần túy trong `GENESIS_PHASE1.md`

---

## 1. Ngữ cảnh (Context)
Trước đây, VIETBIZ GENESIS định hướng sử dụng mô hình AI chạy cục bộ (local-only qua Ollama / Qwen2.5:3B) để đảm bảo dữ liệu không rời khỏi máy chủ nội bộ. Tuy nhiên, qua quá trình thử nghiệm và đối chiếu yêu cầu thực tế của doanh nghiệp SME Việt Nam:
1. **Năng lực mô hình cục bộ:** Khả năng hiểu ngữ cảnh tiếng Việt phức tạp, trích xuất báo giá định dạng phi cấu trúc và khả năng suy luận công cụ (Function Calling) của mô hình nhỏ cục bộ còn hạn chế và đòi hỏi phần cứng GPU chuyên dụng tốn kém.
2. **Nhu cầu nghiên cứu thị trường:** Doanh nghiệp cần cập nhật thông tin vĩ mô, đối thủ, giá cả thị trường theo thời gian thực có trích dẫn nguồn công khai (Google Search Grounding), điều mà mô hình offline hoàn toàn không đáp ứng được.
3. **Mục tiêu sản phẩm:** Mở rộng thành sản phẩm dịch vụ SaaS/Web nhiều workspace, có xác thực và vận hành production.

## 2. Quyết định (Decision)
Chúng tôi quyết định phê duyệt **Chiến lược Gemini-First (Backend-only)** với các nguyên tắc kiến trúc bất biến sau:

1. **Cổng gọi AI tập trung duy nhất tại Backend:**
   - Client/Trình duyệt tuyệt đối không nắm giữ `GEMINI_API_KEY`. Mọi yêu cầu đều đi qua FastAPI Backend.
   - Sử dụng Official Google GenAI SDK (`google-genai`).
   - Mặc định sử dụng model ID `gemini-3.8-flash` (có thể cấu hình qua biến môi trường `GEMINI_MODEL_ID`).
   - Tách bạch rõ 4 trạng thái kết nối: `unconfigured`, `configured`, `verified`, `rate_limited`, `misconfigured`. Không tự nhận "ready" nếu chưa thực hiện ping/probe thành công.

2. **Nguyên tắc phân định ranh giới (Separation of Concerns):**
   - **Gemini API:** Chỉ đóng vai trò **Đọc, Truy xuất, Trích xuất theo Schema (Structured Output), Tìm kiếm nguồn dẫn (Grounding) và Diễn giải điều kiện**. Tuyệt đối không để AI tính toán tài chính hoặc phê duyệt kết quả.
   - **MORPHOS Engine:** Là **Nguồn duy nhất của chân lý tài chính (Single Source of Financial Truth)**. 100% phép tính dòng tiền, chi phí, MOQ thực hiện trên số nguyên VND (`int`) bằng mã nguồn tất định (deterministic).
   - **Người dùng xác nhận (Human-in-the-Loop):** Mọi trường trích xuất từ báo giá mang nhãn `confirmed=False` cho đến khi người dùng có thẩm quyền chủ động bấm xác nhận.

3. **Danh mục Công cụ Allowlist (Function Calling):**
   Chỉ cho phép Gemini gọi 6 công cụ đọc/tính:
   - `search_market_evidence` (Đọc web kèm citation)
   - `search_workspace_data` (Đọc kho Data Hub có cô lập tenant)
   - `analyze_hypothesis` (Chấm 4 tiêu chí Engine A)
   - `extract_quote_fields` (Trích xuất trường báo giá dạng đề xuất)
   - `evaluate_purchase_plan` (Gọi MORPHOS Engine)
   - `compare_scenarios` (Chạy kịch bản đối chứng what-if)
   *Cấm tuyệt đối mọi công cụ có khả năng ghi đè dữ liệu gốc, đặt hàng, chuyển tiền hoặc vay vốn.*

4. **Chính sách Quyền riêng tư & Bảo mật dữ liệu:**
   - Bắt buộc dùng **Paid Tier** của Gemini API cho dữ liệu doanh nghiệp thật (đảm bảo không bị dùng để train model theo chính sách của Google).
   - Chỉ kích hoạt gửi dữ liệu ra ngoài khi có Opt-in Consent từ Workspace Admin.
   - Tự động che mờ thông tin cá nhân (PII), số tài khoản ngân hàng trước khi gửi ngữ cảnh cho LLM.
   - Cô lập đa người dùng (Multi-tenant) bằng `workspace_id` ở tầng ứng dụng và PostgreSQL Row Level Security (RLS).

## 3. Hệ quả (Consequences)
- **Tích cực:** Nâng cao vượt bậc độ chính xác trích xuất báo giá (hướng tới $\ge 98\%$), hỗ trợ tìm kiếm thị trường có nguồn đối chứng sống (live grounding), giảm gánh nặng phần cứng máy chủ.
- **Tiêu cực / Rủi ro cần kiểm soát:**
  - Phát sinh chi phí API token & grounding query -> Thiết lập **Hard limit spending cap** theo workspace và người dùng.
  - Phụ thuộc mạng Internet cho tính năng AI -> Xây dựng cơ chế **Graceful Fallback**: Khi mất mạng hoặc hết quota, hệ thống vẫn cho phép nhập tay và chạy 100% chức năng kiểm tra MORPHOS bình thường.
