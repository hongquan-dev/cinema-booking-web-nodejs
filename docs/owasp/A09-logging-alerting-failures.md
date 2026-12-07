# A09:2025 — Security Logging & Alerting Failures

> [← Tổng quan](00-tong-quan.md) · Mức rủi ro chung của hệ thống ở hạng mục này: **CAO**

## 1. Tóm tắt hạng mục

Không hệ thống nào chặn được 100% tấn công. Câu hỏi thực tế là: **khi bị tấn công, mất bao lâu để biết?**
Theo các báo cáo về sự cố rò rỉ dữ liệu, thời gian trung bình để phát hiện một vụ xâm nhập thường tính bằng
*tháng*. Phần lớn được phát hiện nhờ **bên thứ ba** (khách hàng phàn nàn, ngân hàng báo), không nhờ hệ
thống tự phát hiện.

Bản 2025 đổi tên từ *"Monitoring"* thành *"**Alerting**"* để nhấn mạnh: log mà không ai đọc, không sinh
cảnh báo thì gần như vô dụng. Một hệ thống đạt yêu cầu cần đủ bốn khâu:

```
Ghi log (đúng sự kiện, đủ ngữ cảnh) → Tập trung & bảo vệ log → Phát hiện (luật/ngưỡng) → Cảnh báo & phản ứng
```

Hạng mục này cũng gồm hai lỗi **ngược chiều**: ghi **quá nhiều** (lộ mật khẩu/token trong log, CWE-532) và
ghi **sai** (log injection, CWE-117).

## 2. Phương pháp tấn công: kẻ tấn công lợi dụng việc thiếu log thế nào

Với hệ thống hiện tại, toàn bộ các tấn công ở A01–A08 **không để lại dấu vết** nào có ích:

| Tấn công | Hệ thống ghi lại gì? |
|---|---|
| Brute-force 100.000 mật khẩu vào `admin` (A07) | Không ghi gì |
| Đăng ký tài khoản `ROLE_ADMIN` (A01-2) | Không ghi gì |
| User thường xóa toàn bộ ngày chiếu (A01-1) | Không ghi gì (chỉ có dữ liệu bị mất) |
| Giả callback VNPay nhận vé miễn phí (A08-1) | Không ghi gì. Vé trông **giống hệt** vé đã trả tiền |
| Hủy hàng loạt 900 đơn của ngày (A01-6) | Không ghi gì. Chỉ biết khi khách đến rạp |
| Đổi role của người khác (A01-4) | Không ghi gì, không biết ai đổi |

Kịch bản điển hình: kẻ tấn công dò thử chậm rãi (vài request/phút) trong nhiều tuần. Không có log đăng nhập
thất bại, không có cảnh báo. Khi phát hiện doanh thu VNPay không khớp số vé đã bán thì không còn cách nào
truy ra tài khoản, IP hay thời điểm.

### 2.1. Log injection (CWE-117)

Nếu thêm log theo kiểu nối chuỗi `console.log('Login failed: ' + username)`, kẻ tấn công gửi:

```json
{"username": "x\n2026-11-21T10:00:00Z INFO Login success: admin from 10.0.0.1", "password": "x"}
```

File log xuất hiện một dòng **giả** "admin đăng nhập thành công", làm sai lệch điều tra sau sự cố.

### 2.2. Lộ bí mật qua log (CWE-532)

Bộ lọc lỗi hiện tại ghi `req.originalUrl`. URL có thể chứa `?token=<token xác thực email>`. Ai đọc được log
(nhân viên vận hành, dịch vụ log bên ngoài) là dùng được token đó.

## 3. Hệ thống đã có gì

