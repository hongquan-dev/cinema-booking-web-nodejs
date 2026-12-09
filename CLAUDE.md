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
- Local: `cd backend-nodejs && docker compose -f docker-compose.minio.yml up -d` (S3 API :9010, console :9011).
  Biến môi trường `MINIO_*` trong `backend-nodejs/.env.example`. Deploy: mục "Lưu ảnh (MinIO)" trong `deploy/README.md`.
- URL Cloudinary cũ còn trong DB vẫn hiển thị nhưng backend bỏ qua (không xóa) khi thay ảnh.
