# Cinema Booking System Integrated with AI Chatbot

*[Đọc phiên bản tiếng Việt tại đây](README.vi.md)*

Welcome to the **Cinema Booking System Integrated with AI Chatbot**! This is a full-stack web application designed for managing and booking movie tickets, integrated with an intelligent AI Chatbot system using Python to support customers and recommend movies based on user preferences.

## 🏗️ Technologies Used

This project is divided into two main parts (Web server, Client) and an AI server:

### 2. Frontend (`frontend-reactjs`)

- **Framework:** React 19.2.0 + Vite 7.2.4
- **CSS:** Tailwind CSS 4.1.18 + PostCSS 8.5.6
- **API Calling (Data Fetching):** Axios 1.13.4
- **Routing:** React Router DOM
- **Animations:** Framer Motion
- **UI Components:** Swiper, Recharts, Lucide React, React Icons
- **Other Utilities:** date-fns, xlsx, file-saver, docx (file export)

## 🚀 Installation and Running Guide

### System Requirements
- Java 21 or higher (Java 21 is recommended, Java 25 conflicts with Lombok as of June 6, 2026)
- Apache Maven: 3.8.x or higher
- Node.js: 18.x or higher (Latest LTS version is recommended)
- Vite: 7.x or higher
- pnpm: 8.x or higher
- PostgreSQL: 13+ (15.x or 16.x is recommended to optimize performance)
- Python: 3.8+ 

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