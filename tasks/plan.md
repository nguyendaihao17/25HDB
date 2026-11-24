# Kế hoạch đồng bộ giao diện VIETBIZ GENESIS

## Phạm vi

Rà soát và cải tiến giao diện frontend theo ảnh CoFounder người dùng cung cấp: bố cục thoáng, phân cấp rõ, minh họa có chủ đích và màn hình phù hợp từng workflow. Công thức MORPHOS và luồng báo giá xác nhận vẫn giữ nguyên; bổ sung riêng chế độ kịch bản tự nhập để mở thẩm định trước báo giá, luôn gắn nhãn chưa đối chiếu chứng từ.

## Quyết định thiết kế

- Dùng Astryx đang có trong dự án và token CSS hiện tại; không thêm thư viện giao diện mới.
- Giữ sắc xanh VietBiz, dùng pixel-art SVG nội bộ làm điểm nhấn cho màn tổng quan; không sao chép logo, nội dung hay tài sản CoFounder.
- Mỗi màn tối ưu theo nhiệm vụ: nghiên cứu ngách, rà báo giá, thẩm định dòng tiền, theo dõi thực tế, kiểm chứng và hỏi cố vấn.
- Trạng thái và số liệu giao diện lấy từ dữ liệu phiên/API hiện có. Kịch bản thử giao diện dùng dữ liệu kiểm tra giả lập và không được trình bày như dữ liệu kinh doanh thật.
- Figma đã được dùng để lập file thiết kế có thể chỉnh sửa: [VIETBIZ GENESIS — Product UI & Design System](https://www.figma.com/design/Uoxwx3yPF05r31l0NKagdJ).
- Sketch không có ứng dụng hoặc connector trong môi trường hiện tại nên chưa thể tạo/sửa tài liệu Sketch.

## Các lát triển khai

### Lát 1 — Khung dùng chung và Tổng quan

- [x] Đồng bộ hero tổng quan với hành động tiếp theo và quy trình thực tế.
- [x] Thêm minh họa pixel-art riêng và làm trạng thái quy trình dễ quét.
- [x] Thu gọn nút Cố vấn AI ở màn hẹp, giữ nhãn truy cập.
- [ ] Rà soát hiển thị light/dark và các breakpoint chính.

### Lát 2 — Thị trường và ngách

- [ ] Làm rõ thứ tự: tra cứu có dẫn nguồn, thư viện tài liệu, nhập dữ liệu ngách, kết quả.
- [ ] Tối ưu hướng dẫn, empty/loading/error, thao tác trên màn hẹp.
- [ ] Giữ rõ nhãn dữ liệu mô phỏng và nguồn trích dẫn.

### Lát 3 — Đối chiếu báo giá

- [ ] Tối ưu nhập chứng từ, trạng thái OCR/trích xuất và rà trường dữ liệu.
- [ ] Làm nổi bật đối chiếu với chứng từ gốc và bước xác nhận của người dùng.
- [ ] Giữ so sánh nhà cung cấp dễ đọc trên desktop/mobile.

### Lát 4 — MORPHOS và lựa chọn phương án

- [ ] Nhóm đầu vào vốn, dự phòng, báo giá và lịch thu/chi theo thứ tự quyết định.
- [ ] Làm rõ thiếu dữ liệu, rủi ro theo mốc và điều kiện của kết quả.
- [ ] Đồng bộ biểu đồ, tối ưu nhập hàng và soạn nháp đàm phán.

### Lát 5 — Theo dõi thực tế, Benchmark và Cố vấn AI

- [ ] Làm rõ tạo hồ sơ, ghi nhận thu/chi thực tế, sai lệch so với kế hoạch.
- [ ] Phân biệt kết quả benchmark với dữ liệu vận hành thật.
- [ ] Hoàn thiện trạng thái Cố vấn AI, nguồn/cảnh báo và thao tác hội thoại.

### Lát 6 — Kiểm tra hoàn tất

- [ ] Build frontend sạch.
- [ ] Kiểm tra thủ công điều hướng chính trên desktop và breakpoint 360 px.
- [ ] Xác nhận không tràn ngang, focus nhìn thấy được, trạng thái tải/lỗi/empty không vỡ bố cục.
- [ ] Ghi rõ mọi lỗi có sẵn hoặc còn tồn tại và không liên quan tới UI.

## Tiêu chí nghiệm thu

- Giữ nguyên xác nhận báo giá và công thức nghiệp vụ. MORPHOS cho phép kịch bản tự nhập rõ nhãn; đường báo giá thật vẫn yêu cầu báo giá đã lưu/xác nhận.
- Kiểm tra hợp lệ đầu vào, MOQ, lịch thanh toán và cảnh báo thiếu dữ liệu; không biến kịch bản tự nhập thành báo giá đã xác nhận.
- Các trạng thái chờ, thiếu dữ liệu, lỗi, thành công có nội dung đọc được và hành động tiếp theo rõ ràng.
- Điều hướng và biểu mẫu không tràn ngang ở 360 px; layout sử dụng tốt ở màn rộng 1280 px.
- `npm run build` thành công; kiểm tra thao tác thực tế với các nút điều hướng quan trọng.

## Cập nhật thiết kế và kiểm chứng

- File Figma có 6 artboard desktop cho Tổng quan, Thị trường, Báo giá, MORPHOS, Theo dõi, Benchmark/Cố vấn; thêm Overview mobile, bảng thành phần và bảng token. Các artboard là bản dựng thủ công có thể chỉnh sửa, dùng dữ liệu giữ chỗ; chưa đồng bộ trực tiếp với runtime.
- Việc chụp/upload giao diện đang chạy vào Figma bị chặn bởi lớp tự động duyệt vì ảnh có thể chứa số liệu tài chính; không gửi ảnh phiên thật. Cần tạo ảnh demo đã khử dữ liệu hoặc tự cập nhật artboard sau khi người dùng cung cấp ảnh an toàn.
- Figma MCP đã chạm giới hạn lượt tháng của tài khoản Starter/View. Chưa hoàn tất vòng visual QA cuối và một số nhãn/kiểu chữ trong Figma còn lệch so với font tiêu đề của ứng dụng (Be Vietnam Pro). Artboard MORPHOS hiện cũng chưa phản ánh chế độ kịch bản tự nhập mới. Cần lượt Figma mới để đồng bộ.
- Bản chạy trong repo đã mở được các màn chính. Màn Theo dõi hiện báo không tải được danh sách quyết định; đó là lỗi dịch vụ/runtime đã quan sát, không phải trạng thái mô phỏng của thiết kế.

## Hạn chế công cụ

- Không có ứng dụng hoặc connector Sketch khả dụng trong phiên này.
- Lượt Figma MCP hiện đã hết; artboard được tạo nhưng cần hoàn tất typography và visual QA khi quota được cấp lại.
- Không gửi dữ liệu phiên tài chính thật lên Figma; dùng placeholder cho các con số và hồ sơ.

## Mở rộng workflow AI có kiểm soát

### Quyết định thiết kế

- Sơ đồ vòng lặp thể hiện rõ người thực hiện từng bước: AI đọc/diễn giải và đề xuất; quy tắc/MORPHOS tính toán; người dùng xác nhận, điều chỉnh, quyết định và ghi nhận thực tế. Hình mới thay Hình 1 trong DOCX.
- Cố vấn chỉ chọn đề xuất từ các kịch bản đã được server tạo và MORPHOS đánh giá. Đề xuất hiện sau nút chủ động; người dùng bấm “Chạy thử” mới gọi MORPHOS lần nữa. AI không được tự đặt số tiền/ngày. Nếu đầu ra AI có dữ kiện số không khớp hoặc mã kịch bản không nằm trong danh sách server cấp, chặn đề xuất.
- Độ nhạy khoản thu thay đổi từng khoản một, giữ các đầu vào khác cố định. Chỉ gọi một độ trễ là “chịu được” nếu MORPHOS vẫn không tạo mốc dưới mức dự phòng. Giới hạn quét được hiển thị để không suy diễn quá phạm vi thử.
- Thư đàm phán lấy ngày, khoản thiếu so với dự phòng, số tiền và điều khoản từ MORPHOS. Gemini chỉ trau chuốt văn phong; số liệu do máy chủ chèn lại và kiểm tra. Không tự gửi thư; người dùng đọc/sao chép.
- Bước Theo dõi giữ nhãn “Đề xuất mới” dưới dạng prototype có số liệu minh họa được gắn nhãn. Chỉ đưa tiêu chí kiểm chứng, chưa dự báo dòng tiền hoặc tuyên bố hiệu quả đã đạt.

### Lát thực hiện

1. Thêm kiểm thử cho độ nhạy theo từng khoản thu và bộ chọn đề xuất; sau đó viết logic server.
2. Bổ sung endpoint và kiểu dữ liệu; gắn thẻ “Bước tiếp theo đề xuất” vào kết quả MORPHOS với hành động AI chọn và nút “Chạy thử”.
3. Thêm độ nhạy theo từng khoản thu, sắp xếp khoản có ngưỡng trễ thấp trước.
4. Điều chỉnh thư đàm phán để thể hiện nguyên nhân và phương án MORPHOS đã kiểm chứng, vẫn cần người dùng duyệt.
5. Thêm prototype “Đề xuất mới” cho theo dõi thực tế cùng tiêu chí kiểm chứng và nhãn dữ liệu mô phỏng.
6. Vẽ SVG vòng lặp có màu theo vai trò, thay đúng hình/caption Hình 1 trong DOCX, render lại để kiểm tra trang.

### Tiêu chí nghiệm thu

- AI chỉ chọn `candidate_id` từ danh sách kịch bản server trả về; schema không cho AI trả số tiền/ngày tự do. Không có ứng viên hoặc đầu ra không hợp lệ thì không có nút chạy từ đề xuất AI.
- Khi bấm “Chạy thử”, frontend gửi đúng kịch bản server đã gắn, server tính lại và chỉ kết quả mới của MORPHOS được dùng làm kết quả.
- Độ nhạy từng khoản thu thay đổi đúng một khoản mỗi lần; ngưỡng trễ được xác định bằng trạng thái và mốc dưới dự phòng từ bộ tính, có nhãn “ít nhất N ngày” nếu chạm trần quét.
- Số liệu trong thư khớp đầu ra MORPHOS; nội dung không tự gửi; người dùng còn quyền sửa trước khi sao chép.
- Prototype theo dõi không trình bày số liệu mô phỏng như dữ liệu vận hành, không gắn nhãn dự báo AI; tiêu chí kiểm chứng được ghi rõ.
- Build frontend, kiểm thử backend và render DOCX hoàn tất; không commit hoặc push.
