# Nhật ký Quyết định Kiến trúc & Sản phẩm (Architecture Decision Records)
Dự án: **VIETBIZ GENESIS**  
Tài liệu quy chuẩn:
- [Đặc tả sản phẩm AI Gemini v0.1](docs/SPEC_GEMINI_V0.1.md)
- [Đánh giá kỹ thuật và System Prompt đề xuất v0.2](docs/TECHNICAL_EVALUATION_AND_SYSTEM_PROMPT_V0.2.md)
- [Kiến trúc hệ thống](docs/ARCHITECTURE.md)

| Mã ADR | Ngày | Tiêu đề | Trạng thái | Thay thế |
|---|---|---|---|---|
| [ADR-001](docs/decisions/ADR-001-gemini-first-architecture.md) | 2026-11-12 | Chuyển dịch Kiến trúc sang Gemini-First & Giữ nguyên Động cơ Xác định MORPHOS | **ĐÃ CHẤP THUẬN (Approved)** | Local-only/Ollama trong GENESIS_PHASE1.md |

---
*Ghi chú Nghiêm ngặt theo Đánh giá v0.2:*
1. **API Key Security:** Tuyệt đối không commit key, không truyền key xuống client/frontend. Key phải được kiểm tra 4 trạng thái (`unconfigured`, `configured`, `verified`, `rate_limited`).
2. **Kiểm soát Backend là duy nhất:** Prompt không thay thế kiểm soát server (Allowlist 6 công cụ, xác thực schema, budget cap, tenant isolation).
3. **Citation:** Citation chỉ hợp lệ khi xuất phát từ payload do công cụ Grounding/Data Hub trả về, cấm LLM tự sinh citation.
