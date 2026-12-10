# Đối chiếu trạng thái OWASP A01–A10 với code hiện tại

**Ngày:** 2026-12-07 · **Mốc code:** commit `e1393a2` (11 bước lộ trình đã xong) · **Phạm vi:** `backend-nodejs`, `frontend-reactjs`. Không xét `backend-spring-boot`.
**Cách làm:** mỗi tệp `A0x-*.md` do một subagent kiểm tra trực tiếp trên code (không dựa vào handoff). Phiên chính kiểm lại các điểm còn nghi vấn (A04-5, A04-6, A05-4, A02-8, A07-3, A10-11).

**Loại:** a = làm được ở local (code, cấu hình app, test, script, tài liệu cấu hình mẫu) · b = cần triển khai hoặc hạ tầng · a+b = có cả hai phần · `-` = không còn việc.
**Trạng thái:** ĐÃ SỬA / SỬA MỘT PHẦN / CHƯA SỬA / KHÔNG ÁP DỤNG. Cột "Gói" cho biết gói nào ở giai đoạn 2 sẽ xử lý.

## Tổng hợp lúc bắt đầu giai đoạn 2

| | Số mục |
|---|---|
| Tổng mục mã A0x-n | 97 |
| ĐÃ SỬA | 64 |
| SỬA MỘT PHẦN | 19 |
| CHƯA SỬA | 14 |

Có thêm các khuyến nghị "A0x-Bx" trong phần "Cách sửa" chưa gắn mã. Chúng được ghi ở cuối mỗi bảng nhưng không tính vào tổng 97.

## Kết quả cuối (sau các gói P1–P8b)

Kiểm tra cuối: backend typecheck sạch, 412/412 test jest (36 suite), build xong; frontend 58/58 test `node --test`, `npx vite build` xong. Chưa chạy trên app hoặc DB thật.

| Kết quả | Số mục | Mục |
|---|---|---|
| **Đã đóng** (code xong, không còn việc) | 83 | Còn lại của A01-1…A10-15 |
| **Chuyển sang triển khai** (phần code đã làm, phần còn lại ở [con-lai-trien-khai.md](con-lai-trien-khai.md)) | 14 | A02-3, A02-9, A03-4, A04-3, A04-4, A06-5, A06-7, A07-1, A07-8, A07-9, A08-5, A08-9, A09-3, A09-7 |
| **Không áp dụng** | 0 | (trong 97 mục có mã; hai khuyến nghị A05-B7, A08-B5x không áp dụng) |
| **Tổng** | 97 | |

Các khuyến nghị Bx: A01-B7, A02-B1, A06-B8, A08-B2x, A09-B4, A10-B2 đã làm phần code/tài liệu. A02-B1, A03-B3b, A03-B3c, A03-B5, A09-B4 (đối soát VNPay), A10-B2 (timeout proxy) còn phần triển khai.

### Kiểm tra độc lập (giai đoạn 4)

Một subagent mới rà lại code theo `docs/owasp/` mà không đọc handoff hay tệp này. Nó tìm ra 15 điểm; 14 điểm đã sửa (gói P8a, P8b), 1 điểm chuyển sang triển khai.

