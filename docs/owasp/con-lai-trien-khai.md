# Việc còn lại khi triển khai (nhóm b)

**Ngày:** 2026-12-07 · Phạm vi: `backend-nodejs` + `frontend-reactjs`.
Đây là các phần của OWASP A01–A10 mà code ở local không tự hoàn tất được: cần hạ tầng, tài khoản dịch vụ bên ngoài, cài đặt trên GitHub hoặc thao tác trên DB production. Phần code tương ứng đã làm xong; trạng thái từng mục xem ở [doi-chieu.md](doi-chieu.md). Tài liệu đi kèm:
- [deploy/README.md](../../deploy/README.md)
- [deploy/nginx.conf.example](../../deploy/nginx.conf.example)
- [backend-nodejs/scripts/db/create-app-role.sql](../../backend-nodejs/scripts/db/create-app-role.sql)
- [phan-ung-su-co.md](phan-ung-su-co.md)
- [scripts/owasp-smoke.sh](../../scripts/owasp-smoke.sh)

## 0. Thứ tự bắt buộc trước lần deploy đầu tiên

1. **Chạy migrations 001 → 005 bằng role chủ sở hữu**, mỗi tệp một lệnh: `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend-nodejs/migrations/00X-*.sql`.
   - Trước khi chạy 001, chạy câu SELECT kiểm tra ghế trùng ở đầu tệp và xử lý các dòng trùng.
   - 003 và 005 thêm cột vào `users`, mà entity đã đọc các cột này. Nếu chưa chạy, mọi truy vấn users sẽ lỗi.
   - 003 buộc mọi người đăng nhập lại. Claim `typ` mới trong JWT cũng làm token cũ mất hiệu lực.
   - Ở production, thiếu 004 thì IPN bị từ chối (RspCode 99, VNPay gửi lại sau) và hủy đơn đã trả tiền trả 400 (fail-closed). Phải chạy 004 trước khi mở thanh toán.
2. Tạo role ứng dụng: `psql -v app_password=... -f backend-nodejs/scripts/db/create-app-role.sql`, rồi đặt `DB_USERNAME=cinema_app`.
3. Sinh và lưu các secret trong secret manager (mục A04-3), sau đó mới khởi động app. App từ chối khởi động nếu khóa yếu hoặc vẫn là giá trị mẫu.
4. Dựng reverse proxy TLS theo `deploy/nginx.conf.example`.
5. Chạy `scripts/owasp-smoke.sh` trên môi trường mới (mục Kiểm tra chung).

---

## A01 – Broken Access Control

### A01-B7 · Kiểm chứng đầu-cuối trên môi trường thật
- **Rủi ro:** test đơn vị dùng repository giả. Phân quyền chưa được thử trên DB thật, sau proxy thật.
- **Việc cần làm:** sau mỗi lần deploy, chạy smoke test với một token user thường và một token admin.
- **Cấu hình:** `BASE_URL`, `USER_TOKEN`, `ADMIN_TOKEN` (biến môi trường của script).
- **Kiểm tra:** `BASE_URL=https://api.example.vn USER_TOKEN=... bash scripts/owasp-smoke.sh` thoát 0, không có dòng FAIL.

## A02 – Security Misconfiguration

