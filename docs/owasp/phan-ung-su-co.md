# Quy trình phản ứng sự cố (OWASP A09-B4)

Áp dụng cho `backend-nodejs`. Nguồn sự thật: `src/common/security-log.ts` (danh sách event),
`src/common/security-alerts.ts` (luật cảnh báo), `src/common/alert-webhook.ts` (đẩy cảnh báo ra webhook).

## 0. Chuẩn bị chung

- Mỗi event là **một dòng JSON trên stdout**: `{at, level, event, outcome, userId, ip, requestId, method, path, ...}`
  (cần `LOG_FORMAT=json`). Cảnh báo là dòng `level: "ALERT"`, `event: "SECURITY_ALERT"` với `rule`, `key`, `count`,
  `windowSec`, `trigger`. Nếu có `ALERT_WEBHOOK_URL`, kênh chat nhận `{event, severity, count, window, ts, instance, text}`
  (không có username/email/ip); chi tiết phải tra trong log.
- Luật cảnh báo đếm **trong bộ nhớ, theo từng instance**: chạy nhiều instance thì phải gộp log khi điều tra.
- Lấy log (ví dụ systemd; với Docker dùng `docker logs`): `journalctl -u cinema-api --since "1 hour ago" -o cat > /tmp/api.log`
- Truy vấn mẫu (dòng không phải JSON bị bỏ qua):

```bash
J='fromjson? // empty'
# mọi cảnh báo
jq -Rc "$J | select(.event==\"SECURITY_ALERT\")" /tmp/api.log
# toàn bộ dấu vết của một request / user / IP
jq -Rc "$J | select(.requestId==\"<id>\")" /tmp/api.log
jq -Rc "$J | select(.userId==\"<uuid>\")" /tmp/api.log
jq -Rc "$J | select(.ip==\"<ip>\") | [.at,.event,.outcome,.path] | @tsv" -r /tmp/api.log
# đếm event theo loại trong khoảng thời gian
jq -Rr "$J | select(.at >= \"2026-12-07T08:00\") | .event" /tmp/api.log | sort | uniq -c | sort -rn
```

- Ghi lại: thời điểm phát hiện, người xử lý, truy vấn đã chạy, quyết định. Thay đổi quyền admin để lại vết
  trong `audit_logs` (`event = 'ADMIN_ACTION'`).

### Thu hồi phiên của một người dùng (dùng ở nhiều mục bên dưới)

Access token và refresh token mang claim `ver`; middleware (`src/auth/security.middleware.ts`) trả 401 khi `ver`
khác `users.token_version`. Tăng cột này là đăng xuất mọi thiết bị ngay lập tức:

```sql
UPDATE users SET token_version = token_version + 1, refresh_token_hash = NULL WHERE id = '<uuid>';
-- hạ quyền admin bị chiếm:  ..., role = 'ROLE_USER'
```

Đổi mật khẩu và mỗi lần đăng nhập mới cũng tăng `token_version` (mỗi user một phiên, `auth.controller.ts`), nên
sau khi thu hồi phải chắc kẻ tấn công không còn mật khẩu (yêu cầu đổi mật khẩu, bật MFA). Thu hồi **toàn bộ** người dùng: đổi `JWT_SECRET` và khởi động
lại (mọi token cũ mất hiệu lực, mọi người phải đăng nhập lại).

## 1. Theo từng luật cảnh báo (`rule`)

| Luật | Ngưỡng | Ý nghĩa |
|---|---|---|
| `LOGIN_BRUTE_FORCE_USER` | 10 lần `AUTH_LOGIN_FAILED`/`AUTH_LOGIN_LOCKED` / 5 phút, theo username | dò mật khẩu một tài khoản |
| `LOGIN_STUFFING_IP` | 50 / 5 phút, theo IP | credential stuffing từ một IP |
| `ACCESS_DENIED_PROBE` | 5 `ACCESS_DENIED` / phút, theo user hoặc IP | dò quyền, IDOR, user gọi `/api/admin` |
| `TOKEN_ABUSE_IP` | 20 `AUTH_TOKEN_INVALID`/`AUTH_REFRESH_FAILED` / 5 phút, theo IP | token giả/hết hạn hàng loạt |
| `PAYMENT_TAMPERING` | 1 `PAYMENT_SIGNATURE_INVALID`/`PAYMENT_AMOUNT_MISMATCH`/`PAYMENT_MERCHANT_INVALID` | sửa tham số VNPay |
| `PAYMENT_NEEDS_REFUND` | 1 lần, theo orderCode | VNPay đã trừ tiền cho đơn không còn giữ được |
| `ROLE_GRANTED_ADMIN` | 1 lần `USER_ROLE_CHANGED` với `to = ROLE_ADMIN` | nâng quyền, phải có người xác nhận |
| `ORDER_CANCEL_SPIKE` | 20 `ORDER_CANCELLED` / 10 phút | huỷ hàng loạt |
| `ADMIN_MASS_DELETE` | 20 DELETE thành công / 5 phút, theo admin | admin (hoặc token admin bị lộ) xoá hàng loạt |
| `SERVER_ERROR_SPIKE` | 20 `HTTP_SERVER_ERROR`/`PAYMENT_IPN_ERROR` / 5 phút | lỗi hệ thống, CSDL, có thể bị tấn công |

