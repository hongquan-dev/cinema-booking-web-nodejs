# A05 — Injection

## 1. Là gì?
Dữ liệu người dùng nhập **bị hiểu thành lệnh**: SQL (`' OR 1=1 --`), HTML/JS (XSS: `<script>`), header, ký tự đại diện LIKE, link `javascript:`.
Nguyên tắc: **không bao giờ nối chuỗi** đầu vào vào câu lệnh hoặc HTML.

## 2. Đã triển khai ✅

| Kiểm soát | Ở đâu |
|---|---|
| Mọi truy vấn SQL dùng tham số `$1, $2...`, không nối chuỗi | các `*.service.ts` |
| Escape `%` và `_` trong ô tìm kiếm (khớp nguyên ký tự) | `src/common/sql-like.ts` |
| Escape HTML khi đưa tên người dùng vào trang xác thực và email | `src/common/html.ts` |
| Kiểm tra định dạng đầu vào: họ tên không chứa ký tự HTML, SĐT `^0\d{9}$`, username `[A-Za-z0-9_.]{4,30}` | `src/common/validation.ts` |
| Query string gửi VNPay dựng bằng `URLSearchParams` | payment service |
| `vnp_IpAddr` lấy từ `req.ip` (theo `TRUST_PROXY`), không lấy `X-Forwarded-For` thô | `payment/vnpay.config.ts` |
| Upload ảnh của admin kiểm tra magic bytes (JPEG/PNG/WebP/GIF), không tin MIME client gửi | `src/common/image-content.ts` |
| FE: chatbot chỉ hiển thị link `http(s)` thuộc allowlist, chặn `javascript:` và ảnh từ ngoài | FE `src/utils/safeUrl.js`, `ChatBot.jsx` |
| FE: React tự escape; không dùng `dangerouslySetInnerHTML` cho dữ liệu người dùng | FE |

## 3. Chưa đáp ứng ⚠️

Không còn việc bắt buộc.

| Việc (tùy chọn) | Lý do |
|---|---|
| Bật WAF (ModSecurity + OWASP CRS, hoặc WAF của CDN), chế độ phát hiện trước rồi mới chặn | Thêm một lớp phòng thủ ở proxy |
| Dữ liệu cũ trong DB có thể chứa HTML | Đầu ra đã escape nên an toàn, chỉ cần dọn nếu muốn |

## 4. Cách kiểm tra

**Test tự động**
```bash
cd backend-nodejs && npx jest injection html booking-like post-search vnpay-ip image-content
cd frontend-reactjs && node --test src/utils/safeUrl.test.js
```

**Thử tay**

| Thao tác | Kết quả đúng |
|---|---|
| Đăng nhập với username `' OR '1'='1` | `401` thông điệp chung, không lỗi SQL |
| Tìm kiếm phim/bài viết với `%` | chỉ ra kết quả có ký tự `%`, không ra toàn bộ |
| Sửa họ tên thành `<img src=x onerror=alert(1)>` | `400` |
| Upload tệp `.txt` đổi tên thành `.png` ở trang admin | bị từ chối |
| Hỏi chatbot để nó trả về link `javascript:alert(1)` | link không bấm được |
| `curl ... -H "X-Forwarded-For: 1.2.3.4"` khi tạo thanh toán | `vnp_IpAddr` trong URL VNPay **không** phải `1.2.3.4` (khi `TRUST_PROXY` chưa bật) |

**Khi viết code mới (checklist)**
- [ ] SQL: luôn dùng `$n` hoặc QueryBuilder có tham số
- [ ] `LIKE`: dùng `likeContaining()` và `LIKE_ESCAPE` trong `sql-like.ts`
- [ ] HTML do server sinh (email, trang): bọc bằng `escapeHtml()`
- [ ] Link do người dùng hoặc AI cung cấp: kiểm tra bằng `safeUrl.js`