### A02-3 / A04-4 / A04-B8 · HTTPS, TLS, HSTS
- **Rủi ro:** token, cookie và dữ liệu thanh toán đi trên kênh không mã hóa.
- **Việc cần làm:**
  - Cấp chứng chỉ (Let's Encrypt hoặc CA nội bộ) và dựng nginx ≥ 1.25.1 theo mẫu: chuyển HTTP→HTTPS, TLS 1.2/1.3, HSTS.
  - Build FE với `VITE_API_URL=https://...`. Build sẽ lỗi nếu dùng `http://` tới host khác localhost, trừ khi đặt `VITE_ALLOW_INSECURE_API=true` (không dùng ở production).
- **Cấu hình:**
  - BE: `NODE_ENV=production`, `REFRESH_COOKIE_SECURE=true`, `REFRESH_COOKIE_SAMESITE=Strict`, `APP_BACKEND_URL`, `VNPAY_RETURN_URL` (https), `CORS_ORIGINS` (đúng origin https của FE).
  - FE: `VITE_API_URL`.
- **Kiểm tra:**
  - `curl -sI http://<domain>` trả 301 sang https.
  - `curl -sI https://<domain>` có `Strict-Transport-Security`.
  - SSL Labs đạt hạng A.
  - Cookie `refresh_token` có cờ `Secure; HttpOnly; SameSite=Strict`.

### A02-B1 · Header bảo mật cho bản build frontend
- **Rủi ro:** `vite preview` không chạy ở production. Server tĩnh thật mà không gửi CSP hoặc X-Frame-Options thì mất lớp bảo vệ XSS và clickjacking. CSP dạng meta không hỗ trợ `frame-ancestors`.
- **Việc cần làm:** dùng khối `server` cho FE trong `deploy/nginx.conf.example`. Giữ CSP khớp với CSP mà `vite.config.js` chèn vào bản build.
- **Kiểm tra:** `curl -sI https://<fe-domain>/` có `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`.

### A02-9 · Tài khoản DB tối thiểu quyền
- **Rủi ro:** app chạy bằng superuser `postgres`. Một lỗi injection khi đó đủ để xóa schema hoặc đọc mọi DB.
- **Việc cần làm:** chạy `create-app-role.sql`. Migrations chạy bằng role chủ sở hữu, app chạy bằng `cinema_app` (không có quyền DDL; `audit_logs` chỉ có INSERT và SELECT(id)).
- **Cấu hình:** `DB_USERNAME=cinema_app`, `DB_PASSWORD`. Không đặt `DB_ALLOW_SUPERUSER`: ở production, app từ chối `DB_USERNAME=postgres`.
- **Kiểm tra:**
  - `psql -U cinema_app -c "DROP TABLE users"` phải báo `permission denied`.
  - `psql -U cinema_app -c "UPDATE audit_logs SET action='x'"` cũng phải báo `permission denied`.

## A03 – Software Supply Chain Failures

### A03-4 / A03-B5 · CI bảo mật, Dependabot, SBOM chạy thật
- **Rủi ro:** `.github/workflows/security.yml` và `dependabot.yml` chỉ là tệp. Nếu chưa bật thì CVE mới không bị phát hiện.
- **Việc cần làm:**
  - Bật Actions và Dependabot alerts/security updates trong Settings của repo.
  - Gắn SBOM (artifact `sbom-*` của workflow) vào mỗi bản phát hành.
  - Tùy chọn: chạy `osv-scanner` định kỳ.
- **Kiểm tra:** tab Actions có lần chạy `security` xanh trên `main`; tab Security → Dependabot có hoạt động; artifact SBOM tải về được.

### A03-B3b · Secret scanning và push protection
- **Rủi ro:** khóa VNPay, Cloudinary, SMTP hoặc JWT bị commit nhầm lên repo.
- **Việc cần làm:** Settings → Code security → bật Secret scanning và Push protection.
- **Kiểm tra:** thử push một chuỗi giống khóa mẫu trên nhánh thử thì bị chặn.

### A03-B3c · Branch protection
- **Rủi ro:** merge vào `main` khi check bảo mật đỏ.
- **Việc cần làm:** bảo vệ nhánh `main`: bắt buộc PR, bắt buộc các job `backend-nodejs` và `frontend-reactjs` của workflow `security`, không cho force-push.
- **Kiểm tra:** PR có check đỏ thì không bấm Merge được.

### A03-B6 · Vá hệ điều hành máy chủ
- **Rủi ro:** kernel và gói hệ thống có CVE đã công bố mà không được vá (VPS 10/12/2026: kernel 6.8.0-31 từ 04/2024).
- **Việc cần làm:** bật `unattended-upgrades` thật (`/etc/apt/apt.conf.d/20auto-upgrades`: `Update-Package-Lists "1"`,
  `Unattended-Upgrade "1"`); kernel mới chỉ có qua `apt full-upgrade` và chỉ chạy sau khi **khởi động lại** (chọn giờ ít
  khách; container có `restart: unless-stopped`, Caddy được `enable` nên tự lên lại).
- **Kiểm tra:** `apt list --upgradable` không còn gói `-security`; `uname -r` = bản `linux-image-generic` đã cài;
  `/var/run/reboot-required` không tồn tại.

### A03-B7 · Image MinIO hết hỗ trợ
- **Rủi ro:** MinIO ngừng phát hành image Docker từ 10/2025 và đã archive repo; `bitnamilegacy/minio` là bản đóng băng,
  không còn bản vá. Đang giảm thiểu: MinIO chỉ nghe 127.0.0.1, Internet chỉ tới được GET object qua nginx (`/media/`),
  policy ẩn danh chỉ `s3:GetObject`.
- **Việc cần làm (chọn một):** image MinIO do bên khác build lại và còn cập nhật (ví dụ Chainguard, bản miễn phí chỉ có
  tag `latest`), hoặc chuyển sang kho S3 tương thích còn phát triển (Garage, SeaweedFS…). `storage.service.ts` chỉ dùng
  S3 API chuẩn (PUT/DELETE object, HEAD/PUT bucket, bucket policy). Cần chép dữ liệu `cinema-images` sang kho mới.

## A04 – Cryptographic Failures

### A04-3 · Quản lý khóa bí mật
- **Rủi ro:** khóa yếu hoặc bị lộ cho phép giả token, giả chữ ký VNPay, hoặc giải mã secret MFA.
- **Việc cần làm:**
  - Sinh khóa bằng `openssl rand -base64 48` (JWT) và `openssl rand -base64 32` (MFA).
  - Lưu trong secret manager (Vault, AWS/GCP Secret Manager, hoặc tối thiểu biến môi trường của hệ điều phối, không để trong `.env` trên đĩa).
  - Dùng cùng giá trị cho mọi instance. Sao lưu `MFA_ENCRYPTION_KEY`: mất khóa này thì mọi secret MFA đã đăng ký không dùng được.
  - Xoay khóa định kỳ. Xoay `JWT_SECRET` sẽ buộc mọi người đăng nhập lại.
- **Cấu hình:** `JWT_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE`, `MFA_ENCRYPTION_KEY`, `VNPAY_HASH_SECRET`, `CLOUDINARY_API_SECRET`, `MAIL_PASSWORD`, `DB_PASSWORD`, `ALERT_WEBHOOK_URL`.
- **Kiểm tra:** app khởi động được (startup-checks qua); trên server, `grep -r JWT_SECRET /srv/app` không thấy tệp `.env` chứa khóa.

## A05 – Injection
Không còn việc ở hạ tầng. Tùy chọn: bật WAF (ModSecurity + OWASP CRS, hoặc WAF của CDN) ở chế độ phát hiện trước, rồi chuyển sang chặn.

## A06 – Insecure Design

### A06-5 / A06-8 · Ràng buộc DB chống bán trùng ghế
- **Rủi ro:** code đã khóa ghế bằng `FOR UPDATE`, nhưng chỉ ràng buộc UNIQUE/EXCLUDE ở DB mới chặn được tuyệt đối khi chạy nhiều instance.
- **Việc cần làm:** chạy migration 001 (sau khi xử lý dòng trùng).
- **Kiểm tra:** `\d tickets` có `ux_ticket_active_seat`, `ux_ticket_order_seat` và ràng buộc EXCLUDE.

### A06-7 · Hoàn tiền thật
- **Rủi ro:** hủy vé đã thanh toán chỉ tạo `refund_requests` (PENDING). Tiền không tự hoàn.
- **Việc cần làm:**
  - Trước mắt: quy trình thủ công. Admin xem `GET /api/admin/refunds?status=PENDING`, hoàn tiền trên cổng merchant VNPay, rồi gọi `PUT /api/admin/refunds/:id {status:"REFUNDED"}`.
  - Về sau: tích hợp API hoàn tiền VNPay (`vnp_Command=refund`), cần hợp đồng/quyền từ VNPay. Thêm FE quản trị cho refunds.
- **Kiểm tra:** hủy một vé sandbox đã thanh toán → có bản ghi PENDING → xử lý xong thì trạng thái thành REFUNDED và có `processed_by`.

## A07 – Authentication Failures

### A07-1 · Rate limit và khóa TK dùng chung, CAPTCHA
- **Rủi ro:**
  - Bộ đếm rate limit, khóa TK, khóa đổi email, sai mã MFA và chống spam webhook đều nằm trong bộ nhớ từng instance. Khi chạy N instance, kẻ tấn công có N lần hạn mức; restart thì bộ đếm về 0.
  - Không có CAPTCHA chống credential stuffing phân tán.
- **Việc cần làm:**
  - Chạy 1 instance, hoặc bật sticky session.
  - Hoặc thêm Redis và thay kho đếm (`src/common/rate-limit.ts`, `src/auth/login-attempts.ts`) bằng kho Redis. Đây là việc code nhỏ nhưng cần Redis để chạy.
  - Thêm `limit_req` ở nginx (đã có trong mẫu cho `/api/auth/`).
  - Nếu cần CAPTCHA: đăng ký Cloudflare Turnstile hoặc reCAPTCHA và lấy khóa.
- **Cấu hình:** `TRUST_PROXY` (đúng số proxy). Nếu sai, mọi người dùng bị gộp chung IP của proxy.
- **Kiểm tra:** 11 lần login sai liên tiếp từ một IP → 429 (`scripts/owasp-smoke.sh` và thử tay); log có `RATE_LIMITED` với IP thật của client.

### A07-8 · Email thật
- **Rủi ro:** xác thực email, thông báo đổi email và cảnh báo không tới người dùng nếu SMTP sai. Email giả mạo tên miền nếu thiếu SPF/DKIM/DMARC.
- **Việc cần làm:** dùng tài khoản SMTP của dịch vụ gửi mail; cấu hình SPF, DKIM, DMARC cho tên miền gửi.
- **Cấu hình:** `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`.
- **Kiểm tra:** gửi xác thực tới Gmail, header `Authentication-Results` có `spf=pass dkim=pass dmarc=pass`.
- **Quyết định nghiệp vụ:** tài khoản cũ có `is_verified=false` giờ không đặt được vé. Hoặc chạy `UPDATE users SET is_verified=true WHERE ...` có chọn lọc, hoặc yêu cầu họ xác thực lại.

### A07-9 · Bắt buộc MFA cho admin
- **Rủi ro:** MFA mới chỉ là tùy chọn khi `ADMIN_MFA_REQUIRED=false`.
- **Việc cần làm:**
  1. Chạy migration 005 và đặt `MFA_ENCRYPTION_KEY`.
  2. Từng admin vào Hồ sơ → Xác thực hai bước để bật MFA.
  3. Đặt `ADMIN_MFA_REQUIRED=true` rồi restart.
- **Cứu hộ khi admin mất thiết bị:** `UPDATE users SET mfa_enabled=false, mfa_secret_enc=NULL, mfa_last_step=NULL, token_version=token_version+1 WHERE username='<username>';`
- **Kiểm tra:** admin chưa bật MFA gọi `/api/admin/users` thì nhận 403 `MFA_SETUP_REQUIRED`; đăng nhập admin có MFA mà thiếu mã thì nhận 401 `MFA_REQUIRED`.

## A08 – Software and Data Integrity Failures

### A08-5 · IPN VNPay
- **Rủi ro:** chưa đăng ký IPN URL thì đơn không bao giờ được xác nhận (vé PENDING rồi hết hạn). Không lọc IP thì ai cũng gọi được IPN; chữ ký vẫn chặn được giả mạo nhưng endpoint bị dò.
- **Việc cần làm:**
  - Trong cổng merchant VNPay, đặt IPN URL = `https://<api-domain>/api/payment/vnpay-ipn`.
  - Điền dải IP VNPay (theo tài liệu VNPay) vào khối `allow` của location IPN trong nginx. Chưa điền thì mọi IPN bị chặn.
- **Cấu hình:**
  - BE: `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `VNPAY_URL` (production), `VNPAY_RETURN_URL`.
  - FE: `VITE_PAYMENT_HOSTS`, danh sách host cổng thanh toán được phép chuyển hướng tới (mặc định `sandbox.vnpayment.vn,pay.vnpay.vn`). Đặt đúng host production của VNPay lúc build.
- **Kiểm tra:**
  - Giao dịch sandbox: bảng `payment_transactions` có bản ghi CONFIRMED, vé thành BOOKED.
  - Gọi IPN từ IP ngoài danh sách → 403 ở nginx.
  - Gọi lại cùng IPN → RspCode 02.

### A08-9 · Provenance của bản build
- **Rủi ro:** artifact không có chứng thực nguồn gốc.
- **Việc cần làm:** job `provenance` chỉ chạy trên GitHub khi push `main`; cần bật Actions (A03-4). Deploy nên chỉ dùng artifact đã được chứng thực.
- **Kiểm tra:** `gh attestation verify <artifact> --repo <owner>/<repo>` thành công.

## A09 – Logging and Alerting Failures

### A09-3 / A09-B3 · Lưu trữ log và audit
- **Rủi ro:** log JSON chỉ ra stdout. Mất khi container bị xóa, và không truy vết được sự cố.
- **Việc cần làm:**
  - Chạy migration 002 (`audit_logs` chỉ cho thêm).
  - Thu stdout bằng log shipper (Vector, Fluent Bit hoặc Promtail) về Loki/ELK/CloudWatch. Lưu ≥ 90 ngày, quyền đọc hạn chế.
- **Cấu hình:** `LOG_FORMAT=json`.
- **Kiểm tra:** một thao tác admin tạo một dòng trong `audit_logs` và một bản ghi `ADMIN_ACTION` tìm được trong hệ thống log; log không có `AUDIT_LOG_WRITE_FAILED`.

### A09-7 / A09-B4 · Cảnh báo thật và đối soát
- **Rủi ro:** cảnh báo chỉ là dòng log nếu không có kênh nhận. Không đối soát thì lệch tiền không bị phát hiện.
- **Việc cần làm:**
  - Tạo Slack incoming webhook (hoặc endpoint tương thích) và đặt URL https.
  - Viết luật cảnh báo trên hệ thống log cho các event trong `phan-ung-su-co.md`.
  - Đối soát định kỳ BOOKED với báo cáo giao dịch VNPay (thủ công, hoặc API `querydr` khi có quyền).
- **Cấu hình:** `ALERT_WEBHOOK_URL`, `ALERT_WEBHOOK_MIN_INTERVAL_MS`, `ALERT_WEBHOOK_TIMEOUT_MS`, `ALERT_INSTANCE_NAME`.
- **Kiểm tra:** 20 lần login sai trong 5 phút thì kênh Slack nhận cảnh báo; app khởi động lỗi nếu URL webhook không phải https ở production.

### A09-8 · Giám sát lỗi frontend
- **Việc cần làm:** lỗi FE đã gửi về `/api/client-errors` và ghi event `CLIENT_ERROR`. Chỉ cần luật cảnh báo khi số lỗi tăng đột biến. Tùy chọn: dùng Sentry (cần tài khoản và DSN).
- **Kiểm tra:** ném lỗi thử trên bản production FE thì log có `CLIENT_ERROR`.

## A10 – Mishandling of Exceptional Conditions

### A10-B2 · Timeout ở proxy
- **Rủi ro:** request treo giữ kết nối (slowloris).
- **Việc cần làm:** giữ `proxy_read_timeout` / `client_body_timeout` của nginx ≤ `HTTP_REQUEST_TIMEOUT_MS` (mẫu đã đặt). Lưu ý: Node chỉ quét timeout khoảng 30 giây một lần.
- **Cấu hình:** `HTTP_REQUEST_TIMEOUT_MS`, `EXTERNAL_TIMEOUT_MS`.
- **Kiểm tra:** `curl --limit-rate 1 -X POST ... ` bị cắt sau khoảng thời gian timeout đã cấu hình.

---

## Kiểm tra chung sau mỗi lần deploy
1. `bash scripts/owasp-smoke.sh` (với `BASE_URL`, `USER_TOKEN`, `ADMIN_TOKEN`) thoát 0.
2. Log khởi động không có cảnh báo startup-checks; không có `PAYMENT_LEDGER_UNAVAILABLE` hay `AUDIT_LOG_WRITE_FAILED`.
3. Đăng nhập, refresh trang (phiên khôi phục được), đăng xuất (cookie bị xóa).
4. Đặt vé sandbox trọn luồng: create-url → VNPay → IPN → BOOKED → `payment_transactions` có bản ghi.
