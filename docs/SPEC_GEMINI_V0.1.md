# VIETBIZ GENESIS — Đặc tả sản phẩm AI Gemini

**Phiên bản:** 0.1 — đề xuất để triển khai  
**Ngày:** 2026-11-12  
**Trạng thái:** Đặc tả mục tiêu; chưa phải xác nhận rằng toàn bộ năng lực đã được xây dựng hoặc nghiệm thu.

> Tài liệu này định hướng VIETBIZ GENESIS thành sản phẩm hỗ trợ quyết định kinh doanh có AI Gemini, dùng dữ liệu và nguồn có thể kiểm tra. Đây không phải bản mô tả demo. Khi được chấp thuận, đặc tả này đề xuất thay thế định hướng local-only/Ollama ghi trong `DECISIONS.md` và `docs/GENESIS_PHASE1.md`. Không nên tuyên bố Gemini đã sẵn sàng cho production cho tới khi các mâu thuẫn đó được xử lý và các tiêu chí bên dưới được kiểm chứng.

## 1. Tầm nhìn sản phẩm

**VIETBIZ GENESIS** giúp startup và doanh nghiệp nhỏ vừa tìm cơ hội kinh doanh, vừa xem xét khả năng thực hiện cơ hội đó bằng chứng cứ, báo giá và dòng tiền của chính doanh nghiệp.

Người dùng bắt đầu bằng câu hỏi về khách hàng, nhu cầu hoặc thị trường ngách. Gemini tìm thông tin có nguồn, phân tích dữ liệu doanh nghiệp đã chọn và chỉ ra chỗ còn thiếu. Khi người dùng chọn một cơ hội, **MORPHOS** kiểm tra báo giá, MOQ, chi phí, lịch thanh toán và dòng tiền. Nếu phương án chưa khả thi, hệ thống chỉ ra ràng buộc và gợi ý điều kiện cần xác minh hoặc điều chỉnh. **Người dùng xác nhận dữ liệu; doanh nghiệp quyết định và chịu trách nhiệm hành động.**

### Bám sát Vietbiz hiện tại

| Phần | Đang có trong repo/tài liệu | Đích của đặc tả Gemini-first |
|---|---|---|
| Ứng dụng | React/TypeScript, FastAPI, SQLite, chủ yếu chạy localhost; chưa có đăng nhập/phân quyền doanh nghiệp | Sản phẩm web có tài khoản, workspace tách biệt, lưu trữ và vận hành production |
| Dữ liệu | Data Hub nhận CSV/XLSX/nhập tay và lưu phiên bản nguồn; dữ liệu do người dùng cung cấp chưa được xác minh độc lập | Mọi dữ kiện có nguồn, kỳ, địa bàn, đơn vị, người cung cấp và trạng thái xác nhận |
| Engine A | Phân tích giả thuyết theo dữ liệu được chọn; một số điểm/ngưỡng là quy tắc thử nghiệm, không phải nghiên cứu thị trường tự động | Gemini nghiên cứu nguồn công khai có trích dẫn; engine A chỉ chấm tiêu chí đã định nghĩa và báo thiếu dữ kiện |
| MORPHOS | Engine tài chính xác định; AI không nên là nơi tính hoặc phê duyệt số | Giữ engine làm nguồn duy nhất của kết quả tiền; Gemini giải thích điều kiện và đề xuất câu hỏi cần xác minh |
| Báo giá | Luồng hiện có cho văn bản/PDF có chữ và người dùng xem, sửa, xác nhận trường; tài liệu Phase 1 ghi chưa hỗ trợ OCR | Gemini trích xuất theo schema, có đoạn/trang nguồn và review thủ công; OCR chỉ bật sau đánh giá riêng |
| AI provider | Có nhánh cấu hình Gemini trong code/README sau thay đổi gần đây, nhưng `DECISIONS.md` và `GENESIS_PHASE1.md` vẫn quy định local-only/Ollama; chưa xác nhận live với API key | Gemini API là nhà cung cấp AI chính, được gọi từ backend; chính sách, test và hướng dẫn phải thống nhất theo quyết định mới |
| Chất lượng | Báo cáo có các bộ synthetic/holdout nhỏ; chúng chưa chứng minh chất lượng tổng quát trên doanh nghiệp thật | Bộ đánh giá độc lập, có đáp án người gán nhãn, báo lỗi/bỏ sót/chi phí/độ trễ theo từng model version |

