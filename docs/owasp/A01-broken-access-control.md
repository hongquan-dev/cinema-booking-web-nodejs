# A01:2025 — Broken Access Control

> [← Tổng quan](00-tong-quan.md) · Mức rủi ro chung của hệ thống ở hạng mục này: **NGHIÊM TRỌNG**

## 1. Tóm tắt hạng mục

Kiểm soát truy cập (authorization) trả lời câu hỏi *"người này có được làm việc này với đối tượng này
không?"*, khác với xác thực (authentication — *"người này là ai?"*, xem A07). Lỗi A01 xảy ra khi server
không kiểm tra, hoặc kiểm tra sai, quyền của người gọi. Có ba dạng chính:

| Dạng | Ý nghĩa | Ví dụ trong hệ thống đặt vé |
|---|---|---|
| Leo thang dọc | Người dùng thường dùng được chức năng quản trị | Người dùng thường xóa phim, xem doanh thu |
| Leo thang ngang (IDOR) | Truy cập dữ liệu của người cùng cấp | Xem/hủy vé của người khác bằng cách đổi mã |
| Mass assignment | Client gửi thêm trường mà server không định cho sửa | Gửi `"role":"ROLE_ADMIN"` khi đăng ký |

Bản 2025 gộp thêm **SSRF** (CWE-918) vào A01.

## 2. Phương pháp tấn công áp dụng vào hệ thống

Các bước dưới đây giả định backend chạy ở `http://localhost:8082`. `$TOKEN` là access token của một
**tài khoản người dùng thường**, lấy bằng:

```bash
TOKEN=$(curl -s -X POST localhost:8082/api/auth/login -H 'Content-Type: application/json' \
  -d '{"username":"user1","password":"Abc@1234"}' | jq -r .accessToken)
```

### 2.1. Leo thang dọc: người dùng thường gọi API quản trị

```bash
# Xem doanh thu toàn hệ thống
curl -H "Authorization: Bearer $TOKEN" localhost:8082/api/admin/dashboard/overview
# Xóa TOÀN BỘ ngày chiếu
curl -X DELETE -H "Authorization: Bearer $TOKEN" localhost:8082/api/admin/movie-show-dates/all
```

Cả hai request đều thành công vì server chỉ kiểm tra *đã đăng nhập*, không kiểm tra *vai trò*.

### 2.2. Mass assignment khi đăng ký: tự tạo tài khoản admin

```bash
curl -X POST localhost:8082/api/auth/signup -H 'Content-Type: application/json' -d '{
  "username":"hacker","password":"x","email":"h@x.vn","phoneNumber":"0900000000",
  "role":"ROLE_ADMIN","verified":true }'
```

Tài khoản mới có `role = ROLE_ADMIN` và `is_verified = true`.

### 2.3. Chiếm tài khoản người khác qua trường `id`

Nếu body đăng ký có `id` của một người dùng đã tồn tại, server **ghi đè** hàng đó: đổi username, mật khẩu
và role. Kẻ tấn công chỉ cần biết UUID của nạn nhân (lấy từ `GET /api/admin/users`, mục 2.5).

```bash
curl -X POST localhost:8082/api/auth/signup -H 'Content-Type: application/json' -d '{
  "id":"<UUID-của-admin>","username":"owned","password":"x","email":"o@x.vn","phoneNumber":"0911111111" }'
# → đăng nhập bằng owned/x để dùng tài khoản của nạn nhân
```

### 2.4. Tự nâng quyền qua API cập nhật người dùng

```bash
curl -X PUT -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  localhost:8082/api/admin/users/<UUID-của-mình> -d '{"role":"ROLE_ADMIN"}'
```

### 2.5. IDOR: đọc và sửa dữ liệu của người khác

```bash
curl -H "Authorization: Bearer $TOKEN" localhost:8082/api/admin/users              # danh sách mọi user
curl -H "Authorization: Bearer $TOKEN" localhost:8082/api/bookings/my-tickets/<UUID-nạn-nhân>
curl -H "Authorization: Bearer $TOKEN" localhost:8082/api/chatbot/history/<UUID-nạn-nhân>
curl -H "Authorization: Bearer $TOKEN" localhost:8082/api/bookings/order/261121123
curl -X PUT -H "Authorization: Bearer $TOKEN" localhost:8082/api/bookings/cancel/261121123
```

Mã đơn có dạng `yyMMdd` + 3 chữ số (100–999), nên mỗi ngày chỉ có **900** mã. Một vòng lặp 900 request
đủ để liệt kê, rồi **hủy toàn bộ vé** đã bán trong ngày:

