-- create-app-role.sql  (OWASP A02-9: least privilege for the application's database login)
--
-- Creates (or updates) the LOGIN role `cinema_app` used by backend-nodejs at runtime (DB_USERNAME=cinema_app).
-- It can only read/write rows of the application's tables: no DDL (CREATE/ALTER/DROP/TRUNCATE), no superuser,
-- no CREATEDB/CREATEROLE/REPLICATION/BYPASSRLS. audit_logs is append-only for it (INSERT, plus SELECT on the
-- `id` column because TypeORM's insert() uses INSERT ... RETURNING "id").
--
-- Run it as the role that OWNS the tables (the one that runs Spring's schema and migrations/001..009), AFTER
-- migrations 001..009, and again after every migration that adds a table (then add the table below):
--
--   psql "$OWNER_DATABASE_URL" -v ON_ERROR_STOP=1 -v app_password="$APP_DB_PASSWORD" \
--        -f backend-nodejs/scripts/db/create-app-role.sql
--
-- Idempotent: re-running it resets the password and re-applies the grants. The password is passed as a psql
-- variable (never stored in this file); avoid log_statement=all on the server while running it.
-- Tables = the @Entity names in backend-nodejs/src/entities (checked by src/common/startup-checks.spec.ts).

\set ON_ERROR_STOP on

\if :{?app_password}
\else
  \echo 'ERROR: pass the password with  -v app_password=...'
  \quit
\endif

BEGIN;

-- 1. Login role without any administrative attribute
SELECT 'CREATE ROLE cinema_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS INHERIT'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cinema_app')
\gexec
ALTER ROLE cinema_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD :'app_password';
ALTER ROLE cinema_app SET statement_timeout = '30s';

-- 2. Connect + use the schema, nothing else at database / schema level
SELECT format('REVOKE ALL ON DATABASE %I FROM cinema_app', current_database()) \gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO cinema_app', current_database()) \gexec
REVOKE ALL ON SCHEMA public FROM cinema_app;
GRANT USAGE ON SCHEMA public TO cinema_app;
-- PostgreSQL < 15 lets every role (PUBLIC) create objects in "public": take that away (the owner keeps it)
REVOKE CREATE ON SCHEMA public FROM PUBLIC;

-- 3. Row access on the application's tables (DML only; the owner keeps DDL)
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM cinema_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  users,
  verification_tokens,
  cinemas,
  rooms,
  seats,
  movies,
  movie_show_dates,
  showtimes,
  ticket_prices,
  tickets,
  posts,
  payment_transactions,
  refund_requests,
  order_checkins,
  checkin_sessions,
  support_conversations,
  support_messages
TO cinema_app;

-- audit_logs: append-only (INSERT); SELECT only on "id" for INSERT ... RETURNING. The API never reads the trail.
-- The trigger of migrations/002 also blocks UPDATE/DELETE/TRUNCATE, even for the owner.
GRANT INSERT ON TABLE audit_logs TO cinema_app;
GRANT SELECT (id) ON TABLE audit_logs TO cinema_app;

-- 4. Sequences (BIGSERIAL / SERIAL ids such as audit_logs_id_seq): nextval/currval only
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM cinema_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO cinema_app;

COMMIT;

-- Check (as the owner):
--   SELECT rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls FROM pg_roles WHERE rolname = 'cinema_app';
--   SELECT table_name, string_agg(privilege_type, ',') FROM information_schema.role_table_grants
--    WHERE grantee = 'cinema_app' GROUP BY table_name ORDER BY 1;
