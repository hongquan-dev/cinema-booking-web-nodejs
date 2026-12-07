# A10:2025 — Mishandling of Exceptional Conditions

> [← Tổng quan](00-tong-quan.md) · Mức rủi ro chung của hệ thống ở hạng mục này: **TRUNG BÌNH**

## 1. Tóm tắt hạng mục

Đây là hạng mục **mới** của bản 2025, gồm 24 CWE về cách chương trình phản ứng khi "mọi thứ không diễn ra
như dự kiến": thiếu tham số, giá trị `null`, mạng lỗi, dịch vụ ngoài chết, hết tài nguyên, giao dịch hỏng giữa
chừng. OWASP chia lỗi thành ba giai đoạn:

| Giai đoạn | Lỗi | Ví dụ CWE |
|---|---|---|
| **Ngăn chặn** | Không kiểm tra điều kiện bất thường trước khi xảy ra | CWE-234 (thiếu tham số), CWE-476 (`null`), CWE-754 |
| **Phát hiện** | Lỗi xảy ra nhưng bị nuốt hoặc bỏ qua | CWE-252 (không kiểm tra giá trị trả về), CWE-390/391 |
| **Phản ứng** | Xử lý sai sau khi phát hiện: lộ thông tin, **fail-open**, không rollback | CWE-209, CWE-636, CWE-460, CWE-755 |

Hai nguyên tắc cốt lõi:
- **Fail closed (thất bại an toàn):** khi không chắc chắn thì **từ chối**, không cho qua.
- **Toàn vẹn giao dịch:** giao dịch nhiều bước hỏng giữa chừng thì phải **rollback toàn bộ**, không "sửa
  chữa một phần".

## 2. Phương pháp tấn công áp dụng vào hệ thống

### 2.1. "Mọi lỗi là 401": nhầm lẫn mã lỗi dẫn tới lặp request và đăng xuất ngoài ý muốn

Bộ lọc lỗi toàn cục trả **HTTP 401 rỗng cho mọi lỗi chưa được xử lý**: lỗi DB, dịch vụ AI chết, JSON sai
cú pháp, `null` bất ngờ. Đây là hành vi sao chép từ Spring Security (chú thích `JAVA-PARITY`).

Frontend lại hiểu 401 là *"access token hết hạn"*, nên:
1. gọi `/api/auth/refresh` để lấy token mới;
2. **gửi lại nguyên request** (kể cả `POST`);
3. nếu refresh cũng lỗi thì **xóa toàn bộ phiên** (`localStorage.clear()`).

Kịch bản: dịch vụ AI (Python) ngừng hoạt động. Mỗi câu hỏi chatbot bị gửi **hai lần**, mỗi lần kèm một lần
refresh token vô ích. Với API có tác dụng phụ (tạo đơn, gửi email), request lặp có thể tạo dữ liệu trùng.
Kẻ tấn công cũng dùng được hành vi này: gửi JSON hỏng tới một endpoint bất kỳ để nhận 401 thay vì 400, che
dấu việc dò quét khỏi hệ thống giám sát theo mã lỗi. Mọi thứ trông như "token hết hạn" bình thường.

```bash
curl -s -o /dev/null -w '%{http_code}\n' -X POST localhost:8082/api/auth/login \
  -H 'Content-Type: application/json' -d '{"username":'      # JSON hỏng
# → 401 (đúng ra phải là 400 Bad Request)
```

### 2.2. Vòng lặp vô hạn khi giữ khóa: từ chối dịch vụ

Như đã phân tích ở [A06-8](A06-insecure-design.md): hàm sinh mã đơn không giới hạn số lần thử. Khi hết 900
mã của ngày, request **không bao giờ kết thúc**, trong khi đang giữ `SELECT ... FOR UPDATE` trên dòng suất
chiếu và một kết nối DB. Vài request như vậy là đủ làm cạn **pool kết nối DB** (mặc định 10), và toàn bộ hệ
thống ngừng phản hồi. Đây là ví dụ kinh điển của CWE-835 kết hợp CWE-460 (không giải phóng tài nguyên).

### 2.3. Gọi dịch vụ ngoài không có thời hạn chờ

Lời gọi `fetch()` sang dịch vụ AI không có `timeout`/`AbortSignal`. Nếu dịch vụ AI bị treo (nhận kết nối
nhưng không trả lời), mỗi request chatbot giữ một kết nối mở vô thời hạn. Kẻ tấn công gửi liên tục
`POST /api/chatbot/ask` (không có rate limit) để làm cạn socket/bộ nhớ của server Node.

