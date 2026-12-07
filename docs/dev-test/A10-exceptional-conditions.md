# A10 — Mishandling of Exceptional Conditions (Xử lý tình huống bất thường)

## 1. Là gì?
Khi có lỗi, hệ thống **xử lý sai**: lộ stack trace hoặc lỗi SQL ra ngoài, "fail-open" (lỗi thì cho qua), treo vì gọi dịch vụ ngoài không có timeout, crash cả tiến trình, trạng thái dữ liệu dở dang.

Nguyên tắc: **lỗi thì chặn (fail-closed), log chi tiết ở server, trả thông điệp chung cho client.**

## 2. Đã triển khai ✅

| Kiểm soát | Ở đâu |
|---|---|
| Exception filter toàn cục: lỗi trả `{status, error, message, requestId}` | `src/common/errors.ts` |
| 5xx: thông điệp chung. 4xx chứa lỗi DB/SMTP: `"Invalid request"` hoặc `"Data conflict"` | `errors.ts` (`clientMessage`, `safeClientErrorBody`) |
| `requestId` trong response khớp với log ở server (để tra lỗi) | `errors.ts` |
| Timeout request HTTP (mặc định 30s) và timeout khi gọi dịch vụ ngoài như VNPay, SMTP, Cloudinary, AI (10s) | `src/common/timeout.ts`, `HTTP_REQUEST_TIMEOUT_MS`, `EXTERNAL_TIMEOUT_MS` |
| Chatbot lỗi trả `503`, không làm sập request khác | chatbot controller |
| Ledger thanh toán thiếu bảng ở production → từ chối (fail-closed) | `payment-ledger.ts` |
| Bắt `unhandledRejection` và `uncaughtException`: log rồi thoát có kiểm soát | `src/main.ts` |
| Thứ tự thao tác an toàn: khóa dòng → kiểm tra → ghi; giới hạn số vòng lặp | booking/payment service |
| FE: `ErrorBoundary` thay vì màn hình trắng | FE `components/common/ErrorBoundary.jsx` |
| FE: thông điệp lỗi thân thiện, không in thẳng `response.data.message` | FE `src/utils/errorMessage.js` |

## 3. Chưa đáp ứng ⚠️

| Việc | Lý do | Ai làm |
|---|---|---|
| Đặt `proxy_read_timeout`, `client_body_timeout` của nginx ≤ `HTTP_REQUEST_TIMEOUT_MS` | Chống slowloris; mẫu `deploy/nginx.conf.example` đã có sẵn | DevOps |

> Node chỉ quét timeout khoảng 30 giây một lần, nên request có thể bị cắt muộn hơn giá trị cấu hình một chút.

## 4. Cách kiểm tra

**Test tự động**
```bash
cd backend-nodejs && npx jest errors client-message timeout startup-checks
cd frontend-reactjs && node --test src/utils/errorMessage.test.js
```

**Thử tay**

| Thao tác | Kết quả đúng |
|---|---|
| Tắt PostgreSQL rồi gọi `curl -s $API/api/movies/coming-soon` | `500` + `{"status":500,"error":...,"message":"<chung>","requestId":"..."}`; **không** có stack hay tên bảng |
| Tìm `requestId` đó trong log server | thấy lỗi chi tiết |
| Signup với email đã tồn tại | `4xx` thông điệp chung, **không** có `duplicate key value violates...` |
| Gửi JSON hỏng: `-d '{"username":'` | `400`, không crash |
| `GET /api/bookings/order/abc'"<>` | `400` hoặc `404`, không `500` |
| Đặt `EXTERNAL_TIMEOUT_MS=1`, gọi chatbot | `503` nhanh, app vẫn chạy |
| FE: tắt BE rồi thao tác | hiện "Không thể kết nối tới máy chủ...", không màn hình trắng |
| FE: ném lỗi trong một component | `ErrorBoundary` hiện trang lỗi, các trang khác vẫn dùng được |

**Khi viết code mới (checklist)**
- [ ] Không `catch (e) { return res.json(e.message) }`: dùng `clientMessage()` / `wrapError()` trong `errors.ts`
- [ ] Gọi dịch vụ ngoài: luôn có timeout
- [ ] Lỗi khi kiểm tra quyền hoặc chữ ký: **chặn**, không cho qua
- [ ] Thao tác nhiều bước trên DB: dùng transaction
