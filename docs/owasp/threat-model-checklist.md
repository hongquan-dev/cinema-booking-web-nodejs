# Checklist threat model (STRIDE) cho tính năng mới / PR (OWASP A06-B8)

Dùng khi PR thêm hoặc sửa route, bảng, luồng tiền hay quyền. Người viết PR đánh dấu từng dòng (hoặc ghi "không áp
dụng"), reviewer kiểm lại. Cột "Kiểm soát đã có" là thứ **đã có trong `backend-nodejs`**: tính năng mới phải dùng lại
chúng, không tự làm bản riêng. Sau khi merge, chạy `scripts/owasp-smoke.sh` trên staging.

## 0. Câu hỏi chung (mọi PR)

- [ ] Route mới là public hay cần đăng nhập? Route public phải được thêm **có chủ đích** vào `PUBLIC_ANY_METHOD` /
      `PUBLIC_GET` trong `src/auth/security.middleware.ts` (mặc định mọi route khác cần token, `/api/admin/**` cần ROLE_ADMIN).
- [ ] Dữ liệu vào: body đi qua `validateBody` (`src/common/validation.ts`) hoặc DTO whitelist; query/param qua pipe
      (`src/common/pipes.ts`); trường thừa bị bỏ; không có mass assignment (`role`, `userId`, `status`, `amount`...).
- [ ] Truy vấn SQL dùng tham số TypeORM; `LIKE` dùng `src/common/sql-like.ts`; không ghép chuỗi.
- [ ] Lỗi: không lộ stack/SQL ra client (`src/common/errors.ts`, 500 thông điệp chung); thất bại an toàn (fail closed).
- [ ] Log: sự kiện bảo mật mới được thêm vào `SecurityEvent` (`src/common/security-log.ts`), không log mật khẩu, token,
      OTP, chữ ký; cân nhắc luật trong `src/common/security-alerts.ts`.
- [ ] Bảng mới: migration `migrations/00N-*.sql` (chạy bằng role chủ sở hữu) **và** thêm bảng vào
      `backend-nodejs/scripts/db/create-app-role.sql` (spec `startup-checks.spec.ts` sẽ fail nếu quên).
- [ ] Biến môi trường mới: có trong `.env.example`, giá trị sai thì từ chối khởi động (`src/common/startup-checks.ts`).
- [ ] Gọi dịch vụ ngoài có timeout (`EXTERNAL_TIMEOUT_MS`, `src/common/timeout.ts`) và không làm hỏng giao dịch chính.
- [ ] Phụ thuộc mới: ghim phiên bản exact, cập nhật lockfile, qua `npm audit` / `pnpm audit` trong CI.

## 1. Đặt vé (`/api/bookings`, `/api/showtimes`, `tickets`)

| STRIDE | Câu hỏi | Kiểm soát đã có |
|---|---|---|
| S | Ai đặt? user lấy từ JWT, không từ body | `security.middleware.ts` gắn `req.user`; `@CurrentUser()` |
| T | Có sửa được giá, ghế, suất chiếu của đơn người khác? | `ownership.ts` (`isOwnerOrAdmin`); giá tính ở server; constraint `ex_ticket_order_code_user`, `ex_ticket_order_code_showtime` (001) |
| R | Huỷ đơn có để lại vết? | event `ORDER_CANCELLED`, `USER_CANCELLED`/`ADMIN_CANCELLED`, luật `ORDER_CANCEL_SPIKE` |
| I | Có lộ vé/thông tin của user khác (IDOR) qua ID/order code? | kiểm tra chủ sở hữu ở service; 403 + `ACCESS_DENIED` |
| D | Giữ chỗ hàng loạt không trả tiền? | đơn `PENDING` hết hạn bởi `ticket-cleanup.service.ts`; rate limit `create-url` 10/phút |
| E | Admin đặt vé thay người khác? Email chưa xác minh? | `ADMIN_CANNOT_BOOK`, `EMAIL_NOT_VERIFIED` (`payment.service.ts`) |
| — | Hai người cùng giữ một ghế (race) | unique index `ux_ticket_active_seat` (001) |

## 2. Thanh toán (`/api/payment/*`, VNPay, `payment_transactions`, `refund_requests`)

| STRIDE | Câu hỏi | Kiểm soát đã có |
|---|---|---|
| S | IPN giả từ bên ngoài? | `vnp_SecureHash` (`verifyVnpaySignature`), kiểm `vnp_TmnCode`; nginx allow/deny IP VNPay (`deploy/nginx.conf.example`) |
| T | Sửa `vnp_Amount`, `vnp_TxnRef`? | so số tiền với đơn (`PAYMENT_AMOUNT_MISMATCH`, RspCode 04); luật `PAYMENT_TAMPERING` |
| R | Có sổ giao dịch đối soát được? | `payment_transactions` (004), event `PAYMENT_CONFIRMED`/`PAYMENT_FAILED` |
| I | Return URL lộ trạng thái đơn của người khác? | `processReturn` chỉ đọc, kiểm chủ đơn |
| D | Replay IPN / IPN trùng làm hỏng trạng thái? | unique `vnp_transaction_no` (`PAYMENT_IPN_REPLAY`), RspCode 02 khi đã xác nhận |
| E | Return URL (trình duyệt) có thể xác nhận đơn? | không: chỉ IPN ghi; đơn hết hạn/huỷ mà vẫn bị trừ tiền → `refund_requests` + `PAYMENT_NEEDS_REFUND` |
| — | Thiếu bảng sổ | `PAYMENT_LEDGER_UNAVAILABLE` (ALERT), xem `docs/owasp/phan-ung-su-co.md` |

## 3. Tài khoản (`/api/auth`, `/api/users/me`, MFA)

| STRIDE | Câu hỏi | Kiểm soát đã có |
|---|---|---|
| S | Dò mật khẩu, credential stuffing? | rate limit `login`/`signup` (`rate-limit.ts`), khoá theo username (`login-attempts.ts`), thông điệp chung `Invalid username or password`, luật `LOGIN_*`; MFA TOTP |
| S | Token bị đánh cắp / dùng lại? | refresh token HttpOnly cookie, lưu hash, xoay vòng; dùng lại → `AUTH_REFRESH_REUSE` + tăng `token_version`; claim `iss`/`aud`/`ver` |
| T | Đổi email/mật khẩu không cần mật khẩu hiện tại? | bắt buộc mật khẩu hiện tại (`USER_EMAIL_CHANGE_FAILED`); đổi mật khẩu thu hồi mọi phiên |
| R | Thay đổi nhạy cảm có log? | `USER_PASSWORD_CHANGED`, `USER_EMAIL_CHANGED`, `MFA_ENABLED`/`MFA_DISABLED` |
| I | Signup/login tiết lộ user có tồn tại? Hồ sơ trả về `password`, `mfa_secret_enc`? | `SIGNUP_FAILED_MESSAGE` chung; kiểm tra response không chứa trường bí mật |
| D | Gửi email xác minh hàng loạt? | rate limit `send-verification`, `mfa`, `change-password` |
| E | User tự nâng `role` qua cập nhật hồ sơ? | DTO whitelist (`update-profile.dto.ts`); chỉ admin đổi role (`ROLE_GRANTED_ADMIN`) |
| — | Mật khẩu | bcrypt `BCRYPT_COST`, 8..72 byte (`validation.ts`); secret MFA mã hoá AES-256-GCM (`MFA_ENCRYPTION_KEY`) |

## 4. Quản trị (`/api/admin/**`)

| STRIDE | Câu hỏi | Kiểm soát đã có |
|---|---|---|
| S | Token admin bị lộ? | `ADMIN_MFA_REQUIRED=true` (403 `MFA_SETUP_REQUIRED`), `token_version` |
| T | Route admin mới bị lọt vào danh sách public? | chỉ `PUBLIC_GET` có chủ đích; method khác GET vẫn cần ROLE_ADMIN (smoke: POST `ticket-prices/calculate` → 401) |
| R | Ai sửa gì? | `audit.interceptor.ts` ghi `ADMIN_ACTION` ra stdout và `audit_logs` (append-only, trigger 002; `cinema_app` chỉ INSERT) |
| I | Danh sách user lộ hash, token, secret? | kiểm tra serializer/response của route mới |
| D | Xoá hàng loạt? | luật `ADMIN_MASS_DELETE`; upload giới hạn `MAX_FILE_SIZE_MB`, số file |
| E | User thường gọi được? | middleware: `/api/admin/**` không public → 403 cho không phải ROLE_ADMIN; luật `ACCESS_DENIED_PROBE` |
| — | Nội dung HTML (bài viết) | `src/common/html.ts` (escape), CSP của SPA |

## 5. Hạ tầng khi tính năng cần thay đổi triển khai

- [ ] Route mới có body lớn/upload: cập nhật `client_max_body_size` trong `deploy/nginx.conf.example` và `BODY_LIMIT`/multer.
- [ ] Gọi tới origin mới từ trình duyệt: cập nhật CSP ở **cả** `frontend-reactjs/vite.config.js` và nginx.
- [ ] Request chạy lâu: không vượt `HTTP_REQUEST_TIMEOUT_MS` và `proxy_read_timeout`.