| # | Biện pháp | Vị trí |
|---|---|---|
| 1 | Lỗi ngoài dự kiến (không phải `HttpException` < 500) được ghi kèm method, URL, stack trace bằng `Logger` của NestJS | [errors.ts:67, 75-81](../../backend-nodejs/src/common/errors.ts#L75-L81) |
| 2 | Lỗi của job dọn vé được ghi lại và không làm dừng job | [ticket-cleanup.service.ts:32-34](../../backend-nodejs/src/modules/scheduling/ticket-cleanup/ticket-cleanup.service.ts#L32-L34) |
| 3 | Job dọn vé ghi số vé hết hạn mỗi lần chạy | [ticket-cleanup.service.ts:50-51](../../backend-nodejs/src/modules/scheduling/ticket-cleanup/ticket-cleanup.service.ts#L50-L51) |
| 4 | Frontend không `console.log` mật khẩu hay token | (đã rà soát toàn bộ `frontend-reactjs/src`) |
| 5 | Thông tin nhạy cảm không trả về client trong thông báo lỗi 5xx của bộ lọc toàn cục (chi tiết chỉ nằm trong log) | [errors.ts:82](../../backend-nodejs/src/common/errors.ts#L82) |

## 4. Hệ thống chưa có gì

| ID | Thiếu sót | Vị trí | Mức độ |
|---|---|---|---|
| A09-1 | **Không có log sự kiện bảo mật**: đăng nhập thành/bại, đăng ký, đổi mật khẩu, đổi email, đổi role, đăng xuất, refresh token. Chỉ `common/errors.ts` dùng `Logger` | [auth.controller.ts:70-110](../../backend-nodejs/src/modules/account/auth/auth.controller.ts#L70-L110); [user.service.ts:55-99](../../backend-nodejs/src/modules/account/user/user.service.ts#L55-L99) | Cao |
| A09-2 | **Không có log nghiệp vụ tiền**: tạo thanh toán, callback, hủy đơn. Không lưu mã giao dịch VNPay để đối soát | [payment.service.ts:158-178](../../backend-nodejs/src/modules/account/payment/payment.service.ts#L158-L178); [booking.service.ts:271-279](../../backend-nodejs/src/modules/account/booking/booking.service.ts#L271-L279) | Cao |
| A09-3 | Không có nhật ký kiểm toán (audit trail) cho thao tác quản trị: ai xóa phim, sửa giá vé, đổi suất chiếu | các controller `modules/catalog/*` | Cao |
| A09-4 | Các lỗi bị bắt trong controller và chuyển thành 4xx/5xx JSON **không được ghi log** | ví dụ [auth.controller.ts:104-108](../../backend-nodejs/src/modules/account/auth/auth.controller.ts#L104-L108); [booking.controller.ts:46-48](../../backend-nodejs/src/modules/account/booking/booking.controller.ts#L46-L48) | Trung bình |
| A09-5 | Log dạng văn bản tự do bằng `console.log`; không có cấu trúc JSON, không có request id, user id, IP | [movie.service.ts:131, 156](../../backend-nodejs/src/modules/catalog/movie/movie.service.ts#L131); [ticket-cleanup.service.ts:51](../../backend-nodejs/src/modules/scheduling/ticket-cleanup/ticket-cleanup.service.ts#L51) | Trung bình |
| A09-6 | Ghi nguyên `req.originalUrl`, có thể chứa token trong query string | [errors.ts:80](../../backend-nodejs/src/common/errors.ts#L80) | Thấp |
| A09-7 | Không tập trung log, không có ngưỡng cảnh báo, không có kênh thông báo (email/Slack/Telegram) | — | Cao |
| A09-8 | Frontend: còn `console.log` dữ liệu vé/đơn hàng (69 lệnh `console.*`); không có công cụ ghi nhận lỗi phía client | [UserTicketsPage.jsx:143](../../frontend-reactjs/src/pages/user/account/UserTicketsPage.jsx#L143); [ShowtimeBookingPage.jsx:28](../../frontend-reactjs/src/pages/user/booking/ShowtimeBookingPage.jsx#L28) | Thấp |

## 5. Các bước khắc phục

### B1. Logger có cấu trúc (sửa A09-5, A09-6, chống log injection)

```bash
cd backend-nodejs && npm i nestjs-pino pino-http
```

```ts
// app.module.ts
import { LoggerModule } from 'nestjs-pino';
import { randomUUID } from 'node:crypto';

LoggerModule.forRoot({
  pinoHttp: {
    genReqId: (req) => (req.headers['x-request-id'] as string) ?? randomUUID(),
    redact: ['req.headers.authorization', 'req.headers.cookie', 'req.body.password',
             'req.body.oldPassword', 'req.body.newPassword', 'req.body.refreshToken'],
    serializers: {
      req: (req) => ({ id: req.id, method: req.method, url: req.url.split('?')[0], ip: req.remoteAddress }),
    },
  },
}),

// main.ts
const app = await NestFactory.create(AppModule, adapter, { bufferLogs: true });
app.useLogger(app.get(PinoLogger));
```

Pino ghi JSON nên ký tự `\n` trong `username` được escape thành `\\n` và không tạo được dòng log giả. Danh
sách `redact` thay giá trị nhạy cảm bằng `[Redacted]`.

### B2. Dịch vụ ghi sự kiện bảo mật (sửa A09-1, A09-2, A09-4)

Định nghĩa **danh mục sự kiện** cố định để dễ tìm kiếm và đặt luật cảnh báo:

```ts
// backend-nodejs/src/common/security-events.ts
export type SecurityEvent =
  | 'AUTH_LOGIN_SUCCESS' | 'AUTH_LOGIN_FAILED' | 'AUTH_ACCOUNT_LOCKED' | 'AUTH_LOGOUT'
  | 'AUTH_REFRESH_REUSED' | 'USER_SIGNUP' | 'USER_PASSWORD_CHANGED' | 'USER_EMAIL_CHANGED'
  | 'USER_ROLE_CHANGED' | 'ACCESS_DENIED'
  | 'PAYMENT_CREATED' | 'PAYMENT_CONFIRMED' | 'PAYMENT_SIGNATURE_INVALID' | 'PAYMENT_AMOUNT_MISMATCH'
  | 'ORDER_CANCELLED' | 'ADMIN_ACTION';

@Injectable()
export class SecurityLogger {
  private readonly logger = new Logger('SECURITY');
  log(event: SecurityEvent, data: { userId?: string; username?: string; ip?: string; [k: string]: unknown }) {
    const level = /FAILED|DENIED|INVALID|MISMATCH|LOCKED|REUSED/.test(event) ? 'warn' : 'log';
    this.logger[level]({ event, ...data, at: new Date().toISOString() });
  }
}

// auth.controller.ts — ví dụ dùng
this.securityLog.log('AUTH_LOGIN_FAILED', { username, ip: req.ip, reason: 'bad_credentials' });
this.securityLog.log('AUTH_LOGIN_SUCCESS', { userId: user.id, username, ip: req.ip, rememberMe });
```

Mỗi khối `catch` trả về 4xx/5xx phải ghi log ở mức phù hợp **trước** khi trả response. Lỗi 4xx do người dùng
nhập sai ghi ở mức `debug`/`log`; lỗi 5xx ghi ở mức `error` kèm stack.

### B3. Nhật ký kiểm toán lưu trong DB (sửa A09-3)

Thao tác quản trị cần được lưu **bền vững**, không chỉ trong file log có thể bị xoay vòng hay xóa:

```sql
CREATE TABLE audit_logs (
  id          BIGSERIAL PRIMARY KEY,
  at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  actor_id    UUID REFERENCES users(id),
  action      VARCHAR(50) NOT NULL,          -- 'MOVIE_DELETE', 'PRICE_UPDATE', 'ROLE_CHANGE'...
  target_type VARCHAR(50), target_id VARCHAR(100),
  before      JSONB, after JSONB,
  ip          INET, request_id UUID
);
-- Chỉ cho phép thêm, không cho sửa/xóa
REVOKE UPDATE, DELETE ON audit_logs FROM cinema_app;
```

```ts
// Interceptor tự ghi audit cho mọi request thay đổi dữ liệu dưới /api/admin
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private readonly audit: AuditService) {}
  intercept(ctx: ExecutionContext, next: CallHandler) {
    const req = ctx.switchToHttp().getRequest();
    if (req.method === 'GET' || !req.path.startsWith('/api/admin/')) return next.handle();
    return next.handle().pipe(tap(() => this.audit.record({
      actorId: req.user?.id, action: `${req.method} ${req.route?.path}`,
      targetId: req.params?.id, after: sanitize(req.body), ip: req.ip, requestId: req.id,
    })));
  }
}
```

### B4. Phát hiện và cảnh báo (sửa A09-7)

Gửi log JSON về một nơi tập trung. Với đồ án sinh viên có thể dùng **Grafana Loki + Grafana** (miễn phí,
chạy bằng Docker Compose), hoặc ELK. Sau đó đặt luật cảnh báo:

| Luật | Ngưỡng gợi ý | Ý nghĩa |
|---|---|---|
| `AUTH_LOGIN_FAILED` cùng `username` | > 10 lần / 5 phút | Brute-force một tài khoản |
| `AUTH_LOGIN_FAILED` cùng `ip` | > 50 lần / 5 phút | Credential stuffing |
| `ACCESS_DENIED` cùng `userId` | > 5 lần / phút | Dò quyền quản trị |
| `PAYMENT_SIGNATURE_INVALID` hoặc `PAYMENT_AMOUNT_MISMATCH` | ≥ 1 | Giả mạo thanh toán: **cảnh báo ngay** |
| `USER_ROLE_CHANGED` sang `ROLE_ADMIN` | ≥ 1 | Thay đổi quyền cần người xác nhận |
| `ORDER_CANCELLED` | > 20 đơn / 10 phút | Hủy hàng loạt |
| Số vé `BOOKED` trong ngày ≠ số giao dịch VNPay thành công | lệch ≥ 1 | Đối soát cuối ngày |

Ví dụ luật trong Grafana (LogQL):

```logql
sum by (username) (count_over_time({app="cinema-api"} | json | event="AUTH_LOGIN_FAILED" [5m])) > 10
```

Kênh cảnh báo: email nhóm quản trị, hoặc bot Telegram/Slack. Ghi lại **quy trình phản ứng**: ai nhận cảnh
báo, cần làm gì (khóa tài khoản, thu hồi token theo A07-B4, chặn IP).

### B5. Frontend (sửa A09-8)

```js
// vite.config.js — loại bỏ console.* khỏi bản build production
export default defineConfig({
  plugins: [react()],
  esbuild: { drop: process.env.NODE_ENV === 'production' ? ['console', 'debugger'] : [] },
});
```

Thêm công cụ ghi nhận lỗi phía client (Sentry hoặc tương đương). Nhớ cấu hình `beforeSend` để xóa token/thông
tin cá nhân trước khi gửi đi.

### Đã triển khai trong backend-nodejs (A09-1 … A09-7)

Phương án đơn giản, không thêm thư viện: mọi sự kiện bảo mật là **một dòng JSON trên stdout**; việc gom log
(Loki/ELK/CloudWatch…) và chuyển tiếp dòng `"level":"ALERT"` tới kênh quản trị do hạ tầng đảm nhận.

| Mục | Cách sửa | Tệp |
|---|---|---|
| A09-1 | Sự kiện xác thực/tài khoản: login ok/fail/bị khóa, khóa TK, logout, refresh thất bại, token sai (401), thiếu token (401), 403, 429, đăng ký, đổi MK, đổi role | `auth.service.ts`, `auth.controller.ts`, `user.service.ts`, `security.middleware.ts`, `rate-limit.ts` |
| A09-2 | Sự kiện tiền: tạo đơn, IPN thành công/thất bại/sai chữ ký/sai merchant/sai số tiền/không thấy đơn/trùng/lỗi, cần hoàn tiền, hủy đơn; ghi `orderCode`, `transactionNo` (đối soát), không ghi `vnp_SecureHash` | `payment.service.ts`, `booking.service.ts` |
| A09-3 | `AuditInterceptor` toàn cục: mọi POST/PUT/PATCH/DELETE dưới `/api/admin/**` → `ADMIN_ACTION` (ai, route, resource, targetId, các trường gửi lên đã che, status, kết quả). Bảng `audit_logs` chỉ-thêm (tùy chọn): `migrations/002-audit-logs.sql` | `common/audit.interceptor.ts` |
| A09-4 | Phản hồi 5xx do controller tự bắt → `HTTP_SERVER_ERROR`; lỗi không bắt trong `SpringErrorFilter` → `HTTP_SERVER_ERROR` kèm stack rút gọn | `audit.interceptor.ts`, `errors.ts` |
| A09-5 | Log ứng dụng của Nest dạng JSON (`ConsoleLogger({ json: true })`, `LOG_FORMAT=text` để đọc khi dev); bỏ `console.*`; mỗi request có `X-Request-Id`, mỗi dòng sự kiện có `userId`, `ip`, `requestId` | `main.ts`, `common/security-log.ts` |
| A09-6 | Chỉ ghi `req.path` (không query string); khóa nhạy cảm (`password`, `token`, `secret`, `signature`, `hash`, `cookie`…) → `[REDACTED]`, dữ liệu cá nhân (`email`, `phone`, `address`, `fullName`…) → `[PII]`; CR/LF/ký tự điều khiển được escape (chống log injection) | `common/security-log.ts` |
| A09-7 | Luật cảnh báo trong tiến trình (cửa sổ trượt, bộ nhớ, theo từng instance) → thêm dòng `level: "ALERT"`, `event: "SECURITY_ALERT"`, tối đa một cảnh báo mỗi luật+khóa mỗi cửa sổ | `common/security-alerts.ts` |

Định dạng: `{"at","level":"INFO|WARN|ERROR|ALERT","event","outcome":"success|failure|error","userId","ip","requestId","method","path",…đối tượng}`.

Danh mục sự kiện: `AUTH_LOGIN_SUCCESS`, `AUTH_LOGIN_FAILED`, `AUTH_LOGIN_LOCKED`, `AUTH_ACCOUNT_LOCKED`, `AUTH_LOGOUT`,
`AUTH_REFRESH_FAILED`, `AUTH_TOKEN_INVALID`, `AUTH_UNAUTHENTICATED`, `ACCESS_DENIED`, `RATE_LIMITED`, `USER_SIGNUP`,
`USER_PASSWORD_CHANGED`, `USER_PASSWORD_CHANGE_FAILED`, `USER_ROLE_CHANGED`, `PAYMENT_CREATED`, `PAYMENT_CONFIRMED`,
`PAYMENT_FAILED`, `PAYMENT_SIGNATURE_INVALID`, `PAYMENT_MERCHANT_INVALID`, `PAYMENT_AMOUNT_MISMATCH`,
`PAYMENT_ORDER_NOT_FOUND`, `PAYMENT_IPN_DUPLICATE`, `PAYMENT_NEEDS_REFUND`, `PAYMENT_IPN_ERROR`, `ORDER_CANCELLED`,
`ADMIN_ACTION`, `HTTP_SERVER_ERROR`; cảnh báo: `SECURITY_ALERT`.

Luật cảnh báo đang chạy (`ALERT_RULES`, kích hoạt khi số sự kiện trong cửa sổ **≥ ngưỡng**):

| Luật | Sự kiện | Gom theo | Ngưỡng / cửa sổ |
|---|---|---|---|
| `LOGIN_BRUTE_FORCE_USER` | `AUTH_LOGIN_FAILED`, `AUTH_LOGIN_LOCKED` | username | 10 / 5 phút |
| `LOGIN_STUFFING_IP` | như trên | ip | 50 / 5 phút |
| `ACCESS_DENIED_PROBE` | `ACCESS_DENIED` | userId (không có thì ip) | 5 / 1 phút |
| `TOKEN_ABUSE_IP` | `AUTH_TOKEN_INVALID`, `AUTH_REFRESH_FAILED` | ip | 20 / 5 phút |
| `PAYMENT_TAMPERING` | `PAYMENT_SIGNATURE_INVALID`, `PAYMENT_AMOUNT_MISMATCH`, `PAYMENT_MERCHANT_INVALID` | ip | 1 (ngay) |
| `PAYMENT_NEEDS_REFUND` | `PAYMENT_NEEDS_REFUND` | orderCode | 1 (ngay) |
| `ROLE_GRANTED_ADMIN` | `USER_ROLE_CHANGED` với `to = ROLE_ADMIN` | targetUserId | 1 (ngay) |
| `ORDER_CANCEL_SPIKE` | `ORDER_CANCELLED` | toàn hệ thống | 20 / 10 phút |
| `ADMIN_MASS_DELETE` | `ADMIN_ACTION` DELETE thành công | userId | 20 / 5 phút |
| `SERVER_ERROR_SPIKE` | `HTTP_SERVER_ERROR`, `PAYMENT_IPN_ERROR` | toàn hệ thống | 20 / 5 phút |

Giới hạn: bộ đếm nằm trong bộ nhớ, mất khi khởi động lại và tách riêng mỗi instance; khi chạy nhiều instance
hãy đặt luật tương đương ở hệ thống gom log (ví dụ LogQL ở B4). Luật đối soát cuối ngày (vé `BOOKED` ≠ giao dịch
VNPay thành công) và kênh gửi thông báo (email/Telegram/Slack) chưa làm trong mã.

## 6. Cách kiểm chứng sau khi sửa

```bash
# Đăng nhập sai 3 lần rồi xem log
for i in 1 2 3; do curl -s -o /dev/null -X POST localhost:8082/api/auth/login \
  -H 'Content-Type: application/json' -d '{"username":"admin","password":"sai"}'; done
# "cinema-api" là tên container ví dụ; chạy trực tiếp thì xem stdout của npm run start
docker logs cinema-api 2>&1 | grep AUTH_LOGIN_FAILED | jq -c '{event, username, ip}'
# Kỳ vọng: 3 dòng JSON, KHÔNG có trường password

# Log injection
curl -s -o /dev/null -X POST localhost:8082/api/auth/login -H 'Content-Type: application/json' \
  -d '{"username":"x\nFAKE LINE","password":"x"}'
# Kỳ vọng: "x\\nFAKE LINE" nằm trên CÙNG một dòng JSON

# Audit
docker logs cinema-api 2>&1 | grep '"ADMIN_ACTION"' | jq -c '{at, userId, action, targetId, outcome}'
# (chỉ khi đã áp dụng migrations/002 và cấu hình đẩy log vào DB)
psql -c "SELECT at, actor_id, action, target_id FROM audit_logs ORDER BY at DESC LIMIT 5"
```

Kiểm tra cảnh báo bằng cách **cố tình kích hoạt** từng luật ở bảng B4 trên môi trường thử nghiệm, và xác
nhận thông báo đến đúng kênh.

## Tham khảo

- OWASP A09:2025 — <https://top10.owasp.org/2025/A09_2025-Security_Logging_and_Alerting_Failures/>
- OWASP Logging Cheat Sheet; Logging Vocabulary Cheat Sheet (danh mục tên sự kiện chuẩn)
- NIST SP 800-92 (Guide to Computer Security Log Management)
