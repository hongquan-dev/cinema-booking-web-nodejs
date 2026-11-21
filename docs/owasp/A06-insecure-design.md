# A06:2025 — Insecure Design

> [← Tổng quan](00-tong-quan.md) · Mức rủi ro chung của hệ thống ở hạng mục này: **NGHIÊM TRỌNG**

## 1. Tóm tắt hạng mục

*Insecure Design* là lỗ hổng **ở bản thiết kế**, không phải ở cách viết code. OWASP phân biệt:

- **Lỗi cài đặt** (implementation flaw): thiết kế đúng nhưng code sai, sửa bằng cách sửa code.
- **Lỗi thiết kế** (design flaw): code làm *đúng như thiết kế*, nhưng thiết kế không tính tới kẻ tấn công.
  Không thể "vá" bằng cấu hình; phải thiết kế lại luồng nghiệp vụ.

Công cụ phòng chống chính là **mô hình hóa mối đe dọa** (threat modeling): với mỗi luồng nghiệp vụ, hỏi
*"kẻ xấu sẽ lạm dụng bước này thế nào?"*. Với hệ thống đặt vé, các luồng quan trọng nhất là **chọn ghế →
giữ ghế → tính tiền → thanh toán → xác nhận vé → hủy vé**.

### Luồng đặt vé hiện tại

```
[Trình duyệt]                                   [Backend]
 Chọn ghế, giá tính ở client
   │  POST /api/payment/create-url
   │  { userId, showtimeId, seatIds, totalPrice }──►  tạo vé PENDING, finalPrice = totalPrice / số ghế
   │◄──────────────── paymentUrl (amount = totalPrice) ┘
   ▼
 VNPay (người dùng trả tiền)
   │  redirect /payment-result?vnp_TxnRef&vnp_ResponseCode&vnp_SecureHash...
   ▼
 GET /api/payment/vnpay-callback?vnp_TxnRef&vnp_ResponseCode ──► ResponseCode=00 ⇒ BOOKED (không kiểm chữ ký, A08)

 Nhánh thứ hai (không qua VNPay):
 POST /api/bookings/book { userId, seatIds, priceStandard, priceVip, priceSweetbox } ──► BOOKED ngay, giá do client gửi
```

Mỗi mũi tên đi **từ client vào** mang theo dữ liệu mà server đang tin mù quáng. Đó là những điểm thiết kế
sai.

## 2. Phương pháp tấn công áp dụng vào hệ thống

### 2.1. Tự định giá vé (price tampering)

Mở DevTools → Network, chặn request bằng Burp Suite hoặc gửi lại bằng `curl` với giá tùy ý:

```bash
# Luồng VNPay: trả 1.000đ cho 4 ghế
curl -X POST -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  localhost:8082/api/payment/create-url \
  -d '{"userId":"<id>","showtimeId":"<id>","seatIds":["<s1>","<s2>","<s3>","<s4>"],"totalPrice":1000}'
# → VNPay nhận amount = 1.000đ; sau khi trả, 4 vé BOOKED với finalPrice = 250đ

# Luồng /book: vé miễn phí, không cần thanh toán, không cần đăng nhập
curl -X POST localhost:8082/api/bookings/book -H 'Content-Type: application/json' \
  -d '{"userId":"<id>","showtimeId":"<id>","seatIds":["<s1>"],"priceStandard":0,"priceVip":0,"priceSweetbox":0}'
```

Báo cáo doanh thu (dashboard) cũng sai theo, vì được tính từ `finalPrice`.

### 2.2. Bỏ qua bước thanh toán (workflow bypass)

