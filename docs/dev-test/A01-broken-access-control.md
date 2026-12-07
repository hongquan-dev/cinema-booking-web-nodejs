# A01 — Broken Access Control (Kiểm soát truy cập)

## 1. Là gì?
Người dùng làm được việc **vượt quyền**: xem đơn của người khác, gọi API admin, tự đặt `role=ADMIN` khi đăng ký.

Trong hệ thống đặt vé, rủi ro chính là:
- user thường gọi `/api/admin/**`
- đổi `orderCode` hoặc `userId` trên URL để xem hoặc hủy vé của người khác
- gửi thêm field `role`, `id` trong body

## 2. Đã triển khai ✅

| Kiểm soát | Ở đâu |
|---|---|
| `/api/admin/**` chỉ cho `ROLE_ADMIN`, còn lại 403 | `src/auth/security.middleware.ts` |
| Signup và sửa hồ sơ chỉ nhận field trong whitelist; server luôn ép `role=ROLE_USER` | `signup.dto.ts`, `common/validation.ts` |
| User lấy từ JWT, không lấy từ body hay URL (`/api/users/me`, `/my-tickets`, `/chatbot/history`) | `me.controller.ts`, booking, payment, chatbot |
| Đơn của người khác trả 404 (admin là ngoại lệ) | `common/ownership.ts` |
| Mã đơn ngẫu nhiên, không đoán được | sinh bằng `randomInt` |
| Admin không được đặt vé (403 `ADMIN_CANNOT_BOOK`) | payment service |
| Khách chỉ thấy bài viết PUBLISHED, không thấy DRAFT/HIDDEN | post service |
| 3 route công khai dưới `/api/admin` chỉ nhận GET | `security.middleware.ts` |
| FE: guard `RequireAuth`, `RequireRole`; role lấy từ `/me`, không đọc localStorage | `frontend-reactjs/src/auth/*` |

## 3. Chưa đáp ứng ⚠️

| Việc | Lý do | Ai làm |
|---|---|---|
| Chạy smoke test sau mỗi lần deploy | Test đơn vị dùng repository giả, chưa thử trên DB thật và sau proxy thật | DevOps |

> Guard ở FE chỉ để hiển thị. Kiểm soát thật nằm ở backend.

## 4. Cách kiểm tra

**Test tự động**
```bash
cd backend-nodejs
npx jest security.middleware me.controller booking.spec post-visibility signup.dto
```

**Thử tay** (xem [README](README.md) để lấy token)

| Thao tác | Kết quả đúng |
|---|---|
| `curl -i $API/api/users/me` | `401` |
| `curl -i $API/api/admin/users -H "Authorization: Bearer $USER_TOKEN"` | `403` |
| `curl -i $API/api/admin/users -H "Authorization: Bearer $ADMIN_TOKEN"` | `200` |
| `curl -i $API/api/bookings/order/<mã đơn của user khác> -H "Authorization: Bearer $USER_TOKEN"` | `404` |
| `curl -i -X POST $API/api/admin/ticket-prices/calculate` (không token) | `401` hoặc `403` |
| Signup với body có `"role":"ROLE_ADMIN"` | tài khoản tạo ra vẫn là `ROLE_USER` |
| Trên FE, đăng nhập user thường rồi gõ `/admin` trên thanh địa chỉ | bị chuyển hướng, không vào được |
| Trên FE, sửa `localStorage` thành role admin rồi tải lại trang | không có tác dụng |

**Chạy cả bộ:** `bash scripts/owasp-smoke.sh` (mục 2, 3, 7).