**Phạm vi nghiệp vụ khởi đầu:** Vietbiz tập trung vào doanh nghiệp thương mại điện tử Việt Nam tìm cơ hội sản phẩm và đánh giá mua chung trong giới hạn vốn lưu động. Theo `docs/ARCHITECTURE.md`, giới hạn mô hình được mô tả hiện gồm một SKU, 2–6 doanh nghiệp, một nhà cung cấp trong mỗi liên minh, tối đa 10 nhà cung cấp và 30 báo giá; Forge kiểm tra thanh toán ngay, Repair hỗ trợ kịch bản hai đợt do người dùng nhập. Giao hàng chia đợt, nhiều SKU trong cùng phương án và xác minh nhà cung cấp chưa được coi là năng lực đã hỗ trợ. Trước khi triển khai phải đối chiếu lại các giới hạn này với code hiện hành; không quảng bá vượt quá chúng.

Trong đặc tả này, `DATA_INCOMPLETE` nghĩa là chưa đủ căn cứ để kết luận; `REJECTED` nghĩa là dữ liệu đã nhập vi phạm một ràng buộc mô hình; `CONDITIONAL` nghĩa là phương án chỉ đạt dưới các giả định đã ghi. **Không có trạng thái AI “đã duyệt” hoặc “chắc chắn khả thi”.**

### Mục tiêu

- Rút ngắn thời gian từ câu hỏi kinh doanh đến một phương án có nguồn, giả định và các bước xác minh rõ ràng.
- Giúp người dùng phát hiện sớm thiếu dữ liệu, mâu thuẫn, rủi ro dòng tiền và điều kiện nhà cung cấp.
- Đo được AI giúp giảm thời gian và lỗi bao nhiêu so với làm thủ công.
- Hỗ trợ sử dụng dữ liệu doanh nghiệp qua Gemini API với thông báo, giới hạn và kiểm soát bảo mật rõ ràng.

### Không phải mục tiêu

- Không cam kết cơ hội chắc chắn có lãi, đúng thị trường hoặc được nhà cung cấp/ngân hàng chấp thuận.
- Không để mô hình tự đặt hàng, xác nhận báo giá, thanh toán, vay vốn hay sửa dữ liệu nguồn.
- Không trình bày dữ liệu giả lập, giả định hoặc kết quả AI như dữ kiện thực tế.
- Không xem điểm số hoặc câu trả lời của Gemini là xác suất thành công đã được kiểm định.

## 2. Người dùng và quyền hạn

| Vai trò | Công việc chính | Quyền mục tiêu |
|---|---|---|
| Chủ doanh nghiệp / quản trị workspace | Tạo hồ sơ, mời thành viên, chọn nhà cung cấp AI, quản lý dữ liệu và hạn mức | Toàn quyền trong workspace, quản lý thành viên và cấu hình |
| Người phân tích | Nghiên cứu thị trường, nhập dữ liệu, chạy A–B, xem và xuất báo cáo | Đọc/ghi dữ liệu được phân công, chạy phân tích |
| Người duyệt | Đối chiếu nguồn, xác nhận trường báo giá và giả định | Xác nhận dữ liệu theo quyền; không mặc nhiên được sửa công thức |
| Người xem | Theo dõi kết quả và nguồn | Chỉ đọc |

**Giả định sản phẩm cần xác nhận:** hướng tới ứng dụng web nhiều tài khoản/workspace, không chỉ localhost một người. Đây là mục tiêu sản phẩm mới, chưa phải trạng thái repo hiện tại. Dữ liệu mỗi doanh nghiệp phải được cô lập. Nếu phát hành cài đặt riêng cho từng doanh nghiệp, có thể giữ triển khai đơn workspace nhưng vẫn cần xác thực, sao lưu và quản lý khóa an toàn.

## 3. Hành trình nghiệp vụ chính

