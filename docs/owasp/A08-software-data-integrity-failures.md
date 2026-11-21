# A08:2025 — Software or Data Integrity Failures

> [← Tổng quan](00-tong-quan.md) · Mức rủi ro chung của hệ thống ở hạng mục này: **NGHIÊM TRỌNG**

## 1. Tóm tắt hạng mục

Hạng mục này nói về việc **tin vào dữ liệu hoặc mã mà không kiểm chứng nó có bị sửa đổi hay không**. Khác
với A03 (thành phần có lỗ hổng), A08 tập trung vào **ranh giới tin cậy**: dữ liệu đi qua một bên không tin
cậy (trình duyệt, mạng, bên thứ ba) thì khi quay lại phải được kiểm chứng bằng chữ ký số, HMAC hoặc đối chiếu
với nguồn gốc.

Các tình huống điển hình:
- Callback/webhook của cổng thanh toán **không kiểm tra chữ ký**.
- Dữ liệu quan trọng (giá, quyền, trạng thái) đi một vòng qua client rồi được server tin lại.
- Deserialization dữ liệu không tin cậy thành object có hành vi.
- Tải mã/cập nhật không kiểm tra checksum hay chữ ký (CDN không có SRI, CI/CD không ký artifact).

## 2. Cơ chế toàn vẹn của VNPay (nền tảng để hiểu lỗ hổng)

VNPay cấp cho merchant một khóa bí mật `vnp_HashSecret` mà **chỉ VNPay và server của rạp** biết.

```
1) Server rạp → VNPay:  ?vnp_Amount=...&vnp_TxnRef=...&...&vnp_SecureHash = HMAC-SHA512(HashSecret, các tham số đã sắp xếp)
2) VNPay → trình duyệt → Server rạp (Return URL):
                        ?vnp_Amount=...&vnp_ResponseCode=00&vnp_TxnRef=...&vnp_TransactionNo=...&vnp_SecureHash=<HMAC do VNPay ký>
3) VNPay → Server rạp (IPN, server-to-server): giống (2), gọi trực tiếp, không qua trình duyệt
```

Ở bước (2), dữ liệu **đi qua trình duyệt của người dùng**, tức qua tay kẻ tấn công. Chỉ có `vnp_SecureHash`
chứng minh các tham số do VNPay tạo ra và chưa bị sửa. Server **bắt buộc** phải tính lại HMAC và so sánh,
đồng thời đối chiếu `vnp_Amount` với số tiền của đơn hàng.

## 3. Phương pháp tấn công áp dụng vào hệ thống

### 3.1. Giả mạo kết quả thanh toán: nhận vé không trả tiền

```bash
# 1. Tạo đơn (ghế chuyển PENDING), lấy orderCode từ vnp_TxnRef trong paymentUrl trả về
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  localhost:8082/api/payment/create-url -d '{"userId":"<id>","showtimeId":"<id>","seatIds":["<s>"],"totalPrice":90000}'
# → {"paymentUrl":"https://sandbox.vnpayment.vn/...&vnp_TxnRef=261121457&..."}

# 2. KHÔNG mở trang VNPay. Gọi thẳng callback với mã thành công "00"
curl -H "Authorization: Bearer $TOKEN" \
  "localhost:8082/api/payment/vnpay-callback?vnp_TxnRef=261121457&vnp_ResponseCode=00"
# → {"status":"SUCCESS","message":"Booking successfully."} — vé BOOKED, 0 đồng được trả
```

Cách đơn giản hơn chỉ dùng trình duyệt: mở thẳng
`http://localhost:5173/payment-result?vnp_TxnRef=261121457&vnp_ResponseCode=00`. Frontend tự gọi callback
giúp kẻ tấn công.

### 3.2. "Hồi sinh" đơn đã hết hạn hoặc đã hủy

Callback không kiểm tra trạng thái hiện tại của vé. Một đơn đã `EXPIRED` (quá 5 phút) hoặc `CANCELLED` vẫn
chuyển được sang `BOOKED`. Thậm chí ghế đó có thể **đã được bán cho người khác**, và kết quả là bán trùng
ghế.

### 3.3. Phá đơn của người khác

Gửi `vnp_ResponseCode` khác `00` thì **mọi** vé của đơn chuyển sang `CANCELLED`, kể cả đơn đã thanh toán
thật của người khác. Ghép với mã đơn đoán được (A01-7):

