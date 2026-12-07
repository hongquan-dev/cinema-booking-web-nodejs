# A07:2025 — Authentication Failures

> [← Tổng quan](00-tong-quan.md) · Mức rủi ro chung của hệ thống ở hạng mục này: **CAO**

## 1. Tóm tắt hạng mục

Xác thực (authentication) là việc chứng minh *"tôi đúng là người dùng X"*. Lỗi A07 gồm ba nhóm:

1. **Chứng minh danh tính yếu**: cho đoán mật khẩu không giới hạn, chính sách mật khẩu kém, thiếu MFA.
2. **Quản lý phiên/token sai**: token sống quá lâu, không thu hồi được, không xoay vòng.
3. **Quy trình phụ yếu**: quên mật khẩu, xác thực email, đổi email/mật khẩu.

Kiến trúc xác thực của hệ thống:

```
POST /api/auth/login {username, password, rememberMe}
  → bcrypt so khớp → access token (JWT HS256, 3 phút) + refresh token (JWT, 1 ngày / 7 ngày)
  → refresh token lưu vào users.refresh_token (mỗi user MỘT token)
Mỗi request: header Authorization: Bearer <access> → middleware xác minh chữ ký + hạn + user còn tồn tại
Hết hạn access: POST /api/auth/refresh {refreshToken} → so với DB → access token mới (refresh giữ nguyên)
POST /api/auth/logout → users.refresh_token = NULL
```

## 2. Phương pháp tấn công áp dụng vào hệ thống

### 2.1. Dò tên đăng nhập (user enumeration)

Đăng nhập trả về **mã lỗi khác nhau** tùy tên đăng nhập có tồn tại hay không:

```bash
curl -s -w ' %{http_code}\n' -X POST localhost:8082/api/auth/login -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"sai"}'          # → "Wrong password" 401  ⇒ admin TỒN TẠI
curl -s -w ' %{http_code}\n' -X POST localhost:8082/api/auth/login -H 'Content-Type: application/json' \
  -d '{"username":"khongcoai","password":"sai"}'      # → "Username not found" 404
```

Đăng ký cũng tiết lộ thông tin: `"Email already exists"`, `"Phone number already exists"`. Kẻ tấn công dò
được một số điện thoại/email có phải khách hàng của rạp hay không.

