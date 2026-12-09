# Hệ Thống Gợi Ý Phim

*Đọc bằng ngôn ngữ khác: [English](README.md)*

Một server gợi ý phim bằng các modules gợi ý phim kết hợp chatbot sử dụng gemini api. Hệ thống phân tích dữ liệu phim từ TMDB và cung cấp những gợi ý được cá nhân hóa dựa trên nội dung, lịch sử xem, tâm trạng hoặc các phim tương tự.

## 🎬 Tính Năng

- **Chatbot**: Tính năng này dùng cho Cinema Booking System Website | Link Github: https://github.com/hongquan-dev/cinema-ticket-booking-web
- **Gợi Ý Theo Mô Tả Phim**: Nhận gợi ý phim dựa trên nội dung tóm tắt phim
- **Gợi Ý Theo Lịch Sử Xem**: Nhận gợi ý dựa trên lịch sử xem phim của bạn
- **Gợi Ý Theo Tâm Trạng**: Khám phá các phim phù hợp với tâm trạng hiện tại của bạn
- **Gợi Ý Phim Theo Sở Thích**: Gợi ý phim dựa trên sở thích của bạn
- **API RESTful**: Backend API được cấu trúc tốt để dễ dàng tích hợp

## 🏗️ Công Nghệ Sử Dụng (Backend)

- **FastAPI** - Framework web Python hiện đại
- **Python 3.x** - Ngôn ngữ lập trình
- **Google Generative AI** - Mô hình AI cho chatbot
- **SQLAlchemy** - ORM cho cơ sở dữ liệu
- **Pandas & NumPy** - Xử lý dữ liệu
- **Scikit-learn** - Thuật toán máy học
- **Deep Translator** - Hỗ trợ đa ngôn ngữ
- **PostgreSQL** - Cơ sở dữ liệu (via psycopg2)

## 🚀 Yêu cầu hệ thống (Backend)

- **Python 3.8+**
- **PostgreSQL 13+** 
- **Key: API keys Google AI Studio**

## 🛠 Hướng dẫn Cài đặt & Khởi chạy (Backend)

### 1. Khởi chạy backend (Python)

1. **Tạo cơ sở dữ liệu và 2 bảng**
   - Tạo 1 database tên là `movie_rec_service_db` trong postgres, cổng `5432`
   - Tạo 2 bảng trong `movie_rec_service_db` bằng sql

      ```
      CREATE TABLE movies (
         id SERIAL PRIMARY KEY,
         title VARCHAR(255) NOT NULL,
         original_title VARCHAR(255),
         release_date DATE,
         genre VARCHAR(255),        
         description TEXT,          
         tagline TEXT,              
         keywords TEXT,             
         director VARCHAR(100),
         cast_members TEXT,         
         runtime INTEGER,          
         age_rating VARCHAR(10),   
         vote_average FLOAT,       
         vote_count INTEGER,        
         poster_path TEXT,          
         language VARCHAR(50),
         country VARCHAR(100),
         revenue BIGINT
      );

      CREATE TABLE watched_movies (
         id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
         movie_name VARCHAR(255) NOT NULL,
         description TEXT,
         age_rating INTEGER,
         duration INTEGER,
         release_date DATE,
         poster_url TEXT,
         selected_genres JSONB DEFAULT '[]',
         selected_formats JSONB DEFAULT '[]',
         selected_languages JSONB DEFAULT '[]',
         selected_directors JSONB DEFAULT '[]',
         selected_actors JSONB DEFAULT '[]',
         selected_countries JSONB DEFAULT '[]',
         created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP,
         updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      ```
2. **Tạo file .env và cấu hình thông tin**
   - Tạo 1 file `.env` trong folder `backend-python`
   - Sao chép nội dung dưới đây vào file `.env` vừa tạo:

      ```env
      # Database setting
      DB_USER=tai-khoan-posgresql-cua-ban
      DB_PASSWORD=mat-khau-posgresql-cua-ban
      DB_HOST=localhost
      DB_PORT=5432
      DB_NAME=movie_rec_service_db

      # API key for Gemini
      GEMINI_API_KEY=gemini-api-key-cua-ban
      ```

3. **Khởi chạy ứng dụng**
   - Điều hướng đến thư mục backend

      ```bash
      cd backend-python
      ```
   - Cài đặt các thư viện hỗ trợ

      ```bash
      pip install -r requirements.txt
      ```
   - Chạy file `data_loader.py` để tải dữ liệu phim vào database

      ```bash
      python data_loader.py
      ```
   - Khởi chạy server python

      ```bash
      python -m app.main
      ```
      *Backend sẽ chạy tại:* `http://127.0.0.1:8000`

## 📖 Các Endpoint API

Backend cung cấp các endpoint chính sau:

- `POST /api/by-description` - Gợi ý phim theo nội dung
- `POST /api/by-history` - Gợi ý dựa trên lịch sử xem
- `POST /api/by-mood` - Gợi ý dựa trên tâm trạng
- `POST /api/by-references` - Gợi ý phim tương tự
- `POST /api/chat` - Chat với AI
- `GET /api/chat-history` - Lấy lịch sử chat
- `GET /api/translate` - Dịch văn bản