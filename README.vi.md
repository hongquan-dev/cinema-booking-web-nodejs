# Hệ thống Đặt vé Xem phim tích hợp AI Chatbot (Cinema Booking System)

*[Read the English version here](README.md)*

Chào mừng bạn đến với **Hệ thống Đặt vé Xem phim tích hợp AI Chatbot (Cinema Booking System)**! Đây là một ứng dụng web full-stack được thiết kế để quản lý và đặt vé xem phim, tích hợp hệ thống AI Chatbot thông minh sử dụng Python nhằm hỗ trợ khách hàng và gợi ý phim dựa trên sở thích người dùng.

## 🐳 Chạy nhanh bằng Docker

```bash
git clone <repo-url> && cd cinema-ticket-booking-web
docker compose up -d --build
```
Mở http://localhost:8080, đăng nhập `admin` / `Admin@123456`. Vậy là xong: PostgreSQL (schema + tài khoản admin),
MinIO (lưu ảnh), backend NestJS, chatbot AI và frontend đều chạy trong container.

- Cấu hình (không bắt buộc): `cp .env.example .env` — Gemini API key, VNPay, mail, mật khẩu, URL công khai.
- Dev có hot reload: `docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build` → http://localhost:5173
- Xóa toàn bộ dữ liệu, chạy lại từ đầu: `docker compose down -v`
- Chatbot AI cần `GEMINI_API_KEY`; chưa có key thì chatbot báo "tạm thời không khả dụng".

> **Lưu ý:** backend đang dùng là `backend-nodejs/` (NestJS). `backend-spring-boot/` đã ngừng sử dụng, chỉ giữ để tham khảo;
> ảnh lưu trên MinIO thay cho Cloudinary. Các mục bên dưới mô tả cách cài đặt bản Java cũ.

## 🏗️ Công nghệ sử dụng

Dự án này được chia thành hai phần chính (Server web, Client) và một server AI:

### 1. Backend (`backend-spring-boot`)

- **Framework:** Spring Boot 3.4.3
- **Ngôn ngữ:** Java 21
- **Công cụ Build:** Maven 3.9.11
- **Cơ sở dữ liệu:** PostgreSQL 18
- **Bảo mật:** Spring Security & JWT (JSON Web Tokens)
- **ORM:** Spring Data JPA
- **Công cụ/Thư viện khác:** Lombok, Cloudinary (lưu trữ hình ảnh), JavaMail (gửi email thông báo)
- **Validation:** Jakarta Bean Validation (Hibernate Validator)

### 2. Frontend (`frontend-reactjs`)

- **Framework:** React 19.2.0 + Vite 7.2.4
- **CSS:** Tailwind CSS 4.1.18 + PostCSS 8.5.6
- **Gọi API (Data Fetching):** Axios 1.13.4
- **Định tuyến (Routing):** React Router DOM
- **Hiệu ứng động (Animations):** Framer Motion
- **Thành phần UI:** Swiper, Recharts, Lucide React, React Icons
- **Tiện ích khác:** date-fns, xlsx, file-saver, docx (xuất file)

### 3. AI Chatbot Module (`backend-python`)

**Truy cập link Github để xem chi tiết:** https://github.com/hongquan-dev/movie-recommend-system
- **FastAPI** - Framework web Python hiện đại
- **Python 3.x** - Ngôn ngữ lập trình
- **Google Generative AI** - Mô hình AI cho chatbot
- **SQLAlchemy** - ORM cho cơ sở dữ liệu
- **Pandas & NumPy** - Xử lý dữ liệu
- **Scikit-learn** - Thuật toán máy học
- **Deep Translator** - Hỗ trợ đa ngôn ngữ
- **PostgreSQL** - Cơ sở dữ liệu (via psycopg2)

## 🚀 Hướng dẫn cài đặt và chạy dự án

### Yêu cầu hệ thống
- Java 21 trở lên (Khuyến nghị dùng java 21, java 25 bị xung đột với Lombok ngày 6/6/2026)
- Apache Maven: 3.8.x trở lên
- Node.js: 18.x trở lên (Khuyến khích dùng bản LTS mới nhất)
- Vite: 7.x trở lên
- pnpm: 8.x trở lên
- PostgreSQL: 13+ (Khuyên dùng 15.x hoặc 16.x để tối ưu hóa hiệu năng)
- Python: 3.8+ 

