# Handoff: sửa lỗ hổng OWASP (11 bước + đóng hết A01–A10)

**Bắt đầu:** 2026-12-07 · Phạm vi: backend-nodejs + frontend-reactjs. KHÔNG sửa backend-spring-boot. Làm thẳng trên `main`.
- Đợt 1 (11 bước lộ trình `docs/owasp/00-tong-quan.md`) đã commit trong `e1393a2`.
- Đợt 2 (đóng hết A01–A10, đã commit ngay sau `e1393a2`): bảng đối chiếu ở `docs/owasp/doi-chieu.md` (97 mục, các gói P1–P7); phần hạ tầng ghi ở `docs/owasp/con-lai-trien-khai.md`.

## Quy ước
- Test: jest + ts-jest (`backend-nodejs`, `src/**/*.spec.ts`, mock repository). Mỗi gói phải qua `npm run typecheck`, `npm test`, `npm run build`, và `npx vite build` (frontend).
- Thay đổi làm lệch hợp đồng với Spring Boot thì ghi vào mục "Lệch so với Spring Boot".

## Tiến độ đợt 1 (xong, 175 test)
B1 VNPay + IPN · B2 phân quyền admin, `/me` · B3 DTO whitelist · B4 server tính giá · B5 kiểm tra sở hữu, mã đơn · B6 rate limit, khóa TK · B7 log, audit stdout · B8 exception filter · B9 helmet, CORS · B10 refresh cookie · B11 bỏ xlsx, CI.

## Tiến độ đợt 2
| Gói | Nội dung | Trạng thái | Ghi chú |
|---|---|---|---|
| P1 | Khóa JWT fail-fast, toJSON, bcrypt 12 + băm lại, iss/aud, IP VNPay, route công khai chỉ GET, timeout HTTP | xong | 264 test; `src/common/startup-checks.ts`; env JWT_ISSUER, JWT_AUDIENCE, BCRYPT_COST, HTTP_REQUEST_TIMEOUT_MS |
| P2 | escapeHtml, escape LIKE, thông điệp lỗi 4xx an toàn | xong | 284 test; `common/html.ts`, `common/sql-like.ts`, `clientMessage`/`wrapError` trong `errors.ts`, lưới `safeClientErrorBody` cho 4xx; 88 chỗ trong controller đã đổi |
| P3 | Admin không đặt vé, bắt buộc xác thực email, đổi email cần MK, bảng giao dịch và hoàn tiền | xong | 306 test; migration 004 (payment_transactions, refund_requests), `payment-ledger.ts` (thiếu bảng → log ALERT, không chặn), `refund.service.ts`, `admin-refund.controller.ts` |
| P4 | Audit vào DB, webhook cảnh báo, nhận lỗi client, A07-8 phần còn lại | xong | 339 test; `audit-log.service.ts`, `alert-webhook.ts`, module `client-errors`; env ALERT_WEBHOOK_URL, ALERT_WEBHOOK_MIN_INTERVAL_MS, ALERT_WEBHOOK_TIMEOUT_MS, ALERT_INSTANCE_NAME; nhập sai currentPassword 5 lần → 429; báo cho email cũ |
| P5a | FE: access token chỉ trong bộ nhớ, guard RequireAuth/RequireRole (role lấy từ /me), logout dọn trong finally | xong | FE test bằng `node --test` (không thêm package), 20 test; `src/api/tokenStore.js`, `src/auth/*`; tải trang = 1 lần refresh + /me; BroadcastChannel đồng bộ logout giữa các tab. Phiên chính: refresh khi không có cookie không ghi AUTH_REFRESH_FAILED (tránh cảnh báo giả) |
| P5b | FE: thông điệp lỗi, link trong chatbot, console, gửi lỗi về server, https | xong | 50 test FE; `utils/safeUrl.js`, `utils/clientErrorReport*.js`, `config/buildChecks.js`; build production bỏ console.log/debug/info; cờ `hasSession` (khách không gọi refresh); env FE VITE_CHAT_LINK_HOSTS, VITE_ALLOW_INSECURE_API |
| P6 | MFA TOTP cho admin | xong | 369 test BE, 55 FE; `auth/totp.ts`, `auth/mfa.ts` (AES-256-GCM), `mfa.service/controller`, migration 005 (BẮT BUỘC chạy trước deploy vì entity User có cột mới); env MFA_ENCRYPTION_KEY, ADMIN_MFA_REQUIRED; FE `MfaSection.jsx`, ô OTP ở LogIn |
| P7 | Role DB, nginx mẫu, ghim phiên bản, provenance, tài liệu | xong | 377 test; `scripts/db/create-app-role.sql` (role cinema_app), production từ chối DB_USERNAME=postgres (trừ khi DB_ALLOW_SUPERUSER=true); `deploy/nginx.conf.example` (nginx ≥1.25.1) + `deploy/README.md`; ghim exact theo lockfile (BE + FE); job `provenance` trong CI; `scripts/owasp-smoke.sh`; `docs/owasp/threat-model-checklist.md`, `phan-ung-su-co.md` |
| P8a | Sửa phát hiện của kiểm tra độc lập (auth): claim `typ`, MFA setup cần MK + thu hồi phiên, khóa theo (username, IP), ân hạn refresh 10s, tăng token_version nguyên tử, lỗi refresh chung | xong | 392 test; `auth/session.ts`, `auth/refresh-grace.ts` |
| P8b | Sửa phát hiện: cancel khóa FOR UPDATE, chống refund trùng, ledger fail-closed ở prod, hạn PENDING 15/20′, client-errors kiểm Origin, magic bytes cho upload admin, allowlist paymentUrl, header trang verify, bài DRAFT không lộ | xong | 412 test BE, 58 FE; `payment-window.ts`, `common/image-content.ts`, FE `utils/paymentUrl.js`; sửa trực tiếp migration 004 (chưa deploy) |

