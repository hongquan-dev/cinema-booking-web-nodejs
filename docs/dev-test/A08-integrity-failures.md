# A08 — Software and Data Integrity Failures (Toàn vẹn dữ liệu và phần mềm)

## 1. Là gì?
Hệ thống **tin dữ liệu hoặc mã mà không kiểm tra nguồn gốc**: chấp nhận callback thanh toán giả, xử lý một giao dịch hai lần, nhận object từ client rồi ghi thẳng vào DB, deploy bản build không rõ ai tạo ra.

Với hệ thống đặt vé, điểm nóng nhất là **luồng VNPay**:

```
FE ──create-url──▶ BE ──URL đã ký──▶ VNPay
                                       │
         ◀── return URL (có chữ ký) ────┤   ← thanh toán thành công: cũng xác nhận đơn (cùng kiểm tra như IPN)
BE ◀──────── IPN (server-to-server) ───┘   ← xác nhận/hủy đơn; vẫn cần khi người dùng không quay lại trang kết quả
```

## 2. Đã triển khai ✅

| Kiểm soát | Ở đâu |
|---|---|
| Kiểm chữ ký HMAC-SHA512 của VNPay bằng `timingSafeEqual` | payment service |
| Kiểm `vnp_TmnCode` và **số tiền** khớp với đơn | payment service |
| IPN idempotent: gọi lại → `RspCode 02`, không xử lý lần 2 | payment service |
| Bảng `payment_transactions` có UNIQUE `vnp_TransactionNo`, chống replay và refund trùng | `migrations/004-payment-transactions.sql` |
| Thiếu bảng ledger ở production → từ chối IPN (`RspCode 99`, VNPay gửi lại sau) | `payment-ledger.ts` (fail-closed) |
| Return URL phải đúng chủ đơn, cần đủ `vnp_*` + chữ ký hợp lệ; kết quả **thành công** của đơn PENDING được xác nhận luôn (cùng kiểm tra chữ ký, merchant, số tiền, ledger như IPN). Kết quả thất bại không đổi đơn (để IPN xử lý / người dùng thanh toán lại hoặc hủy). Quyết định sản phẩm: chạy được khi không có IPN URL công khai | `payment.service.ts` (`processReturn`) |
| DTO whitelist: client không gửi được `price`, `userId`, `role`... | `common/validation.ts`, các DTO |
| CI: chứng thực nguồn gốc bản build (`attest-build-provenance`) | `.github/workflows/security.yml` |

## 3. Chưa đáp ứng ⚠️

| Việc | Lý do | Ai làm |
|---|---|---|
| Đăng ký IPN URL `https://<api-domain>/api/payment/vnpay-ipn` trên cổng merchant VNPay | Chưa đăng ký thì đơn không bao giờ được xác nhận | Chủ tài khoản VNPay |
| Điền dải IP của VNPay vào khối `allow` của nginx | Chưa điền thì mọi IPN bị chặn; chữ ký vẫn chặn giả mạo, nhưng endpoint bị dò | DevOps |
| Đặt `VITE_PAYMENT_HOSTS` đúng host VNPay production khi build FE | Mặc định chỉ có sandbox và `pay.vnpay.vn` | DevOps |
| Deploy chỉ dùng artifact đã chứng thực | Job `provenance` chỉ chạy khi Actions được bật | DevOps |

## 4. Cách kiểm tra

**Test tự động**
```bash
cd backend-nodejs && npx jest payment ledger-refund
```

**Thử tay (sandbox VNPay)**

| Thao tác | Kết quả đúng |
|---|---|
| Đặt vé → trả tiền trên sandbox | vé BOOKED; `payment_transactions` có bản ghi CONFIRMED |
| Gọi lại **cùng** URL IPN | `{"RspCode":"02"}`, không tạo bản ghi mới |
| Sửa 1 ký tự trong `vnp_Amount` rồi gọi IPN | `{"RspCode":"97"}` (sai chữ ký) |
| Gọi IPN với số tiền khác đơn (chữ ký hợp lệ) | `{"RspCode":"04"}` |
| Gọi `/api/payment/vnpay-callback` thiếu `vnp_SecureHash` | `400` |
| Chỉ mở return URL, **không** có IPN | vé vẫn PENDING (return URL không xác nhận đơn) |
| Gọi IPN từ IP ngoài danh sách (sau nginx) | `403` |

```sql
SELECT vnp_transaction_no, status FROM payment_transactions ORDER BY id DESC LIMIT 5;
```

**Chạy cả bộ:** `bash scripts/owasp-smoke.sh` (mục 9).