| # | Mã | Phát hiện | Kết quả |
|---|---|---|---|
| 1 | A06 | `cancelBooking` không khóa dòng, chạy đua với IPN (Cao) | P8b: `FOR UPDATE` cùng thứ tự khóa với IPN |
| 2 | A07 | refresh token dùng được làm Bearer (không có claim phân loại) | P8a: claim `typ` |
| 3 | A07 | MFA setup không hỏi lại MK; enable/disable không thu hồi phiên | P8a |
| 4 | A07-1 | khóa theo username → khóa được TK nạn nhân | P8a: khóa theo (username, IP); theo riêng username chỉ 429 ngắn |
| 5 | A07-11 | refresh song song bị coi là dùng lại token | P8a: ân hạn 10 giây |
| 6 | A08 | replay IPN không có `vnp_TransactionNo` tạo refund trùng | P8b: UNIQUE + ON CONFLICT trong 004 |
| 7 | A10 | thiếu bảng ledger → fail-open | P8b: fail-closed ở production (RspCode 99) |
| 8 | A06 | dọn PENDING bằng đúng hạn VNPay → IPN trễ thành EXPIRED | P8b: hạn VNPay 15′, dọn sau 20′ |
| 9 | A09-8 | `/api/client-errors` nhận từ origin lạ | P8b: bỏ qua nếu Origin không thuộc CORS_ORIGINS |
| 10 | A07-1 | rate limit lưu RAM, không dùng chung giữa instance | triển khai (Redis/WAF), xem A07-1 |
| 11 | A05 | upload của admin không kiểm magic bytes | P8b: `common/image-content.ts` |
| 12 | A04 | FE chuyển hướng `paymentUrl` không kiểm | P8b: allowlist `VITE_PAYMENT_HOSTS` |
| 13 | A04 | token xác thực email nằm trong URL | P8b: `Referrer-Policy: no-referrer`, `no-store` |
| 14 | A06 | tăng `token_version` không nguyên tử | P8a: `UPDATE … RETURNING` |
| 15 | A10 | refresh trả lỗi phân biệt | P8a: thông điệp chung |
| + | A01 | (phát hiện khi P8b kiểm thêm) GET `/api/admin/posts` lộ bài DRAFT/HIDDEN cho khách | P8b: khách chỉ thấy PUBLISHED |
| + | A01 | (kiểm tra VPS 10/12/2026) `GET /media/` liệt kê mọi key của bucket ảnh (avatar, ảnh bài chưa đăng): policy đặt tay `mc anonymous set download` có `s3:ListBucket` | `storage.service.ts` áp lại policy chỉ `s3:GetObject` khi khởi động (cả bucket đã có); nginx trả 404 cho `/media/…/` |
| + | A02 | (kiểm tra VPS 10/12/2026) HSTS chỉ có trên `/api` (helmet); trang SPA chỉ có CSP dạng `<meta>` (không có `frame-ancestors`), thiếu `Permissions-Policy` | Caddy gửi HSTS cho mọi phản hồi, bỏ `Via`/`Server` (`deploy/Caddyfile.example`); `nginx.docker.conf` gửi CSP header + `Permissions-Policy` |
| + | A02 | (kiểm tra VPS 10/12/2026) CORS production vẫn cho `http://localhost:5173` (ghi cứng trong `docker-compose.yml`); chatbot `allow_origins=["*"]` | biến `CORS_ORIGINS` trong `.env` gốc (production = đúng domain); bỏ CORSMiddleware của chatbot (chỉ backend gọi) |
| + | A03 | (kiểm tra VPS 10/12/2026) 55 gói Python của chatbot không được audit/Dependabot, không có hash; image nền theo tag không làm mới (`nginx:1.28` đã ngừng cập nhật từ 03/2026); không theo dõi image Docker | `requirements.lock.txt` có hash + `pip install --require-hashes`; job `chatbot-python` (pip-audit) trong CI; Dependabot `pip`, `docker`, `docker-compose`; image ghim theo digest, web lên `nginx:1.30` |
| + | A03 | (kiểm tra VPS 10/12/2026) hệ điều hành VPS không tự vá (`APT::Periodic` = 0), kernel 6.8.0-31 từ 04/2024; image MinIO `bitnamilegacy` đóng băng (upstream ngừng phát hành 10/2025) | triển khai: xem `con-lai-trien-khai.md` mục A03-B6, A03-B7 |

---
Các bảng dưới đây là **trạng thái lúc bắt đầu** đợt 2 (trước P1).

## A01 – Broken Access Control

| Mục | Trạng thái | Loại | Gói | Ghi chú |
|---|---|---|---|---|
| A01-1 | ĐÃ SỬA | - | | `security.middleware.ts` trả 403 nếu không có ROLE_ADMIN, có spec |
| A01-2 | ĐÃ SỬA | - | | `signup.dto.ts` dùng whitelist, server ép role=ROLE_USER |
| A01-3 | ĐÃ SỬA | - | | DTO bỏ `id`, server quyết định |
| A01-4 | ĐÃ SỬA | - | | `allowRoleChange` chỉ bật cho admin |
| A01-5 | ĐÃ SỬA | - | | `/api/users/me` (`me.controller.ts`) |
| A01-6 | ĐÃ SỬA | - | | `common/ownership.ts`, `/order` chỉ dành cho admin |
| A01-7 | ĐÃ SỬA | - | | mã đơn base32 12 ký tự, sinh bằng `randomInt` |
| A01-8 | ĐÃ SỬA | - | | đã xóa `POST /bookings/book` |
| A01-9 | ĐÃ SỬA | - | | payment và chatbot lấy user từ JWT |
| A01-10 | CHƯA SỬA | a | P5 | `App.jsx` chưa có guard cho `/admin/*`, role đọc từ localStorage |
| A01-11 | ĐÃ SỬA | - | | FE đã chuyển sang `/me`, `/my-tickets`, `/history` |
| A01-12 | SỬA MỘT PHẦN | a | P3 | server chưa chặn admin tạo thanh toán (trùng A06-10) |
| A01-B7 | SỬA MỘT PHẦN | a | P7 | chưa có script kiểm chứng đầu-cuối (curl) |