### 1. Khởi chạy Backend (Spring Boot)
1. **Di chuyển vào thư mục backend:**

   ```bash
   cd backend-spring-boot
   ```
2. **Cấu hình `src/main/resources/application.properties`**
- Tạo 1 database tên là `cinema_booking_db` trong postgres, cổng `5432`
- Di chuyển tới thư mục: `src/main/resources/`
- Tạo mới một tệp tin tên là `application.properties`
- Sao chép nội dung dưới đây vào file `application.properties` vừa tạo:

   ```bash
   # ====== APPLICATION INFORMATION ======
   spring.application.name=cinema-booking-backend

   # ====== DATABASE CONFIGURATION (PostgreSQL) ======
   spring.datasource.url=jdbc:postgresql://localhost:5432/cinema_booking_db
   spring.datasource.username=tai-khoan-posgresql-cua-ban
   spring.datasource.password=mat-khau-posgresql-cua-ban
   spring.datasource.driver-class-name=org.postgresql.Driver

   # ====== JPA / HIBERNATE CONFIGURATION ======
   spring.jpa.hibernate.ddl-auto=update
   spring.jpa.database-platform=org.hibernate.dialect.PostgreSQLDialect
   spring.jpa.show-sql=true
   spring.jpa.properties.hibernate.format_sql=true

   # ====== SERVER CONFIGURATION ======
   server.port=8080
   app.backend.url=http://localhost:8080
   app.pythonAI.url=http://localhost:8000
   jwt.secret=your-very-secure-secret-key-that-is-at-least-32-characters-long-2026

   # ====== CLOUDINARY CONFIGURATION (Image Upload Service) ======
   cloudinary.cloud_name=cloudinary-ten-cua-ban
   cloudinary.api_key=cloudinary-key-cua-ban
   cloudinary.api_secret=cloudinary-secret-cua-ban

   # ===== JACKSON CONFIGURATION ======
   spring.jackson.date-format=yyyy-MM-dd
   spring.servlet.multipart.max-file-size=5MB
   spring.servlet.multipart.max-request-size=5MB

   # ====== CONFIGURATION VNPAY SANDBOX ======
   vnpay.vnp_Url=vnpay-sandbox-url-cua-ban
   vnpay.vnp_TmnCode=vnpay-tmncode-cua-ban
   vnpay.vnp_HashSecret=vnpay-hashsecret-cua-ban
   vnpay.vnp_ReturnUrl=vnpay-return-url-cua-ban

   # ====== MAIL CONFIGURATION ======
   spring.mail.host=smtp.gmail.com
   spring.mail.port=587
   spring.mail.username=email-cua-ban
   spring.mail.password=mat-khau-application-password-cua-ban

   # ====== SMTP MAIL PROPERTIES ======
   spring.mail.properties.mail.smtp.auth=true
   spring.mail.properties.mail.smtp.starttls.enable=true
   spring.mail.properties.mail.smtp.starttls.required=true
   spring.mail.properties.mail.smtp.connectiontimeout=5000
   spring.mail.properties.mail.smtp.timeout=5000
   spring.mail.properties.mail.smtp.writetimeout=5000
   ```

3. **Khởi chạy ứng dụng:**

   ```bash
   mvn spring-boot:run
   ```
   *Backend sẽ chạy tại:* `http://localhost:8080`

### 2. Khởi chạy Frontend (ReactJs)
1. **Di chuyển vào thư mục frontend:**

   ```bash
   cd frontend-reactjs
   ```
2. **Cài đặt các thư viện cần thiết:**

   ```bash
   pnpm install --frozen-lockfile
   ```
   *(Nếu bạn chưa có pnpm, bạn có thể cài bằng lệnh: `npm install -g pnpm`)*

3. **Khởi chạy server phát triển (development server):**
   ```bash
   pnpm dev
   ```
   *Frontend sẽ chạy tại:* `http://localhost:5173`

4. **Click 'o' to open web**
   ```bash
   o
   ```
### 3. Khởi chạy server AI Chatbot (Python)
- Truy cập link Github sau để xem chi tiết: https://github.com/hongquan-dev/movie-recommend-system
- Chỉ cần chạy folder `backend-python`, sau khi hoàn tất Backend (Server AI Chatbot Python) sẽ chạy tại: `http://127.0.0.1:8000`