**LOGIN_BRUTE_FORCE_USER / LOGIN_STUFFING_IP**
1. `jq -Rc "$J | select(.event|test(\"AUTH_LOGIN\")) | [.at,.event,.username,.ip] | @tsv" -r /tmp/api.log`
2. Có `AUTH_LOGIN_SUCCESS` của cùng username/IP sau chuỗi thất bại không? Có thì coi như tài khoản bị chiếm: thu hồi
   phiên, yêu cầu đổi mật khẩu, kiểm tra hoạt động của userId đó (đặt vé, đổi email `USER_EMAIL_CHANGED`, MFA).
3. Khoá tạm theo username đã tự động (5 lần sai, 1→60 phút, trong bộ nhớ). IP xấu: chặn ở nginx (`deny <ip>;`) hoặc firewall.

**ACCESS_DENIED_PROBE**: xem `path` bị từ chối. User thường gọi `/api/admin/**` nhiều lần hoặc thử ID của người
khác → thu hồi phiên, cân nhắc khoá tài khoản; kiểm tra không có response 200 xen giữa cho cùng đường dẫn.

**TOKEN_ABUSE_IP**: thường là client cũ hoặc bot. Nếu token hợp lệ về chữ ký nhưng sai `iss`/`aud` hoặc có nhiều
`AUTH_REFRESH_REUSE`, nghi lộ `JWT_SECRET` → đổi secret (thu hồi toàn bộ).

**PAYMENT_TAMPERING**
1. `jq -Rc "$J | select(.event|test(\"^PAYMENT_\")) | select(.orderCode==\"<code>\")" /tmp/api.log`
2. Request đã bị từ chối (IPN trả RspCode 97 chữ ký sai / 04 sai số tiền / 99 sai merchant; return trả 400);
   không cần sửa dữ liệu. Nếu đến từ IPN mà IP không thuộc
   VNPay → kiểm tra allow/deny nginx. Lặp lại liên tục → chặn IP.
3. Nhiều `PAYMENT_SIGNATURE_INVALID` từ IP VNPay thật → nghi `VNPAY_HASH_SECRET` sai/đã đổi: đối chiếu với cổng merchant.

**PAYMENT_NEEDS_REFUND** (xem mục 3 đối soát): khách đã trả tiền nhưng đơn đã hết hạn/huỷ. Hệ thống đã tạo dòng
`refund_requests` (`reason` = `PAID_AFTER_EXPIRY`/`PAID_AFTER_CANCELLATION`). Hoàn tiền trên cổng VNPay rồi đánh dấu
`PUT /api/admin/refunds/{id}` `{"status":"REFUNDED"}` (hoặc `REJECTED` kèm lý do ghi ngoài hệ thống).

**ROLE_GRANTED_ADMIN**: xác nhận với người có thẩm quyền trong vòng vài phút. Không có yêu cầu → hạ quyền + thu hồi
phiên cả người được nâng (`targetUserId`) lẫn admin thực hiện (`userId`), tra `audit_logs` của admin đó.

**ORDER_CANCEL_SPIKE / ADMIN_MASS_DELETE**
```sql
SELECT at, actor_id, action, target_type, target_id, status FROM audit_logs
 WHERE at > now() - interval '1 hour' AND event = 'ADMIN_ACTION' ORDER BY at;
```
Không phải thao tác có kế hoạch → thu hồi phiên admin, khôi phục từ backup, bật `ADMIN_MFA_REQUIRED=true` nếu chưa bật.

**SERVER_ERROR_SPIKE**: `jq -Rc "$J | select(.event==\"HTTP_SERVER_ERROR\" or .event==\"DB_ERROR_MASKED\")"` lấy
`requestId`, `path`, lỗi. Kiểm tra CSDL (kết nối, quyền của `cinema_app`: mã `42501`), dịch vụ ngoài
(`EXTERNAL_SERVICE_ERROR`), migration thiếu (`42P01`). `PAYMENT_IPN_ERROR` → VNPay sẽ gửi lại IPN; sau khi sửa,
đối soát (mục 3).

## 2. Event quan trọng không qua luật (vẫn phải theo dõi)