## A02 – Security Misconfiguration

| Mục | Trạng thái | Loại | Gói | Ghi chú |
|---|---|---|---|---|
| A02-1 | ĐÃ SỬA | - | | helmet + HSTS (`common/http-security.ts`) |
| A02-2 | ĐÃ SỬA | - | | CSP chèn lúc build (`vite.config.js`) |
| A02-3 | SỬA MỘT PHẦN | a+b | P5, P7 | a: FE cảnh báo khi build production với URL API không phải https; mẫu nginx TLS. b: chứng chỉ, reverse proxy |
| A02-4 | ĐÃ SỬA | - | | `CORS_ORIGINS` |
| A02-5 | ĐÃ SỬA | - | | `BODY_LIMIT` mặc định 100kb |
| A02-6 | ĐÃ SỬA | - | | giới hạn số file/field cho multipart |
| A02-7 | ĐÃ SỬA | - | | 5xx trả thông điệp chung (phần 4xx xem A10-11) |
| A02-8 | CHƯA SỬA | a | P1 | `calculate`, `users/verify`, `cinemas/oldest-id` công khai với mọi method dưới `/api/admin` |
| A02-9 | SỬA MỘT PHẦN | a+b | P7 | a: script SQL tạo role tối thiểu quyền, `.env.example` dùng `app_user`. b: tạo role trên DB production |
| A02-10 | ĐÃ SỬA | - | | font và hình nền tự host |
| A02-B1 | SỬA MỘT PHẦN | a+b | P7 | a: `deploy/nginx.conf.example` gửi header bảo mật. b: triển khai thật |

## A03 – Software Supply Chain Failures

| Mục | Trạng thái | Loại | Gói | Ghi chú |
|---|---|---|---|---|
| A03-1 | ĐÃ SỬA | - | | bỏ `xlsx`, xuất CSV |
| A03-2 | ĐÃ SỬA | - | | overrides; `npm audit --omit=dev` = 0 |
| A03-3 | ĐÃ SỬA | - | | đã gỡ `@studio-freight/lenis` |
| A03-4 | SỬA MỘT PHẦN | b | | workflow + dependabot đã có; cần bật và xác nhận chạy trên GitHub |
| A03-5 | SỬA MỘT PHẦN | a | P7 | `package.json` còn dùng `^`; ghim exact theo lockfile |
| A03-6 | ĐÃ SỬA | - | | `.npmrc` ignore-scripts, CI dùng `npm ci --ignore-scripts` |
| A03-7 | ĐÃ SỬA | - | | không còn CDN |
| A03-B3b | CHƯA SỬA | b | | bật secret scanning và push protection |
| A03-B3c | CHƯA SỬA | b | | branch protection bắt buộc check security |
| A03-B5 | SỬA MỘT PHẦN | b | | SBOM đã sinh trong CI; đính kèm vào bản phát hành |

## A04 – Cryptographic Failures

| Mục | Trạng thái | Loại | Gói | Ghi chú |
|---|---|---|---|---|
| A04-1 | SỬA MỘT PHẦN | a | P5 | refresh token đã ở cookie HttpOnly; access token vẫn ở localStorage |
| A04-2 | ĐÃ SỬA | - | | băm SHA-256, xoay vòng |
| A04-3 | CHƯA SỬA | a+b | P1 | a: fail-fast khi khóa yếu hoặc là giá trị mẫu. b: đặt khóa thật trong secret manager |
| A04-4 | SỬA MỘT PHẦN | a+b | P5, P7 | HSTS và cookie Secure đã có; b: TLS |
| A04-5 | CHƯA SỬA | a | P1 | `user.entity.ts` `toJSON` vẫn xuất `password`, `refreshToken` |
| A04-6 | CHƯA SỬA | a | P1 | `java-compat.ts` dùng `genSaltSync(10)`. Giới hạn 72 byte đã có trong `checkPasswordPolicy` |
| A04-7 | ĐÃ SỬA | - | | thiếu khóa HMAC thì ném lỗi |
| A04-8 | CHƯA SỬA | a | P1 | JWT chưa có `iss`/`aud` |

## A05 – Injection