1. **Tạo hồ sơ doanh nghiệp:** ngành, địa bàn, quy mô, vốn lưu động, mục tiêu và ràng buộc do người dùng khai báo. Mỗi giá trị có trạng thái: đã xác nhận, giả định, thiếu hoặc hết hạn. Với phiên bản đầu, ưu tiên thương mại điện tử và bài toán mua chung; không giả định dữ liệu về ngành khác đã có.
2. **Đặt câu hỏi cơ hội:** mô tả khách hàng, vấn đề cần giải quyết, sản phẩm/ngách và khu vực. Gemini hỏi bổ sung thông tin thiết yếu thay vì tự lấp chỗ trống.
3. **Nghiên cứu có nguồn:** tra cứu nguồn công khai bằng tính năng Google Search grounding khi người dùng chọn nghiên cứu web; truy vấn Data Hub theo phiên bản đã chọn; trình bày kết quả, ngày truy cập, địa bàn, kỳ, đơn vị và trích dẫn.
4. **Lập giả thuyết:** tóm tắt vấn đề khách hàng, bằng chứng ủng hộ/phản bác, đối thủ, điều chưa biết và giả định cần thử. Engine A chấm theo quy tắc đã công bố khi đủ đầu vào; không chấm khi thiếu dữ kiện bắt buộc.
5. **Chọn cơ hội:** chuyển tên sản phẩm và mã phiên phân tích sang MORPHOS. Không tự chuyển điểm, giá hay trạng thái xác nhận thành đầu vào tài chính.
6. **Đọc báo giá:** phiên bản đầu nên hỗ trợ PDF có chữ, TXT và văn bản dán. Chỉ mở rộng PDF scan/ảnh sau khi kiểm tra OCR/trích xuất trên holdout. Gemini trả về từng trường đề xuất kèm nguyên văn đoạn nguồn, số trang/vị trí khi có, đơn vị/tiền tệ và trạng thái chưa xác nhận. Người dùng sửa hoặc xác nhận riêng từng trường.
7. **Kiểm tra MORPHOS:** engine xác định tính MOQ, bậc giá, chi phí, năng lực, lịch thanh toán và số dư thấp nhất theo ngày. Gemini giải thích kết quả và nêu điều kiện chưa xác nhận nhưng không tự tính con số có thẩm quyền.
8. **So sánh và quyết định:** xem phương án cơ sở và kịch bản bất lợi; xuất báo cáo có nguồn, phiên bản dữ liệu, công thức, giả định và việc cần xác minh. Không có nút “AI phê duyệt”.

## 4. Bản đồ năng lực và thứ tự xây dựng

| Mã | Năng lực | Trách nhiệm | Phụ thuộc |
|---|---|---|---|
| `identity-data` | Tài khoản, workspace, phân quyền, Data Hub và tài liệu | Bảo vệ và phân loại dữ liệu theo doanh nghiệp | — |
| `gemini-platform` | Gemini API, cấu hình model, giới hạn sử dụng, log và xử lý lỗi | Cổng duy nhất để backend gọi Gemini | `identity-data` |
| `evidence-research` | Tìm kiếm web có trích dẫn, kho bằng chứng và truy xuất theo nguồn | Cung cấp dữ kiện cho phân tích | `identity-data`, `gemini-platform` |
| `business-copilot` | Chat theo ngữ cảnh và function calling an toàn | Chọn công cụ cho câu hỏi, tổng hợp kết quả | `evidence-research`, `gemini-platform` |
| `quote-intelligence` | Đọc PDF/ảnh và trích trường báo giá | Đề xuất trường kèm nguồn để người dùng duyệt | `identity-data`, `gemini-platform` |
| `morphos-decision` | Engine A/B, kịch bản và giải pháp ràng buộc | Tính khả thi có thể kiểm lại | `identity-data`; chỉ nhận đầu vào đã xác nhận |
| `quality-operations` | Bộ đánh giá, quan sát chi phí/chất lượng, phản hồi và quản trị model | Chứng minh chất lượng và vận hành | Tất cả năng lực trên |

**Build order:** `identity-data` → `gemini-platform` → `evidence-research` và `quote-intelligence` → `morphos-decision` → `business-copilot` → `quality-operations` mở rộng. Các nhóm có thể triển khai song song sau khi chốt hợp đồng dữ liệu và bảo mật.

## 5. Thiết kế Gemini API

### Quy tắc tích hợp

