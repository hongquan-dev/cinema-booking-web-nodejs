-- 006-checkin.sql  (counter check-in by QR code)
--
-- Flow: at the counter an admin opens a check-in session for a BOOKED order (POST /api/admin/checkin/sessions); the
-- screen shows a QR code (URL /checkin?t=<token>) and a 6-digit code. The customer, logged in on their own phone,
-- scans it (POST /api/checkin); the order is checked in only when the scanning account owns the order. The admin
-- screen polls the session (GET /api/admin/checkin/sessions/:id) and then prints the tickets.
--
-- order_checkins  : one row per checked-in order (an order = the tickets sharing an order_code). Never deleted.
--                   method: QR (scanned), CODE (6-digit code typed), MANUAL (admin, after checking an ID).
--                   printed_at / print_count: tickets printed at the counter (reprints counted).
-- checkin_sessions: one row per QR shown. Only the SHA-256 of the token is stored. A session is WAITING until it
--                   succeeds, is replaced / closed by the admin (CANCELLED) or is found past expires_at (EXPIRED).
--                   A scan by another account does not consume it: wrong_user_attempts / last_wrong_username are
--                   shown to the admin.
--
-- Applied by hand on an existing database (synchronize=false), then re-run scripts/db/create-app-role.sql so the
-- application role gets DML on the two new tables:
--
--   psql "$OWNER_DATABASE_URL" -v ON_ERROR_STOP=1 -f backend-nodejs/migrations/006-checkin.sql
--
-- Until it is applied, the order lists show no check-in and the check-in endpoints answer 503.
-- Times are local wall-clock (timestamp without time zone), like tickets.created_at.
-- Idempotent. Rollback: DROP TABLE checkin_sessions; DROP TABLE order_checkins;

BEGIN;

CREATE TABLE IF NOT EXISTS order_checkins (
  order_code     VARCHAR(50)  PRIMARY KEY,         -- tickets.order_code; no FK: order_code is not unique in tickets
  user_id        UUID,                             -- order owner; no FK: the record must survive the user
  method         VARCHAR(10)  NOT NULL,
  checked_in_at  TIMESTAMP    NOT NULL,
  checked_in_by  UUID,                             -- admin who opened the session / checked in manually
  printed_at     TIMESTAMP,
  print_count    INTEGER      NOT NULL DEFAULT 0,
  CONSTRAINT ck_order_checkins_method CHECK (method IN ('QR', 'CODE', 'MANUAL')),
  CONSTRAINT ck_order_checkins_print_count CHECK (print_count >= 0)
);

CREATE TABLE IF NOT EXISTS checkin_sessions (
  id                  UUID         PRIMARY KEY,
  order_code          VARCHAR(50)  NOT NULL,
  token_hash          CHAR(64)     NOT NULL,       -- hex SHA-256 of the QR token
  short_code          CHAR(6)      NOT NULL,       -- digits typed when the camera cannot be used
  status              VARCHAR(10)  NOT NULL DEFAULT 'WAITING',
  created_by          UUID,
  created_at          TIMESTAMP    NOT NULL,
  expires_at          TIMESTAMP    NOT NULL,
  completed_at        TIMESTAMP,
  wrong_user_attempts INTEGER      NOT NULL DEFAULT 0,
  last_wrong_username VARCHAR(255),
  CONSTRAINT ux_checkin_sessions_token_hash UNIQUE (token_hash),
  CONSTRAINT ck_checkin_sessions_status CHECK (status IN ('WAITING', 'SUCCESS', 'EXPIRED', 'CANCELLED'))
);

CREATE INDEX IF NOT EXISTS ix_checkin_sessions_order_code ON checkin_sessions (order_code);
-- a 6-digit code identifies at most one live session (expired ones are marked EXPIRED before a new one is created)
CREATE UNIQUE INDEX IF NOT EXISTS ux_checkin_sessions_waiting_short_code ON checkin_sessions (short_code)
  WHERE status = 'WAITING';

COMMIT;
