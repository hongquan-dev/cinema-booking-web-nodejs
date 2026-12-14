# Triển khai production (mẫu)

Thư mục này chỉ chứa **mẫu**: `nginx.conf.example` (reverse proxy TLS trước SPA và API) và `Caddyfile.example`
(HTTPS trước cả stack Docker). Không có gì ở đây
được áp dụng tự động.

## Sơ đồ

```
Internet --HTTPS--> nginx :443 --+-- /            -> frontend-reactjs/dist (tĩnh, fallback index.html)
                                 +-- /api/        -> backend-nodejs 127.0.0.1:8082 (HTTP nội bộ)
                                 +-- /api/payment/vnpay-ipn -> chỉ IP VNPay (allow/deny)
```

## Các bước

1. Build frontend cùng tên miền với API (build production từ chối `http://` tới host từ xa, OWASP A02-3):
   `cd frontend-reactjs && VITE_API_URL=https://cinema.example pnpm run build`, chép `dist/` vào `/var/www/cinema/dist`.
2. Build và chạy backend: `cd backend-nodejs && npm ci --ignore-scripts && npm run build && NODE_ENV=production node dist/main.js`
   (dùng systemd/pm2; Node chỉ lắng nghe trên loopback hoặc mạng nội bộ, không mở cổng 8082 ra Internet).
3. CSDL: chạy `migrations/001..006` bằng role **chủ sở hữu** schema, rồi tạo role ứng dụng:
   `psql "$OWNER_DATABASE_URL" -v ON_ERROR_STOP=1 -v app_password="$APP_DB_PASSWORD" -f backend-nodejs/scripts/db/create-app-role.sql`.
4. Chép `nginx.conf.example` vào `/etc/nginx/conf.d/cinema.conf`, khối "proxy chung" ở cuối file vào
   `/etc/nginx/snippets/cinema-proxy.conf`; thay `cinema.example`, đường dẫn chứng chỉ, `root`, và **điền dải IP VNPay**
   vào `location = /api/payment/vnpay-ipn` (lấy từ tài liệu tích hợp / bộ phận kỹ thuật VNPay; chưa điền thì IPN bị
   chặn hết và đơn không bao giờ được xác nhận). `nginx -t && systemctl reload nginx`.
5. Ở cổng merchant VNPay, đặt IPN URL = `https://cinema.example/api/payment/vnpay-ipn`.
6. Kiểm tra nhanh: `BASE_URL=https://cinema.example scripts/owasp-smoke.sh` (xem đầu script).

## Cách khác: cả stack Docker sau Caddy (HTTPS tự động)

Khi chạy bằng `docker compose` ở gốc repo, chỉ cần một Caddy trên máy chủ làm cổng vào :80/:443:

