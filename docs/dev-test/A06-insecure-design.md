# A06 — Insecure Design (Thiết kế không an toàn)

## 1. Là gì?
Lỗi nằm ở **luật nghiệp vụ**, không phải ở một dòng code: client tự gửi giá vé, hai người mua cùng một ghế, giữ ghế không giới hạn, hủy vé đã trả tiền mà không hoàn tiền.
Code có "đúng" đến đâu thì thiết kế sai vẫn bị lợi dụng.

## 2. Đã triển khai ✅

| Luật nghiệp vụ | Ở đâu |
|---|---|
| **Server tự tính giá**; `create-url` chỉ nhận `{showtimeId, seatIds}` | payment service |
| Một luồng duy nhất tạo vé; vé chỉ thành BOOKED khi có kết quả thanh toán **có chữ ký VNPay** (IPN, hoặc return URL khi thanh toán thành công) | payment service |
| Mỗi lần đặt 1–8 ghế; mỗi user chỉ có 1 đơn PENDING; rate limit 10 lần/phút | payment service, `rate-limit.ts` |
| Khóa ghế bằng `SELECT ... FOR UPDATE`, không bán trùng ghế | booking/payment service |
| Ghế phải thuộc đúng phòng và đang hoạt động | payment service |
| Hạn thanh toán VNPay 15′; vé PENDING được dọn sau 20′ (chờ IPN trễ) | `payment/payment-window.ts` |
| Hủy vé BOOKED chỉ được trước giờ chiếu ≥ 60′; hủy và IPN khóa cùng thứ tự (chống chạy đua) | `booking.service.ts` |
| Hủy vé đã trả tiền tạo yêu cầu hoàn tiền (PENDING); admin xử lý qua `/api/admin/refunds` | `refund.service.ts`, `admin-refund.controller.ts` |
| Admin không đặt vé; phải xác thực email mới được đặt vé | payment service |
| Ràng buộc DB chống trùng ghế (UNIQUE + EXCLUDE) | `migrations/001-ticket-constraints.sql` |
| Checklist threat modeling cho tính năng mới | `docs/owasp/threat-model-checklist.md` |

## 3. Chưa đáp ứng ⚠️

| Việc | Lý do | Ai làm |
|---|---|---|
| Chạy migration 001 trên DB (xử lý ghế trùng trước) | Khi chạy nhiều instance, chỉ ràng buộc ở DB mới chặn tuyệt đối | DevOps/DBA |
| Hoàn tiền tự động qua API VNPay (`vnp_Command=refund`) | Cần hợp đồng hoặc quyền từ VNPay. Hiện admin hoàn tiền thủ công trên cổng merchant | Nghiệp vụ + Dev |
| Màn hình FE quản lý hoàn tiền | Hiện mới có API | Dev FE |

## 4. Cách kiểm tra

**Test tự động**
```bash
cd backend-nodejs && npx jest payment-hardening payment.service booking.spec ledger-refund
```

**Thử tay**

| Thao tác | Kết quả đúng |
|---|---|
| `POST /api/payment/create-url` kèm `"price":1000` hoặc `"totalAmount":1` | giá bị bỏ qua, số tiền trên VNPay là giá thật |
| Gửi 9 `seatIds` | `400` |
| Tạo đơn thứ hai khi đơn đầu còn PENDING | bị từ chối |
| Mở 2 tab, cùng lúc đặt **cùng một ghế** | chỉ 1 tab thành công |
| Gửi `seatIds` của phòng khác | `400` |
| Dùng token admin gọi `create-url` | `403` `ADMIN_CANNOT_BOOK` |
| User chưa xác thực email gọi `create-url` | Được phép (đã bỏ yêu cầu xác thực email để đặt vé) |
| Hủy vé BOOKED khi còn < 60′ tới giờ chiếu | `400` |
| Hủy vé BOOKED hợp lệ | `GET /api/admin/refunds?status=PENDING` có bản ghi mới |

**Kiểm tra DB**
```sql
\d tickets   -- có ux_ticket_active_seat, ux_ticket_order_seat và ràng buộc EXCLUDE
```

**Khi làm tính năng mới:** đi qua [threat-model-checklist.md](../owasp/threat-model-checklist.md) trước khi code.
