#!/bin/sh
# Waits for PostgreSQL, loads the TMDB movies into movie_rec_service_db on first start (data_loader.py),
# then starts the API. Extra arguments are passed to uvicorn (e.g. --reload in docker-compose.dev.yml).
set -eu

python - <<'PY'
import time, psycopg2
from app.core.config import Config
for i in range(60):
    try:
        psycopg2.connect(**Config.DB_CONFIG).close()
        break
    except psycopg2.OperationalError:
        print("[chatbot] waiting for database...", flush=True)
        time.sleep(2)
else:
    raise SystemExit("[chatbot] database not reachable")
PY

if [ "$(python -c "
import psycopg2
from app.core.config import Config
c = psycopg2.connect(**Config.DB_CONFIG); cur = c.cursor()
cur.execute(\"SELECT to_regclass('public.movies') IS NOT NULL\"); print(cur.fetchone()[0])
")" != "True" ]; then
  echo "[chatbot] first start: loading TMDB movies (data_loader.py)..."
  python data_loader.py
fi

exec uvicorn app.main:app --host 0.0.0.0 --port 8000 "$@"