Nhánh `else` ở [PaymentPage.jsx:112-124](../../frontend-reactjs/src/pages/user/payment/PaymentPage.jsx#L112-L124)
gọi thẳng `/api/bookings/book`, tạo vé `BOOKED` mà **không qua cổng thanh toán**. Kẻ tấn công không cần
sửa giao diện, chỉ cần gọi API (mục 2.1).

### 2.3. Giữ ghế hàng loạt (seat hoarding / denial of inventory)

`create-url` chuyển ghế sang `PENDING` trong 5 phút trước khi người dùng trả tiền. Không có giới hạn số ghế
mỗi đơn, số đơn mỗi người hay số lần gọi. Một script có thể giữ **toàn bộ** ghế của một suất chiếu "hot",
lặp lại mỗi 5 phút cho tới giờ chiếu:

```bash
while true; do
  curl -s -X POST -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
    localhost:8082/api/payment/create-url \
    -d "{\"userId\":\"<id>\",\"showtimeId\":\"<id>\",\"seatIds\":$(cat all_seats.json),\"totalPrice\":1}"
  sleep 290
done
```

Người dùng thật luôn thấy "ghế đang được xử lý". Đối thủ cạnh tranh hoặc phe vé chợ đen có thể dùng chiêu
này.

### 2.4. Bán trùng ghế giữa hai luồng

`create-url` chặn ghế `BOOKED` **và** `PENDING`, nhưng `/book` chỉ chặn ghế `BOOKED`. Khi người A đang
thanh toán VNPay (ghế `PENDING`), người B vẫn đặt được chính ghế đó qua `/book`. Sau khi A trả tiền xong,
callback chuyển vé của A sang `BOOKED`, và ghế có **hai vé hợp lệ**.

### 2.5. Đặt ghế không thuộc phòng chiếu / suất đã chiếu

Server không kiểm tra:
- ghế (`seatId`) có thuộc phòng (`room`) của suất chiếu không;
- ghế có đang hoạt động (`is_active`) không;
- suất chiếu đã bắt đầu hay kết thúc chưa.

Kẻ tấn công đặt được ghế VIP của phòng khác (với giá ghế thường), hoặc tạo vé cho suất chiếu trong quá khứ
để tạo dữ liệu doanh thu giả.

### 2.6. Hủy vé không có quy tắc

`PUT /api/bookings/cancel/:orderCode` hủy được vé **sau khi phim đã chiếu**, không có quy trình hoàn tiền,
và không kiểm tra người hủy có phải chủ vé (A01-6). Thiết kế thiếu hẳn chính sách hủy.

### 2.7. Cạn không gian mã đơn → treo hệ thống

Mã đơn chỉ có 900 giá trị mỗi ngày (`yyMMdd` + 100..999). Hàm sinh mã thử ngẫu nhiên **cho tới khi tìm được
mã chưa dùng**, không có giới hạn số lần thử. Từ đơn thứ 901 trong ngày, mọi request đặt vé/thanh toán bị
treo vĩnh viễn trong khi **đang giữ khóa dòng** `showtimes ... FOR UPDATE`. Kết quả: suất chiếu đó bị khóa
hoàn toàn. Kẻ tấn công chỉ cần 900 lần gọi `create-url` (mỗi lần 1 ghế, giá 1đ) là gây ra tình trạng này.

### 2.8. Spam email

`POST /api/admin/users/:id/send-verification` không giới hạn tần suất, nên có thể dùng hệ thống để gửi hàng
nghìn email tới một hộp thư. Hậu quả: tài khoản SMTP của rạp bị đánh dấu spam hoặc bị khóa.

## 3. Hệ thống đã có gì

| # | Biện pháp | Vị trí |
|---|---|---|
| 1 | **Khóa dòng suất chiếu** (`SELECT ... FOR UPDATE`) trong transaction khi đặt vé và tạo thanh toán → hai request song song không cùng vượt qua bước "ghế còn trống" (chống race condition) | [booking.service.ts:309-312](../../backend-nodejs/src/modules/account/booking/booking.service.ts#L309-L312); [payment.service.ts:68-70](../../backend-nodejs/src/modules/account/payment/payment.service.ts#L68-L70) |
| 2 | `create-url` chặn cả ghế `BOOKED` lẫn `PENDING` | [payment.service.ts:77-88](../../backend-nodejs/src/modules/account/payment/payment.service.ts#L77-L88) |
| 3 | Ghế `PENDING` tự hết hạn sau 5 phút (job chạy mỗi phút, có chống chạy chồng) | [ticket-cleanup.service.ts:21-48](../../backend-nodejs/src/modules/scheduling/ticket-cleanup/ticket-cleanup.service.ts#L21-L48) |
| 4 | Đặt vé và thanh toán chạy trong transaction DB, lỗi giữa chừng thì rollback toàn bộ | [booking.service.ts:304-305](../../backend-nodejs/src/modules/account/booking/booking.service.ts#L304-L305); [payment.service.ts:46-47](../../backend-nodejs/src/modules/account/payment/payment.service.ts#L46-L47) |
| 5 | Frontend chỉ báo thành công khi **backend** trả `SUCCESS`, không tự tin `vnp_ResponseCode` | [PaymentResult.jsx:28-30](../../frontend-reactjs/src/pages/user/payment/PaymentResult.jsx#L28-L30) |

Biện pháp 1 không có trong bản Java gốc; nó được bổ sung khi chuyển sang NestJS (chú thích `NOT IN JAVA`).

## 4. Hệ thống chưa có gì

| ID | Lỗi thiết kế | Vị trí | Mức độ |
|---|---|---|---|
| A06-1 | **Giá vé do client quyết định**: `totalPrice` (VNPay) và `priceStandard/Vip/Sweetbox` (`/book`) | [payment.service.ts:51-57, 100, 109](../../backend-nodejs/src/modules/account/payment/payment.service.ts#L51-L57); [booking.service.ts:211-225](../../backend-nodejs/src/modules/account/booking/booking.service.ts#L211-L225); [PaymentPage.jsx:91-96, 123](../../frontend-reactjs/src/pages/user/payment/PaymentPage.jsx#L91-L96) | Nghiêm trọng |
| A06-2 | **Có luồng tạo vé `BOOKED` không qua thanh toán** (`/book`, lại công khai) | [booking.service.ts:345](../../backend-nodejs/src/modules/account/booking/booking.service.ts#L345); [PaymentPage.jsx:112-124](../../frontend-reactjs/src/pages/user/payment/PaymentPage.jsx#L112-L124) | Nghiêm trọng |
| A06-3 | Không giới hạn số ghế/đơn, số đơn đang chờ/người, tần suất tạo đơn → giữ ghế hàng loạt | [payment.service.ts:72-107](../../backend-nodejs/src/modules/account/payment/payment.service.ts#L72-L107) | Cao |
| A06-4 | `/book` chỉ chặn ghế `BOOKED`, bỏ qua `PENDING` → bán trùng ghế | [booking.service.ts:327-335](../../backend-nodejs/src/modules/account/booking/booking.service.ts#L327-L335) | Cao |
| A06-5 | Không có ràng buộc `UNIQUE` ở DB cho "một ghế, một suất, một vé còn hiệu lực"; toàn bộ phụ thuộc vào code | schema bảng `tickets` | Cao |
| A06-6 | Không kiểm tra ghế thuộc phòng của suất chiếu / ghế đang hoạt động / suất chưa chiếu; id ghế không tồn tại bị bỏ qua nhưng vẫn tính vào phép chia giá | [booking.service.ts:337](../../backend-nodejs/src/modules/account/booking/booking.service.ts#L337); [payment.service.ts:90-100](../../backend-nodejs/src/modules/account/payment/payment.service.ts#L90-L100) | Trung bình |
| A06-7 | Hủy vé không có chính sách: không chặn sau giờ chiếu, không hoàn tiền | [booking.service.ts:271-272](../../backend-nodejs/src/modules/account/booking/booking.service.ts#L271-L272) | Trung bình |
| A06-8 | Không gian mã đơn 900/ngày + vòng lặp vô hạn khi đang giữ khóa → DoS | [booking.service.ts:288-301](../../backend-nodejs/src/modules/account/booking/booking.service.ts#L288-L301) | Cao |
| A06-9 | Không giới hạn tần suất gửi email xác thực | [user.controller.ts:180-190](../../backend-nodejs/src/modules/account/user/user.controller.ts#L180-L190) | Trung bình |
| A06-10 | Quy tắc "admin không được đặt vé" chỉ có ở client | [PaymentPage.jsx:74-78](../../frontend-reactjs/src/pages/user/payment/PaymentPage.jsx#L74-L78) | Thấp |

## 5. Các bước khắc phục

### B1. Server tự tính giá (sửa A06-1)

**Nguyên tắc:** client chỉ gửi *ý định* (suất chiếu nào, ghế nào). Mọi con số tiền do server tính từ dữ
liệu của chính nó (bảng `ticket_prices`, loại ghế, loại phòng, ngày trong tuần...).

```ts
// backend-nodejs/src/modules/account/payment/dto/create-payment.dto.ts
export class CreatePaymentDto {
  @IsUUID() showtimeId: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(8) @ArrayUnique() @IsUUID('all', { each: true })
  seatIds: string[];
  // KHÔNG có userId, KHÔNG có totalPrice
}

// payment.service.ts
async createPaymentUrl(dto: CreatePaymentDto, me: User, ip: string) {
  return this.dataSource.transaction(async (m) => {
    const showtime = await m.findOneOrFail(Showtime, { where: { id: dto.showtimeId }, relations: ['room'] });
    await m.query('SELECT id FROM showtimes WHERE id = $1 FOR UPDATE', [showtime.id]);

    const seats = await this.loadAndValidateSeats(m, showtime, dto.seatIds);   // B4
    let total = 0;
    for (const seat of seats) {
      const price = await this.ticketPriceService.priceFor(showtime, seat.seatType); // giá từ DB
      total += price;
      await m.save(m.create(Ticket, { orderCode, user: me, showtime, seat, status: 'PENDING', finalPrice: price }));
    }
    return this.buildVnpayUrl(orderCode, total, ip);   // amount do server tính
  });
}
```

Frontend vẫn hiển thị giá cho người dùng xem (gọi API `ticket-prices/calculate`), nhưng không gửi giá đi.

### B2. Chỉ một luồng tạo vé, và vé chỉ thành `BOOKED` sau khi tiền đã về (sửa A06-2)

- Xóa nhánh `else` gọi `bookingApi.booking(...)` ở `PaymentPage.jsx`.
- `/api/bookings/book`: bỏ hẳn, hoặc chỉ cho `ROLE_ADMIN` dùng khi bán tại quầy (giá vẫn do server tính,
  có ghi log người bán).
- Trạng thái vé đi theo **máy trạng thái** rõ ràng. Server từ chối mọi chuyển trạng thái không có trong
  bảng:

```
PENDING ──(IPN hợp lệ, đúng số tiền)──► BOOKED ──(hủy trước giờ chiếu X phút)──► CANCELLED(+hoàn tiền)
   │
   └──(quá hạn / thanh toán thất bại)──► EXPIRED
```

```ts
const ALLOWED: Record<TicketStatus, TicketStatus[]> = {
  PENDING: ['BOOKED', 'EXPIRED', 'CANCELLED'],
  BOOKED: ['CANCELLED'],
  EXPIRED: [], CANCELLED: [],
};
function transition(t: Ticket, to: TicketStatus) {
  if (!ALLOWED[t.status].includes(to)) throw new ConflictException(`Không thể chuyển ${t.status} → ${to}`);
  t.status = to;
}
```

### B3. Giới hạn chống giữ ghế (sửa A06-3, A06-9)

| Giới hạn | Giá trị đề xuất | Cách làm |
|---|---|---|
| Số ghế mỗi đơn | ≤ 8 | `@ArrayMaxSize(8)` ở DTO (B1) |
| Số đơn `PENDING` cùng lúc mỗi người | ≤ 1 | `SELECT count(DISTINCT order_code) FROM tickets WHERE user_id=$1 AND status='PENDING'` trước khi tạo |
| Tần suất tạo đơn | 5 lần/phút/người | `@nestjs/throttler` (xem A07-B1) |
| Tần suất gửi email xác thực | 1 lần/60 giây, 5 lần/ngày | lưu `lastSentAt` trên token, kiểm tra trước khi gửi |
| Tài khoản chưa xác thực email | không được thanh toán | kiểm tra `me.isVerified` |

```ts
const pending = await m.query(
  "SELECT 1 FROM tickets WHERE user_id = $1 AND status = 'PENDING' LIMIT 1", [me.id]);
if (pending.length) throw new ConflictException('Bạn đang có một đơn chờ thanh toán');
```

### B4. Kiểm tra ghế và suất chiếu đầy đủ (sửa A06-4, A06-6)

```ts
private async loadAndValidateSeats(m: EntityManager, showtime: Showtime, seatIds: string[]) {
  if (showtime.startTime <= new Date()) throw new BadRequestException('Suất chiếu đã bắt đầu');

  const seats = await m.find(Seat, { where: { id: In(seatIds), room: { id: showtime.room.id }, isActive: true } });
  if (seats.length !== seatIds.length) throw new BadRequestException('Ghế không hợp lệ cho suất chiếu này');

  const taken = await m.query(
    "SELECT 1 FROM tickets WHERE showtime_id = $1 AND seat_id = ANY($2::uuid[]) AND status IN ('BOOKED','PENDING') LIMIT 1",
    [showtime.id, seatIds]);
  if (taken.length) throw new ConflictException('Ghế đã có người đặt hoặc đang được giữ');
  return seats;
}
```

Dùng **chung một hàm** cho mọi luồng tạo vé, để không còn tình trạng mỗi luồng kiểm tra một kiểu (nguyên
nhân của A06-4).

### B5. Ràng buộc ở tầng cơ sở dữ liệu (sửa A06-5)

Code có thể sai, còn ràng buộc DB là tuyến phòng thủ cuối cùng. PostgreSQL hỗ trợ *partial unique index*:

```sql
CREATE UNIQUE INDEX ux_ticket_active_seat
  ON tickets (showtime_id, seat_id)
  WHERE status IN ('PENDING', 'BOOKED');
```

Khi đó, kể cả có lỗi logic, hai vé còn hiệu lực cho cùng một ghế **không thể** cùng tồn tại. Lệnh `INSERT`
thứ hai báo lỗi `23505`, và code trả về 409 Conflict.

### B6. Mã đơn đủ lớn và có giới hạn số lần thử (sửa A06-8)

```ts
static async generateUniqueOrderCode(m: EntityManager): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = prefix + randomBytes(6).toString('base64url').toUpperCase();   // ~2^48 giá trị/ngày
    const r = await m.query('SELECT 1 FROM tickets WHERE order_code = $1 LIMIT 1', [code]);
    if (!r.length) return code;
  }
  throw new ServiceUnavailableException('Không sinh được mã đơn, vui lòng thử lại'); // fail closed, nhả khóa
}
```

Thêm `UNIQUE` cho `order_code` ở cấp đơn hàng. Tốt nhất là tách bảng `orders` riêng khỏi `tickets`.

### B7. Chính sách hủy vé (sửa A06-7)

```ts
async cancelOrder(code: string, me: User) {
  return this.dataSource.transaction(async (m) => {
    const tickets = await m.find(Ticket, { where: { orderCode: code, user: { id: me.id } }, relations: ['showtime'] });
    if (!tickets.length) throw new NotFoundException();
    const minutesLeft = (tickets[0].showtime.startTime.getTime() - Date.now()) / 60000;
    if (minutesLeft < 60) throw new BadRequestException('Chỉ được hủy trước giờ chiếu 60 phút');
    tickets.forEach((t) => transition(t, 'CANCELLED'));
    await m.save(tickets);
    await this.refundService.request(code);   // hoàn tiền qua API VNPay (vnp_Command=refund)
  });
}
```

### B8. Đưa threat modeling vào quy trình

Với mỗi tính năng mới (mã giảm giá, combo bắp nước, tích điểm...), lập bảng **STRIDE** trước khi code:

| Mối đe dọa | Câu hỏi cho luồng "áp mã giảm giá" |
|---|---|
| **S**poofing | Ai đang dùng mã? Có lấy từ token không? |
| **T**ampering | Giá sau giảm do ai tính? |
| **R**epudiation | Có log ai dùng mã nào, khi nào không? |
| **I**nformation disclosure | Có dò được danh sách mã hợp lệ không? |
| **D**enial of service | Gửi 10.000 mã/giây thì sao? |
| **E**levation of privilege | Người dùng có tự tạo mã được không? |

Viết thêm **ca kiểm thử lạm dụng** (abuse case) bên cạnh ca kiểm thử thông thường, ví dụ
*"gửi totalPrice = 1 thì số tiền VNPay vẫn đúng giá thật"*.

## 6. Cách kiểm chứng sau khi sửa

| Kịch bản | Kỳ vọng |
|---|---|
| `create-url` với `totalPrice: 1000` | Trường bị từ chối (400), hoặc bị bỏ qua và `vnp_Amount` vẫn bằng giá thật × 100 |
| `create-url` với 20 ghế | 400 |
| Tạo đơn thứ hai khi đơn đầu đang `PENDING` | 409 |
| `create-url` cho ghế của phòng khác | 400 |
| Hai request song song cùng ghế (`xargs -P 10`) | Đúng **1** thành công, còn lại 409 |
| `INSERT` thủ công vé thứ hai cùng ghế còn hiệu lực | Lỗi `23505 unique_violation` |
| Hủy vé khi suất còn 30 phút | 400 |

```bash
# Kiểm tra race condition: 10 request đồng thời cho cùng 1 ghế
seq 10 | xargs -P 10 -I{} curl -s -o /dev/null -w '%{http_code}\n' -X POST \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  localhost:8082/api/payment/create-url -d '{"showtimeId":"<id>","seatIds":["<seat>"]}' | sort | uniq -c
# Kỳ vọng: 1 dòng 200, 9 dòng 409
```

## Tham khảo

- OWASP A06:2025 — <https://top10.owasp.org/2025/A06_2025-Insecure_Design/>
- OWASP Threat Modeling Cheat Sheet; Business Logic Security Cheat Sheet
- OWASP Automated Threats to Web Applications — OAT-021 Denial of Inventory, OAT-005 Scalping