### 2.4. Trạng thái không nhất quán khi lỗi giữa chừng

**Đổi avatar** thực hiện theo thứ tự: (1) **xóa ảnh cũ** trên Cloudinary → (2) upload ảnh mới → (3) lưu DB.
Nếu (2) lỗi (file không phải ảnh, Cloudinary quá tải) hoặc (3) lỗi, ảnh cũ đã mất và DB vẫn trỏ tới URL
không còn tồn tại. Người dùng mất avatar, giao diện hiện ảnh lỗi.

**Xác thực email** thực hiện: (1) `user.isVerified = true` và lưu → (2) xóa token, mà **không** nằm trong một
transaction. Nếu (2) lỗi, token vẫn còn và dùng lại được.

### 2.5. Giá trị `null`/thiếu tham số được xử lý theo cách bất ngờ

- Đăng ký **không** có `phoneNumber`: điều kiện kiểm tra trùng trở thành `phone_number IS NULL`. Từ người
  thứ hai trở đi, mọi đăng ký không có số điện thoại đều bị từ chối với thông báo *"Phone number already
  exists"* (CWE-234, CWE-476).
- Tạo thanh toán với `seatIds` chứa id không tồn tại: ghế đó **bị bỏ qua im lặng**, nhưng vẫn được tính vào
  phép chia `totalPrice / seatIds.length`. Đơn được tạo với số vé ít hơn số tiền tương ứng (CWE-252/390).
- Hàm HMAC của VNPay trả về chuỗi rỗng khi thiếu khóa, thay vì báo lỗi (fail silently).

### 2.6. Lộ thông tin qua thông báo lỗi (CWE-209)