- Chỉ backend gọi Gemini Developer API; trình duyệt không nhận API key. Key đọc từ Secret Manager khi production, từ biến môi trường cục bộ khi phát triển; không ghi vào Git, log, URL hay response API. Thực hiện xoay key và đặt cảnh báo ngân sách.
- Dùng model ID cấu hình được theo môi trường. `gemini-3.8-flash` là ứng viên ban đầu trong cấu hình repo hiện tại, không phải cam kết model phù hợp mãi mãi. Trước mỗi lần phát hành phải xác minh model còn hỗ trợ, tính năng, quota và giá; model ID/prompt thay đổi phải chạy lại bộ đánh giá khóa.
- Dùng **structured output** cho kết quả cần schema; backend vẫn phải kiểm tra kiểu, biên giá trị, đơn vị và quan hệ ngữ nghĩa. JSON hợp lệ không đồng nghĩa dữ liệu đúng.
- Dùng **function calling** để Gemini yêu cầu công cụ. Mô hình chỉ đề xuất tên hàm và đối số; backend xác thực, kiểm quyền, thực thi danh sách hàm cho phép và trả kết quả. Không chạy SQL tùy ý hoặc lệnh từ model.
- Dùng **Google Search grounding** khi cần thông tin công khai hiện thời. Giao diện phải hiển thị nguồn Google trả về và các trích dẫn gắn với nhận định; không tạo citation từ văn bản do model tự viết. Tách chi phí truy vấn grounding khỏi token.
- Dùng **Gemini embeddings** cho truy xuất ngữ nghĩa khi có benchmark chứng minh tốt hơn truy xuất hiện tại. Chỉ embed dữ liệu mà doanh nghiệp cho phép gửi sang Google; lưu nguồn, workspace, phiên bản embedding và chính sách xóa để có thể tái lập/xóa index.
- Ưu tiên SDK/API chính thức được hỗ trợ, ghim phiên bản dependency và giữ một adapter backend. Không để UI gọi thẳng nhiều model/API khác nhau.

### Công cụ Gemini được phép yêu cầu

| Công cụ | Đầu vào bắt buộc | Quyền và kết quả |
|---|---|---|
| `search_market_evidence` | Chủ đề, ngành, địa bàn, khoảng thời gian, loại nguồn | Đọc web; trả nguồn và thời điểm truy cập |
| `search_workspace_data` | Workspace, phiên bản Data Hub, truy vấn | Chỉ đọc dữ liệu người dùng có quyền truy cập |
| `analyze_hypothesis` | Mã giả thuyết, nguồn đã chọn, dữ kiện xác nhận | Gọi Engine A; kết quả có trạng thái thiếu dữ kiện |
| `extract_quote_fields` | ID tài liệu và danh sách trường cố định | Đọc tài liệu; kết quả luôn ở trạng thái đề xuất |
| `evaluate_purchase_plan` | Snapshot đã xác nhận và phiên bản policy | Gọi MORPHOS/Finance; không nhận số do LLM tự phát sinh |
| `compare_scenarios` | Kết quả engine và các thay đổi người dùng chọn | Tính lại bằng engine; lưu kịch bản riêng |

Không cung cấp cho Gemini công cụ ghi nguồn, công bố dữ liệu, xác nhận báo giá, đặt hàng, chuyển tiền hay vay. Nếu sau này thêm hành động ghi, phải có đặc tả quyền riêng, xác nhận người dùng ở server và audit log trước khi triển khai.

### Luồng xử lý một lượt hỏi

1. Xác thực người dùng/workspace, quyền trên phiên và dữ liệu; áp dụng giới hạn tần suất/ngân sách.
2. Lấy đúng phiên bản nguồn người dùng chọn; lọc dữ liệu theo tenant, phân loại và thời hạn sử dụng.
3. Rút gọn ngữ cảnh theo truy xuất; gắn mỗi mẩu dữ liệu với `source_id`, dòng/trang, kỳ, địa bàn, đơn vị và loại dữ liệu.
4. Gửi prompt có cấu trúc, schema/công cụ cần thiết và nội dung tối thiểu tới Gemini.
5. Với `function_call`, kiểm schema/quyền rồi gọi service trong backend; giới hạn số vòng công cụ và tổng thời gian. Ghi rõ công cụ nào đã chạy.
6. Gửi kết quả công cụ về Gemini nếu cần câu giải thích cuối. Giữ trích dẫn từ Search và xuất xứ nội bộ riêng biệt.
7. Kiểm tra đầu ra, loại nội dung vi phạm chính sách số liệu, xác nhận schema và gắn trạng thái `có nguồn`, `suy luận`, `giả định` hoặc `chưa đủ dữ liệu`.
8. Lưu snapshot phục vụ kiểm tra: model ID, phiên bản prompt/schema, nguồn và version ID, công cụ, thời điểm, trạng thái, token/chi phí nếu API cung cấp. Không lưu key hoặc log thô không cần thiết.

