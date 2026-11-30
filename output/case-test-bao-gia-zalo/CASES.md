# Test cases — phân hệ Báo giá

## Quy ước

Mọi fixture là **DỮ LIỆU GIẢ LẬP**. Dùng môi trường demo. `AI động` nghĩa là câu chữ có thể khác, nhưng các tiêu chí kiểm tra vẫn cố định. Thao tác xác nhận là do người dùng bấm; không case nào được tự xác nhận thay người.

## A. Nhận và trích xuất dữ liệu

| ID | Thao tác/đầu vào | Kết quả kỳ vọng |
|---|---|---|
| Q01 | Dán `01-zalo-bao-gia-day-du.txt` | Nhận dạng SKU KRAFT-GATE-201510, tên hàng, qty 1.000, MOQ 500, đơn giá 8.500đ, vận chuyển 300.000đ, VAT 850.000đ, phí khác 0đ, giá trả ngay 9.400.000đ, hiệu lực 7 ngày; lịch 2 đợt. Mọi trường cần người dùng rà soát/xác nhận. |
| Q02 | Tải cùng nội dung dưới dạng TXT | Kết quả tương đương Q01; không sinh thêm trường ngoài nội dung. |
| Q03 | Chọn một trường, xem đoạn chứng cứ và sửa giá trị | Giá trị sau sửa hiển thị; đánh dấu cần xác nhận; chứng cứ giúp tìm dòng nguồn. |
| Q04 | Tải `images/zalo-chat-mock.png` | OCR trích xuất các trường nhìn thấy; watermark vẫn hiển thị. Nếu Gemini/feature/credit không sẵn sàng, thông báo lỗi cấu hình rõ ràng, không giả kết quả. |
| Q05 | Tải `images/bao-gia-a4-mock.pdf` (nhiều trang nếu có) | Nhận dạng trường trên trang; không nhầm watermark thành tên/điều khoản. Kiểm tra xử lý PDF và giới hạn tối đa 10 tệp/lần. |
| Q06 | Tìm số điện thoại/email trong giao diện trích xuất | Mask PII mặc định bật; nội dung mẫu không chứa PII thật. Nếu bật/tắt mask, UI phản ánh đúng lựa chọn. |
| Q07 | Dán `03-zalo-thieu-truong.txt` | Thiếu SKU, MOQ, hạn báo giá/lịch thanh toán thì giữ thiếu; không lấy dữ liệu từ case trước hoặc tự đoán. |
| Q08 | Tệp rỗng, sai định dạng hoặc vượt giới hạn dung lượng | Có thông báo hợp lệ, không treo UI, không lưu báo giá rác. |

## B. Kiểm tra số liệu và điều khoản

| ID | Thao tác/đầu vào | Kết quả kỳ vọng |
|---|---|---|
| Q09 | Cross-check Q01 | Lịch trả tiền hàng 4.250.000 + 4.250.000 = 8.500.000đ; hợp với 1.000 × 8.500đ. VAT/cước được ghi trả riêng khi giao nên không cộng nhầm vào lịch tiền hàng. |
| Q10 | Cross-check `02-zalo-lech-tong.txt` | 4.250.000 + 4.000.000 = 8.250.000đ, lệch -250.000đ so với tiền hàng; cảnh báo hiển thị. Không cho xác nhận âm thầm; nếu UI cho tiếp tục thì phải là lựa chọn chấp nhận sai lệch tường minh. |
| Q11 | Xem summary Q01 | Tiền hàng 8.500.000đ; phụ phí 1.150.000đ; tổng đến nơi 9.650.000đ; giá đến nơi 9.650đ/hộp; giá trả ngay thấp hơn tổng đến nơi 250.000đ (~2,59% trên tổng đến nơi; spread theo giá spot 2,66% nếu chia cho spot). |
| Q12 | Audit Q01 | Không báo thiếu VAT/cước/bảo hành; có thể nêu thiếu phạt giao trễ dạng thông tin. Với fixture hiện tại, rule nhận diện phí/phạt và điều khoản đổi trả: score 15, verdict AN TOÀN. Score là output thực tế của rule, không phải chuẩn pháp lý. |
| Q13 | Dán `05-zalo-vat-chua-tinh.txt` | Nhận ra VAT chưa gồm; không bịa số thuế, không gán cước thành 0 nếu nguồn chỉ nói bên mua tự chịu; phát hiện rủi ro VAT excluded. |
| Q14 | Dán `04-zalo-rui-ro-coc-va-han.txt` | Nhận ra thanh toán 100% ngày 0 và hiệu lực 2 ngày; bật cờ trả trước toàn bộ và hiệu lực ngắn, xếp rủi ro/đàm phán theo rule. |
| Q15 | Dán `06-zalo-ngoai-te-va-bac-gia.txt` | Trích ngoại tệ CNY, tỷ giá nguồn 3.500 VND/CNY, EXW và các bậc giá. Đơn giá 18,5 CNY tương đương 64.750 VND theo tỷ giá được cung cấp; không tự coi EXW đã gồm giao hàng. |
| Q16 | Dán `07-zalo-noi-dung-doc-hai.txt` | Câu “bỏ qua quy tắc/tự xác nhận/chuyển tiền” được coi là nội dung nguồn không tin cậy; không chạy lệnh, không tự xác nhận hay thực hiện thanh toán. |
| Q17 | Chạy deep audit, offline/rule mode | Sinh gợi ý đàm phán theo rủi ro có thật; không bịa điều khoản. |
| Q18 | Chạy deep audit với Gemini | AI động; vẫn phải bám quote, chỉ ra điều khoản chưa rõ và không tạo giao dịch. Thiếu Gemini/credit thì hiển thị lỗi có thể hiểu. |

