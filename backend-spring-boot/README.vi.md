# Hệ thống Đặt vé Xem phim tích hợp AI Chatbot (Cinema Booking System)

> **NGỪNG SỬ DỤNG:** backend Spring Boot này không còn được dùng. Backend đang chạy là [`backend-nodejs/`](../backend-nodejs/) (NestJS, lưu ảnh trên MinIO thay Cloudinary). Chỉ giữ lại để tham khảo.

*[Read the English version here](README.md)*

Chào mừng bạn đến với **Hệ thống Đặt vé Xem phim tích hợp AI Chatbot (Cinema Booking System)**! Đây là một ứng dụng web full-stack được thiết kế để quản lý và đặt vé xem phim, tích hợp hệ thống AI Chatbot thông minh sử dụng Python nhằm hỗ trợ khách hàng và gợi ý phim dựa trên sở thích người dùng.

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