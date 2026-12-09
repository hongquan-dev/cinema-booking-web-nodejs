#!/bin/sh
# Creates the first admin account (ADMIN_USERNAME / ADMIN_EMAIL / ADMIN_PASSWORD from the root .env).
# The password is bcrypt-hashed by pgcrypto (cost 12, $2a$ - accepted by bcryptjs); pgcrypto is dropped afterwards.
set -eu
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -q \
  -v username="$ADMIN_USERNAME" -v email="$ADMIN_EMAIL" -v password="$ADMIN_PASSWORD" <<'SQL'
CREATE EXTENSION IF NOT EXISTS pgcrypto;
INSERT INTO users (id, username, email, password, full_name, role, is_verified, created_at, updated_at)
VALUES (gen_random_uuid(), :'username', :'email', crypt(:'password', gen_salt('bf', 12)), 'Administrator',
        'ROLE_ADMIN', true, now(), now());
DROP EXTENSION pgcrypto;
SQL
echo "[init] admin account '$ADMIN_USERNAME' created"
