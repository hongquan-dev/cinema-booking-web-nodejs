# Ghi chú cho Claude

## Backend đang dùng: `backend-nodejs/` (NestJS)
- **Mọi thay đổi backend chỉ làm trong `backend-nodejs/`.**
- `backend-spring-boot/` (Java) **đã ngừng sử dụng**, chỉ giữ lại để tham khảo. Không sửa, không port thay đổi
  ngược sang Java, không cần giữ tương thích hành vi mới với bản Java. Các comment `JAVA-PARITY` trong
  backend-nodejs mô tả hành vi cũ, không phải ràng buộc cho tính năng mới.

## Lưu ảnh: MinIO (không còn Cloudinary)
- Poster phim, thumbnail bài viết, avatar lưu trên MinIO tự host qua `backend-nodejs/src/common/storage.service.ts`
  (`upload(buffer, folder)` -> `{url, key}`, `remove(key)`, `keyFromUrl(url, folder)`).
- Không thêm lại Cloudinary. Không cài gói `minio` (SDK): kéo theo phụ thuộc có lỗ hổng high, CI
  (`npm audit --audit-level=high`) sẽ fail — client S3 tự ký SigV4 bằng `crypto` + `fetch`.
- Local: `docker compose up -d minio` ở gốc repo (S3 API :9010, console :9011).
  Biến môi trường `MINIO_*` trong `backend-nodejs/.env.example`. Deploy: mục "Lưu ảnh (MinIO)" trong `deploy/README.md`.
- URL Cloudinary cũ còn trong DB vẫn hiển thị nhưng backend bỏ qua (không xóa) khi thay ảnh.

## Thanh toán: VNPay và chuyển khoản QR (SePay)
- SePay: `backend-nodejs/src/modules/account/payment/sepay*.ts`, `vietqr.ts`; trang `/payment/qr/:orderCode`. Cấu hình
  `SEPAY_*`, cách thử trên local và đưa lên server: `docs/sepay.md`. Đơn chỉ được xác nhận bởi webhook có chữ ký HMAC.

## Docker (cách chạy chuẩn của dự án)
- `docker compose up -d --build` ở gốc repo -> http://localhost:8080 (admin mặc định `admin` / `Admin@123456`).
  Dev hot reload: `docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build` -> http://localhost:5173.
- Services: `web` (Nginx + frontend build, proxy `/api` và `/media`), `backend` (backend-nodejs), `chatbot`
  (chatbot-python), `postgres`, `minio`. Biến cấu hình: `.env.example` ở gốc (mọi biến đều có mặc định).
- DB chỉ được khởi tạo ở lần chạy đầu (`docker/postgres/init/`: schema gốc -> `backend-nodejs/migrations/*.sql`
  -> role `cinema_app` -> admin -> DB `movie_rec_service_db` của chatbot). Thay đổi schema mới: thêm
  `backend-nodejs/migrations/NNN-*.sql` (idempotent) — DB đang chạy phải áp tay bằng psql.
- Thêm/đổi biến môi trường của backend: cập nhật cả `docker-compose.yml`, `.env.example` gốc và `backend-nodejs/.env.example`.

## Chatbot AI: `chatbot-python/`
- Mã chép từ https://github.com/hongquan-dev/movie-recommend-system (thư mục `backend-python`, commit `edc4708`),
  giờ được sửa trực tiếp trong repo này. FastAPI, Gemini (`GEMINI_API_KEY`, đang để trống -> chat chưa hoạt động).
- Phụ thuộc: `requirements.txt` (trực tiếp) + `requirements.lock.txt` (đầy đủ, Docker cài từ file này).
