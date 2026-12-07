# A02 — Security Misconfiguration (Cấu hình sai)

## 1. Là gì?
Hệ thống **cài đặt lỏng lẻo**: thiếu header bảo mật, CORS mở cho mọi nơi, lộ stack trace, chạy DB bằng superuser, không có HTTPS.
Code có thể đúng nhưng cấu hình sai vẫn mở đường tấn công (XSS, clickjacking, đọc trộm token).

## 2. Đã triển khai ✅

| Kiểm soát | Ở đâu |
|---|---|
| Header bảo mật: HSTS, `nosniff`, `X-Frame-Options`, CSP, `Referrer-Policy`; ẩn `X-Powered-By` | `src/common/http-security.ts` (helmet) |
| CORS chỉ cho các origin trong `CORS_ORIGINS` | `main.ts` |
| Body JSON tối đa 100kb (trả 413); multipart giới hạn số file và số field | `BODY_LIMIT` |
| Lỗi 5xx trả thông điệp chung, không lộ stack | exception filter (xem A10) |
| 3 route công khai dưới `/api/admin` chỉ nhận GET | `security.middleware.ts` |
| Production từ chối chạy bằng `DB_USERNAME=postgres` | `src/common/startup-checks.ts` |
| Script tạo role DB tối thiểu quyền `cinema_app` (không có DDL) | `backend-nodejs/scripts/db/create-app-role.sql` |
| FE: CSP chèn vào bản build; font và ảnh nền tự host (không dùng CDN) | `frontend-reactjs/vite.config.js` |
| FE: build production lỗi nếu `VITE_API_URL` là `http://` tới host khác localhost | `src/config/buildChecks.js` |
| Mẫu nginx có TLS và header bảo mật cho FE | `deploy/nginx.conf.example` |

## 3. Chưa đáp ứng ⚠️

| Việc | Lý do | Ai làm |
|---|---|---|
| Cấp chứng chỉ TLS và dựng nginx ≥ 1.25.1 theo mẫu | Cần server và domain thật | DevOps |
| Chạy `create-app-role.sql` trên DB production, đặt `DB_USERNAME=cinema_app` | Cần quyền trên DB thật | DevOps/DBA |
| Server tĩnh của FE phải gửi CSP và `X-Frame-Options` dạng header | CSP dạng `<meta>` không hỗ trợ `frame-ancestors` | DevOps |

## 4. Cách kiểm tra

**Test tự động**
```bash
cd backend-nodejs && npx jest http-security startup-checks
cd frontend-reactjs && node --test src/config/buildChecks.test.js
```

**Thử tay**

| Thao tác | Kết quả đúng |
|---|---|
| `curl -sI $API/api/movies/coming-soon` | có `X-Content-Type-Options: nosniff`, `X-Frame-Options`, `Content-Security-Policy`, `Strict-Transport-Security`, `Referrer-Policy`; **không** có `X-Powered-By` |
| `curl -si -X OPTIONS $API/api/auth/login -H "Origin: https://evil.example" -H "Access-Control-Request-Method: POST"` | **không** có `Access-Control-Allow-Origin` |
| Gửi body JSON 150kB tới `/api/auth/login` | `413` |
| Gây lỗi 500 (ví dụ tắt DB rồi gọi API) | JSON `{status,error,message,requestId}`, không có stack trace |
| `NODE_ENV=production DB_USERNAME=postgres npm run start` | app **không** khởi động |
| `VITE_API_URL=http://api.example.com npx vite build` | build **lỗi** |

**Sau khi deploy (môi trường thật)**
```bash
curl -sI http://<domain>        # 301 sang https
curl -sI https://<fe-domain>/   # có CSP, X-Frame-Options: DENY
psql -U cinema_app -c "DROP TABLE users"   # permission denied
```

**Chạy cả bộ:** `bash scripts/owasp-smoke.sh` (mục 1, 4, 5).