1. DNS: bản ghi A `@` và `www` -> IP máy chủ (không bật proxy/"bảo vệ" của nhà đăng ký, Let's Encrypt cần gọi thẳng :80).
2. `.env` gốc: `APP_URL=https://cinema.example`, `CORS_ORIGINS=https://cinema.example`, `WEB_PORT=127.0.0.1:8080` (container `web` chỉ nghe loopback: cổng
   Docker mở bỏ qua ufw), `VITE_ALLOW_INSECURE_API=` (trống), `REFRESH_COOKIE_SECURE=true`;
   `docker compose up -d --build web backend`.
3. Cài Caddy (gói apt chính thức), chép `Caddyfile.example` vào `/etc/caddy/Caddyfile`, thay tên miền / IP,
   `systemctl reload caddy`. Caddy tự xin và gia hạn chứng chỉ.
4. URL ảnh cũ trong DB (`users.avatar`, `movies.poster_url`, `posts.thumbnail_url`) vẫn mang origin cũ: đổi bằng
   `UPDATE ... SET col = replace(col, '<origin cũ>/', 'https://cinema.example/')`.

## Biến môi trường backend bắt buộc khi production

Đầy đủ ở `backend-nodejs/.env.example`. Những biến phải đặt đúng (nhiều biến sai thì server từ chối khởi động):

| Biến | Giá trị production | Ghi chú |
|---|---|---|
| `NODE_ENV` | `production` | bật các kiểm tra khởi động và cookie Secure mặc định |
| `JWT_SECRET` | `openssl rand -base64 48` | ngắn/mẫu thì không khởi động (A04-3) |
| `JWT_ISSUER`, `JWT_AUDIENCE` | tên riêng của hệ thống | |
| `CORS_ORIGINS` | `https://cinema.example` | origin chính xác, không `*` |
| `REFRESH_COOKIE_SECURE` | `true` (hoặc để trống) | để trống = true khi production |
| `REFRESH_COOKIE_SAMESITE` | `strict` | nginx mẫu cũng ép `samesite=strict` qua `proxy_cookie_flags` |
| `TRUST_PROXY` | `1` | đúng một proxy (nginx) phía trước; nhiều tầng thì tăng số hop |
| `HTTP_REQUEST_TIMEOUT_MS` | `30000` | timeout proxy của nginx (30s) không được lớn hơn |
| `BODY_LIMIT` | `100kb` | JSON quá giới hạn -> 413 |
| `MAX_FILE_SIZE_MB` | `5` | nginx `/api/` cho `client_max_body_size 11m` (2 file x 5 MB) |
| `APP_BACKEND_URL` | `https://cinema.example` | link xác minh email |
| `DB_USERNAME` / `DB_PASSWORD` | `cinema_app` / mật khẩu riêng | `postgres` bị từ chối khi production (trừ `DB_ALLOW_SUPERUSER=true`) |
| `DB_ALLOW_SUPERUSER` | `false` | |
| `VNPAY_URL`, `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET` | thông tin production của VNPay | |
| `VNPAY_RETURN_URL` | `https://cinema.example/payment-result` | |
| `SEPAY_ACCOUNT_NUMBER`, `SEPAY_ACCOUNT_NAME`, `SEPAY_WEBHOOK_SECRET` | chuyển khoản QR, xem `docs/sepay.md` | |
| `MFA_ENCRYPTION_KEY` | `openssl rand -base64 32` | cần cho `ADMIN_MFA_REQUIRED=true` |
| `ADMIN_MFA_REQUIRED` | `true` | admin chưa bật MFA nhận 403 trên `/api/admin/**` |
| `ALERT_WEBHOOK_URL` | URL webhook `https://` | bắt buộc https khi production; là bí mật |
| `LOG_FORMAT` | `json` | quy trình xử lý sự cố (`docs/owasp/phan-ung-su-co.md`) dùng jq trên JSON |
| `MINIO_ENDPOINT` | `http://127.0.0.1:9010` | S3 API của MinIO (chỉ nghe localhost) |
| `MINIO_ACCESS_KEY` / `MINIO_SECRET_KEY` | user riêng của app, không dùng root | xem mục "Lưu ảnh (MinIO)" |
| `MINIO_BUCKET` | `cinema-images` | |
| `MINIO_PRIVATE_BUCKET` | `cinema-private` | ảnh trong chat chăm sóc khách hàng, không công khai |
| `MINIO_PUBLIC_URL` | `https://cinema.example/media` | Nginx `location /media/` proxy tới bucket |

Các bí mật (`JWT_SECRET`, `DB_PASSWORD`, `VNPAY_HASH_SECRET`, `MFA_ENCRYPTION_KEY`, `MINIO_SECRET_KEY`,
`MAIL_PASSWORD`, `ALERT_WEBHOOK_URL`) lấy từ secret manager hoặc file `.env` quyền 600, không commit.

## Lưu ảnh (MinIO)

Ảnh (poster phim, thumbnail bài viết, avatar) lưu trên MinIO tự host, không còn dùng Cloudinary.
1. Chạy MinIO: service `minio` trong `docker-compose.yml` ở gốc repo (root user/password = `MINIO_ACCESS_KEY`/
   `MINIO_SECRET_KEY` trong `.env` gốc; dữ liệu ở volume `minio-data` — nhớ đưa vào backup). Nếu chạy cả stack
   bằng Docker thì container `web` đã proxy sẵn `/media/`; khối nginx dưới đây dành cho Nginx trên host.
2. Production nên tách user cho app thay vì dùng root: vào console (`ssh -L 9011:127.0.0.1:9011 server`, mở
   http://localhost:9011), tạo bucket `cinema-images` với Access Policy chỉ-đọc công khai (anonymous `download`),
   tạo user có quyền `s3:PutObject`/`s3:DeleteObject` trên `cinema-images/*`, rồi đặt user đó vào
   `MINIO_ACCESS_KEY`/`MINIO_SECRET_KEY` của backend (root giữ riêng trong biến compose).
   Nếu bucket chưa có, backend tự tạo kèm policy chỉ-đọc công khai ở lần upload đầu (cần quyền tạo bucket).
   Bucket `cinema-private` (ảnh trong chat) không được đặt policy công khai và không proxy qua Nginx; nếu dùng
   user riêng thì cấp `s3:GetObject`/`s3:PutObject`/`s3:DeleteObject` trên `cinema-private/*`, `s3:ListBucket`,
   `s3:CreateBucket` và `s3:DeleteBucketPolicy` trên `cinema-private`.
3. Nginx: khối `location /media/` trong `nginx.conf.example`; `MINIO_PUBLIC_URL=https://cinema.example/media`.
4. URL ảnh Cloudinary cũ trong DB vẫn hiển thị (CSP còn cho `res.cloudinary.com`); backend không xóa chúng khi
   thay ảnh. Khi đã chuyển hết ảnh cũ sang MinIO thì bỏ `https://res.cloudinary.com` khỏi CSP.

## Kiểm tra bản build (A08-9)

Bản build trên `main` có build provenance (job `provenance` trong `.github/workflows/security.yml`). Trước khi
triển khai artifact `dist-attested`:
`gh attestation verify backend-dist.tgz --repo <owner>/<repo>` và tương tự với `frontend-dist.tgz`.