```bash
for n in $(seq 100 999); do
  curl -s -o /dev/null -w "%{http_code} 261121$n\n" -X PUT \
    -H "Authorization: Bearer $TOKEN" localhost:8082/api/bookings/cancel/261121$n
done
```

### 2.6. Đặt vé hộ người khác mà không cần đăng nhập

`POST /api/bookings/book` là route công khai. Request tạo vé trạng thái `BOOKED` cho **bất kỳ** `userId`
nào (giá vé do client tự chọn, xem A06):

```bash
curl -X POST localhost:8082/api/bookings/book -H 'Content-Type: application/json' \
  -d '{"userId":"<UUID-bất-kỳ>","showtimeId":"<UUID>","seatIds":["<UUID>"],"priceStandard":0}'
```

### 2.7. Phía frontend: sửa `localStorage` để mở giao diện quản trị

Mở DevTools → Console → `localStorage.setItem('role','ROLE_ADMIN')`, rồi truy cập `/admin/dashboard/overview`.
Giao diện admin hiển thị, kể cả khi chưa đăng nhập, vì không route nào có guard. Đây không phải lỗ hổng
*độc lập*, vì dữ liệu thật vẫn do API trả về. Nhưng kết hợp với 2.1 thì người dùng thường có đầy đủ công
cụ quản trị.

### 2.8. SSRF

Hệ thống **không có** chức năng nào nhận URL từ người dùng rồi để server tự tải. Backend chỉ gọi tới địa
chỉ cố định `APP_PYTHON_AI_URL` (chatbot) và upload ảnh lên Cloudinary bằng buffer. Hiện chưa có bề mặt
tấn công SSRF.

## 3. Hệ thống đã có gì