Frontend đã hiển thị một thông báo chung ([LogIn.jsx:67](../../frontend-reactjs/src/pages/auth/LogIn.jsx#L67)),
nhưng kẻ tấn công gọi thẳng API nên vẫn thấy khác biệt.

### 2.2. Brute-force và credential stuffing

Không có giới hạn số lần đăng nhập sai, không khóa tài khoản, không CAPTCHA. Sau khi dò được username (2.1):

```bash
# Hydra thử từ điển mật khẩu
hydra -l admin -P top10k.txt localhost -s 8082 http-post-form \
  "/api/auth/login:{\"username\"\:\"^USER^\",\"password\"\:\"^PASS^\"}:Wrong password:H=Content-Type\: application/json"
```

Credential stuffing dùng danh sách email/mật khẩu bị lộ từ các vụ rò rỉ khác. Người dùng hay dùng lại mật
khẩu nên tỉ lệ thành công thường đạt 0,1–2%.

### 2.3. Mật khẩu yếu được chấp nhận, mật khẩu mạnh bị từ chối

- Server **không** kiểm tra độ mạnh mật khẩu khi đăng ký hoặc đổi mật khẩu. Chỉ frontend kiểm tra, nên gọi
  thẳng API là đăng ký được với mật khẩu `"1"`.
- Ngược lại, khi đăng nhập, `InputValidator` từ chối mật khẩu **dài hơn 30 ký tự** hoặc chứa `' " ; < >`.
  Người dùng có passphrase dài hoặc mật khẩu sinh từ trình quản lý mật khẩu sẽ **không đăng nhập được**,
  nên buộc phải dùng mật khẩu ngắn hơn. Đây là ví dụ điển hình của một biện pháp "bảo mật" làm giảm bảo mật.

### 2.4. Phiên không bị thu hồi khi đổi mật khẩu

Người dùng nghi bị lộ tài khoản, nên đổi mật khẩu. Nhưng `changePassword` chỉ cập nhật hash, **không xóa
refresh token**. Kẻ tấn công đang giữ refresh token (lấy qua XSS, A04-1) vẫn tiếp tục làm mới access token
tới 7 ngày.

### 2.5. Bỏ qua xác thực email

- Trường `isVerified` được ghi nhưng **không bao giờ được kiểm tra**: tài khoản chưa xác thực vẫn đăng
  nhập, đặt vé, thanh toán bình thường.
- Đăng ký với `"verified": true` cùng `"id"` có sẵn (A01-3) đặt thẳng `isVerified = true`.

Hệ quả: tạo được hàng loạt tài khoản rác bằng email giả để giữ ghế (A06-3).

### 2.6. Đổi email không cần xác minh lại

`PUT /api/admin/users/:id` với `email` mới đổi ngay email của tài khoản (chỉ đặt lại `isVerified = false`,
mà cờ này lại không được kiểm tra). Kẻ tấn công chiếm được phiên trong thời gian ngắn, đổi email sang email
của mình, rồi dùng chức năng "quên mật khẩu" (nếu sau này có) để chiếm tài khoản **vĩnh viễn**.

### 2.7. Đăng xuất không chắc chắn ở frontend

`localStorage.clear()` chỉ chạy khi API `/logout` trả thành công. Gặp lỗi mạng hoặc server lỗi thì token vẫn
nằm trong trình duyệt. Trên máy tính dùng chung (phòng máy, quán net), người sau mở lại trang là vào được
tài khoản.

## 3. Hệ thống đã có gì

| # | Biện pháp | Vị trí |
|---|---|---|
| 1 | So khớp mật khẩu bằng bcrypt | [auth.service.ts:91](../../backend-nodejs/src/modules/account/auth/auth.service.ts#L91) |
| 2 | Access token sống ngắn: 3 phút | [jwt.util.ts:12-15](../../backend-nodejs/src/auth/jwt.util.ts#L12-L15) |
| 3 | Refresh token được kiểm tra **cả chữ ký, hạn dùng và sự tồn tại trong DB** → thu hồi được | [auth.controller.ts:121-139](../../backend-nodejs/src/modules/account/auth/auth.controller.ts#L121-L139) |
| 4 | Đăng xuất xóa refresh token phía server (theo người đang đăng nhập) | [auth.controller.ts:152-162](../../backend-nodejs/src/modules/account/auth/auth.controller.ts#L152-L162) |
| 5 | Token của user đã bị xóa bị từ chối | [security.middleware.ts:65-66](../../backend-nodejs/src/auth/security.middleware.ts#L65-L66) |
| 6 | Đổi mật khẩu yêu cầu mật khẩu cũ | [user.service.ts:59-61](../../backend-nodejs/src/modules/account/user/user.service.ts#L59-L61) |
| 7 | Token xác thực email: ngẫu nhiên (UUID v4), hết hạn sau 3 phút, dùng một lần | [user.service.ts:155](../../backend-nodejs/src/modules/account/user/user.service.ts#L155); [user.controller.ts:97-106](../../backend-nodejs/src/modules/account/user/user.controller.ts#L97-L106) |
| 8 | Frontend hiển thị thông báo đăng nhập thất bại chung | [LogIn.jsx:67](../../frontend-reactjs/src/pages/auth/LogIn.jsx#L67) |
| 9 | Frontend tự làm mới access token khi gặp 401 (chỉ thử lại 1 lần, bỏ qua route login); refresh thất bại thì xóa phiên | [axiosClient.js:30-62](../../frontend-reactjs/src/api/axiosClient.js#L30-L62) |
| 10 | Chính sách mật khẩu ở form đăng ký/đổi mật khẩu (≥ 8 ký tự, có chữ hoa, số, ký tự đặc biệt) | [SignUp.jsx:39-53](../../frontend-reactjs/src/pages/auth/SignUp.jsx#L39-L53); `components/user/common/ChangePasswordModal.jsx:27-45` |

## 4. Hệ thống chưa có gì

| ID | Thiếu sót | Vị trí | Mức độ |
|---|---|---|---|
| A07-1 | Không giới hạn số lần đăng nhập sai / không khóa tạm / không CAPTCHA; không có thư viện rate limit nào | [auth.controller.ts:70-110](../../backend-nodejs/src/modules/account/auth/auth.controller.ts#L70-L110); `backend-nodejs/package.json` | Cao |
| A07-2 | Dò tài khoản: 404 "Username not found" ≠ 401 "Wrong password"; đăng ký báo email/SĐT đã tồn tại | [auth.service.ts:89, 92](../../backend-nodejs/src/modules/account/auth/auth.service.ts#L89-L92); [auth.service.ts:21-31](../../backend-nodejs/src/modules/account/auth/auth.service.ts#L21-L31) | Trung bình |
| A07-3 | Không có chính sách mật khẩu phía server | [auth.service.ts:33](../../backend-nodejs/src/modules/account/auth/auth.service.ts#L33); [user.service.ts:63](../../backend-nodejs/src/modules/account/user/user.service.ts#L63) | Cao |
| A07-4 | Đăng nhập từ chối mật khẩu > 30 ký tự hoặc chứa `' " ; < >` | [input-validator.ts:14](../../backend-nodejs/src/modules/account/auth/input-validator.ts#L14); [auth.controller.ts:82](../../backend-nodejs/src/modules/account/auth/auth.controller.ts#L82) | Trung bình |
| A07-5 | Đổi mật khẩu không thu hồi refresh token | [user.service.ts:63-65](../../backend-nodejs/src/modules/account/user/user.service.ts#L63-L65) | Cao |
| A07-6 | `isVerified` không được kiểm tra ở bất kỳ đâu | (tìm `isVerified` chỉ thấy lệnh gán) | Trung bình |
| A07-7 | Refresh token không xoay vòng; mỗi user chỉ một token (đăng nhập máy mới làm máy cũ bị đăng xuất); access token không thu hồi được trong 3 phút còn lại | [auth.controller.ts:92](../../backend-nodejs/src/modules/account/auth/auth.controller.ts#L92) | Trung bình |
| A07-8 | Đổi email không cần mật khẩu hiện tại hay xác nhận từ email cũ | [user.service.ts:81-87](../../backend-nodejs/src/modules/account/user/user.service.ts#L81-L87) | Trung bình |
| A07-9 | Không có MFA, kể cả cho tài khoản quản trị | — | Trung bình |
| A07-10 | Frontend chỉ xóa token khi API logout thành công | [HeaderClient.jsx:45-53](../../frontend-reactjs/src/components/user/navigation/HeaderClient.jsx#L45-L53); `components/admin/navigation/HeaderAdmin.jsx:24-36` | Thấp |
| A07-11 | Nhiều request cùng gặp 401 sẽ gọi refresh **song song**, không xếp hàng | [axiosClient.js:40-57](../../frontend-reactjs/src/api/axiosClient.js#L40-L57) | Thấp |

## 5. Các bước khắc phục

### B1. Rate limit và khóa tạm (sửa A07-1)

```bash
cd backend-nodejs && npm i @nestjs/throttler
```

```ts
// app.module.ts
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
@Module({
  imports: [ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 100 }])],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})

// auth.controller.ts — chặt hơn cho các route nhạy cảm
@Throttle({ default: { ttl: 60_000, limit: 5 } })   // 5 lần/phút/IP
@Post('login')
```

Rate limit theo IP chưa đủ chống credential stuffing dùng botnet nhiều IP. Cần thêm **khóa theo tài khoản**
với thời gian chờ tăng dần:

```ts
// Cột mới ở bảng users: failed_login_count INT DEFAULT 0, locked_until TIMESTAMP NULL
async logIn(username: string, password: string) {
  const user = await this.userRepository.findOne({ where: { username } });
  if (user?.lockedUntil && user.lockedUntil > new Date()) throw new UnauthorizedException(GENERIC);

  const ok = user ? await bcrypt.compare(password, user.password)
                  : await bcrypt.compare(password, DUMMY_HASH);    // cân bằng thời gian phản hồi
  if (!user || !ok) {
    if (user) {
      user.failedLoginCount++;
      if (user.failedLoginCount >= 5) {
        const minutes = 2 ** Math.min(user.failedLoginCount - 5, 6);  // 1, 2, 4 ... 64 phút
        user.lockedUntil = new Date(Date.now() + minutes * 60_000);
      }
      await this.userRepository.save(user);
    }
    this.logger.warn({ event: 'LOGIN_FAILED', username, ip });     // A09
    throw new UnauthorizedException(GENERIC);
  }
  user.failedLoginCount = 0; user.lockedUntil = null;
  return user;
}
```

Sau 3 lần sai nên yêu cầu thêm CAPTCHA (Google reCAPTCHA / Cloudflare Turnstile) ở form đăng nhập.

### B2. Thông báo lỗi đồng nhất (sửa A07-2)

```ts
const GENERIC = 'Tên đăng nhập hoặc mật khẩu không đúng';
// Luôn 401 + cùng thông báo + thời gian xử lý tương đương (dùng DUMMY_HASH như ở B1)
```

Với đăng ký: trả thông báo chung *"Không thể đăng ký với thông tin này"*. Tốt hơn nữa là luôn trả *"Đã gửi
email xác nhận"* và để email đó thông báo nếu tài khoản đã tồn tại.

### B3. Chính sách mật khẩu theo NIST SP 800-63B (sửa A07-3, A07-4)

NIST khuyến nghị **độ dài** quan trọng hơn **độ phức tạp**: tối thiểu 8 ký tự (khuyến khích ≥ 12), cho phép
tối đa ít nhất 64 ký tự, cho phép mọi ký tự kể cả khoảng trắng và Unicode, và **chặn mật khẩu đã bị lộ**.

```ts
// backend-nodejs/src/modules/account/auth/password-policy.ts
import { createHash } from 'node:crypto';

export async function assertStrongPassword(pw: string, ctx: { username: string; email: string }) {
  if (pw.length < 12) throw new BadRequestException('Mật khẩu tối thiểu 12 ký tự');
  if (Buffer.byteLength(pw) > 72) throw new BadRequestException('Mật khẩu tối đa 72 byte');   // giới hạn bcrypt, A04
  const lower = pw.toLowerCase();
  if (lower.includes(ctx.username.toLowerCase()) || lower.includes(ctx.email.split('@')[0].toLowerCase()))
    throw new BadRequestException('Mật khẩu không được chứa tên đăng nhập/email');

  // Have I Been Pwned — k-anonymity: chỉ gửi 5 ký tự đầu của SHA-1
  const sha1 = createHash('sha1').update(pw).digest('hex').toUpperCase();
  const res = await fetch(`https://api.pwnedpasswords.com/range/${sha1.slice(0, 5)}`, { signal: AbortSignal.timeout(2000) });
  if (res.ok && (await res.text()).includes(sha1.slice(5))) {
    throw new BadRequestException('Mật khẩu này đã xuất hiện trong các vụ rò rỉ dữ liệu, hãy chọn mật khẩu khác');
  }
}
```

Bỏ `InputValidator` khỏi trường mật khẩu (A05-B2). Ở frontend, bỏ quy tắc lạ *"phải bắt đầu bằng chữ hoa"*
([SignUp.jsx:43](../../frontend-reactjs/src/pages/auth/SignUp.jsx#L43)) và thêm thanh đo độ mạnh (ví dụ
`zxcvbn`).

### B4. Thu hồi phiên khi thay đổi thông tin bảo mật (sửa A07-5, A07-7)

Thêm cột `token_version` vào `users`, đưa vào JWT. Khi đổi mật khẩu, đổi email hoặc bấm "đăng xuất mọi thiết
bị" thì tăng `token_version`. Mọi token cũ, kể cả access token, lập tức mất hiệu lực:

```ts
// jwt.util.ts
jwt.sign({ ver: user.tokenVersion }, key, { subject: user.username, ... });

// security.middleware.ts — sau khi load user
if (payload.ver !== user.tokenVersion) return res.status(401).end();

// user.service.ts — changePassword
user.password = await hashPassword(newPassword);
user.tokenVersion++;
user.refreshToken = null;
```

**Xoay vòng refresh token**: mỗi lần `/refresh` cấp một refresh token **mới** và hủy token cũ. Nếu một token
cũ (đã bị thay) được dùng lại, đó là dấu hiệu bị đánh cắp: thu hồi toàn bộ phiên của user đó. Muốn hỗ trợ
nhiều thiết bị thì tách bảng `refresh_tokens(id, user_id, token_hash, device, expires_at, revoked_at)`.


Đã triển khai (backend-nodejs): cột `users.token_version` (migration 003), claim `ver` trong access và refresh token
(token không có `ver` = 0); `SecurityMiddleware` từ chối token lệch version (401, log `AUTH_TOKEN_INVALID` reason
`revoked`). Tăng version + xóa `refresh_token_hash` khi: đổi mật khẩu (`/api/users/me/change-password` và
`/api/admin/users/change-password/{id}`, cả hai qua `UserService.changePassword`), đăng xuất, phát hiện tái sử dụng;
đăng nhập mới cũng tăng version (vẫn một phiên/user như Java, token phiên cũ bị "thay thế" chứ không bị coi là tái sử dụng).
`/refresh` xoay vòng: token mới (có `jti` ngẫu nhiên, giữ nguyên `exp`), cập nhật hash bằng compare-and-set; token cũ
**của phiên hiện tại** dùng lại → thu hồi mọi phiên + log `AUTH_REFRESH_REUSE`. Frontend khóa refresh giữa các tab
(`navigator.locks`) để hai tab không dùng cùng một token. Chưa làm: bảng `refresh_tokens` nhiều thiết bị; đổi email chưa
tăng version.

### B5. Bắt buộc xác thực email (sửa A07-6, A07-8)

```ts
// payment.service.ts / booking — trước khi tạo đơn
if (!me.isVerified) throw new ForbiddenException('Vui lòng xác thực email trước khi đặt vé');
```

Đổi email phải theo hai bước: nhập mật khẩu hiện tại → gửi link xác nhận tới **email mới** → chỉ đổi khi
bấm link. Đồng thời gửi thông báo tới **email cũ**.

### B6. MFA cho tài khoản quản trị (sửa A07-9)

Dùng TOTP (Google Authenticator) với thư viện `otplib`:

```ts
import { authenticator } from 'otplib';
// Đăng ký: secret = authenticator.generateSecret(); hiển thị QR của authenticator.keyuri(username, 'Cinema', secret)
// Đăng nhập admin: sau bước mật khẩu, yêu cầu mã 6 số
if (user.role === 'ROLE_ADMIN' && !authenticator.verify({ token: body.otp, secret: user.totpSecret })) {
  throw new UnauthorizedException(GENERIC);
}
```

### B7. Đăng xuất chắc chắn và xếp hàng refresh ở frontend (sửa A07-10, A07-11)

```js
// HeaderClient.jsx / HeaderAdmin.jsx
const handleLogout = async () => {
  try { await authApi.logout(); }
  catch (e) { /* server lỗi vẫn phải xóa phiên ở client */ }
  finally {
    localStorage.clear();
    setIsLoggedIn(false);
    navigate('/login', { replace: true });
  }
};

// axiosClient.js — chỉ một request refresh tại một thời điểm
let refreshPromise = null;
async function refreshOnce() {
  refreshPromise ??= axios.post(`${API_BASE_URL}/api/auth/refresh`, {}, { withCredentials: true })
    .finally(() => { refreshPromise = null; });
  return refreshPromise;
}
```

## 6. Cách kiểm chứng sau khi sửa

```bash
# 1. Rate limit: lần thứ 6 trong 1 phút phải là 429
for i in $(seq 1 6); do curl -s -o /dev/null -w '%{http_code} ' -X POST localhost:8082/api/auth/login \
  -H 'Content-Type: application/json' -d '{"username":"admin","password":"sai"}'; done; echo
# Kỳ vọng: 401 401 401 401 401 429

# 2. Không dò được tài khoản: hai lệnh dưới phải cho cùng mã + cùng nội dung
curl -s -w ' %{http_code}\n' ... '{"username":"admin","password":"sai"}'
curl -s -w ' %{http_code}\n' ... '{"username":"khongcoai","password":"sai"}'

# 3. Mật khẩu yếu bị từ chối khi gọi thẳng API
curl -s -w ' %{http_code}\n' -X POST localhost:8082/api/auth/signup -H 'Content-Type: application/json' \
  -d '{"username":"t1","password":"1","email":"t1@x.vn","phoneNumber":"0900000009","fullName":"T"}'
# Kỳ vọng: 400

# 4. Đổi mật khẩu → refresh token cũ hết hiệu lực
curl -s -w ' %{http_code}\n' -X POST localhost:8082/api/auth/refresh -d "{\"refreshToken\":\"$OLD_RT\"}" \
  -H 'Content-Type: application/json'
# Kỳ vọng: 401
```

## Tham khảo

- OWASP A07:2025 — <https://top10.owasp.org/2025/A07_2025-Authentication_Failures/>
- OWASP Authentication Cheat Sheet; Credential Stuffing Prevention Cheat Sheet; Session Management Cheat Sheet
- NIST SP 800-63B — Digital Identity Guidelines: Authentication and Lifecycle Management
