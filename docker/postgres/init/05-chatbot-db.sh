#!/bin/sh
# Database of the AI chatbot (chatbot-python): its own login and database, no access to cinema_booking_db.
# "movies" is (re)created by chatbot-python/data_loader.py from the TMDB CSV files on the chatbot's first start.
set -eu
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -q -v pw="$CHATBOT_DB_PASSWORD" <<'SQL'
CREATE ROLE chatbot LOGIN PASSWORD :'pw';
CREATE DATABASE movie_rec_service_db OWNER chatbot;
REVOKE ALL ON DATABASE movie_rec_service_db FROM PUBLIC;
REVOKE CONNECT ON DATABASE cinema_booking_db FROM PUBLIC;
SQL
psql -v ON_ERROR_STOP=1 --username chatbot --dbname movie_rec_service_db -q <<'SQL'
-- used by app/db/database.py (load/save chat history)
CREATE TABLE chat_history (
    id         BIGSERIAL PRIMARY KEY,
    user_id    VARCHAR(64) NOT NULL,
    role       VARCHAR(16) NOT NULL,
    content    TEXT NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX ix_chat_history_user_created ON chat_history (user_id, created_at);

-- used by app/services/recommend_by_history.py (schema from chatbot-python/README.md)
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
SQL