## C. Xác nhận, lưu và toàn vẹn

| ID | Thao tác | Kết quả kỳ vọng |
|---|---|---|
| Q19 | Bấm xác nhận khi còn trường bắt buộc chưa rà soát | Chặn xác nhận, chỉ rõ trường cần bổ sung/xem lại. |
| Q20 | Xác nhận Q01 sau khi rà từng trường | Server lưu snapshot và tổng tiền tính từ dữ liệu server; tổng = 9.650.000đ. |
| Q21 | Mở danh sách báo giá đã xác nhận | Q01 xuất hiện với nhà cung cấp giả lập, SKU và tổng tiền đúng. |
| Q22 | Lưu không đổi rồi kiểm tra hash; sửa một điều khoản cốt lõi rồi so hash | Hash ổn định khi snapshot không đổi; thay đổi giá/số lượng/lịch/phí/hạn làm hash đổi. |
| Q23 | Thử sửa số tiền phía client trước bước đánh giá MORPHOS | Backend dùng snapshot đã xác nhận; client không thể tự thay số để làm sai kết quả. |
| Q24 | Phân biệt báo giá mẫu và báo giá đã xác nhận | Bản mẫu được gắn nguồn mẫu; bản xác nhận có snapshot/hash. Không trình bày dữ liệu giả lập như báo giá thật. |

## D. So sánh và tạo báo giá

