# Thanh toán chuyển khoản QR qua SePay

Khách chọn **VietQR** -> backend tạo đơn `PENDING` và giữ ghế -> trang `/payment/qr/<mã đơn>` hiện mã
VietQR (số tài khoản, số tiền, nội dung điền sẵn) -> khách chuyển khoản -> SePay gọi webhook
`POST /api/payment/sepay-webhook` -> backend kiểm tra và chuyển đơn sang `BOOKED` -> trang QR tự báo thành công
(hỏi server mỗi 3 giây).

Nội dung chuyển khoản = tiền tố `VE` + mã đơn 18 ký tự, ví dụ `VE261214ABCDEFGH1234`.

## 1. Cấu hình

`.env` ở gốc repo (thiếu số tài khoản hoặc khóa bí mật thì phương thức này báo "chưa sẵn sàng", không tạo đơn):

| Biến | Giá trị |
|---|---|
| `SEPAY_ACCOUNT_NUMBER` | Số tài khoản MBBank đã liên kết với SePay (nếu SePay cấp tài khoản ảo VA để nhận tiền thì điền VA) |
| `SEPAY_ACCOUNT_NAME` | Tên chủ tài khoản, chỉ để hiển thị |
| `SEPAY_WEBHOOK_SECRET` | Khóa bí mật webhook; tạo bằng `openssl rand -hex 32` |
| `SEPAY_CODE_PREFIX` | `VE` (2-5 chữ cái, phải trùng với SePay) |
| `SEPAY_BANK_BIN`, `SEPAY_BANK_NAME` | `970422`, `MBBank` |

Sau khi sửa: `docker compose up -d backend`.

Trên https://my.sepay.vn:

1. **Cấu hình Công ty -> Cấu hình chung -> Cấu trúc mã thanh toán**: thêm mẫu có tiền tố `VE`, hậu tố tối thiểu `18`,
   tối đa `18`, loại ký tự **Số và chữ**, đang hoạt động.
2. **Tích hợp Webhook -> Thêm webhook**:
   - Sự kiện: có tiền vào; tài khoản: MBBank đã liên kết.
   - URL: `https://<tên miền>/api/payment/sepay-webhook`.
   - Xác thực: **HMAC-SHA256**, khóa bí mật = `SEPAY_WEBHOOK_SECRET`.
   - Content-Type: JSON.
   - Bật "Chỉ gửi khi có mã thanh toán" (giao dịch cá nhân khác của tài khoản sẽ không bị gửi sang web) và
     "Tự động gửi lại khi server trả lỗi".

## 2. Thử trên máy local

DB đang chạy cần migration 008 (DB tạo mới thì tự có):

```
docker compose exec postgres psql -U postgres -d cinema_booking_db -v ON_ERROR_STOP=1 -f /cinema/migrations/008-sepay-payment.sql
docker compose up -d --build backend web
```

**Cách A: giả lập, không mất tiền.** Đặt vé, chọn VietQR, giữ trang QR mở rồi chạy (nội dung và số tiền lấy trên trang):

```
node scripts/sepay-test-webhook.mjs VE261214ABCDEFGH1234 150000
```

**Cách B: chuyển khoản thật.** SePay không gọi được `localhost`, nên cần một URL công khai tạm thời:

```
docker compose -f docker-compose.yml -f docker-compose.tunnel.yml up -d
docker compose -f docker-compose.yml -f docker-compose.tunnel.yml logs tunnel
```

Lấy địa chỉ `https://....trycloudflare.com` trong log, điền vào SePay kèm `/api/payment/sepay-webhook`. Chỉ đường dẫn này
được mở ra ngoài. Địa chỉ đổi mỗi lần khởi động lại tunnel. Thử xong thì đóng:

```
docker compose -f docker-compose.yml -f docker-compose.tunnel.yml rm -sf tunnel webhook-gate
```

## 3. Backend xử lý webhook thế nào

Kiểm tra chữ ký HMAC trên nội dung gốc và thời gian gửi (lệch quá 5 phút thì từ chối, HTTP 401). Mỗi giao dịch
(`id` của SePay) chỉ được xử lý một lần, nên SePay gửi lại không sao.

| Tình huống | Kết quả |
|---|---|
| Đúng hoặc dư tiền, đơn đang chờ | Đơn `BOOKED`; phần dư vào danh sách hoàn tiền (`OVERPAID`) |
| Thiếu tiền | Đơn vẫn chờ, số tiền đã chuyển vào danh sách hoàn tiền (`UNDERPAID`) |
| Đơn đã thanh toán rồi | Hoàn tiền (`DUPLICATE_PAYMENT`) |
| Đơn đã hết hạn / đã hủy | Không mở lại đơn (ghế có thể đã bán), hoàn tiền (`PAID_AFTER_EXPIRY` / `PAID_AFTER_CANCELLATION`) |
| Giao dịch không có mã đơn | Bỏ qua, không lưu |

Mọi giao dịch của đơn nằm trong bảng `payment_transactions` (`provider = 'SEPAY'`, `reference_code` = mã FT của ngân hàng).
SePay chỉ báo có tiền, **không tự hoàn tiền**: admin xem `GET /api/admin/refunds`, chuyển khoản trả khách bằng tay rồi
`PUT /api/admin/refunds/{id}` với `{"status": "REFUNDED"}` (hiện chưa có màn hình quản trị cho phần này).

## 4. Đưa lên server

1. Backup DB, áp `008-sepay-payment.sql` **trước** khi chạy backend mới.
2. Thêm các biến `SEPAY_*` vào `.env` trên server, dùng khóa bí mật **khác** với local.
3. `docker compose up -d --build backend web`.
4. Tạo webhook thứ hai trên SePay với URL tên miền thật, và tắt webhook của local: nếu cả hai cùng bật, server không có
   đơn tương ứng chỉ ghi log `PAYMENT_ORDER_NOT_FOUND` và bỏ qua.

Tài liệu SePay: https://docs.sepay.vn/tich-hop-webhooks.html, https://developer.sepay.vn/vi/sepay-webhooks/xac-thuc
