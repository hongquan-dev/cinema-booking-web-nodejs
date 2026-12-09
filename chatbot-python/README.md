# Movie Recommendation System

> **In this repo:** copied from [hongquan-dev/movie-recommend-system](https://github.com/hongquan-dev/movie-recommend-system) (`backend-python`, commit `edc4708`). It runs as the `chatbot` service of the root `docker-compose.yml`: the database `movie_rec_service_db` (tables `chat_history`, `watched_movies`) is created by `docker/postgres/init/05-chatbot-db.sh`, and `data_loader.py` loads the TMDB movies on the first start (`docker-entrypoint.sh`). Set `GEMINI_API_KEY` in the root `.env`.

*Read in another language: [Tiếng Việt](README.vi.md)*

A movie recommendation server with combined movie recommendation modules and a chatbot using Gemini API. The system analyzes movie data from TMDB and provides personalized recommendations based on content, viewing history, mood, or similar movies.

## 🎬 Features

- **Chatbot**: This feature is for the Cinema Booking System Website | Github Link: https://github.com/hongquan-dev/cinema-ticket-booking-web
- **Recommendation by Description**: Get movie recommendations based on movie synopsis content
- **Recommendation by History**: Get recommendations based on your viewing history
- **Recommendation by Mood**: Discover movies that match your current mood
- **Recommendation by Preferences**: Get movie recommendations based on your preferences
- **RESTful API**: Well-structured backend API for easy integration

## 🏗️ Technologies Used (Backend)

- **FastAPI** - Modern Python web framework
- **Python 3.x** - Programming language
- **Google Generative AI** - AI model for chatbot
- **SQLAlchemy** - ORM for database
- **Pandas & NumPy** - Data processing
- **Scikit-learn** - Machine learning algorithms
- **Deep Translator** - Multi-language support
- **PostgreSQL** - Database (via psycopg2)

## 🚀 System Requirements (Backend)

- **Python 3.8+**
- **PostgreSQL 13+** 
- **API Keys: Google AI Studio**

## 🛠 Installation & Start (Backend)

### 1. Start Backend (Python)

1. **Create database and 2 tables**
   - Create a database named `movie_rec_service_db` in PostgreSQL on port `5432`
   - Create 2 tables in `movie_rec_service_db` using SQL:

      ```sql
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

2. **Create .env file and configure**
   - Create a `.env` file in the `backend-python` folder
   - Copy the content below into the `.env` file:

      ```env
      # Database setting
      DB_USER=your-postgresql-username
      DB_PASSWORD=your-postgresql-password
      DB_HOST=localhost
      DB_PORT=5432
      DB_NAME=movie_rec_service_db

      # API key for Gemini
      GEMINI_API_KEY=your-gemini-api-key
      ```

3. **Start the application**
   - Navigate to the backend folder:

      ```bash
      cd backend-python
      ```

   - Install dependencies:

      ```bash
      pip install -r requirements.txt
      ```

   - Run `data_loader.py` to load movie data into the database:

      ```bash
      python data_loader.py
      ```

   - Start the Python server:

      ```bash
      python -m app.main
      ```

      *Backend will run at:* `http://127.0.0.1:8000`

## 📖 API Endpoints

The backend provides the following main endpoints:

- `POST /api/by-description` - Get recommendations by description
- `POST /api/by-history` - Get recommendations based on viewing history
- `POST /api/by-mood` - Get recommendations based on mood
- `POST /api/by-references` - Get similar movie recommendations
- `POST /api/chat` - Chat with AI
- `GET /api/chat-history` - Get chat history
- `GET /api/translate` - Translate text
