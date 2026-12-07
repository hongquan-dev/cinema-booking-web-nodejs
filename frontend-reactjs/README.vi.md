# Hệ thống Đặt vé Xem phim tích hợp AI Chatbot (Cinema Booking System)

*[Read the English version here](README.md)*

Chào mừng bạn đến với **Hệ thống Đặt vé Xem phim tích hợp AI Chatbot (Cinema Booking System)**! Đây là một ứng dụng web full-stack được thiết kế để quản lý và đặt vé xem phim, tích hợp hệ thống AI Chatbot thông minh sử dụng Python nhằm hỗ trợ khách hàng và gợi ý phim dựa trên sở thích người dùng.

## 🏗️ Công nghệ sử dụng

Dự án này được chia thành hai phần chính (Server web, Client) và một server AI:

### 2. Frontend (`frontend-reactjs`)

- **Framework:** React 19.2.0 + Vite 7.2.4
- **CSS:** Tailwind CSS 4.1.18 + PostCSS 8.5.6
- **Gọi API (Data Fetching):** Axios 1.13.4
- **Định tuyến (Routing):** React Router DOM
- **Hiệu ứng động (Animations):** Framer Motion
- **Thành phần UI:** Swiper, Recharts, Lucide React, React Icons
- **Tiện ích khác:** date-fns, xlsx, file-saver, docx (xuất file)

## 🚀 Hướng dẫn cài đặt và chạy dự án

### Yêu cầu hệ thống
- Java 21 trở lên (Khuyến nghị dùng java 21, java 25 bị xung đột với Lombok ngày 6/6/2026)
- Apache Maven: 3.8.x trở lên
- Node.js: 18.x trở lên (Khuyến khích dùng bản LTS mới nhất)
- Vite: 7.x trở lên
- pnpm: 8.x trở lên
- PostgreSQL: 13+ (Khuyên dùng 15.x hoặc 16.x để tối ưu hóa hiệu năng)
- Python: 3.8+ 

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