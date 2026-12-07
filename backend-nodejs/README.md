# Cinema Booking Backend — Node.js (NestJS)

Bản port của `backend-spring-boot` sang **Node.js 22 + NestJS + TypeScript + TypeORM**.
Cùng API (route, status code, JSON), cùng nghiệp vụ, **dùng chung database** `cinema_booking_db`
và **dùng chung JWT secret** với bản Java: frontend có thể chuyển qua lại giữa hai backend mà
không phải đăng nhập lại.

> Schema DB do bản Java quản lý (`ddl-auto=update`). Bản Node **không** tự sửa schema
> (`synchronize: false`), nên cần chạy bản Java ít nhất một lần trên DB mới để tạo bảng.

## Yêu cầu
- Node.js **22+** (máy này: `nvm use 22`)
- PostgreSQL có database `cinema_booking_db`

## Cài đặt & chạy
```bash
cd backend-nodejs
npm ci                    # cài đúng theo package-lock.json; .npmrc chặn script cài đặt (ignore-scripts)
cp .env.example .env      # rồi điền giá trị thật (đã có sẵn .env cho máy local)
npm run start:dev         # dev, tự reload  -> http://localhost:8082
# hoặc
npm run build && npm run start:prod
```

Cho frontend dùng backend Node: sửa `frontend-reactjs/.env.local`
```
VITE_API_URL=http://localhost:8082
```
rồi khởi động lại `pnpm dev`.

## Biến môi trường (`.env`)
| Biến | Tương ứng trong `application.properties` |
|---|---|
| `PORT` | `server.port` (mặc định 8082) |
| `APP_BACKEND_URL` | `app.backend.url` (dùng trong link xác minh email) |
| `APP_PYTHON_AI_URL` | `app.pythonAI.url` (chatbot) |
| `JWT_SECRET` | `jwt.secret` — **phải giống bản Java** nếu muốn dùng chung token |
| `DB_HOST` `DB_PORT` `DB_NAME` `DB_USERNAME` `DB_PASSWORD` | `spring.datasource.*` |
| `DB_LOGGING` | `spring.jpa.show-sql` |
| `MAX_FILE_SIZE_MB` | `spring.servlet.multipart.max-file-size` |
| `CLOUDINARY_CLOUD_NAME` `CLOUDINARY_API_KEY` `CLOUDINARY_API_SECRET` | `cloudinary.*` |
| `VNPAY_URL` `VNPAY_TMN_CODE` `VNPAY_HASH_SECRET` `VNPAY_RETURN_URL` | `vnpay.*` |
| `MAIL_HOST` `MAIL_PORT` `MAIL_USERNAME` `MAIL_PASSWORD` | `spring.mail.*` |

Các biến Cloudinary / VNPay / Mail hiện là **giá trị giả** (`TODO_...`). Code đã đầy đủ;
điền giá trị thật vào `.env` rồi khởi động lại là các chức năng upload ảnh, thanh toán,
gửi email xác minh hoạt động.

## Cấu trúc
Xem [PORTING.md](PORTING.md) — bảng ánh xạ Java → Node và các quy ước giữ tương thích API.
