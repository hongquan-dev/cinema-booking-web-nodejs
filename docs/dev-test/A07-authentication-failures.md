# A07 — Authentication Failures (Lỗi xác thực)

## 1. Là gì?
Kẻ tấn công **mạo danh được người dùng**: dò mật khẩu không giới hạn, mật khẩu yếu, token không bị thu hồi khi đăng xuất, đổi email để chiếm tài khoản, admin chỉ có một lớp mật khẩu.

## 2. Đã triển khai ✅

| Kiểm soát | Chi tiết |
|---|---|
| Rate limit theo IP | login 10/phút, signup 5/15′, refresh 30/phút → `429` |
| Khóa tạm theo (username, IP) | sai 5 lần → khóa 1, 2, 4... phút (tối đa 60′). Theo riêng username: sai 20 lần → khóa ngắn ≤ 5′ (để kẻ xấu không khóa được TK nạn nhân) |
| Thông điệp lỗi chung | sai user hay sai mật khẩu đều trả `401` cùng một câu |
| Chính sách mật khẩu | 8–72 ký tự, chặn mật khẩu phổ biến (`common/validation.ts`) |
| Phiên | refresh token xoay vòng; dùng lại token cũ → thu hồi cả phiên; ân hạn 10 giây cho request song song |
| Thu hồi token | `token_version` trong JWT; đổi mật khẩu, đăng xuất hay bật/tắt MFA đều làm token cũ mất hiệu lực |
| Đổi email | phải nhập `currentPassword`; sai 5 lần → `429`; gửi thông báo tới email cũ |
| ~~Bắt buộc xác thực email trước khi đặt vé~~ | Đã bỏ theo quyết định sản phẩm: chưa xác thực vẫn đặt vé được |
| **MFA TOTP cho admin** | `/api/users/me/mfa` (setup cần nhập lại mật khẩu); bật `ADMIN_MFA_REQUIRED=true` thì admin chưa có MFA bị chặn |
| FE | đăng xuất luôn dọn token (kể cả khi API lỗi); đồng bộ đăng xuất giữa các tab |

## 3. Chưa đáp ứng ⚠️

| Việc | Lý do | Ai làm |
|---|---|---|
| **Bộ đếm rate limit và khóa TK đang lưu trong RAM** | Chạy N instance thì hạn mức thành N lần; restart thì bộ đếm về 0. Cần Redis, hoặc chạy 1 instance hay sticky session | Dev + DevOps |
| CAPTCHA (Turnstile/reCAPTCHA) | Chống credential stuffing phân tán; cần khóa của nhà cung cấp | Dev + chủ sản phẩm |
| SMTP thật + SPF/DKIM/DMARC | Email xác thực và cảnh báo phải tới được người dùng | DevOps |
| Bật `ADMIN_MFA_REQUIRED=true` ở production | Từng admin phải tự bật MFA trước | Admin + DevOps |
| Tài khoản cũ có `is_verified=false` không đặt được vé | Đã quyết định: bỏ yêu cầu xác thực email khi đặt vé | Chủ sản phẩm |
| Chỉ một phiên cho mỗi user | Đăng nhập máy mới thì máy cũ bị đăng xuất (hạn chế đã biết) | — |

## 4. Cách kiểm tra

**Test tự động**
```bash
cd backend-nodejs && npx jest auth-hardening refresh-token mfa totp email-change rate-limit signup.dto
cd frontend-reactjs && node --test src/auth/*.test.js
```

**Thử tay**

| Thao tác | Kết quả đúng |
|---|---|
| Login với user **không tồn tại** và với user có thật nhưng **sai mật khẩu** | cả hai cùng `401`, cùng thông điệp |
| Login sai 5 lần liên tiếp cùng username | lần sau trả `429` |
| Login sai 11 lần trong 1 phút | `429` |
| Signup với mật khẩu `12345678` hoặc `password` | `400` |
| Đăng xuất rồi dùng lại access token cũ | `401` |
| Gọi `POST /api/auth/refresh` hai lần với cùng cookie cũ, cách nhau > 10 giây | lần 2 `401`, phiên bị thu hồi |
| `PUT /api/users/me` đổi email mà thiếu `currentPassword` | `400` |
| Admin bật MFA, login không gửi `otp` | `401` `MFA_REQUIRED` |
| `ADMIN_MFA_REQUIRED=true`, admin chưa bật MFA gọi `/api/admin/users` | `403` `MFA_SETUP_REQUIRED` |
| FE: đăng xuất ở tab A | tab B cũng đăng xuất |

**Bật MFA cho admin:** đăng nhập admin → Hồ sơ → Xác thực hai bước → quét QR bằng Google Authenticator → nhập mã.
**Admin mất điện thoại:** xem câu SQL cứu hộ ở [con-lai-trien-khai.md](../owasp/con-lai-trien-khai.md#a07-9--bắt-buộc-mfa-cho-admin).