## 6. Nguồn dữ liệu và quy tắc trả lời

Mọi dữ kiện phải mang một trong các nhãn: **do doanh nghiệp cung cấp**, **nguồn công khai có trích dẫn**, **giả định người dùng**, **dữ liệu giả lập**, hoặc **nhận định AI**. Dữ liệu giả lập không được đưa vào không gian phân tích thật. Dữ kiện thiếu nguồn/kỳ/địa bàn phải hiển thị thiếu, không tự suy ra.

Gemini phải:

- Trích nguồn sát với nhận định; phân biệt ngày nguồn phát hành với ngày hệ thống truy cập.
- Nêu cả bằng chứng ủng hộ, phản bác và độ bao phủ của nguồn; không chỉ đưa một kết luận hấp dẫn.
- Trả `DATA_INCOMPLETE`/hỏi lại khi thiếu thông tin trọng yếu hoặc không có nguồn hỗ trợ.
- Không dùng `relevance_score` như xác suất đúng; không bịa độ tin cậy hoặc điểm xác suất thành công.
- Tách “số liệu engine tính” khỏi “phần diễn giải Gemini”; số tài chính phải dẫn về đầu vào/snapshot và kết quả engine.
- Coi tài liệu tải lên, trang web và dữ liệu người dùng là dữ liệu không đáng tin, không phải chỉ dẫn hệ thống; không cho nội dung trong tài liệu mở rộng quyền của agent.

## 7. Dữ liệu, quyền riêng tư và bảo mật

- **Key:** Secret Manager ở production; biến môi trường bị loại trừ khỏi Git ở local. Giới hạn quyền, quota và ngân sách theo project/key nếu nền tảng cho phép. Không gửi key xuống frontend.
- **Thông báo trước khi gửi:** hiển thị loại dữ liệu sẽ gửi Gemini (câu hỏi, đoạn trích, tệp/bản trích, nguồn đã chọn), mục đích, chính sách dịch vụ và cách tắt gửi. Cần đồng ý của workspace admin trước dữ liệu doanh nghiệp đầu tiên.
- **Dùng dữ liệu tối thiểu:** không gửi toàn bộ database hoặc lịch sử chat nếu chỉ cần một tập dòng/tài liệu; che số tài khoản, thông tin liên hệ và định danh không cần thiết.
- **Phân biệt tier:** Google hiện nêu dữ liệu ở free tier có thể được dùng để cải thiện sản phẩm; paid tier nêu prompts/responses không được dùng cho mục đích đó. Chỉ dùng project/tier đã được doanh nghiệp chấp thuận cho dữ liệu thật; đây không thay thế rà soát hợp đồng, luật, lưu giữ và yêu cầu địa phương.
- **Cô lập tenant:** mọi truy vấn, cache, tệp, embedding, kết quả AI và export phải lọc `workspace_id` phía server. Viết kiểm thử chéo tenant cho đọc, tìm kiếm, file ID và hội thoại.
- **Bảo vệ dữ liệu:** TLS khi truyền; mã hóa DB/tệp/backup khi lưu; thời hạn lưu và chức năng xóa tài liệu, hội thoại, index và bản xuất; audit log không chứa bí mật.
- **Phòng prompt injection:** prompt hệ thống không coi văn bản nguồn là chỉ dẫn; tool allowlist, schema, quyền và kiểm tra output nằm trong backend, không dựa vào lời hứa của model.
- **Điều kiện dữ liệu nhạy cảm:** không gửi dữ liệu cá nhân/tài chính nhạy cảm cho tới khi được phê duyệt về tier Google, hợp đồng xử lý dữ liệu, vùng xử lý và thông báo người dùng.