## Lệch so với Spring Boot (FE chỉ còn tương thích với NestJS)
- B1: callback VNPay chỉ đọc, cần đủ `vnp_*`; có thêm `GET /api/payment/vnpay-ipn`.
- B2: `/api/admin/**` chỉ ROLE_ADMIN (403); thêm `/api/users/me` (GET, PUT, avatar, change-password, send-verification).
- B3: signup/hồ sơ dùng whitelist field, SĐT `^0\d{9}$`, username `[A-Za-z0-9_.]{4,30}`, MK 8–128.
- B4: `POST /api/payment/create-url` chỉ nhận `{showtimeId, seatIds}` (1–8), giá do server tính, mỗi user 1 đơn PENDING; đã xóa `/api/bookings/book`.
- B5: thêm `/api/bookings/my-tickets` và `/api/chatbot/history`; đơn của người khác → 404/403; mã đơn 18 ký tự; hủy BOOKED phải trước giờ chiếu ≥60′.
- B6: login sai → 401 thông điệp chung; bị khóa → 429; MK 8–72, chặn MK phổ biến.
- B8: lỗi trả JSON `{status,error,message,requestId}`; 5xx dùng thông điệp chung; chatbot lỗi → 503.
- B9: CORS chỉ theo `CORS_ORIGINS`; body ≤100kb → 413.
- B10: refresh token ở cookie HttpOnly `refresh_token` (Path=/api/auth), xoay vòng, đăng nhập mới thu hồi phiên cũ; FE và API phải cùng site.
- P1: JWT có `iss`/`aud` bắt buộc, token do Spring ký bị 401 (hai backend không dùng chéo token); JSON User không còn `password`/`refreshToken`; hash bcrypt cost 12 ($2a$, Spring vẫn kiểm tra được); 3 route công khai dưới `/api/admin` (`ticket-prices/calculate`, `users/verify`, `cinemas/oldest-id`) chỉ còn GET.
- P2: body 4xx chứa lỗi DB/SMTP → "Invalid request" (hoặc "Data conflict" khi gặp 23505); `%`/`_` trong ô tìm kiếm khớp nguyên ký tự (Spring coi là ký tự đại diện); trang và email xác thực đã escape tên người dùng.
- P3: create-url trả 403 `{message, code}`: `ADMIN_CANNOT_BOOK` hoặc `EMAIL_NOT_VERIFIED`. `PUT /api/users/me` đổi email phải có `currentPassword`, thiếu/sai → 400. Mới: `GET /api/admin/refunds?status=&page=&size=`, `PUT /api/admin/refunds/:id {status: REFUNDED|REJECTED}`. IPN ghi `payment_transactions`, trùng `vnp_TransactionNo` → RspCode 02.
- P4: mới `POST /api/client-errors` (công khai, ≤8kb, nhận cả text/plain, luôn trả 204). `PUT /api/users/me` nhập sai currentPassword nhiều lần → 429.
- P5a: FE không còn đọc `accessToken`/`role` từ localStorage; mỗi lần tải trang gọi `POST /api/auth/refresh` (cookie). Spring trả refresh token trong body nên FE không còn chạy được với Spring.
- P6: login nhận thêm `otp`; bật MFA mà thiếu otp → 401 `{code:MFA_REQUIRED}`, không phát token. Mới: `GET /api/users/me/mfa`, `POST /api/users/me/mfa/{setup,enable,disable}`. Khi `ADMIN_MFA_REQUIRED=true`, admin chưa bật MFA gọi `/api/admin/**` → 403 `MFA_SETUP_REQUIRED`.
- P8a: JWT có claim `typ` (token cũ bị từ chối, phải đăng nhập lại 1 lần); refresh lỗi → luôn "Invalid refresh token"; MFA setup cần `{currentPassword}`; enable/disable thu hồi phiên khác, trả accessToken mới + cookie mới; khóa login theo (username, IP), theo riêng username chỉ 429 ngắn.
- P8b: GET `/api/admin/posts[/:id]` với khách chỉ trả bài PUBLISHED (bài chưa đăng → 404); upload poster/ảnh bài viết sai định dạng → 400; ở production thiếu bảng 004 thì IPN trả RspCode 99; thời hạn thanh toán VNPay 15′.

## Đang chờ
- ĐỢT 2 XONG, đã commit. Kết quả: 83/97 mục đã đóng, 14 chuyển sang triển khai, 0 không áp dụng (`docs/owasp/doi-chieu.md`). Kiểm cuối: typecheck sạch, 412/412 test BE, build xong, 58/58 test FE, vite build xong. Chưa chạy app hoặc DB thật.
- **Người dùng cần làm:** làm theo `docs/owasp/con-lai-trien-khai.md` mục 0 (migrations 001→005, role DB, secret); đổi JWT_SECRET trong `backend-nodejs/.env` (giá trị mẫu giờ bị chặn khi khởi động: `openssl rand -base64 48`); quyết định với tài khoản cũ `is_verified=false` (giờ không đặt được vé); đặt các env mới (xem `.env.example`).
- Còn mở: rate limit, khóa TK, ân hạn refresh lưu trong bộ nhớ (cần Redis khi chạy nhiều instance); không có mã dự phòng MFA; FE admin cho refunds chưa có; 19 lỗ hổng moderate ở devDeps; eslint FE còn lỗi react-hooks có sẵn từ trước.
