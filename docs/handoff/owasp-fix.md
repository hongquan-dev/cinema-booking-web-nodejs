# Handoff: sửa lỗ hổng OWASP theo lộ trình 11 bước

**Bắt đầu:** 2026-12-07 · Nguồn: `docs/owasp/00-tong-quan.md` mục "Lộ trình khắc phục" (dòng 337-354)
**Phạm vi:** backend-nodejs + frontend-reactjs. KHÔNG sửa backend-spring-boot.
**Nhánh:** làm thẳng trên `main` theo yêu cầu người dùng (plugin etask đã tắt cho dự án: `.claude/settings.local.json`), chưa commit.

## Quy ước chung cho mọi bước
- Test: jest + ts-jest trong backend-nodejs (`npm test`), file `src/**/*.spec.ts`, mock repository, không cần DB.
- Mỗi bước phải qua: `npm run typecheck`, `npm test`, `npm run build` (backend); `npx vite build` (frontend nếu có sửa).
- Thay đổi API làm lệch hợp đồng với Spring Boot → ghi vào mục "Lệch so với Spring Boot" bên dưới.

## Tiến độ
| Bước | Nội dung | Trạng thái | Ghi chú |
|---|---|---|---|
| 1 | VNPay: chữ ký + số tiền + trạng thái + IPN (A08-1…6) | xong | 14 test; IPN `/api/payment/vnpay-ipn` (public GET) xác nhận đơn, callback chỉ đọc; FE poll PENDING |
| 2 | Phân quyền admin, `/api/users/me` (A01-1,4,5,11) | xong | 39 test; FE hồ sơ + đổi MK dùng /me |
| 3 | DTO + validation đăng ký/hồ sơ (A01-2,3, A08-7, A05-4) | xong | 55 test; validator tay src/common/validation.ts; xóa user-body.ts, input-validator.ts |
| 4 | Server tính giá, bỏ `/bookings/book` công khai, giới hạn ghế (A06-1…3, A01-8) | xong | 63 test; 1 đơn PENDING/user; giá qua TicketPriceService |
| 5 | Kiểm tra sở hữu, mã đơn ngẫu nhiên, UNIQUE (A01-6,7,9, A06-4…8) | xong | 78 test; migration `backend-nodejs/migrations/001-ticket-constraints.sql` CHƯA chạy |
| 6 | Rate limit, khóa TK, lỗi đồng nhất, chính sách mật khẩu (A07-1…4) | xong | 108 test; rate limit + khóa TK trong bộ nhớ; env mới TRUST_PROXY |
| 7 | Log bảo mật + audit + cảnh báo (A09-1…7) | xong | 126 test; JSON stdout, AuditInterceptor /api/admin/**, luật cảnh báo trong bộ nhớ; env LOG_FORMAT; migration 002 (chưa dùng) |
| 8 | Exception filter đúng mã, timeout, ErrorBoundary (A10-1…15, A02-7) | xong | 143 test; env EXTERNAL_TIMEOUT_MS; còn: vài 400 trả messageOf(e) có thể lộ SQL |
| 9 | Helmet, CSP, CORS theo env, giới hạn body (A02-1…6) | xong | 163 test; env CORS_ORIGINS, BODY_LIMIT; CSP FE chèn lúc build |
| 10 | Refresh token băm + xoay vòng + cookie HttpOnly; thu hồi khi đổi MK (A04-1,2, A07-5,7) | xong | 175 test; migration 003 CHƯA chạy; env REFRESH_COOKIE_SECURE/SAMESITE; access token vẫn ở localStorage |
| 11 | Thay xlsx; CI audit + Dependabot (A03-1…7) | xong | xuất báo cáo → CSV; .github/workflows/security.yml + dependabot.yml; audit 0 high/critical |

## Lệch so với Spring Boot (frontend chỉ còn tương thích với NestJS ở các điểm này)
- B1: `GET /api/payment/vnpay-callback` bắt buộc đủ `vnp_*` + `vnp_SecureHash`, chỉ đọc, có thể trả `status: PENDING`; 400 nếu sai chữ ký/không phải đơn của mình. Thêm `GET /api/payment/vnpay-ipn` (cần cấu hình IPN URL ở cổng VNPay).
- B2: `/api/admin/**` (trừ route public) chỉ ROLE_ADMIN, user thường 403 `{message:"Forbidden"}`. Mới: `/api/users/me` (GET, PUT, PUT /avatar, POST /change-password, POST /send-verification); PUT /me bỏ qua `role`.
- B3: signup/hồ sơ chỉ nhận field whitelist, giá trị phải là chuỗi, SĐT `^0\d{9}$`, username `[A-Za-z0-9_.]{4,30}`, MK 8–128; lỗi 400 nêu field. Login bỏ blacklist ký tự.
- B4: `POST /api/payment/create-url` chỉ nhận `{showtimeId, seatIds}` (1–8 UUID), user từ JWT, giá server tính; ghế sai phòng/không hoạt động → 400; mỗi user 1 đơn PENDING. Đã xóa `POST /api/bookings/book`.
- B5: mới `GET /api/bookings/my-tickets`, `GET /api/chatbot/history` (user từ JWT); xem/hủy đơn người khác → 404/400/403; `GET /api/bookings/order` chỉ admin; hủy BOOKED chỉ trước giờ chiếu ≥60′; mã đơn 18 ký tự; create-url từ chối suất đã chiếu.
- B6: login sai user/MK đều 401 "Invalid username or password" (Spring: 404/401); TK bị khóa và route giới hạn → 429; signup trùng → 400 chung; MK mới 8–72, chặn MK phổ biến/chứa username.
- B8: lỗi ngoài controller → JSON `{status,error,message,requestId}` đúng mã (400/404/413/415/500), 401 rỗng chỉ khi thiếu/sai token; 5xx chỉ thông điệp chung; chatbot lỗi → 503; avatar sai loại → 400.
- B9: CORS chỉ origin trong `CORS_ORIGINS` (Spring: mọi localhost:*), body JSON ≤100kb (Spring 20mb) → 413; upload giới hạn số file/field.
- B10: login trả `refreshToken: null`, token ở cookie HttpOnly `refresh_token` (Path=/api/auth, SameSite=Strict); refresh chỉ đọc cookie, xoay vòng, dùng lại token cũ → thu hồi mọi phiên; Origin lạ → 403; CORS bật credentials; đổi MK/đăng nhập mới thu hồi phiên cũ (claim `ver`). FE và API phải cùng site.

## Đang chờ
- Cả 11 bước xong, CHƯA commit (~110 tệp). Kiểm cuối: typecheck sạch, 175/175 test, build backend + `npx vite build` qua. Chưa chạy app thật/DB thật.
- Người dùng: duyệt diff rồi commit; chạy migrations 001→003 (đọc SELECT kiểm tra trùng đầu 001; 003 buộc mọi người đăng nhập lại); đặt env mới: TRUST_PROXY, LOG_FORMAT, EXTERNAL_TIMEOUT_MS, CORS_ORIGINS, BODY_LIMIT, REFRESH_COOKIE_SECURE, REFRESH_COOKIE_SAMESITE; cấu hình IPN URL ở VNPay; bật secret scanning trên GitHub.
- Còn mở: vài 400 trả messageOf(e) có thể lộ SQL; access token vẫn ở localStorage; rate limit/khóa TK/cảnh báo trong bộ nhớ (mất khi restart); 19 moderate ở devDeps; eslint FE lỗi react-hooks có sẵn; `pnpm` trên máy hỏng đường dẫn corepack.
