# Bàn giao: Docker hoá toàn bộ dự án (2026-12-09)

## Đã xong (chưa commit, nhánh feat/minio-storage)
- `docker-compose.yml` (prod-like) + `docker-compose.dev.yml` (hot reload), `.env.example` gốc (mọi biến có mặc định).
- Services: web (frontend build + Nginx `frontend-reactjs/nginx.docker.conf`, proxy /api, /media), backend
  (`backend-nodejs/Dockerfile` target prod/dev, entrypoint tự sinh JWT_SECRET/MFA key vào volume), chatbot
  (`chatbot-python/`, chép từ hongquan-dev/movie-recommend-system@edc4708), postgres 16, minio (bitnamilegacy, pin).
- `docker/postgres/init/`: 01 schema (pg_dump từ DB local) -> 02 migrations 001-005 -> 03 role cinema_app ->
  04 admin (admin / Admin@123456, bcrypt bằng pgcrypto) -> 05 DB movie_rec_service_db + chat_history, watched_movies.
- Đã xoá `backend-nodejs/docker-compose.minio.yml` (minio nằm trong compose gốc). Docs: README(.vi) mục Docker, CLAUDE.md.
- Đã kiểm tra trên máy: init DB sạch, login admin, upload avatar -> MinIO -> /media 200, S3 API bị chặn,
  chatbot lên (nạp TMDB), /api/chatbot/ask trả "đang bận" (chưa có GEMINI_API_KEY), dev hot reload backend + Vite.

## Lưu ý
- SQLAlchemy pin 2.0.59: bản 2.1 đổi driver mặc định sang psycopg3, code chatbot dùng psycopg2.
- Nginx dùng `resolver 127.0.0.11` + biến để không 502 khi container backend đổi IP.
- Máy dev này: cổng 8080 bị tiến trình java chiếm -> test bằng `APP_URL=http://localhost:8090 WEB_PORT=8090`.
  Docker build cần `--build-arg http_proxy=$http_proxy --build-arg https_proxy=$https_proxy` (proxy công ty).
- recommend-by-mood/description gọi Google Translate qua Internet: container ở máy này không ra mạng trực tiếp.

## Đang chờ
- Người dùng thêm GEMINI_API_KEY (và VNPay/Mail) vào `.env` gốc.
- Commit khi người dùng yêu cầu.