| Mục | Trạng thái | Loại | Gói | Ghi chú |
|---|---|---|---|---|
| A05-1 | CHƯA SỬA | a | P2 | trang xác thực nối `fullName` thô (`user.controller.ts:135`). Dữ liệu cũ có thể chứa HTML |
| A05-2 | CHƯA SỬA | a | P2 | email xác thực nối `fullName` thô (`user.service.ts:205`) |
| A05-3 | SỬA MỘT PHẦN | a | P2 | `post.service`, `user.service`, `booking.service` chưa escape `%`/`_` |
| A05-4 | ĐÃ SỬA | - | | `common/validation.ts` + DTO whitelist (`FULL_NAME_RULE` chặn ký tự HTML). Subagent báo nhầm là chưa sửa, phiên chính đã kiểm lại |
| A05-5 | ĐÃ SỬA | - | | `URLSearchParams` |
| A05-6 | CHƯA SỬA | a | P1 | `vnp_IpAddr` lấy từ `X-Forwarded-For` thô thay vì `req.ip` |
| A05-7 | SỬA MỘT PHẦN | a | P5 | ReactMarkdown chưa có whitelist URL/ảnh |
| A05-SQL | ĐÃ SỬA | - | | các truy vấn dùng tham số `$n` |

## A06 – Insecure Design

| Mục | Trạng thái | Loại | Gói | Ghi chú |
|---|---|---|---|---|
| A06-1 | ĐÃ SỬA | - | | server tính giá |
| A06-2 | ĐÃ SỬA | - | | một luồng tạo vé, IPN xác nhận |
| A06-3 | ĐÃ SỬA | - | | tối đa 8 ghế, 1 đơn PENDING, rate limit |
| A06-4 | ĐÃ SỬA | - | | khóa ghế BOOKED/PENDING bằng FOR UPDATE |
| A06-5 | SỬA MỘT PHẦN | b | | migration 001 đã có, cần chạy trên DB |
| A06-6 | ĐÃ SỬA | - | | ghế phải thuộc phòng và đang hoạt động |
| A06-7 | SỬA MỘT PHẦN | a+b | P3 | a: ghi yêu cầu hoàn tiền vào DB. b: gọi API hoàn tiền VNPay |
| A06-8 | ĐÃ SỬA | b | | code xong; ràng buộc EXCLUDE nằm trong migration 001 (xem A06-5) |
| A06-9 | ĐÃ SỬA | - | | giới hạn gửi email xác thực (bộ đếm trong bộ nhớ, xem A07-1 b) |
| A06-10 | CHƯA SỬA | a | P3 | server chưa chặn admin đặt vé |
| A06-B8 | CHƯA SỬA | a | P7 | chưa có checklist threat modeling |

## A07 – Authentication Failures

| Mục | Trạng thái | Loại | Gói | Ghi chú |
|---|---|---|---|---|
| A07-1 | SỬA MỘT PHẦN | b | | rate limit và khóa TK lưu trong bộ nhớ; cần Redis dùng chung + CAPTCHA (khóa của nhà cung cấp) |
| A07-2 | ĐÃ SỬA | - | | login/signup trả lỗi chung. "Email already exists" ở trang hồ sơ chỉ hiện sau khi đăng nhập |
| A07-3 | ĐÃ SỬA | - | | `checkPasswordPolicy` được gọi ở signup và đổi MK |
| A07-4 | ĐÃ SỬA | - | | chỉ giới hạn theo byte |
| A07-5 | ĐÃ SỬA | - | | `tokenVersion` + xóa refresh hash |
| A07-6 | CHƯA SỬA | a | P3 | `isVerified` không chặn tạo thanh toán |
| A07-7 | ĐÃ SỬA | - | | xoay vòng, phát hiện dùng lại, thu hồi access qua `ver`. Hạn chế: một phiên/user |
| A07-8 | SỬA MỘT PHẦN | a+b | P3 | a: đổi email phải nhập MK hiện tại. b: SMTP thật |
| A07-9 | CHƯA SỬA | a+b | P6 | a: TOTP cho admin. b: bật bắt buộc trên production |
| A07-10 | CHƯA SỬA | a | P5 | FE chỉ xóa token khi API logout thành công |
| A07-11 | ĐÃ SỬA | - | | `refreshPromise` dùng chung |

## A08 – Software and Data Integrity Failures

