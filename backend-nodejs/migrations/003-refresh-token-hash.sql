-- 003-refresh-token-hash.sql  (OWASP A04-2, A07-5, A07-7)
--
-- The NestJS backend now stores only the SHA-256 (hex) of the refresh token (users.refresh_token_hash), rotates it
-- on every /api/auth/refresh and revokes every token of a user by incrementing users.token_version (the `ver` claim
-- of access and refresh tokens): see src/auth/refresh-token.ts and auth.controller.ts.
-- Applied by hand, once, like 001/002 (synchronize=false, the schema belongs to Spring):
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend-nodejs/migrations/003-refresh-token-hash.sql
--
-- Effect: every refresh token issued before this migration is invalid (no hash exists for it), so every user has to
-- log in again once. Access tokens already issued (3 minutes, no `ver` = version 0) simply expire.

BEGIN;

ALTER TABLE users ADD COLUMN IF NOT EXISTS refresh_token_hash VARCHAR(64);
ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0;

-- The plaintext tokens must not stay in the database. The column itself is kept while the Spring Boot backend
-- (ddl-auto=update, entity field refreshToken) may still run on this schema; drop it once Spring is retired:
--   ALTER TABLE users DROP COLUMN IF EXISTS refresh_token;
UPDATE users SET refresh_token = NULL WHERE refresh_token IS NOT NULL;

COMMIT;
