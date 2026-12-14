-- 007-movie-trailer.sql: YouTube trailer of a movie (NestJS backend; synchronize=false, apply by hand on a running DB).
--   trailer_url : "https://www.youtube.com/watch?v=<id>" or NULL (no trailer). The backend only stores YouTube
--                 links it normalized itself (src/modules/catalog/movie/youtube-url.ts).
-- Idempotent. Rollback: ALTER TABLE movies DROP COLUMN trailer_url;
BEGIN;

ALTER TABLE movies ADD COLUMN IF NOT EXISTS trailer_url TEXT NULL;

COMMIT;
