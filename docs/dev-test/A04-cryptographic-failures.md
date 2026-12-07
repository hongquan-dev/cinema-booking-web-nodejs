# A04 — Cryptographic Failures (Lỗi mật mã)

## 1. Là gì?
Dữ liệu nhạy cảm **không được bảo vệ đúng cách**: mật khẩu băm yếu, khóa JWT dễ đoán, token để ở nơi JS đọc được, truyền qua HTTP, API trả về cả hash mật khẩu.

## 2. Đã triển khai ✅

| Kiểm soát | Ở đâu |
|---|---|
| Mật khẩu băm **bcrypt cost 12**; hash cũ cost 10 được băm lại khi user đăng nhập | `modules/account/common/java-compat.ts`, `auth.service.ts` |
| App **không khởi động** nếu `JWT_SECRET` thiếu, ngắn hơn 32 byte hoặc là giá trị mẫu | `src/common/startup-checks.ts` |
| JWT HS256 có `iss`, `aud`, `typ` (access/refresh), tất cả bắt buộc khi kiểm tra | `src/auth/jwt.util.ts` |
| Refresh token ở cookie `HttpOnly`, `Secure`, `SameSite`, Path=`/api/auth`; DB chỉ lưu SHA-256 | `src/auth/refresh-token.ts` |
| Access token chỉ nằm trong bộ nhớ JS, **không** ở localStorage | FE `src/api/tokenStore.js` |
| JSON User không bao giờ chứa `password`, `refreshToken` | `user.entity.ts` (`toJSON`) |
| Secret MFA mã hóa AES-256-GCM trước khi lưu DB | `src/auth/mfa.ts` |
| So sánh chữ ký VNPay bằng `timingSafeEqual`; thiếu khóa HMAC thì ném lỗi | payment service |
| HSTS; trang xác thực email gửi `Referrer-Policy: no-referrer`, `no-store` | `http-security.ts` |
| FE chỉ chuyển hướng tới cổng thanh toán trong allowlist `VITE_PAYMENT_HOSTS` | FE `src/utils/paymentUrl.js` |

## 3. Chưa đáp ứng ⚠️

| Việc | Lý do | Ai làm |
|---|---|---|
| Lưu khóa trong secret manager (Vault, AWS/GCP), không để `.env` trên đĩa | Cần hạ tầng | DevOps |
| Sao lưu `MFA_ENCRYPTION_KEY` | Mất khóa thì mọi secret MFA đã đăng ký không dùng được | DevOps |
| Chứng chỉ TLS thật (xem A02) | HSTS và cookie `Secure` chỉ có tác dụng khi chạy HTTPS | DevOps |
| Xoay khóa định kỳ | Quy trình vận hành. Xoay `JWT_SECRET` buộc mọi người đăng nhập lại | DevOps |

Sinh khóa: `openssl rand -base64 48` (JWT_SECRET) · `openssl rand -base64 32` (MFA_ENCRYPTION_KEY).

## 4. Cách kiểm tra

**Test tự động**
```bash
cd backend-nodejs && npx jest jwt.util startup-checks user.entity password-rehash refresh-token totp
cd frontend-reactjs && node --test src/api/tokenStore.test.js src/utils/paymentUrl.test.js
```

**Thử tay**

| Thao tác | Kết quả đúng |
|---|---|
| Đặt `JWT_SECRET=changeme` rồi `npm run start` | app dừng, báo khóa yếu |
| `curl -si -X POST $API/api/auth/login ...` (đăng nhập đúng) | header `Set-Cookie: refresh_token=...; Path=/api/auth; HttpOnly; SameSite=...` |
| `curl -s $API/api/users/me -H "Authorization: Bearer $USER_TOKEN"` | JSON **không** có `password`, `refreshToken` |
| `SELECT password FROM users LIMIT 1;` | bắt đầu bằng `$2a$12$` (sau lần đăng nhập gần nhất) |
| `SELECT mfa_secret_enc FROM users WHERE mfa_enabled;` | chuỗi đã mã hóa, không phải secret base32 |
| Dùng refresh token làm `Authorization: Bearer` | `401` |
| FE: DevTools → Application → Local Storage | không có access token |
| FE: DevTools → Console gõ `document.cookie` | không thấy `refresh_token` |
