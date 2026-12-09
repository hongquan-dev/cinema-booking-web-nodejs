#!/bin/sh
# OWASP A02-9: least-privilege login "cinema_app" used by backend-nodejs (backend-nodejs/scripts/db/create-app-role.sql).
set -eu
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -q \
  -v app_password="$CINEMA_APP_DB_PASSWORD" -f /cinema/scripts/create-app-role.sql