```bash
for n in $(seq 100 999); do
  curl -s -o /dev/null -H "Authorization: Bearer $TOKEN" \
    "localhost:8082/api/payment/vnpay-callback?vnp_TxnRef=261121$n&vnp_ResponseCode=24"
done
# → toàn bộ vé bán trong ngày 21/11/2026 bị hủy
```

### 3.4. Trả ít tiền hơn giá trị đơn

Kể cả khi sau này có kiểm tra `vnp_SecureHash`, nếu số tiền ký gửi sang VNPay vốn đã do client quyết định
(A06-1) thì chữ ký chỉ chứng minh *"VNPay đã nhận đúng số tiền sai đó"*. Toàn vẹn phải được bảo đảm **từ
đầu chuỗi**: server tính tiền, server ký, server đối chiếu.

### 3.5. Dữ liệu cá nhân hóa quyền từ client (mass assignment)

`bindUserBody` chuyển JSON của client thành entity `User`, chấp nhận cả các trường mà client không bao giờ
được kiểm soát: `id`, `role`, `verified`, `refreshToken`. Đây là dạng *deserialization dữ liệu không tin cậy
vào object nhạy cảm* (CWE-915). Chi tiết khai thác ở A01-2, A01-3.

### 3.6. Toàn vẹn dữ liệu do client lưu

Frontend lưu `role`, `userId` trong `localStorage`, rồi dùng chúng để quyết định giao diện và **gửi `userId`
lên server** (A01-9). Người dùng sửa được mọi giá trị trong `localStorage`, nên mọi quyết định dựa trên các
giá trị này đều không đáng tin.

## 4. Hệ thống đã có gì

