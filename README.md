# Cinema Booking System Integrated with AI Chatbot

*[Đọc phiên bản tiếng Việt tại đây](README.vi.md)*

Welcome to the **Cinema Booking System Integrated with AI Chatbot**! This is a full-stack web application designed for managing and booking movie tickets, integrated with an intelligent AI Chatbot system using Python to support customers and recommend movies based on user preferences.

## 🐳 Quick start with Docker

```bash
git clone <repo-url> && cd cinema-ticket-booking-web
docker compose up -d --build
```
Open http://localhost:8080 and log in as `admin` / `Admin@123456`. That's all: PostgreSQL (schema + admin account),
MinIO (images), the NestJS backend, the AI chatbot and the frontend all start in containers.

- Configuration (optional): `cp .env.example .env` — Gemini API key, VNPay, mail, passwords, public URL.
- Hot reload for development: `docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build` → http://localhost:5173
- Reset all data: `docker compose down -v`
- The AI chatbot needs `GEMINI_API_KEY`; without it the chat answers "temporarily unavailable".

> **Note:** the active backend is `backend-nodejs/` (NestJS). `backend-spring-boot/` is deprecated and kept for reference only;
> images are stored on MinIO instead of Cloudinary. The sections below describe the original Java setup.

## 🏗️ Technologies Used

This project is divided into two main parts (Web server, Client) and an AI server:

### 1. Backend (`backend-spring-boot`)

- **Framework:** Spring Boot 3.4.3
- **Language:** Java 21
- **Build Tool:** Maven 3.9.11
- **Database:** PostgreSQL 18
- **Security:** Spring Security & JWT (JSON Web Tokens)
- **ORM:** Spring Data JPA
- **Other Tools/Libraries:** Lombok, Cloudinary (image storage), JavaMail (sending email notifications)
- **Validation:** Jakarta Bean Validation (Hibernate Validator)

### 2. Frontend (`frontend-reactjs`)

- **Framework:** React 19.2.0 + Vite 7.2.4
- **CSS:** Tailwind CSS 4.1.18 + PostCSS 8.5.6
- **API Calling (Data Fetching):** Axios 1.13.4
- **Routing:** React Router DOM
- **Animations:** Framer Motion
- **UI Components:** Swiper, Recharts, Lucide React, React Icons
- **Other Utilities:** date-fns, xlsx, file-saver, docx (file export)

### 3. AI Chatbot Module (`backend-python`)

**Visit the Github link for details:** https://github.com/hongquan-dev/movie-recommend-system
- **FastAPI** - Modern Python web framework
- **Python 3.x** - Programming language
- **Google Generative AI** - AI model for chatbot
- **SQLAlchemy** - ORM for database
- **Pandas & NumPy** - Data processing
- **Scikit-learn** - Machine learning algorithms
- **Deep Translator** - Multi-language support
- **PostgreSQL** - Database (via psycopg2)

## 🚀 Installation and Running Guide

### System Requirements
- Java 21 or higher (Java 21 is recommended, Java 25 conflicts with Lombok as of June 6, 2026)
- Apache Maven: 3.8.x or higher
- Node.js: 18.x or higher (Latest LTS version is recommended)
- Vite: 7.x or higher
- pnpm: 8.x or higher
- PostgreSQL: 13+ (15.x or 16.x is recommended to optimize performance)
- Python: 3.8+ 

### 1. Run Backend (Spring Boot)
1. **Navigate to the backend directory:**

   ```bash
   cd backend-spring-boot
   ```
2. **Configure `src/main/resources/application.properties`**
- Create a database named `cinema_booking_db` in PostgreSQL, port `5432`
- Navigate to the directory: `src/main/resources/`
- Create a new file named `application.properties`
- Copy the content below into the created `application.properties` file:

   ```bash
   # ====== APPLICATION INFORMATION ======
   spring.application.name=cinema-booking-backend

   # ====== DATABASE CONFIGURATION (PostgreSQL) ======
   spring.datasource.url=jdbc:postgresql://localhost:5432/cinema_booking_db
   spring.datasource.username=your-postgresql-username
   spring.datasource.password=your-postgresql-password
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
   cloudinary.cloud_name=your-cloudinary-name
   cloudinary.api_key=your-cloudinary-key
   cloudinary.api_secret=your-cloudinary-secret

   # ===== JACKSON CONFIGURATION ======
   spring.jackson.date-format=yyyy-MM-dd
   spring.servlet.multipart.max-file-size=5MB
   spring.servlet.multipart.max-request-size=5MB

   # ====== CONFIGURATION VNPAY SANDBOX ======
   vnpay.vnp_Url=your-vnpay-sandbox-url
   vnpay.vnp_TmnCode=your-vnpay-tmncode
   vnpay.vnp_HashSecret=your-vnpay-hashsecret
   vnpay.vnp_ReturnUrl=your-vnpay-return-url

   # ====== MAIL CONFIGURATION ======
   spring.mail.host=smtp.gmail.com
   spring.mail.port=587
   spring.mail.username=your-email
   spring.mail.password=your-application-password

   # ====== SMTP MAIL PROPERTIES ======
   spring.mail.properties.mail.smtp.auth=true
   spring.mail.properties.mail.smtp.starttls.enable=true
   spring.mail.properties.mail.smtp.starttls.required=true
   spring.mail.properties.mail.smtp.connectiontimeout=5000
   spring.mail.properties.mail.smtp.timeout=5000
   spring.mail.properties.mail.smtp.writetimeout=5000
   ```

3. **Run the application:**

   ```bash
   mvn spring-boot:run
   ```
   *Backend will run at:* `http://localhost:8080`

### 2. Run Frontend (ReactJs)
1. **Navigate to the frontend directory:**

   ```bash
   cd frontend-reactjs
   ```
2. **Install required libraries:**

   ```bash
   pnpm install --frozen-lockfile
   ```
   *(If you don't have pnpm, you can install it using the command: `npm install -g pnpm`)*

3. **Start the development server:**
   ```bash
   pnpm dev
   ```
   *Frontend will run at:* `http://localhost:5173`

4. **Click 'o' to open web**
   ```bash
   o
   ```
### 3. Run AI Chatbot server (Python)
- Visit the following Github link for details: https://github.com/hongquan-dev/movie-recommend-system
- Just run the `backend-python` folder, after completion, the Backend (Server AI Chatbot Python) will run at: `http://127.0.0.1:8000`