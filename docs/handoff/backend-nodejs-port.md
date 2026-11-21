# Handoff: port backend Java → Node.js (NestJS)

**Ngày:** 2026-11-21 · **Trạng thái:** xong, đã kiểm tra parity

## Đã làm
- `backend-nodejs/` (NestJS 11 + TS + TypeORM, Node 22): port 72/72 endpoint của `backend-spring-boot`.
- Dùng chung DB `cinema_booking_db` (synchronize=false, Java quản lý schema) và chung `JWT_SECRET`.
- Lõi chung: `src/common` (ResponseEntity, pipes kiểu Spring, LocalDateTime dạng chuỗi, SpringErrorFilter),
  `src/auth` (JwtUtil, SecurityMiddleware = SecurityConfig), `src/entities` (JSON giống Jackson).
- 3 module: `modules/catalog`, `modules/scheduling`, `modules/account`.
- Quy ước: `backend-nodejs/PORTING.md`; báo cáo từng nhóm + danh sách quirk: `backend-nodejs/docs/port-reports/`.
- Cloudinary/VNPay/Mail: code đủ, `.env` để giá trị `TODO_...`.

## Kiểm tra
- Agent so ~650 case Java(8081) vs Node; mình so lại 46 case + routing hoa/thường, dấu `/` cuối: khớp.
- DB sau test: chỉ còn 30 cinemas + user `hongquan_dev` (không bị sửa).

## Môi trường local đang chạy
- Java 8081 (8080 bị `dms-api` chiếm), Node 8082, frontend 5173 (`frontend-reactjs/.env.local` → 8081).
- Node 22: `~/.nvm/versions/node/v22.23.4/bin`.

## Lưu ý kỹ thuật
- Mọi lỗi không được controller bắt ở Java → 401 body rỗng (do /error bị Spring Security chặn); Node làm y hệt.
- 61 chỗ `// JAVA-PARITY:` giữ nguyên lỗi/quirk của Java (có lỗ hổng: signup nhận `role`/`id` từ client).
- Node thêm khóa `FOR UPDATE` khi đặt vé (Java không có khóa).
- Khác biệt còn lại: timestamp ms (Java ns); số trong body JSON mất định dạng gốc (1.50→1.5).

## Đang chờ
- Người dùng quyết định có sửa các quirk/lỗ hổng ở cả hai bản không.
- Điền biến thật Cloudinary/VNPay/Mail vào `backend-nodejs/.env` (và `application.properties` bản Java).
- Chưa có git repo; chưa commit.