| Mục | Trạng thái | Loại | Gói | Ghi chú |
|---|---|---|---|---|
| A08-1 | ĐÃ SỬA | - | | `timingSafeEqual` |
| A08-2 | ĐÃ SỬA | - | | kiểm TmnCode và số tiền |
| A08-3 | ĐÃ SỬA | - | | idempotent theo trạng thái |
| A08-4 | ĐÃ SỬA | - | | return URL chỉ đọc, kiểm chủ đơn |
| A08-5 | SỬA MỘT PHẦN | b | | đăng ký IPN URL ở cổng VNPay, whitelist IP ở proxy |
| A08-6 | ĐÃ SỬA | - | | FE chuyển đủ `vnp_*` |
| A08-7 | ĐÃ SỬA | - | | DTO whitelist |
| A08-8 | ĐÃ SỬA | - | | giá và user do server quyết định |
| A08-9 | SỬA MỘT PHẦN | a+b | P7 | a: bước provenance/attestation trong workflow. b: chạy trên GitHub |
| A08-B2x | CHƯA SỬA | a | P3 | bảng `payment_transactions` có UNIQUE `vnp_TransactionNo` |

## A09 – Logging and Alerting Failures

| Mục | Trạng thái | Loại | Gói | Ghi chú |
|---|---|---|---|---|
| A09-1 | ĐÃ SỬA | - | | `security-log.ts` |
| A09-2 | ĐÃ SỬA | - | | log nghiệp vụ thanh toán |
| A09-3 | SỬA MỘT PHẦN | a+b | P4 | a: ghi `audit_logs` vào DB. b: chạy migration 002, log shipper |
| A09-4 | ĐÃ SỬA | - | | `HTTP_SERVER_ERROR` |
| A09-5 | ĐÃ SỬA | - | | log JSON |
| A09-6 | ĐÃ SỬA | - | | che dữ liệu nhạy cảm |
| A09-7 | SỬA MỘT PHẦN | a+b | P4 | a: gửi cảnh báo qua webhook (`ALERT_WEBHOOK_URL`). b: kênh thật, Loki/ELK |
| A09-8 | CHƯA SỬA | a | P4, P5 | còn `console.log(ticket)`; chưa bỏ console khi build; chưa gửi lỗi FE về server |
| A09-B4 | SỬA MỘT PHẦN | a+b | P7 | a: tài liệu quy trình phản ứng sự cố. b: đối soát với VNPay (querydr) |

## A10 – Mishandling of Exceptional Conditions

| Mục | Trạng thái | Loại | Gói | Ghi chú |
|---|---|---|---|---|
| A10-1 … A10-10 | ĐÃ SỬA | - | | filter, timeout, giới hạn vòng lặp, thứ tự thao tác, handler tiến trình |
| A10-11 | SỬA MỘT PHẦN | a | P2 | 105 chỗ dùng `messageOf(e)`; nhánh 4xx có thể lộ lỗi DB |
| A10-12 | ĐÃ SỬA | - | | ErrorBoundary |
| A10-13 | ĐÃ SỬA | - | | kiểm tra `error.config` |
| A10-14 | SỬA MỘT PHẦN | a | P5 | 2 ChangePasswordModal, 2 ProfilePage, PaymentPage còn hiện thẳng `response.data.message` |
| A10-15 | ĐÃ SỬA | - | | thứ tự hook |
| A10-B2 | SỬA MỘT PHẦN | a+b | P1 | a: timeout của HTTP server. b: timeout ở proxy |

## Các gói của giai đoạn 2 (làm tuần tự)

| Gói | Nội dung | Mục |
|---|---|---|
| P1 | Cứng hóa backend: khóa JWT, toJSON, bcrypt, iss/aud, IP VNPay, route công khai, timeout server | A04-3,5,6,8; A05-6; A02-8; A10-B2 |
| P2 | Đầu ra an toàn: escapeHtml, escape LIKE, thông điệp lỗi 4xx | A05-1,2,3; A10-11 |
| P3 | Quy tắc đặt vé và thanh toán: admin không đặt vé, bắt buộc xác thực email, đổi email cần MK, bảng giao dịch và hoàn tiền | A01-12/A06-10; A07-6; A07-8; A08-B2x; A06-7 |
| P4 | Log: audit vào DB, webhook cảnh báo, endpoint nhận lỗi client | A09-3,7,8 |
| P5 | Frontend: guard, access token trong bộ nhớ, logout, thông điệp lỗi, link trong chatbot, console, https | A01-10; A04-1; A07-10; A10-14; A05-7; A09-8; A02-3 |
| P6 | MFA TOTP cho admin | A07-9 |
| P7 | Cấu hình, tài liệu, chuỗi cung ứng: role DB, nginx mẫu, ghim phiên bản, provenance, threat model, phản ứng sự cố, smoke test | A02-9, A02-B1, A03-5, A08-9, A06-B8, A09-B4, A01-B7 |