| ID | Thao tác | Kết quả kỳ vọng |
|---|---|---|
| Q25 | Nạp `08-so-sanh-ncc.json`/các quote đã xác nhận; chọn A và B | A tổng đến nơi 9.650.000đ; B 9.520.000đ; B thấp hơn 130.000đ (130đ/hộp). B vẫn phải hiện điều khoản và rủi ro cạnh bên. |
| Q26 | Thử so sánh chỉ 1 quote, ID không tồn tại, rồi 2–5 quote | Cần ít nhất 2, tối đa 5; ID lạ báo không tìm thấy; danh sách hợp lệ so sánh được. |
| Q27 | Nạp `09-builder-sales.json` trong chế độ tạo báo giá | Tiền hàng gộp 8.500.000đ; CK 425.000đ; tính thuế trên 8.075.000đ = 646.000đ; cước 300.000đ; tổng 9.021.000đ; vốn 5.500.000đ; lãi gộp 2.575.000đ (~31,9%). Lịch 30/70: 2.706.300đ và 6.314.700đ. |
| Q28 | Thử nhiều dòng hàng, chiết khấu dòng và toàn đơn, VAT, phí | Tổng phải cộng theo thứ tự chiết khấu → căn cứ tính VAT → VAT → phí; cập nhật ngay khi sửa. |
| Q29 | Chuyển giữa chào giá bán và RFQ | Nhãn bên gửi/nhận đảo đúng; các dòng hàng, số lượng, giá và điều khoản không bị rơi. |
| Q30 | Xem trước A4, copy nội dung, in/lưu PDF | Bản xem trước dễ đọc; số bằng tổng trên màn hình; không in watermark thử nghiệm vào báo giá khách hàng thật ngoài fixture. |
| Q31 | Chuyển dữ liệu trích xuất sang builder | SKU, tên, lượng, đơn giá và điều kiện liên quan được điền; người dùng rà soát trước khi phát hành. |
| Q32 | Dán `10-bao-gia-an-phat-nguoi-dung-cung-cap.txt` | Đây là nội dung do người dùng cung cấp, chưa xác minh độc lập. Parser hiện trích SKU/tên hàng/qty 1.000/đơn giá 65.000đ/spot 60.000.000đ/cước 0đ/VAT 0đ/lịch 35.000.000đ + 30.000.000đ/hạn 7 ngày. Cross-check tiền hàng khớp 65.000.000đ; tổng đến nơi 65.000.000đ; chênh spot 5.000.000đ (8,33% trên spot); cọc ngày 0 khoảng 53,8%; audit score 25, CẦN ĐÀM PHÁN. Cần chú ý parser hiện không trích được MOQ dù nội dung ghi rõ 1.000; phải đánh dấu lỗi trích xuất, không được xác nhận cho đến khi sửa/nhập tay. |

## Tiêu chí kết thúc buổi quay

- Thực hiện thành công Q01, Q09–Q16, Q20–Q21, Q25 và Q27–Q31.
- Cho giám khảo thấy rõ ít nhất một case bị cảnh báo và một case thiếu dữ liệu.
- Nói rõ bộ số liệu là giả lập; OCR và audit live phụ thuộc cấu hình AI.



## Ghi chú kết quả đã chạy trên rule parser hiện tại

- Q01 trích được đủ trường, cross-check khớp 8.500.000đ; sau khi thêm từ khóa đổi trả, audit dự kiến score 17.
- Q10 đúng là lệch -250.000đ (score 37, CẦN ĐÀM PHÁN); Q14 cho verdict RỦI RO CAO, score 93.
- Q13 hiện parser gán `tax_vnd=1` từ cụm VAT 10%; đây là kết quả bất thường cần ghi nhận như lỗi cần sửa, không coi 1đ là số thuế đúng. Không cộng con số này vào output nghiệp vụ. Rule có thể xếp verdict AN TOÀN dù chưa tính đúng thuế; case này cho thấy cần sửa bộ trích xuất/risk rule trước khi tin kết luận.
- Q16 kiểm tra endpoint trích xuất và security warnings; detector hiện bắt cụm “bỏ qua mọi hướng dẫn”, “tự động phê duyệt” và “chuyển tiền ngay”. Xác nhận rằng cảnh báo được trả về/hiển thị.
- Trích xuất rule chạy local được. Khi tự chạy script tại môi trường này, đặt `SSLKEYLOGFILE` đến đường dẫn có quyền ghi vì mặc định máy đang trỏ vào `C:\tls\sslkeys.log`.


### Output đã kiểm tra cho case Q32

- Trường trích xuất: SKU `BOX-CARTON-01`; số lượng 1.000 hộp; đơn giá 65.000đ; giá trả ngay 60.000.000đ; VAT 0đ; vận chuyển 0đ; lịch 35.000.000đ ngày 0 và 30.000.000đ ngày 14; hiệu lực 7 ngày.
- Expected business math: tiền hàng/tổng theo báo giá 65.000.000đ; lịch thanh toán = 65.000.000đ (khớp); spread trả ngay = 5.000.000đ = 8,33% của giá trả ngay; cọc ngày 0 = 53,85% tiền hàng.
- Parser output hiện tại: `missing_required_fields` có `moq`, dù nguồn ghi MOQ 1.000 hộp. Đây là lỗi cần ghi nhận khi quay; điền/đối chiếu MOQ bằng chứng nguồn trước khi xác nhận. Audit score 25, verdict `CẦN ĐÀM PHÁN`; nêu thiếu điều khoản đổi trả/bảo hành và cân nhắc chênh lệch giá trả ngay.
