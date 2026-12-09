#!/bin/sh
# Applies backend-nodejs/migrations/*.sql (mounted at /cinema/migrations) in file-name order on cinema_booking_db.
set -eu
for f in /cinema/migrations/*.sql; do
  echo "[init] migration $(basename "$f")"
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -q -f "$f"
done
