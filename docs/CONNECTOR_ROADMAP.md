# Roadmap Đồng Bộ Dữ Liệu

## Nguyên tắc
- Không tự động trừ tiền, chuyển khoản hoặc xác nhận giao dịch.
- Dữ liệu thật phải gắn nguồn, kỳ, tiền tệ và workspace.
- Connector đọc dữ liệu trước; các bước ghi đè hay thanh toán đều cần xác nhận người dùng.

## Pha 1 — CSV / Excel thủ công
- Shopee settlement export.
- TikTok settlement export.
- VietQR / SePay sao kê.
- KiotViet / Sapo export.

## Pha 2 — Connector demo
1. Shopee Seller API: đơn hàng, hoàn hàng, settlement.
2. TikTok Shop Open API: đơn hàng, đối soát, hoàn/khấu trừ.
3. VietQR / SePay: webhook dòng tiền vào.
4. KiotViet / Sapo: SKU, tồn kho, thu/chi và giá vốn.

## Pha 3 — Production
- OAuth và quản lý refresh token theo workspace.
- Postgres, webhook idempotency và reconciliation.
- Đồng bộ lịch, cảnh báo lệch, RBAC kế toán – mua hàng.

## Pha 4 — High-Margin Add-on
- Chỉ đề xuất ứng vốn sau khi MORPHOS chứng minh đòn bẩy có lãi ròng dương.
- Không thay thế quyết định tài chính và không cam kết duyệt vốn.
- Thanh toán hộ / ký quỹ NCC cần hợp đồng, KYC/AML, escrow và audit đầy đủ.
