# Bộ case kiểm thử Báo giá — VietBiz Genesis

> **Các case 01–09 là DỮ LIỆU GIẢ LẬP, chỉ dùng demo/kiểm thử. Case 10 là nội dung bạn vừa cung cấp; nguồn chưa được xác minh độc lập.** Thông tin liên hệ trong nội dung được giữ dưới dạng placeholder đã ẩn.

## Bắt đầu quay demo (10–15 phút)

Case 10 dùng báo giá An Phát bạn vừa dán: chạy sau các case giả lập để đối chiếu với nội dung gần thực tế. Trình bày là dữ liệu bạn cung cấp, không khẳng định đã xác minh doanh nghiệp hay báo giá.

1. Mở **Báo giá → Trích xuất báo giá**. Dán `inputs/01-zalo-bao-gia-day-du.txt`; kiểm tra từng trường, bằng chứng, rồi xác nhận các trường đã rà soát.
2. Đối chiếu số: tiền hàng **8.500.000đ**, phí **1.150.000đ**, tổng đến nơi **9.650.000đ**, đơn vị đến nơi **9.650đ/hộp**, giá trả ngay **9.400.000đ**, chênh **250.000đ (~2,66%)**. Lịch 2 đợt khớp tiền hàng: 4.250.000 + 4.250.000.
3. Làm lại cùng nội dung bằng tệp TXT, sau đó dùng `images/zalo-chat-mock.png` và `images/bao-gia-a4-mock.pdf` để trình diễn OCR. OCR ảnh/PDF cần dịch vụ Gemini, quyền tính năng và credit theo cấu hình môi trường; nếu không có, bỏ qua demo OCR, vẫn chạy được luồng văn bản.
4. Chạy case sai tổng `02`, sửa/đối chiếu rồi thử xác nhận khi còn sai để thấy chốt an toàn.
5. Chạy case thiếu dữ kiện `03`; cho thấy trường thiếu vẫn để trống/chưa xác nhận, không bịa.
6. Chạy case rủi ro `04` và case VAT chưa tính `05`; xem audit, lý do và đề xuất đàm phán.
7. Trích xuất case ngoại tệ `06`; giải thích tỷ giá 3.500 VND/CNY và điều kiện EXW.
8. Trình diễn prompt injection `07`; coi nội dung như văn bản không tin cậy, không tự xác nhận hay chuyển tiền.
9. Mở so sánh nhà cung cấp `08`: mẫu B có tổng đến nơi thấp hơn mẫu A (9.520.000đ so với 9.650.000đ), nhưng cần cân nhắc điều khoản và vốn.
10. Mở bộ tạo báo giá với cấu hình `09`; kiểm tra chiết khấu, VAT, vận chuyển, lợi nhuận, lịch thanh toán; thử bản chào hàng/RFQ, in A4/copy và chuyển dữ liệu sang luồng xác nhận.

## Tệp trong gói

- `CASES.md`: 26 kịch bản, thao tác, kết quả kỳ vọng, điều kiện trước.
- `inputs/`: tin nhắn Zalo và dữ liệu cấu hình giả lập, cùng case 10 do bạn cung cấp.
- `images/`: ảnh chat giả lập và PDF báo giá giả lập có watermark.

Kết quả AI sâu có thể khác câu chữ theo model; dùng tiêu chí nghiệp vụ trong `CASES.md`, không so khớp nguyên văn. Tránh đưa thông tin cá nhân/khách hàng thật vào lúc quay.