Một số khối `catch` trả nguyên thông điệp lỗi nội bộ cho client (xem A02-7). Ví dụ:
`"Row was updated or deleted by another transaction ... [com.example.cinema_booking_backend.entity.User#<id>]"`
([auth.service.ts:44-46](../../backend-nodejs/src/modules/account/auth/auth.service.ts#L44-L46)). Thông
báo này tiết lộ kiến trúc backend (Java/Hibernate), tên package và giúp xác nhận một UUID có tồn tại hay không.

### 2.7. Frontend: một lỗi hiển thị làm trắng toàn bộ trang

Không có `ErrorBoundary`. Nếu API trả dữ liệu thiếu trường (ví dụ `showtime.movie` là `null`), lệnh truy cập
`showtime.movie.title` ném lỗi khi render, và **toàn bộ ứng dụng React bị gỡ khỏi DOM** (màn hình trắng).
Interceptor của axios còn có thể tự ném lỗi khi `error.config` không tồn tại (request bị hủy, lỗi mạng trước
khi gửi): `originalRequest.url.includes(...)` gặp `undefined`.

## 3. Hệ thống đã có gì

| # | Biện pháp | Vị trí |
|---|---|---|
| 1 | **Bộ lọc lỗi toàn cục** (`@Catch()`) bắt mọi ngoại lệ, không bao giờ trả stack trace cho client; lỗi ngoài dự kiến được ghi log | [errors.ts:65-83](../../backend-nodejs/src/common/errors.ts#L65-L83) |
| 2 | Đặt vé, thanh toán, callback chạy trong **transaction**: lỗi giữa chừng thì rollback toàn bộ | [booking.service.ts:304-305](../../backend-nodejs/src/modules/account/booking/booking.service.ts#L304-L305); [payment.service.ts:46-47, 158-159](../../backend-nodejs/src/modules/account/payment/payment.service.ts#L46-L47) |
| 3 | Gửi email xác thực lỗi thì token vừa tạo bị rollback | [user.service.ts:150-187](../../backend-nodejs/src/modules/account/user/user.service.ts#L150-L187) |
| 4 | Job dọn vé: bắt lỗi để job không chết, chống chạy chồng bằng cờ `running` + `finally` | [ticket-cleanup.service.ts:26-38](../../backend-nodejs/src/modules/scheduling/ticket-cleanup/ticket-cleanup.service.ts#L26-L38) |
| 5 | Thiếu biến môi trường bắt buộc thì **dừng khởi động** (fail closed) thay vì chạy với giá trị rỗng | [config.ts:5-12](../../backend-nodejs/src/config.ts#L5-L12) |
| 6 | Middleware xác thực: token lỗi/hết hạn/sai chữ ký thì **từ chối** (fail closed), không cho qua | [security.middleware.ts:62-73](../../backend-nodejs/src/auth/security.middleware.ts#L62-L73) |
| 7 | Frontend: trang kết quả thanh toán gặp lỗi thì hiển thị **thất bại** (fail closed), không hiển thị thành công | [PaymentResult.jsx:26-36](../../frontend-reactjs/src/pages/user/payment/PaymentResult.jsx#L26-L36) |
| 8 | Frontend: phần lớn lời gọi API có `try/catch` và hiển thị thông báo tiếng Việt chung | ví dụ [PaymentPage.jsx:106-109](../../frontend-reactjs/src/pages/user/payment/PaymentPage.jsx#L106-L109) |

## 4. Hệ thống chưa có gì

| ID | Thiếu sót | Vị trí | Mức độ |
|---|---|---|---|
| A10-1 | Mọi lỗi chưa xử lý (kể cả 400/404/500 và JSON hỏng) đều thành **401 rỗng**; frontend hiểu nhầm thành hết hạn token, rồi refresh, gửi lại request, hoặc đăng xuất | [errors.ts:82](../../backend-nodejs/src/common/errors.ts#L82); [main.ts:31-33](../../backend-nodejs/src/main.ts#L31-L33); [axiosClient.js:40-64](../../frontend-reactjs/src/api/axiosClient.js#L40-L64) | Trung bình |
| A10-2 | Dịch vụ chatbot lỗi không được bắt → 401 | [chatbot.controller.ts:21-31](../../backend-nodejs/src/modules/account/chatbot/chatbot.controller.ts#L21-L31) | Thấp |
| A10-3 | Vòng lặp sinh mã đơn không giới hạn, trong khi giữ khóa DB | [booking.service.ts:294-299](../../backend-nodejs/src/modules/account/booking/booking.service.ts#L294-L299) | Cao |
| A10-4 | `fetch` sang dịch vụ AI không có timeout | [chatbot.service.ts:43, 67](../../backend-nodejs/src/modules/account/chatbot/chatbot.service.ts#L43) | Trung bình |
| A10-5 | Đổi avatar xóa ảnh cũ **trước** khi upload/lưu ảnh mới thành công | [user.service.ts:119-135](../../backend-nodejs/src/modules/account/user/user.service.ts#L119-L135) | Thấp |
| A10-6 | Xác thực email: lưu user và xóa token không chung transaction | [user.controller.ts:102-106](../../backend-nodejs/src/modules/account/user/user.controller.ts#L102-L106) | Thấp |
| A10-7 | `phoneNumber` rỗng được so khớp thành `IS NULL`, nên chặn mọi đăng ký sau không có SĐT | [auth.service.ts:27-31](../../backend-nodejs/src/modules/account/auth/auth.service.ts#L27-L31) | Thấp |
| A10-8 | Id ghế không tồn tại bị bỏ qua im lặng nhưng vẫn tính vào chia giá | [payment.service.ts:90-100](../../backend-nodejs/src/modules/account/payment/payment.service.ts#L90-L100) | Trung bình |
| A10-9 | HMAC trả chuỗi rỗng khi thiếu khóa | [vnpay.config.ts:63](../../backend-nodejs/src/modules/account/payment/vnpay.config.ts#L63) | Thấp |
| A10-10 | `bootstrap()` không có `.catch`; không có handler `unhandledRejection`/`uncaughtException` | [main.ts:38](../../backend-nodejs/src/main.ts#L38) | Thấp |
| A10-11 | Thông báo lỗi nội bộ (Hibernate, SQL) trả về client | [auth.service.ts:44-46](../../backend-nodejs/src/modules/account/auth/auth.service.ts#L44-L46); [user.service.ts:226](../../backend-nodejs/src/modules/account/user/user.service.ts#L226); [payment.controller.ts:22](../../backend-nodejs/src/modules/account/payment/payment.controller.ts#L22) | Trung bình |
| A10-12 | Frontend không có `ErrorBoundary`/`errorElement` → lỗi render làm trắng trang | [main.jsx:6-9](../../frontend-reactjs/src/main.jsx#L6-L9); [App.jsx](../../frontend-reactjs/src/App.jsx) | Thấp |
| A10-13 | Interceptor truy cập `error.config.url` khi `config` có thể `undefined` | [axiosClient.js:33-35](../../frontend-reactjs/src/api/axiosClient.js#L33-L35) | Thấp |
| A10-14 | Frontend hiển thị nguyên văn `error.response.data.message` từ server | [ChangePasswordModal.jsx:61](../../frontend-reactjs/src/components/user/common/ChangePasswordModal.jsx#L61); `pages/admin/post/PostInformation.jsx:97` | Thấp |
| A10-15 | `PaymentPage` `return` sớm **trước** `useState` (vi phạm Rules of Hooks) | [PaymentPage.jsx:22-43](../../frontend-reactjs/src/pages/user/payment/PaymentPage.jsx#L22-L43) | Thấp |

## 5. Các bước khắc phục

### B1. Exception filter trả đúng mã lỗi (sửa A10-1, A10-2, A10-11)

```ts
// backend-nodejs/src/common/all-exceptions.filter.ts
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request & { id?: string }>();
    if (res.headersSent) return;

    const status = exception instanceof HttpException ? exception.getStatus()
                 : (exception as any)?.type === 'entity.parse.failed' ? 400   // JSON hỏng
                 : 500;

    if (status >= 500) {
      this.logger.error({ reqId: req.id, method: req.method, path: req.path, err: exception }); // không log query string
    }

    // Client chỉ nhận thông điệp an toàn + mã tra cứu
    const message = status < 500 && exception instanceof HttpException
      ? exception.message
      : 'Đã có lỗi xảy ra, vui lòng thử lại sau.';
    res.status(status).json({ statusCode: status, message, requestId: req.id });
  }
}
```

**Chỉ** trả 401 khi thật sự chưa xác thực (thiếu token/token sai), và 403 khi thiếu quyền. Frontend chỉ
refresh token khi gặp 401, và **không tự gửi lại** request không idempotent:

```js
// axiosClient.js
async (error) => {
  const req = error.config;
  if (!req) return Promise.reject(error);                         // sửa A10-13
  const idempotent = ['get', 'head', 'options', 'put', 'delete'].includes(req.method);
  if (error.response?.status === 401 && !req._retry && !req.url.includes('/api/auth/')) {
    req._retry = true;
    await refreshOnce();                                          // xem A07-B7
    if (idempotent) return axiosClient(req);
    // POST: không gửi lại tự động; báo người dùng thao tác lại
  }
  return Promise.reject(error);
}
```

### B2. Giới hạn vòng lặp và thời gian chờ (sửa A10-3, A10-4)

Vòng lặp sinh mã: xem [A06 B6](A06-insecure-design.md#b6-mã-đơn-đủ-lớn-và-có-giới-hạn-số-lần-thử-sửa-a06-8).
Thêm `statement_timeout` và `lock_timeout` ở DB làm lưới an toàn:

```ts
// app.module.ts — TypeORM
extra: { statement_timeout: 10_000, lock_timeout: 5_000, idle_in_transaction_session_timeout: 15_000 },
```

Dịch vụ ngoài phải có timeout, và lỗi phải được chuyển thành phản hồi có nghĩa:

```ts
// chatbot.service.ts
const res = await fetch(chatUrl, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  signal: AbortSignal.timeout(10_000),
}).catch((e) => {
  this.logger.warn({ event: 'AI_UNAVAILABLE', err: e.name });
  throw new ServiceUnavailableException('Trợ lý ảo tạm thời không khả dụng');   // 503, không phải 401
});
```

### B3. Thứ tự thao tác an toàn với tài nguyên ngoài (sửa A10-5, A10-6)

Nguyên tắc: **tạo mới → lưu → rồi mới dọn cũ**. Dọn cũ thất bại chỉ để lại rác, không làm mất dữ liệu.

```ts
async updateAvatar(id: string, file: Express.Multer.File) {
  const user = await this.userRepository.findOneByOrFail({ id });
  const oldPublicId = user.avatar ? this.extractPublicIdFromUrl(user.avatar) : null;

  const uploaded = await this.cloudinary.upload(file.buffer, { folder: 'userAvatars' });   // 1. tạo mới
  try {
    user.avatar = uploaded.secure_url;
    await this.userRepository.save(user);                                                  // 2. lưu
  } catch (e) {
    await this.cloudinary.destroy(uploaded.public_id).catch(() => {});                     // hoàn tác bước 1
    throw e;
  }
  if (oldPublicId) {
    this.cloudinary.destroy(oldPublicId).catch((e) =>                                       // 3. dọn cũ
      this.logger.warn({ event: 'CLOUDINARY_CLEANUP_FAILED', publicId: oldPublicId, err: e.message }));
  }
  return mapToUserResponse(user);
}

// Xác thực email: một transaction
await this.dataSource.transaction(async (m) => {
  await m.update(User, { id: token.user.id }, { isVerified: true });
  await m.delete(VerificationToken, { id: token.id });
});
```

### B4. Kiểm tra đầu vào tường minh thay vì "bỏ qua im lặng" (sửa A10-7, A10-8, A10-9)

```ts
// Đăng ký: chỉ kiểm tra trùng khi có giá trị
if (dto.phoneNumber && (await this.exists({ phoneNumber: dto.phoneNumber }))) { ... }

// Thanh toán: số ghế tìm thấy phải bằng số ghế yêu cầu (xem A06-B4)
if (seats.length !== seatIds.length) throw new BadRequestException('Ghế không hợp lệ');

// HMAC: thiếu khóa là lỗi cấu hình → ném lỗi (A04-B6)
```

### B5. Lưới an toàn cấp tiến trình (sửa A10-10)

```ts
// main.ts
process.on('unhandledRejection', (reason) => {
  logger.error({ event: 'UNHANDLED_REJECTION', reason });
});
process.on('uncaughtException', (err) => {
  logger.fatal({ event: 'UNCAUGHT_EXCEPTION', err });
  process.exit(1);          // trạng thái không còn tin cậy được → để PM2/Docker khởi động lại
});

bootstrap().catch((err) => {
  console.error('Không khởi động được server', err);
  process.exit(1);
});
app.enableShutdownHooks();  // đóng kết nối DB sạch sẽ khi nhận SIGTERM
```

### B6. Frontend: Error Boundary và thông báo an toàn (sửa A10-12, A10-14, A10-15)

React Router 7 hỗ trợ `errorElement` cho từng route. Có thể bọc toàn bộ ứng dụng bằng một Error Boundary:

```jsx
// frontend-reactjs/src/components/ErrorBoundary.jsx
import { Component } from 'react';
export default class ErrorBoundary extends Component {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch(error, info) { /* gửi tới Sentry (A09-B5), không hiển thị chi tiết */ }
  render() {
    return this.state.hasError
      ? <div className="p-10 text-center">Đã có lỗi xảy ra. <a href="/homepage">Về trang chủ</a></div>
      : this.props.children;
  }
}

// main.jsx — đồng thời bật lại StrictMode để phát hiện lỗi sớm khi phát triển
createRoot(document.getElementById('root')).render(
  <StrictMode><ErrorBoundary><App /></ErrorBoundary></StrictMode>
);
```

Ánh xạ **mã lỗi** từ server sang thông báo tiếng Việt cố định, không hiển thị nguyên văn `message`:

```js
const MESSAGES = { OLD_PASSWORD_INCORRECT: 'Mật khẩu cũ không chính xác', SEAT_TAKEN: 'Ghế đã có người đặt' };
const msg = MESSAGES[error.response?.data?.code] ?? 'Đã có lỗi xảy ra, vui lòng thử lại';
```

`PaymentPage`: chuyển toàn bộ `useState` lên **trước** lệnh `return` sớm, hoặc tách phần "không có dữ liệu"
thành component riêng.

### Đã triển khai trong backend-nodejs / frontend-reactjs (A10-1 … A10-15)

| Mục | Cách sửa | Tệp |
|---|---|---|
| A10-1 | `SpringErrorFilter` (giữ tên) dùng `toErrorResponse`/`sendErrorResponse`: `HttpException`/`SpringHttpError` giữ mã, JSON hỏng → 400 (body-parser 4xx khác giữ mã, vd. 413), route không có → 404 (đã đăng nhập; chưa đăng nhập vẫn 401), lỗi khác → 500 `{status,error,message,requestId}` với thông điệp chung. 401 rỗng chỉ do lớp bảo mật (thiếu/sai token). Đường dẫn có `/` cuối → 404 | `common/errors.ts`, `main.ts`, `auth/security.middleware.ts` |
| A10-2 | Chatbot: lịch sử lỗi/timeout → 503 "Trợ lý ảo tạm thời không khả dụng"; `reply: null` → 503 | `chatbot.service.ts`, `chatbot.controller.ts` |
| A10-3 | Vòng lặp mã đơn đã giới hạn (A06-8); thêm `statement_timeout` 10s, `lock_timeout` 5s, `idle_in_transaction_session_timeout` 15s | `app.module.ts` |
| A10-4 | `EXTERNAL_TIMEOUT_MS` (mặc định 10000): `fetch` sang AI dùng `AbortSignal.timeout`, Cloudinary dùng `timeout` của SDK + `withTimeout`; SMTP đã có timeout 5s; VNPay không có lời gọi ra ngoài | `common/timeout.ts`, `cloudinary.service.ts`, `chatbot.service.ts`, `config.ts` |
| A10-5 | Avatar: kiểm tra kích thước + magic bytes (JPEG/PNG/WebP) → upload mới → lưu → mới xóa ảnh cũ; lưu lỗi thì xóa ảnh mới; xóa ảnh cũ lỗi chỉ ghi `EXTERNAL_SERVICE_ERROR` | `user.service.ts` |
| A10-6 | Xác thực email: lưu user + xóa token trong một transaction | `user.controller.ts` |
| A10-7 | Chỉ kiểm tra trùng SĐT khi có giá trị (SĐT cũng đã bắt buộc ở DTO) | `auth.service.ts` |
| A10-8 | Đã sửa ở bước giá phía server: ghế không hợp lệ → 400 | `payment.service.ts` |
| A10-9 | `hmacSHA512` ném lỗi khi thiếu khóa/dữ liệu thay vì trả `""` | `vnpay.config.ts` |
| A10-10 | `bootstrap().catch` + `process.exit(1)`; `unhandledRejection` → log, `uncaughtException` → log + thoát; `enableShutdownHooks()` | `main.ts` |
| A10-11 | Phản hồi 5xx của controller: `message` thay bằng thông điệp chung (`safeServerErrorBody`, chi tiết vẫn được `AuditInterceptor` ghi `HTTP_SERVER_ERROR`); đăng ký/refresh/logout/avatar/tạo thanh toán: lỗi DB → ném ra filter (500 chung) | `response-entity.ts`, `auth.*`, `payment.controller.ts`, `*user*.controller.ts` |
| A10-12 | `ErrorBoundary` bọc `App` | `components/common/ErrorBoundary.jsx`, `main.jsx` |
| A10-13 | Interceptor: không có `config` → reject; chỉ 401 thật mới refresh (một lần refresh dùng chung) và gửi lại đúng một lần; không bao giờ refresh cho `/api/auth/*`; refresh lỗi mạng/5xx không xóa phiên | `api/axiosClient.js` |
| A10-14 | `getErrorMessage`: chỉ hiển thị thông điệp của 4xx ngắn, không giống chi tiết nội bộ; 5xx/mạng → thông điệp cố định | `utils/errorMessage.js`, `PostInformation.jsx`, `UserTicketsPage.jsx` |
| A10-15 | `useState` chuyển lên trước `return` sớm | `PaymentPage.jsx` |

Khác Spring Boot (hợp đồng API): lỗi trước/ngoài controller không còn là 401 rỗng mà là 400/404/413/415/500/503
kèm JSON `{status,error,message,requestId}`; phản hồi 5xx không còn chứa thông điệp nội bộ.

## 6. Cách kiểm chứng sau khi sửa

| Kiểm tra | Trước | Kỳ vọng sau |
|---|---|---|
| Gửi JSON hỏng tới `/api/auth/login` | 401 rỗng | **400** + thông báo chung |
| Tắt dịch vụ AI rồi hỏi chatbot | 401, request bị gửi 2 lần | **503** "Trợ lý ảo tạm thời không khả dụng", gửi 1 lần |
| Dịch vụ AI treo (`nc -l 8000`) | Request treo vô hạn | 503 sau 10 giây |
| Upload avatar file `.txt` đổi đuôi `.jpg` | Mất ảnh cũ | Ảnh cũ còn nguyên, 400 |
| Hai người đăng ký không nhập SĐT | Người thứ hai bị từ chối | Cả hai thành công |
| Trả về `showtime.movie = null` (giả lập) | Trắng trang | Hiện trang lỗi thân thiện |

```bash
# Kiểm thử hỗn loạn đơn giản: ngắt DB trong lúc gửi request đặt vé
docker pause cinema-db; curl -s -w ' %{http_code}\n' -X POST ... /api/payment/create-url ...; docker unpause cinema-db
# Kỳ vọng: 500/503 có requestId, DB không có vé PENDING "mồ côi", ghế không bị giữ
```

## Tham khảo

- OWASP A10:2025 — <https://top10.owasp.org/2025/A10_2025-Mishandling_of_Exceptional_Conditions/>
- OWASP Error Handling Cheat Sheet
- NestJS docs — Exception filters; React docs — Error Boundaries
- CWE-209, CWE-248, CWE-252, CWE-460, CWE-476, CWE-636, CWE-703, CWE-754, CWE-755