| Event (level) | Ý nghĩa | Xử lý |
|---|---|---|
| `AUTH_REFRESH_REUSE` | refresh token đã xoay vòng bị dùng lại → hệ thống **đã** tăng `token_version` (thu hồi mọi phiên của user) | Dấu hiệu token bị đánh cắp (XSS, máy bị nhiễm). Liên hệ người dùng, yêu cầu đổi mật khẩu; xem IP/UA các lần refresh trước đó |
| `PAYMENT_LEDGER_UNAVAILABLE` (ALERT) | bảng `payment_transactions`/`refund_requests` thiếu; thanh toán vẫn được xác nhận nhưng **không ghi sổ, không tạo yêu cầu hoàn tiền**, chống replay theo `vnp_TransactionNo` mất tác dụng | Chạy `migrations/004-payment-transactions.sql` ngay (role chủ sở hữu), rồi đối soát thủ công mọi đơn trong khoảng thời gian có event này (mục 3) |
| `AUDIT_LOG_WRITE_FAILED` (ERROR) | ghi `audit_logs` lỗi; chỉ log **một lần**, sau đó im lặng (42P01 thì ngừng thử tới khi restart). Bản stdout vẫn còn | Xem `code`: `42P01` → chạy `002-audit-logs.sql`; `42501` → chạy lại `scripts/db/create-app-role.sql`. Khởi động lại; bù dữ liệu từ dòng `ADMIN_ACTION` trên stdout nếu cần |
| `PAYMENT_IPN_REPLAY` | `vnp_TransactionNo` đã có trong sổ | Bình thường nếu VNPay gửi lại; nhiều lần từ IP lạ → chặn |
| `PAYMENT_AMOUNT_MISMATCH`, `PAYMENT_MERCHANT_INVALID` | số tiền / TMN code không khớp | như `PAYMENT_TAMPERING` |
| `MFA_LOCKED` | sai mã MFA quá nhiều khi setup/disable (429) | Có thể là kẻ đã có phiên đăng nhập muốn tắt MFA: thu hồi phiên, liên hệ chủ tài khoản |
| `MFA_DISABLED`, `MFA_DISABLE_FAILED` | tắt MFA (thành công / sai mật khẩu hoặc mã) | Với admin: xác nhận với người đó; không phải họ → thu hồi phiên, bật lại MFA |
| `MFA_UNAVAILABLE` | dùng MFA khi thiếu `MFA_ENCRYPTION_KEY` (503) | Sự cố cấu hình: khôi phục đúng khoá cũ (khoá mới làm mọi secret đã đăng ký vô dụng) |
| `AUTH_ACCOUNT_LOCKED` | lần sai này làm khoá tài khoản | Theo dõi cùng `LOGIN_BRUTE_FORCE_USER` |
| `USER_EMAIL_CHANGED`, `USER_PASSWORD_CHANGED` | đổi email / mật khẩu | Nếu ngay sau đăng nhập từ IP lạ → nghi chiếm tài khoản |
| `CLIENT_ERROR` | lỗi JS từ trình duyệt | Tăng đột biến sau khi deploy → rollback frontend |

Khôi phục MFA cho admin mất thiết bị (sau khi xác minh danh tính, theo `migrations/005-mfa.sql`):
```sql
UPDATE users SET mfa_enabled = false, mfa_secret_enc = NULL, mfa_last_step = NULL,
                 token_version = token_version + 1 WHERE username = '<username>';
```

## 3. Đối soát VNPay thủ công

Dùng khi có `PAYMENT_NEEDS_REFUND`, `PAYMENT_LEDGER_UNAVAILABLE`, `PAYMENT_IPN_ERROR`, hoặc khách báo "đã trừ tiền
nhưng không có vé".

1. Xuất danh sách giao dịch thành công trong khoảng thời gian từ cổng merchant VNPay (mã đơn = `vnp_TxnRef`,
   số GD = `vnp_TransactionNo`, số tiền).
2. So với sổ và trạng thái vé:
```sql
SELECT order_code, vnp_transaction_no, amount, status, created_at FROM payment_transactions
 WHERE created_at BETWEEN '<từ>' AND '<đến>' ORDER BY created_at;
SELECT order_code, status, count(*) FROM tickets WHERE order_code IN ('<mã1>', '<mã2>') GROUP BY 1, 2;
SELECT id, order_code, amount, reason, status FROM refund_requests WHERE status = 'PENDING' ORDER BY created_at;
```
3. Xử lý từng chênh lệch:
   - VNPay thành công, vé vẫn `PENDING` → kiểm tra log IPN của mã đó; ghế còn trống thì để VNPay gửi lại IPN
     hoặc dùng chức năng truy vấn/gửi lại IPN trên cổng merchant. Không sửa tay trạng thái vé khi chưa đối chiếu ghế.
   - VNPay thành công, vé `EXPIRED`/`CANCELLED` → phải hoàn tiền: đảm bảo có dòng `refund_requests` (thiếu do
     ledger chưa có → ghi nhận ngoài hệ thống), hoàn trên cổng VNPay, rồi `PUT /api/admin/refunds/{id}`.
   - Có trong sổ nhưng VNPay không có → nghi giả mạo, giữ nguyên bằng chứng (log, `payment_transactions`), báo VNPay.
4. Lưu biên bản đối soát (file xuất, truy vấn, kết quả).

## 4. Sau sự cố

- Đổi các bí mật có thể đã lộ: `JWT_SECRET`, `VNPAY_HASH_SECRET` (cả trên cổng VNPay), mật khẩu `cinema_app`,
  `ALERT_WEBHOOK_URL`, Cloudinary/SMTP.
- Bổ sung luật cảnh báo/kiểm thử còn thiếu (`security-alerts.ts`, `scripts/owasp-smoke.sh`), cập nhật
  `docs/owasp/threat-model-checklist.md`.