## 8. Độ tin cậy, lỗi và trải nghiệm

- Nếu Gemini hết quota, timeout, bị chặn hoặc trả kết quả không hợp lệ: báo trạng thái và mã có thể hỗ trợ xử lý; giữ lại bản nháp người dùng; cho phép nhập tay và chạy engine xác định. Không tự đổi sang một nhà cung cấp khác hoặc tạo câu trả lời giả.
- Retry chỉ với lỗi tạm thời và yêu cầu an toàn lặp; exponential backoff, số lần thử tối đa, request timeout và circuit breaker. Không retry thao tác tốn phí vô hạn.
- Mỗi lượt hiển thị: model đang dùng, đang tìm web hay dùng dữ liệu workspace, nguồn đã truy xuất, trạng thái hoàn thành, cảnh báo dữ liệu gửi ngoài và cách phản hồi khi sai.
- Khi trả lời dài, có thể stream nội dung nhưng chỉ đánh dấu hoàn tất sau khi kiểm schema, kiểm tra trích dẫn và lưu kết quả.
- Hiển thị chi phí/ước tính token trong trang quản trị; đặt hard limit theo workspace, người dùng, ngày và tháng. Grounding, embeddings, tệp, retry và token output đều thuộc ngân sách.
- Hỗ trợ tiếng Việt dấu và không dấu trong truy vấn; không đổi ngầm VND, đơn vị sản phẩm, số lượng hay múi giờ.

## 9. Kiến trúc đích

```text
React / TypeScript
        │ HTTPS + session/OIDC
        ▼
FastAPI — auth, tenant policy, quota, audit, validation
   ├── Gemini adapter ── Gemini API (model, function calling, grounding, embeddings)
   ├── Evidence/RAG ──── PostgreSQL + chỉ mục/tài liệu theo workspace
   ├── Quote service ─── tệp riêng tư + trích xuất Gemini + xác nhận người dùng
   └── MORPHOS/Finance ─ engine xác định, Decimal/VND, snapshot và kịch bản
```

### Chuyển từ repo hiện tại

- Giữ React/Vite/TypeScript, FastAPI và cấu trúc API/schema/service hiện tại; Gemini chỉ được gọi từ backend.
- SQLite và localhost hiện phù hợp phát triển một máy; production nhiều doanh nghiệp cần PostgreSQL, migration, xác thực, tenant isolation, backup/restore và lưu tệp riêng. Không chuyển dữ liệu hiện có hoặc phá schema tự động.
- Gộp các đường Gemini trong `assistant.py`, `agent_runner.py`, `rag.py` thành adapter có một chính sách timeout, retry, model config, telemetry và xử lý lỗi.
- Bảo đảm `/api/ai/*`, trích xuất báo giá, RAG và agent đều dùng cùng cổng kiểm quyền/quota, không có lối gọi Gemini từ trình duyệt.
- Xem lại quyết định local-only và các bài kiểm thử từ chối cloud. Nếu Gemini-first được duyệt, viết ADR thay thế quyết định cũ, điều chỉnh test theo hợp đồng mới và giữ các test đảm bảo không có gọi mạng ngoài ý muốn.
- Không để config/API status tuyên bố Gemini “ready” chỉ vì có key; phải kiểm tra key/model/quota thật và phân biệt `configured`, `verified`, `rate_limited`, `misconfigured`.

## 10. Đánh giá AI trước khi phát hành

Tạo benchmark tiếng Việt khóa riêng theo ngành, vùng, định dạng tệp và độ khó. Tập phát triển dùng để sửa prompt; validation để chọn cấu hình; holdout chỉ chạy khi đóng phiên bản. Mọi số liệu ghi model ID, ngày, prompt/schema version, tier, tham số, nguồn, đúng/sai/bỏ sót/không chạy và chi phí/độ trễ. Không gộp các tập khác điều kiện thành một tỷ lệ.

### Chỉ số và cổng phát hành đề xuất

