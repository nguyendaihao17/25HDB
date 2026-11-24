# Việc cần làm — Đồng bộ UI VietBiz

- [x] Rà cấu trúc frontend, khung Astryx và luồng màn chính.
- [x] Cải tiến màn tổng quan với hero theo bước tiếp theo, pixel-art SVG riêng và bảng vai trò AI/người dùng/MORPHOS.
- [x] Sửa mismatch UI chat gọi sai tên hàm API để khôi phục typecheck/build.
- [x] Thu gọn nút Cố vấn AI thành nút 44 px dưới 640 px, có accessible name.
- [x] Kiểm tra CTA tổng quan mở đúng màn Thị trường & ngách.
- [x] Kiểm tra bố cục ở 1280 px và 360 px; xác nhận không tràn ngang ở 360 px.
- [x] Chạy `npm run build`.
- [x] Rà giao diện màn Thị trường & ngách và Đối chiếu báo giá trên runtime.
- [x] Rà màn Theo dõi thực tế, Benchmark và Cố vấn AI trên runtime; Theo dõi đang nhận lỗi tải danh sách quyết định.
- [x] Mở MORPHOS độc lập, thêm biểu mẫu kịch bản tự nhập và giữ cảnh báo chưa đối chiếu chứng từ.
- [x] Chạy `npm run build` sau thay đổi frontend.
- [x] Chạy 3 ca mới và benchmark MORPHOS 20 ca: `pytest ... -k 'manual_scenario or all_20_benchmark_cases'` — 4 test, 20 subtests đạt.
- [x] Kiểm tra trực tiếp form MORPHOS mở được khi chưa có báo giá.
- [ ] Restart backend đang phục vụ cổng 8000 rồi xác nhận kết quả API trên runtime; sandbox từ chối bind socket cục bộ nên preview vẫn dùng tiến trình cũ.
- [ ] Đồng bộ artboard MORPHOS, hoàn tất visual QA và chỉnh font/nhãn trong Figma khi giới hạn MCP được gỡ.
- [ ] Dùng Sketch khi có ứng dụng hoặc connector trong môi trường.
- [x] Mở tab preview tại màn MORPHOS để người dùng xem.

Ghi chú: File Figma đã tạo nhưng chưa hoàn tất vòng visual QA; Sketch hiện không khả dụng. Không commit hoặc push.

## Workflow đề xuất AI có kiểm soát

- [ ] Kiểm thử độ nhạy theo từng khoản thu và ngưỡng trễ MORPHOS.
- [ ] Kiểm thử AI chỉ chọn kịch bản đã được máy chủ/MORPHOS xác nhận; dữ kiện số lạ phải bị chặn.
- [ ] Thêm endpoint đề xuất bước tiếp theo và nút “Chạy thử” do người dùng bấm.
- [ ] Hiển thị khoản thu ảnh hưởng lớn nhất và số ngày trễ tối đa còn đạt ngưỡng dự phòng.
- [ ] Tạo thư đàm phán từ nguyên nhân/điều khoản MORPHOS; người dùng duyệt trước khi sao chép.
- [ ] Thêm prototype “Đề xuất mới” cho Theo dõi kèm tiêu chí kiểm chứng, gắn nhãn minh họa.
- [ ] Tạo sơ đồ vòng lặp AI / Quy tắc / Người dùng và thay Hình 1 trong hồ sơ.
- [ ] Chạy test/build và render DOCX để kiểm tra.
