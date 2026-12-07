-- 002-audit-logs.sql  (OWASP A09-3, optional)
--
-- Durable, append-only copy of the audit trail. The application itself only writes JSON lines to stdout
-- (event "ADMIN_ACTION" and the other security events, see src/common/security-log.ts); this table is for the
-- log shipper (Vector / Fluent Bit / Promtail -> PostgreSQL) or a future DB sink, so that log rotation cannot
-- erase who changed what. Applied by hand, once, like 001 (synchronize=false, the schema belongs to Spring):
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend-nodejs/migrations/002-audit-logs.sql
--
-- Columns mirror the JSON fields: at, event, outcome, userId, ip, requestId, action, resource, targetId, status;
-- `details` keeps the remaining (already redacted) fields such as `changes`.

BEGIN;

CREATE TABLE IF NOT EXISTS audit_logs (
  id          BIGSERIAL PRIMARY KEY,
  at          TIMESTAMPTZ  NOT NULL DEFAULT now(),
  event       VARCHAR(50)  NOT NULL,
  outcome     VARCHAR(10),
  actor_id    UUID,                -- no FK: the trail must survive the deletion of the user
  ip          VARCHAR(45),
  request_id  VARCHAR(64),
  action      VARCHAR(200),        -- e.g. "PUT /api/admin/ticket-prices/:id"
  target_type VARCHAR(50),         -- e.g. "ticket-prices"
  target_id   VARCHAR(100),
  status      SMALLINT,
  details     JSONB
);

CREATE INDEX IF NOT EXISTS ix_audit_logs_at ON audit_logs (at);
CREATE INDEX IF NOT EXISTS ix_audit_logs_actor_at ON audit_logs (actor_id, at);
CREATE INDEX IF NOT EXISTS ix_audit_logs_event_at ON audit_logs (event, at);

-- Append-only: rows can be inserted, never updated or deleted (also blocks the table owner, unlike REVOKE).
CREATE OR REPLACE FUNCTION audit_logs_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_logs_append_only ON audit_logs;
CREATE TRIGGER trg_audit_logs_append_only
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION audit_logs_append_only();
DROP TRIGGER IF EXISTS trg_audit_logs_no_truncate ON audit_logs;
CREATE TRIGGER trg_audit_logs_no_truncate
  BEFORE TRUNCATE ON audit_logs
  FOR EACH STATEMENT EXECUTE FUNCTION audit_logs_append_only();

COMMIT;