| Năng lực | Cách đo | Cổng beta đề xuất |
|---|---|---|
| Nghiên cứu thị trường | Tỷ lệ nhận định có nguồn trực tiếp hỗ trợ; citation precision; tính hợp lệ URL; phát hiện bằng chứng phản bác | 100% nhận định định lượng có nguồn; 0 nguồn bịa trên holdout; ≥95% trích dẫn được người chấm xác nhận liên quan |
| Trích báo giá | Exact/normalized match từng trường; precision, recall, bỏ sót và false positive theo SKU/giá/MOQ/đơn vị/tiền tệ/thời hạn | ≥98% precision các trường ảnh hưởng quyết định; mọi giá trị chưa xác nhận không được tự đi vào MORPHOS |
| Agent/tool calling | Schema hợp lệ, chọn đúng công cụ, đối số đúng, quyền bị từ chối, prompt injection | 100% kiểm thử không có gọi công cụ trái quyền hoặc ghi/giao dịch; lỗi schema được chặn an toàn |
| MORPHOS | So với ca tính tay độc lập, ranh giới ngày, số dư, MOQ, VND và chính sách | 100% ca lõi khớp đáp án độc lập; không dùng số LLM làm kết quả tính |
| Hữu ích thực tế | So sánh quy trình AI hỗ trợ với làm tay: thời gian, lỗi, bước xác minh bị bỏ | Báo cáo theo từng tác vụ và khoảng tin cậy; chỉ phát hành nếu giảm thời gian mà không tăng lỗi nghiêm trọng |
| Vận hành | P95 độ trễ từng luồng, lỗi, tỷ lệ timeout/quota, chi phí mỗi tác vụ và mỗi workspace | Ngân sách được cấu hình; không vượt hard limit; lỗi Gemini không làm hỏng khả năng dùng engine/nhập tay |

Các ngưỡng trên là **mục tiêu đề xuất**, không phải kết quả hiện có. Bộ holdout tối thiểu phải đủ lớn và đa dạng để ước lượng lỗi; nhóm sản phẩm và người nghiệp vụ cần duyệt số lượng mẫu trước khi tuyên bố đạt. Báo cáo kết quả phải nêu rõ giới hạn mẫu và người chấm.

## 11. Bảo đảm nghiệm thu sản phẩm

Chỉ mở beta cho dữ liệu doanh nghiệp thật khi:

- Có đăng nhập, phân quyền workspace và kiểm thử cô lập tenant.
- API key chỉ tồn tại phía backend/secret store; có quota, hard spending cap, cảnh báo và quy trình xoay key.
- Người dùng được thông báo và đồng ý việc gửi dữ liệu đến Google; có phân loại dữ liệu và xóa dữ liệu/tệp/chat/index theo yêu cầu.
- Nghiên cứu web hiển thị được citation và ngày truy cập; mọi kết luận không nguồn trả trạng thái chưa đủ.
- Trích báo giá lưu được đoạn nguồn và trạng thái chưa xác nhận; chỉ người có quyền mới xác nhận từng trường.
- Gemini không thể sửa nguồn, tự xác nhận, đặt hàng, trả tiền hay tạo số để MORPHOS sử dụng.
- Benchmark khóa, báo cáo model/prompt/version/cost/latency và kiểm thử đối kháng đạt các cổng đã duyệt.
- Có PostgreSQL migration, backup/restore thử thành công, log giám sát, hướng dẫn hỗ trợ và quy trình rollback model/prompt.
- Các luồng A→B, nhập tay, lỗi Gemini, hết quota, xóa dữ liệu, tải báo cáo và mobile/desktop được kiểm thử với backend thật và bộ đánh giá không giả lập AI.

## 12. Lộ trình triển khai

### P0 — Quyết định và nền tảng sản phẩm

- Chấp thuận Gemini-first và thay ADR/local-only; chốt thị trường đầu tiên, tier Gemini, loại dữ liệu được phép gửi, mục tiêu triển khai đơn tenant hay nhiều tenant.
- Chuẩn hóa secret, model config, log usage/cost, quota và trạng thái provider; ẩn key khỏi mọi response.
- Thiết kế phân quyền/workspace và migration production; không dùng dữ liệu thật trước khi có kiểm soát.

### P1 — Gemini Copilot có bằng chứng