| # | Biện pháp | Vị trí |
|---|---|---|
| 1 | URL thanh toán gửi sang VNPay được ký HMAC-SHA512 đúng chuẩn (sắp xếp tham số, mã hóa URL) | [payment.service.ts:135-155](../../backend-nodejs/src/modules/account/payment/payment.service.ts#L135-L155); [vnpay.config.ts:62-65](../../backend-nodejs/src/modules/account/payment/vnpay.config.ts#L62-L65) |
| 2 | `vnp_ReturnUrl` lấy từ cấu hình server, không nhận từ client → không bị đổi hướng trả về | [payment.service.ts:121](../../backend-nodejs/src/modules/account/payment/payment.service.ts#L121); [config.ts:48](../../backend-nodejs/src/config.ts#L48) |
| 3 | Callback yêu cầu JWT (không công khai), nên người ngoài hệ thống không gọi được | [payment.controller.ts:26](../../backend-nodejs/src/modules/account/payment/payment.controller.ts#L26) |
| 4 | Cập nhật trạng thái vé chạy trong transaction | [payment.service.ts:158-178](../../backend-nodejs/src/modules/account/payment/payment.service.ts#L158-L178) |
| 5 | Frontend không tự kết luận "thanh toán thành công" từ tham số URL mà đợi backend trả `SUCCESS` | [PaymentResult.jsx:26-30](../../frontend-reactjs/src/pages/user/payment/PaymentResult.jsx#L26-L30) |
| 6 | Không deserialize dữ liệu thành object có hành vi (không `eval`, không thư viện serialize kiểu `node-serialize`) | — |
| 7 | Không nạp script từ CDN; mã JS được đóng gói bởi Vite từ lockfile | [index.html](../../frontend-reactjs/index.html) |

Biện pháp 3 không đủ, vì bất kỳ ai cũng tự đăng ký được tài khoản.

## 5. Hệ thống chưa có gì

| ID | Thiếu sót | Vị trí | Mức độ |
|---|---|---|---|
| A08-1 | **Callback không kiểm tra `vnp_SecureHash`**; chỉ đọc `vnp_TxnRef` và `vnp_ResponseCode` | [payment.controller.ts:26-32](../../backend-nodejs/src/modules/account/payment/payment.controller.ts#L26-L32); [payment.service.ts:167-169](../../backend-nodejs/src/modules/account/payment/payment.service.ts#L167-L169) | Nghiêm trọng |
| A08-2 | Không đối chiếu `vnp_Amount`, `vnp_TmnCode` với đơn hàng | [payment.service.ts:158-178](../../backend-nodejs/src/modules/account/payment/payment.service.ts#L158-L178) | Nghiêm trọng |
| A08-3 | Không kiểm tra trạng thái trước khi cập nhật (EXPIRED/CANCELLED/BOOKED → BOOKED hoặc CANCELLED); không idempotent | [payment.service.ts:167-169](../../backend-nodejs/src/modules/account/payment/payment.service.ts#L167-L169) | Nghiêm trọng |
| A08-4 | Không kiểm tra người gọi callback có phải chủ đơn | [payment.service.ts:158-161](../../backend-nodejs/src/modules/account/payment/payment.service.ts#L158-L161) | Cao |
| A08-5 | Không có endpoint **IPN** (server-to-server). Trạng thái đơn chỉ được cập nhật khi trình duyệt quay về, nên người dùng đóng tab sau khi trả tiền thì đơn bị EXPIRED dù đã mất tiền | — | Cao |
| A08-6 | Frontend chỉ chuyển 2 tham số, **bỏ** `vnp_SecureHash` và các `vnp_*` khác → backend không thể kiểm tra kể cả khi muốn | [PaymentResult.jsx:14-15, 28](../../frontend-reactjs/src/pages/user/payment/PaymentResult.jsx#L14-L15); [paymentApi.js:9-11](../../frontend-reactjs/src/services/paymentApi.js#L9-L11) | Cao |
| A08-7 | Mass assignment khi bind JSON vào entity `User` | [user-body.ts:42-62](../../backend-nodejs/src/modules/account/common/user-body.ts#L42-L62) | Nghiêm trọng (xem A01) |
| A08-8 | Giá vé và `userId` đi vòng qua client | [PaymentPage.jsx:20, 91-96](../../frontend-reactjs/src/pages/user/payment/PaymentPage.jsx#L91-L96) | Nghiêm trọng (xem A06) |
| A08-9 | Không có pipeline CI ký/kiểm tra artifact build | — | Thấp |

## 6. Các bước khắc phục

### B1. Kiểm tra chữ ký VNPay (sửa A08-1)

```ts
// backend-nodejs/src/modules/account/payment/vnpay-verify.ts
import { createHmac, timingSafeEqual } from 'node:crypto';

/** Trả về true nếu bộ tham số do VNPay ký và chưa bị sửa. */
export function verifyVnpaySignature(query: Record<string, string>, hashSecret: string): boolean {
  const received = query['vnp_SecureHash'];
  if (!received) return false;

  const signData = Object.keys(query)
    .filter((k) => k.startsWith('vnp_') && k !== 'vnp_SecureHash' && k !== 'vnp_SecureHashType')
    .sort()
    .map((k) => `${k}=${encodeURIComponent(query[k]).replace(/%20/g, '+')}`)   // cùng quy tắc mã hóa như khi tạo URL
    .join('&');

  const expected = createHmac('sha512', hashSecret).update(signData, 'utf8').digest('hex');
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(received.toLowerCase(), 'hex');
  return a.length === b.length && timingSafeEqual(a, b);   // so sánh hằng thời gian
}
```

Quy tắc mã hóa phải **giống hệt** hàm `buildPaymentUrl` đang dùng
([payment.service.ts:135-155](../../backend-nodejs/src/modules/account/payment/payment.service.ts#L135-L155)).
Nên tách thành một hàm `buildSignData()` dùng chung cho cả ký và xác minh.

### B2. Endpoint IPN là nguồn sự thật duy nhất (sửa A08-2, A08-3, A08-5)

VNPay khuyến nghị: **chỉ IPN được cập nhật trạng thái đơn**. Return URL chỉ để hiển thị kết quả.

```ts
// payment.controller.ts — route CÔNG KHAI (VNPay gọi, không có JWT), nhưng bảo vệ bằng chữ ký
@Get('vnpay-ipn')
async ipn(@Query() q: Record<string, string>) {
  if (!verifyVnpaySignature(q, appConfig.vnpay.hashSecret)) return { RspCode: '97', Message: 'Invalid signature' };
  if (q.vnp_TmnCode !== appConfig.vnpay.tmnCode)          return { RspCode: '99', Message: 'Invalid merchant' };
  return this.paymentService.confirmFromIpn(q);
}

// payment.service.ts
async confirmFromIpn(q: Record<string, string>) {
  return this.dataSource.transaction(async (m) => {
    const tickets = await m.find(Ticket, { where: { orderCode: q.vnp_TxnRef }, lock: { mode: 'pessimistic_write' } });
    if (!tickets.length) return { RspCode: '01', Message: 'Order not found' };

    const expected = tickets.reduce((s, t) => s + Number(t.finalPrice), 0) * 100;
    if (Number(q.vnp_Amount) !== expected) {
      this.logger.error({ event: 'PAYMENT_AMOUNT_MISMATCH', order: q.vnp_TxnRef, got: q.vnp_Amount, expected }); // A09
      return { RspCode: '04', Message: 'Invalid amount' };
    }
    if (tickets[0].status !== 'PENDING') return { RspCode: '02', Message: 'Order already confirmed' }; // idempotent

    const ok = q.vnp_ResponseCode === '00' && q.vnp_TransactionStatus === '00';
    tickets.forEach((t) => transition(t, ok ? 'BOOKED' : 'CANCELLED'));   // máy trạng thái, xem A06-B2
    await m.save(tickets);
    await m.insert(PaymentTransaction, {                                   // lưu chứng từ để đối soát
      orderCode: q.vnp_TxnRef, vnpTransactionNo: q.vnp_TransactionNo, amount: expected / 100,
      bankCode: q.vnp_BankCode, payDate: q.vnp_PayDate, raw: q,
    });
    return { RspCode: '00', Message: 'Confirm Success' };
  });
}
```

Trường hợp vé đã `EXPIRED` mà tiền vẫn về: không tự chuyển `BOOKED` (ghế có thể đã bán), mà đánh dấu
`NEEDS_REFUND` và cảnh báo nhân viên (A09).

### B3. Return URL chỉ đọc trạng thái (sửa A08-4, A08-6)

```ts
// payment.controller.ts — thay vnpay-callback
@Get('vnpay-return')
async vnpReturn(@Query() q: Record<string, string>, @CurrentUser() me: User) {
  if (!verifyVnpaySignature(q, appConfig.vnpay.hashSecret)) throw new BadRequestException('Chữ ký không hợp lệ');
  const order = await this.bookingService.getOrderStatus(q.vnp_TxnRef);
  assertOwnerOrAdmin(order.userId, me);
  return { status: order.status };          // KHÔNG cập nhật DB ở đây
}
```

```js
// frontend-reactjs/src/services/paymentApi.js — chuyển NGUYÊN VẸN mọi tham số vnp_*
verifyPayment: (params) => axiosClient.get('/api/payment/vnpay-return', { params }),

// PaymentResult.jsx
const res = await paymentApi.verifyPayment(Object.fromEntries(searchParams));
setStatus(res.status === 'BOOKED' ? 'SUCCESS' : res.status === 'PENDING' ? 'PROCESSING' : 'FAILED');
// PENDING: IPN chưa tới → hiển thị "đang xử lý" và hỏi lại sau vài giây
```

### B4. Không bind JSON vào entity (sửa A08-7)

Thay `bindUserBody` bằng DTO có danh sách trắng và `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })`
(chi tiết ở [A01 B3](A01-broken-access-control.md#b3-chống-mass-assignment-khi-đăng-ký-sửa-a01-2-a01-3)).

### B5. Không để dữ liệu quan trọng đi vòng qua client (sửa A08-8)

Giá do server tính (A06-B1), `userId` lấy từ token (A01-B4), `role` lấy từ `/api/users/me` (A01-B7).

### B6. Toàn vẹn quy trình build (sửa A08-9)

- Build và triển khai qua CI (GitHub Actions) thay vì build trên máy cá nhân; bật branch protection cho
  `main` (yêu cầu review, cấm push trực tiếp).
- Ký commit (`git config commit.gpgsign true`) và ký image Docker (`cosign sign`).
- Dùng `npm ci` để cài đúng theo lockfile (kiểm tra trường `integrity` sha512 của từng gói).

## 7. Cách kiểm chứng sau khi sửa

```bash
# 1. Callback giả (không có chữ ký) phải bị từ chối
curl -s -w ' %{http_code}\n' "localhost:8082/api/payment/vnpay-ipn?vnp_TxnRef=261121457&vnp_ResponseCode=00"
# Kỳ vọng: {"RspCode":"97","Message":"Invalid signature"}

# 2. Sửa vnp_Amount trên một URL return hợp lệ → chữ ký sai
# Kỳ vọng: 400 / RspCode 97

# 3. Gửi lại cùng một IPN hợp lệ hai lần
# Kỳ vọng: lần 1 "00 Confirm Success", lần 2 "02 Order already confirmed"; DB chỉ có 1 bản ghi PaymentTransaction
```

Dùng công cụ **"IPN test"** trong trang quản trị merchant sandbox của VNPay để kiểm tra luồng IPN thật.

## Tham khảo

- OWASP A08:2025 — <https://top10.owasp.org/2025/A08_2025-Software_or_Data_Integrity_Failures/>
- Tài liệu tích hợp VNPay — Cổng thanh toán (mục *IPN URL* và *Return URL*, bảng mã `RspCode`)
- OWASP Mass Assignment Cheat Sheet; Deserialization Cheat Sheet
- CWE-345, CWE-347, CWE-915