| # | Biện pháp | Vị trí |
|---|---|---|
| 1 | **Mặc định từ chối**: route không nằm trong danh sách công khai thì bắt buộc có JWT hợp lệ | [security.middleware.ts:78-80](../../backend-nodejs/src/auth/security.middleware.ts#L78-L80) |
| 2 | Chặn vượt danh sách công khai bằng dấu `/` cuối (`/api/admin/x/`) | [security.middleware.ts:56-58](../../backend-nodejs/src/auth/security.middleware.ts#L56-L58) |
| 3 | Định tuyến phân biệt hoa/thường, tránh bypass kiểu `/API/Admin` | [main.ts:15](../../backend-nodejs/src/main.ts#L15) |
| 4 | Token của user đã bị xóa không còn dùng được | [security.middleware.ts:65-66](../../backend-nodejs/src/auth/security.middleware.ts#L65-L66) |
| 5 | Đổi mật khẩu gắn với **người đang đăng nhập** (bỏ qua `{id}` trên URL) và yêu cầu mật khẩu cũ → không bị IDOR | [user.controller.ts:64-78](../../backend-nodejs/src/modules/account/user/user.controller.ts#L64-L78) |
| 6 | API hồ sơ trả về DTO không chứa `password`/`refreshToken` | [user-response.ts:25-36](../../backend-nodejs/src/modules/account/user/dto/user-response.ts#L25-L36) |
| 7 | Token gửi qua header `Authorization`, không qua cookie → không bị CSRF (CWE-352) | [security.middleware.ts:59-61](../../backend-nodejs/src/auth/security.middleware.ts#L59-L61) |
| 8 | Chuyển trang sau đăng nhập dùng `location.state` của router, không dùng tham số URL → không có open redirect | [LogIn.jsx:57-61](../../frontend-reactjs/src/pages/auth/LogIn.jsx#L57-L61) |
| 9 | Không có chức năng tải URL do người dùng cung cấp → không có SSRF | — |

## 4. Hệ thống chưa có gì

| ID | Lỗ hổng | Vị trí | Mức độ |
|---|---|---|---|
| A01-1 | **Không phân quyền theo vai trò**: mọi user đã đăng nhập gọi được mọi `/api/admin/**`, kể cả `DELETE /api/admin/movie-show-dates/all` | [security.middleware.ts:41-44, 78](../../backend-nodejs/src/auth/security.middleware.ts#L78); [movie-show-date.controller.ts:65](../../backend-nodejs/src/modules/catalog/movie-show-date/movie-show-date.controller.ts#L65) | Nghiêm trọng |
| A01-2 | **Mass assignment khi đăng ký**: nhận `id`, `role`, `verified`, `refreshToken` từ body | [user-body.ts:44-62](../../backend-nodejs/src/modules/account/common/user-body.ts#L44-L62); [auth.service.ts:78](../../backend-nodejs/src/modules/account/auth/auth.service.ts#L78) | Nghiêm trọng |
| A01-3 | **Chiếm tài khoản**: body có `id` đã tồn tại thì ghi đè username/mật khẩu/role của người đó | [auth.service.ts:39-62](../../backend-nodejs/src/modules/account/auth/auth.service.ts#L39-L62) | Nghiêm trọng |
| A01-4 | Bất kỳ ai đã đăng nhập đều đổi được `role` của bất kỳ user nào | [user.service.ts:98-99](../../backend-nodejs/src/modules/account/user/user.service.ts#L98-L99) | Nghiêm trọng |
| A01-5 | IDOR hồ sơ: xem/sửa/đổi avatar/gửi mail xác thực cho user bất kỳ; liệt kê toàn bộ user | [user.controller.ts:137-216](../../backend-nodejs/src/modules/account/user/user.controller.ts#L137-L216) | Cao |
| A01-6 | IDOR vé: `my-tickets/:userId`, xem mọi đơn (`/order`, `/order/:orderCode`), **hủy đơn bất kỳ** | [booking.controller.ts:30-94](../../backend-nodejs/src/modules/account/booking/booking.controller.ts#L30-L94); [booking.service.ts:271](../../backend-nodejs/src/modules/account/booking/booking.service.ts#L271) | Cao |
| A01-7 | Mã đơn đoán được (`yyMMdd` + 100..999) làm IDOR ở A01-6 dễ khai thác hàng loạt | [booking.service.ts:289-300](../../backend-nodejs/src/modules/account/booking/booking.service.ts#L289-L300) | Cao |
| A01-8 | `POST /api/bookings/book` công khai, đặt vé cho `userId` bất kỳ | [security.middleware.ts:22](../../backend-nodejs/src/auth/security.middleware.ts#L22); [booking.controller.ts:104-110](../../backend-nodejs/src/modules/account/booking/booking.controller.ts#L104-L110) | Nghiêm trọng |
| A01-9 | Thanh toán & chatbot lấy `userId` từ body/URL thay vì từ token | [payment.service.ts:48, 61](../../backend-nodejs/src/modules/account/payment/payment.service.ts#L48); [chatbot.controller.ts:18, 28-30](../../backend-nodejs/src/modules/account/chatbot/chatbot.controller.ts#L28-L30) | Cao |
| A01-10 | Frontend: 24 route `/admin/*` không có guard; role lưu dạng chuỗi trong `localStorage`, người dùng sửa được | [App.jsx:62-99](../../frontend-reactjs/src/App.jsx#L62-L99); [LogIn.jsx:48](../../frontend-reactjs/src/pages/auth/LogIn.jsx#L48) | Trung bình |
| A01-11 | Frontend: trang hồ sơ của người dùng thường gọi API **admin** (`/api/admin/users/${id}`) với `id` lấy từ `localStorage`. Vì vậy không thể chặn `/api/admin/**` mà không sửa frontend | [userApi.js:5-27](../../frontend-reactjs/src/services/userApi.js#L5-L27); [bookingApi.js:25](../../frontend-reactjs/src/services/bookingApi.js#L25); [chatBotApi.js:14](../../frontend-reactjs/src/services/chatBotApi.js#L14) | Trung bình |
| A01-12 | Quy tắc "admin không được đặt vé" chỉ kiểm tra ở client | [PaymentPage.jsx:74-78](../../frontend-reactjs/src/pages/user/payment/PaymentPage.jsx#L74-L78) | Thấp |

> **Ghi chú:** Các lỗ hổng trên mang dấu `// JAVA-PARITY` trong code. Bản NestJS được chuyển 1:1 từ backend
> Spring Boot, nên backend Spring (`SecurityConfig.java`) cũng có các lỗ hổng tương tự.

## 5. Các bước khắc phục

Thứ tự ưu tiên: **B1 → B3 → B4 → B5** (chặn leo thang quyền), sau đó B2, B6, B7.

### B1. Phân quyền theo vai trò cho `/api/admin/**` (sửa A01-1, A01-4)

Hệ thống đang dùng middleware kiểm tra theo đường dẫn, nên cách ít thay đổi nhất là thêm kiểm tra vai trò
ngay trong middleware. Cách này áp dụng *mặc định từ chối* cho cả nhóm route.

```ts
// backend-nodejs/src/auth/security.middleware.ts
const ADMIN_PREFIX = '/api/admin/';

// ... trong use(), thay đoạn kiểm tra cuối:
const path = req.path;
const user = (req as any).user as User | undefined;
if (!user && !isPublicRoute(req.method, path)) {
  return res.status(401).end();
}
// MỚI: route quản trị (không công khai) bắt buộc ROLE_ADMIN
if (path.startsWith(ADMIN_PREFIX) && !isPublicRoute(req.method, path) && user?.role !== 'ROLE_ADMIN') {
  this.logger.warn(`ACCESS_DENIED user=${user?.username} ${req.method} ${path}`); // xem A09
  return res.status(403).json({ message: 'Forbidden' });
}
next();
```

Muốn phân quyền chi tiết theo từng handler thì dùng cách chuẩn của NestJS là **Guard + decorator**:

```ts
// backend-nodejs/src/auth/roles.decorator.ts
import { SetMetadata } from '@nestjs/common';
export const ROLES_KEY = 'roles';
export const Roles = (...roles: Array<'ROLE_USER' | 'ROLE_ADMIN'>) => SetMetadata(ROLES_KEY, roles);

// backend-nodejs/src/auth/roles.guard.ts
import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}
  canActivate(ctx: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!required?.length) return true;
    const user = ctx.switchToHttp().getRequest().user;
    if (!user || !required.includes(user.role)) throw new ForbiddenException();
    return true;
  }
}

// app.module.ts: providers: [{ provide: APP_GUARD, useClass: RolesGuard }]
// movie-show-date.controller.ts
@Roles('ROLE_ADMIN')
@Controller('api/admin/movie-show-dates')
export class MovieShowDateController { /* ... */ }
```

Đồng thời bỏ dòng cho phép sửa `role` trong `user.service.ts:98-99`. Chỉ một API quản trị riêng, có
`@Roles('ROLE_ADMIN')`, mới được đổi vai trò.

### B2. Tách API "của tôi" khỏi API quản trị (sửa A01-5, A01-11)

Người dùng thường cần đọc/sửa hồ sơ **của chính mình**. Tạo controller riêng, luôn lấy danh tính từ token:

```ts
// backend-nodejs/src/modules/account/user/me.controller.ts
@Controller('api/users/me')
export class MeController {
  constructor(private readonly userService: UserService) {}

  @Get()
  getMe(@CurrentUser() me: User) {
    return mapToUserResponse(me);
  }

  @Put()
  updateMe(@CurrentUser() me: User, @Body() dto: UpdateProfileDto) {
    // UpdateProfileDto chỉ có fullName, address, phoneNumber — KHÔNG có role/id
    return this.userService.updateProfile(me.id, dto);
  }
}
```

Frontend đổi theo:

```js
// frontend-reactjs/src/services/userApi.js
getMyProfile: () => axiosClient.get('/api/users/me'),
updateMyProfile: (data) => axiosClient.put('/api/users/me', data),
// bookingApi.js
getMyTickets: (page, size) => axiosClient.get('/api/bookings/my-tickets', { params: { page, size } }),
```

### B3. Chống mass assignment khi đăng ký (sửa A01-2, A01-3)

Không bind body vào entity. Dùng DTO chỉ chứa các trường được phép, rồi bật `ValidationPipe` với
`whitelist` để loại bỏ, hoặc từ chối, trường lạ:

```ts
// npm i class-validator class-transformer
// backend-nodejs/src/modules/account/auth/dto/signup.dto.ts
import { IsEmail, IsString, Length, Matches } from 'class-validator';
export class SignUpDto {
  @IsString() @Length(4, 30) @Matches(/^[a-zA-Z0-9_.]+$/) username: string;
  @IsString() @Length(12, 128) password: string;          // chính sách mật khẩu: xem A07
  @IsEmail() email: string;
  @Matches(/^0\d{9}$/) phoneNumber: string;
  @IsString() @Length(1, 100) fullName: string;
}

// main.ts
app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));

// auth.service.ts — luôn tạo bản ghi MỚI, role do server quyết định
async signUp(dto: SignUpDto) {
  const user = this.userRepository.create({
    ...dto,
    password: await bcrypt.hash(dto.password, 12),
    role: 'ROLE_USER',
    isVerified: false,
    refreshToken: null,
  });
  return this.userRepository.insert(user);   // insert(): không bao giờ ghi đè hàng đã có
}
```

### B4. Kiểm tra quyền sở hữu đối tượng (sửa A01-6, A01-9)

Nguyên tắc: **không nhận `userId` từ client** cho dữ liệu cá nhân. Truy vấn luôn lọc theo người đang đăng
nhập; admin là ngoại lệ được kiểm tra tường minh.

```ts
// booking.controller.ts
@Get('my-tickets')
getMyTickets(@CurrentUser() me: User, @Query('page') page = 1, @Query('size') size = 10) {
  return this.bookingService.getTicketsByUserId(me.id, page, size);
}

@Get('order/:orderCode')
async getOrder(@Param('orderCode') code: string, @CurrentUser() me: User) {
  const order = await this.bookingService.getOrderDetail(code);
  assertOwnerOrAdmin(order.userId, me);
  return order;
}

@Put('cancel/:orderCode')
async cancel(@Param('orderCode') code: string, @CurrentUser() me: User) {
  return this.bookingService.cancelOrder(code, me);   // trong service: WHERE order_code = $1 AND user_id = $2
}

// common/ownership.ts
export function assertOwnerOrAdmin(ownerId: string, me: User) {
  if (me.role !== 'ROLE_ADMIN' && ownerId !== me.id) {
    throw new NotFoundException();   // trả 404 thay vì 403 để không xác nhận đối tượng tồn tại
  }
}
```

Áp dụng tương tự cho `payment/create-url` (dùng `me.id` thay `payload.userId`) và `chatbot/ask`,
`chatbot/history` (bỏ `:userId`).

### B5. Đóng route đặt vé công khai (sửa A01-8)

Xóa `'/api/bookings/book'` khỏi `PUBLIC_ANY_METHOD` ([security.middleware.ts:22](../../backend-nodejs/src/auth/security.middleware.ts#L22)).
Nếu cần bán vé tại quầy, chuyển route thành `@Roles('ROLE_ADMIN')`. Người dùng thường chỉ đặt vé qua luồng
thanh toán (xem A06, A08).

### B6. Mã đơn không đoán được (sửa A01-7)

```ts
import { randomBytes } from 'node:crypto';
// 10 ký tự base32 ≈ 50 bit ngẫu nhiên; vẫn giữ tiền tố ngày để dễ tra cứu
const orderCode = prefix + randomBytes(7).toString('base64url').slice(0, 10).toUpperCase();
```

Mã khó đoán chỉ là **lớp phòng thủ bổ sung**. B4 (kiểm tra sở hữu) vẫn bắt buộc.

### B7. Guard ở frontend (sửa A01-10, A01-12)

Guard phía client chỉ để **trải nghiệm người dùng**, không phải biện pháp bảo mật. Bảo mật thật nằm ở B1–B5.
Vai trò nên lấy từ API `/api/users/me`, không đọc từ `localStorage`.

```jsx
// frontend-reactjs/src/components/RequireRole.jsx
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';   // context giữ user lấy từ /api/users/me

export default function RequireRole({ role }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (role && user.role !== role) return <Navigate to="/homepage" replace />;
  return <Outlet />;
}

// App.jsx
<Route element={<RequireRole role="ROLE_ADMIN" />}>
  <Route path="/admin/dashboard/overview" element={<DashboardOverview />} />
  {/* ...các route admin khác... */}
</Route>
<Route element={<RequireRole />}>
  <Route path="/profile" element={<ClientProfilePage />} />
  <Route path="/my-tickets" element={<UserTicketsPage />} />
  <Route path="/payment" element={<PaymentPage />} />
</Route>
```

## 6. Cách kiểm chứng sau khi sửa

| Kiểm tra | Trước khi sửa | Kỳ vọng sau khi sửa |
|---|---|---|
| User thường `GET /api/admin/dashboard/overview` | 200 | **403** |
| Đăng ký với `"role":"ROLE_ADMIN"` | Tạo admin | 400 (trường bị cấm) |
| Đăng ký với `"id":"<UUID có sẵn>"` | Ghi đè user | 400 |
| `PUT /api/bookings/cancel/<mã của người khác>` | 200 | **404** |
| `POST /api/bookings/book` không có token | 200 | **401** |
| Sửa `localStorage.role` rồi vào `/admin/...` | Hiện giao diện | Chuyển về `/homepage` |

Nên viết thành test e2e (Jest + Supertest) để chống tái phát:

```ts
it('user thường không được gọi API admin', async () => {
  await request(app.getHttpServer())
    .delete('/api/admin/movie-show-dates/all')
    .set('Authorization', `Bearer ${userToken}`)
    .expect(403);
});
```

## Tham khảo

- OWASP A01:2025 — <https://top10.owasp.org/2025/A01_2025-Broken_Access_Control/>
- OWASP Authorization Cheat Sheet; Mass Assignment Cheat Sheet
- NestJS docs — Authorization (Guards, Roles)