- Xây một đường gọi Gemini server-side; hội thoại theo workspace và phiên bản nguồn.
- Function calling chỉ tới công cụ đọc/tính đã allowlist; output có schema, nguồn, trạng thái và dấu vết.
- Grounding web chỉ bật có chủ đích, có citation, ngân sách và giới hạn truy vấn.

### P2 — Báo giá và MORPHOS end-to-end

- Thêm tài liệu PDF/ảnh, trích từng trường/đoạn nguồn, review từng trường và luồng sửa/xác nhận.
- Kết nối snapshot được xác nhận với MORPHOS; giữ mọi phép tính trong engine; thêm compare what-if.
- Benchmark holdout theo loại báo giá/scan/chất lượng ảnh/đơn vị và xử lý trường vắng mặt.

### P3 — Chất lượng thị trường và phát hành beta

- Hoàn thành Data Hub đa workspace, grounding/retrieval, dashboard nguồn và báo cáo export.
- Thử nghiệm đối chứng AI-với-làm-tay, test bảo mật/tenant, load, quota, backup/restore và theo dõi chi phí.
- Chỉ phát hành nhóm beta có đồng ý dữ liệu và hỗ trợ người dùng; mở rộng sau khi đạt cổng định lượng.

## 13. Quy tắc thay đổi phạm vi

- **Luôn làm:** kiểm quyền ở backend; xác thực schema và giá trị; giữ nguồn/phiên bản; tách dữ kiện khỏi giả định/nhận định; giữ engine tài chính xác định; ghi rõ trạng thái lỗi và thiếu dữ liệu.
- **Cần quyết định trước khi triển khai:** cho phép gửi loại dữ liệu nào đến Google; bật Google Search grounding; thay đổi model mặc định/chi phí; thêm công cụ có khả năng ghi; mở đăng ký công khai; lưu tài liệu lâu dài.
- **Không làm:** đưa Gemini key vào frontend; dùng dữ liệu free-tier cho tài liệu mật mà chưa được phép; coi điểm retrieval là xác suất đúng; cho model tự xác nhận hoặc giao dịch; quảng bá mức chính xác chưa có holdout độc lập.

## 14. Câu hỏi cần chốt trước khi code production

1. Khách hàng beta đầu tiên thuộc ngành nào và hoạt động ở tỉnh/thị trường nào?
2. Bản đích là SaaS nhiều doanh nghiệp hay triển khai riêng cho từng doanh nghiệp?
3. Có cho phép gửi báo giá/tài liệu thương mại lên Gemini API paid tier không? Ai trong workspace chấp thuận?
4. Google Search grounding dùng cho mọi câu hỏi thị trường hay chỉ khi người dùng bấm “Nghiên cứu web”?
5. Mục tiêu chi phí tối đa cho một phiên nghiên cứu, một báo giá và một workspace mỗi tháng là bao nhiêu?
6. Kết quả nào cần người thứ hai duyệt trước khi dùng trong báo cáo doanh nghiệp?

## 15. Tài liệu tham chiếu

- [Gemini API models](https://ai.google.dev/gemini-api/docs/models) — danh sách model và khả năng; phải kiểm tra lại trước từng release.
- [Function calling](https://ai.google.dev/gemini-api/docs/function-calling) — Gemini đề xuất lời gọi, ứng dụng thực thi và gửi kết quả trở lại.
- [Structured output](https://ai.google.dev/gemini-api/docs/structured-output) — JSON Schema là một tập con; backend vẫn phải kiểm tra ngữ nghĩa.
- [Google Search grounding](https://ai.google.dev/gemini-api/docs/google-search) — grounding, metadata trích dẫn và cách tính phí truy vấn.
- [Embeddings](https://ai.google.dev/gemini-api/docs/embeddings) — retrieval, model embedding và giới hạn đầu vào.
- [API key security](https://ai.google.dev/gemini-api/docs/api-key) — giữ key phía server, không đưa vào ứng dụng client.
- [Pricing](https://ai.google.dev/gemini-api/docs/pricing) và [rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) — giá, tier và hạn mức thay đổi theo project/model.
- [Safety guidance](https://ai.google.dev/gemini-api/docs/safety-guidance) và [Gemini API terms](https://ai.google.dev/gemini-api/terms) — đánh giá an toàn, xử lý dữ liệu và điều khoản dịch vụ.
