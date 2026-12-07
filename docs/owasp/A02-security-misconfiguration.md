# A02:2025 — Security Misconfiguration

> [← Tổng quan](00-tong-quan.md) · Mức rủi ro chung của hệ thống ở hạng mục này: **CAO**

## 1. Tóm tắt hạng mục

Mã nguồn có thể viết đúng, nhưng **cấu hình** của framework, máy chủ, trình duyệt hay cơ sở dữ liệu thì
sai hoặc bị bỏ trống. Đây là hạng mục tăng mạnh nhất năm 2025 (từ #5 lên #2), vì ứng dụng hiện đại phụ
thuộc rất nhiều vào cấu hình: CORS, header HTTP, giới hạn request, biến môi trường, cloud.

Dấu hiệu thường gặp:
- Thiếu header bảo mật (`Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options`,
  `X-Content-Type-Options`).
- CORS quá rộng, nhất là khi kèm `credentials: true`.
- Thông báo lỗi trả về chi tiết nội bộ (tên bảng, câu SQL, stack trace).
- Không giới hạn kích thước/số lượng request, dẫn tới DoS.
- Cấu hình dev (HTTP, localhost, tài khoản mặc định) đem lên production.

## 2. Phương pháp tấn công áp dụng vào hệ thống

### 2.1. Clickjacking (thiếu `X-Frame-Options` / `frame-ancestors`)

Kẻ tấn công nhúng trang của hệ thống vào `<iframe>` trong suốt, đặt nút "Nhận quà" của mình đúng chỗ nút
"Hủy vé" hoặc "Thanh toán" bên dưới. Trang dễ bị tấn công khi server không gửi header chặn nhúng:

```html
<iframe src="http://cinema.example/my-tickets" style="opacity:0;position:absolute;top:0;left:0;width:100%;height:100%"></iframe>
<button style="position:absolute;top:320px;left:540px">Nhận voucher miễn phí</button>
```

### 2.2. Khuếch đại XSS do thiếu CSP

Không có `Content-Security-Policy` thì một lỗi XSS bất kỳ (xem A05) chạy được script tùy ý và gửi dữ liệu
đi bất kỳ đâu. Với CSP chặt, script nội tuyến và kết nối ra ngoài bị trình duyệt chặn.

### 2.3. Nghe lén do dùng HTTP

API được cấu hình chạy bằng `http://`. Trên mạng Wi-Fi công cộng, kẻ tấn công dùng ARP spoofing + Wireshark
đọc được mật khẩu đăng nhập và token trong header `Authorization`.

### 2.4. Từ chối dịch vụ bằng request lớn

```bash
# Body JSON 19 MB được parser chấp nhận → tốn RAM/CPU để parse
head -c 19000000 /dev/zero | tr '\0' 'a' | sed 's/^/{"x":"/;s/$/"}/' > big.json
for i in $(seq 1 50); do curl -s -o /dev/null -X POST localhost:8082/api/auth/login \
  -H 'Content-Type: application/json' --data-binary @big.json & done
```

Upload avatar dùng `AnyFilesInterceptor` không giới hạn **số file**, nên một request có thể chứa hàng trăm
file 5 MB (multer giữ trong RAM).

### 2.5. Thu thập thông tin qua thông báo lỗi

Một số API trả nguyên văn thông báo lỗi nội bộ, ví dụ `"Database error while filtering users: ..."`,
`"System error: ..."`, `"Error: ..."`. Kẻ tấn công cố tình gửi dữ liệu sai để đọc tên bảng, tên cột, kiểu
DB, rồi dùng thông tin đó tinh chỉnh các tấn công khác.

### 2.6. Lạm dụng CORS

CORS cho phép **mọi cổng** trên `http://localhost` và `http://127.0.0.1`, kèm `credentials: true`. Trên
máy lập trình viên, bất kỳ ứng dụng nào chạy ở localhost (một dev server khác, một gói npm độc hại bật
server) đều gọi được API bằng quyền của trình duyệt. Rủi ro lớn hơn: cấu hình này **không có phiên bản
production**, nên khi triển khai rất dễ bị "sửa nhanh" thành `origin: true` (phản chiếu mọi origin).

## 3. Hệ thống đã có gì

| # | Biện pháp | Vị trí |
|---|---|---|
| 1 | Tắt header `X-Powered-By` (không lộ Express) | [main.ts:18](../../backend-nodejs/src/main.ts#L18) |
| 2 | Tắt `ETag` | [main.ts:17](../../backend-nodejs/src/main.ts#L17) |
| 3 | CORS **không** dùng `*` hay phản chiếu origin; chỉ cho localhost | [main.ts:21-26](../../backend-nodejs/src/main.ts#L21-L26) |
| 4 | TypeORM `synchronize: false` → không tự sửa schema DB khi chạy | [app.module.ts:29](../../backend-nodejs/src/app.module.ts#L29) |
| 5 | Log SQL tắt mặc định | [config.ts:31](../../backend-nodejs/src/config.ts#L31) |
| 6 | Bí mật đọc từ biến môi trường; thiếu `JWT_SECRET`/`DB_PASSWORD` thì **dừng khởi động** (không có giá trị mặc định yếu) | [config.ts:5-12, 21, 30](../../backend-nodejs/src/config.ts#L5-L12) |
| 7 | `.env` nằm trong `.gitignore` của cả hai dự án, chưa từng được commit; chỉ commit `.env.example` | `backend-nodejs/.gitignore:3`, `frontend-reactjs/.gitignore:13` |
| 8 | Bộ lọc lỗi toàn cục không trả stack trace cho client | [errors.ts:65-83](../../backend-nodejs/src/common/errors.ts#L65-L83) |
| 9 | Giới hạn dung lượng mỗi file upload 5 MB | [user.controller.ts:160](../../backend-nodejs/src/modules/account/user/user.controller.ts#L160); [spring-binding.ts:59-61](../../backend-nodejs/src/modules/catalog/shared/spring-binding.ts#L59-L61) |
| 10 | Frontend lấy URL API từ biến môi trường `VITE_API_URL` | [axiosClient.js:3](../../frontend-reactjs/src/api/axiosClient.js#L3) |

## 4. Hệ thống chưa có gì

| ID | Thiếu sót | Vị trí | Mức độ |
|---|---|---|---|
| A02-1 | Không có header bảo mật (không dùng `helmet`): thiếu CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy | [main.ts](../../backend-nodejs/src/main.ts) (không có); `backend-nodejs/package.json` | Cao |
| A02-2 | Frontend không có CSP (meta hoặc header từ web server) | [index.html:3-9](../../frontend-reactjs/index.html) | Cao |
| A02-3 | Toàn bộ giao tiếp dùng HTTP; không có cấu hình TLS/HSTS | [axiosClient.js:3](../../frontend-reactjs/src/api/axiosClient.js#L3); [config.ts:17](../../backend-nodejs/src/config.ts#L17); [main.ts:22](../../backend-nodejs/src/main.ts#L22) | Cao (khi triển khai) |
| A02-4 | CORS mọi cổng localhost + `credentials: true`; không có cấu hình theo môi trường | [main.ts:21-26](../../backend-nodejs/src/main.ts#L21-L26) | Trung bình |
| A02-5 | Body JSON/urlencoded tối đa **20 MB** cho mọi route | [main.ts:29-30](../../backend-nodejs/src/main.ts#L29-L30) | Trung bình |
| A02-6 | Upload không giới hạn số lượng file (`AnyFilesInterceptor` thiếu `limits.files`) | [user.controller.ts:160](../../backend-nodejs/src/modules/account/user/user.controller.ts#L160) | Trung bình |
| A02-7 | Thông báo lỗi nội bộ trả nguyên văn cho client | [payment.controller.ts:22](../../backend-nodejs/src/modules/account/payment/payment.controller.ts#L22); [booking.controller.ts:47](../../backend-nodejs/src/modules/account/booking/booking.controller.ts#L47); [user.service.ts:226](../../backend-nodejs/src/modules/account/user/user.service.ts#L226); [auth.controller.ts:134, 147](../../backend-nodejs/src/modules/account/auth/auth.controller.ts#L134) | Trung bình |
| A02-8 | Danh sách route công khai đặt lẫn trong không gian `/api/admin/**` (`ticket-prices/calculate` cho **mọi method**, `users/verify`, `cinemas/oldest-id`, GET `posts`), nên dễ sai khi thêm route mới | [security.middleware.ts:16-31](../../backend-nodejs/src/auth/security.middleware.ts#L16-L31) | Trung bình |
| A02-9 | Mặc định kết nối DB bằng superuser `postgres` | [config.ts:29](../../backend-nodejs/src/config.ts#L29) | Thấp |
| A02-10 | Không có tài nguyên ngoài nào dùng SRI; ảnh nền chatbot tải từ domain bên thứ ba | [index.css:3](../../frontend-reactjs/src/index.css#L3); [ChatBot.jsx:212](../../frontend-reactjs/src/components/user/common/ChatBot.jsx#L212) | Thấp |

## 5. Các bước khắc phục

### B1. Thêm header bảo mật bằng `helmet` (sửa A02-1)

```bash
cd backend-nodejs && npm i helmet
```

```ts
// backend-nodejs/src/main.ts
import helmet from 'helmet';

app.use(
  helmet({
    // API chỉ trả JSON: CSP chặt nhất có thể
    contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
    strictTransportSecurity: { maxAge: 31536000, includeSubDomains: true },  // chỉ có hiệu lực qua HTTPS
    referrerPolicy: { policy: 'no-referrer' },
    crossOriginResourcePolicy: { policy: 'same-site' },
  }),
);
```

Lưu ý: trang HTML xác thực email (`GET /api/admin/users/verify`) có CSS nội tuyến. Route này cần CSP riêng
`style-src 'unsafe-inline'`, hoặc chuyển trang đó sang frontend.

Đã triển khai (backend-nodejs): `helmet(buildHelmetOptions())` trong `main.ts` (đăng ký đầu tiên nên cả 413/429/lỗi
cũng có header), cấu hình ở `src/common/http-security.ts`: CSP `default-src 'none'; frame-ancestors 'none'; base-uri 'none';
form-action 'none'`, HSTS 1 năm + includeSubDomains, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, CORP `same-site`.
Trang `GET /api/admin/users/verify` gửi CSP riêng `VERIFY_PAGE_CSP` (chỉ cho CSS nội tuyến, không script).

### B2. CSP cho frontend (sửa A02-2, A02-10)

CSP nên gửi qua header của web server phục vụ file build (Nginx). Ví dụ:

```nginx
# nginx.conf (server phục vụ frontend-reactjs/dist)
add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' https://res.cloudinary.com data:; connect-src 'self' https://api.cinema.example; frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://sandbox.vnpayment.vn" always;
add_header X-Content-Type-Options nosniff always;
add_header Referrer-Policy strict-origin-when-cross-origin always;
```

Nếu chưa có Nginx (đang chạy `vite preview`), có thể đặt tạm thẻ meta trong `index.html`.
`frame-ancestors` không có tác dụng khi khai báo trong meta.

```html
<meta http-equiv="Content-Security-Policy"
      content="default-src 'self'; img-src 'self' https://res.cloudinary.com data:; connect-src 'self' http://localhost:8082; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com">
```

Nên tải ảnh nền chatbot về thư mục `public/` thay vì gọi `transparenttextures.com`.

Đã triển khai (frontend-reactjs): `vite.config.js` chèn thẻ meta CSP vào `dist/index.html` khi build (không áp dụng
cho dev server vì React Fast Refresh cần script nội tuyến) và gửi header CSP (thêm `frame-ancestors 'none'`),
`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` cho `vite preview`. `connect-src` lấy origin từ `VITE_API_URL`;
cho phép `res.cloudinary.com`, `blob:` (xem trước ảnh), iframe Google Maps. Font và ảnh nền chatbot đã tự host
(A03-7), nên CSP không còn Google Fonts hay `www.transparenttextures.com` (A02-10 đã xử lý).

### B3. Cấu hình theo môi trường cho CORS và URL (sửa A02-3, A02-4)

```ts
// backend-nodejs/src/config.ts
get corsOrigins() {
  return env('CORS_ORIGINS', 'http://localhost:5173').split(',').map((s) => s.trim());
},

// backend-nodejs/src/main.ts
app.enableCors({
  origin: appConfig.corsOrigins,           // danh sách CHÍNH XÁC, ví dụ "https://cinema.example"
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Authorization', 'Content-Type'],
  credentials: false,                      // token gửi qua header, không cần cookie (xem A04 nếu chuyển sang cookie)
  maxAge: 600,
});
```

Khi triển khai: đặt backend sau reverse proxy có TLS (Nginx/Caddy), `VITE_API_URL=https://...`, bật HSTS
và gọi `app.set('trust proxy', 1)` để IP thật được đọc đúng (cần cho rate limit, xem A07).

Đã triển khai (backend-nodejs): `CORS_ORIGINS` (danh sách origin chính xác, mặc định `http://localhost:5173`;
`*`, `null`, wildcard hoặc có path → lỗi khi khởi động), `credentials: true` từ A04-1 (cookie refresh token HttpOnly), chỉ header `Authorization`/`Content-Type`,
`maxAge: 600` (`parseCorsOrigins`/`buildCorsOptions`). TLS/HSTS thực tế vẫn phụ thuộc reverse proxy khi triển khai.

### B4. Giới hạn kích thước và số lượng (sửa A02-5, A02-6)

```ts
// main.ts — JSON thông thường chỉ cần vài chục KB
const jsonParser = json({ limit: '100kb' });
const formParser = urlencoded({ extended: false, limit: '100kb' });

// user.controller.ts — chỉ nhận đúng 1 file tên "file"
@UseInterceptors(FileInterceptor('file', {
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 5 },
  fileFilter: (_req, file, cb) =>
    cb(null, ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)),
}))
```

Đã triển khai (backend-nodejs): `BODY_LIMIT` (mặc định `100kb`, `parseBodyLimit`) cho JSON/urlencoded, vượt → 413;
upload avatar `avatarUploadOptions`: 1 file, 5 field, `MAX_FILE_SIZE_MB`; upload phim/bài viết `MULTIPART_LIMITS`: tối đa
2 file (phần JSON + ảnh), 10 field. Vượt số file/field → 400 (multer qua Nest), file quá lớn → 413.

### B5. Thông báo lỗi chung cho client (sửa A02-7)

Thay `'System error: ' + messageOf(e)` bằng thông báo cố định, và ghi chi tiết vào log phía server:

```ts
} catch (e) {
  if (isIllegalArgument(e)) return ResponseEntity.badRequest(javaMessageOf(e)); // lỗi nghiệp vụ, an toàn để hiển thị
  this.logger.error('create-url failed', e as Error);                          // chi tiết chỉ nằm trong log
  return ResponseEntity.status(500, { message: 'Không thể tạo thanh toán, vui lòng thử lại.' });
}
```

Cách tổng quát hơn (một exception filter cho toàn hệ thống) được trình bày ở
[A10](A10-mishandling-exceptional-conditions.md).

Đã triển khai (backend-nodejs): mọi phản hồi 5xx chỉ mang thông điệp chung (`safeServerErrorBody` trong
`response-entity.ts`, lỗi không bắt → `SpringErrorFilter`), chi tiết nằm trong log `HTTP_SERVER_ERROR`;
`payment/create-url` ném lỗi không lường trước ra filter (500) thay vì `400 'System error: …'`.

### B6. Tách không gian route công khai (sửa A02-8)

Dời các route công khai ra khỏi `/api/admin/**`, ví dụ `GET /api/public/ticket-prices/calculate` và
`GET /api/public/posts`. Khi đó quy tắc chỉ còn: *"mọi thứ dưới `/api/admin/` cần `ROLE_ADMIN`"*, không có
ngoại lệ. Ít nhất phải giới hạn `ticket-prices/calculate` về method `GET`.

### B7. Tài khoản DB tối thiểu quyền (sửa A02-9)

```sql
CREATE ROLE cinema_app LOGIN PASSWORD '<mật khẩu mạnh>';
GRANT CONNECT ON DATABASE cinema_booking_db TO cinema_app;
GRANT USAGE ON SCHEMA public TO cinema_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO cinema_app;
-- KHÔNG cấp CREATE/DROP/SUPERUSER
```

## 6. Cách kiểm chứng sau khi sửa

```bash
curl -sI localhost:8082/api/movies/coming-soon | grep -iE 'content-security|x-frame|x-content-type|strict-transport'
# Kỳ vọng: đủ các header trên

curl -s -o /dev/null -w '%{http_code}\n' -H 'Origin: http://localhost:9999' -X OPTIONS localhost:8082/api/auth/login
# Kỳ vọng: không có Access-Control-Allow-Origin cho origin lạ

head -c 200000 /dev/zero | tr '\0' a | sed 's/^/{"x":"/;s/$/"}/' | \
  curl -s -o /dev/null -w '%{http_code}\n' -H 'Content-Type: application/json' --data-binary @- localhost:8082/api/auth/login
# Kỳ vọng: 413 Payload Too Large
```

Công cụ hỗ trợ: **OWASP ZAP** (baseline scan), <https://securityheaders.com> (sau khi có domain public),
**Mozilla Observatory**.

## Tham khảo

- OWASP A02:2025 — <https://top10.owasp.org/2025/A02_2025-Security_Misconfiguration/>
- OWASP HTTP Headers Cheat Sheet; Content Security Policy Cheat Sheet
- Helmet — <https://helmetjs.github.io/>
