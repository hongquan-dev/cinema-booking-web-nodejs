-- 001-ticket-constraints.sql  (OWASP A06-5, A06-8, A01-7)
--
-- The schema is owned by the Spring Boot backend (Hibernate) and the NestJS port runs with synchronize=false,
-- so these constraints are applied by hand, once, on PostgreSQL >= 10:
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend-nodejs/migrations/001-ticket-constraints.sql
--
-- CREATE EXTENSION needs a role allowed to create extensions (btree_gist ships with PostgreSQL contrib).
-- Run the pre-checks first: each must return 0 rows, otherwise the migration fails and the duplicates have to be
-- resolved (e.g. mark the extra tickets CANCELLED) before retrying.
--
--   -- two active tickets for the same seat of a showtime
--   SELECT showtime_id, seat_id, count(*) FROM tickets
--    WHERE status IN ('PENDING', 'BOOKED') GROUP BY showtime_id, seat_id HAVING count(*) > 1;
--   -- the same seat twice in one order
--   SELECT order_code, seat_id, count(*) FROM tickets GROUP BY order_code, seat_id HAVING count(*) > 1;
--   -- one order code shared by several users or showtimes (collisions of the old yyMMdd + 100..999 codes)
--   SELECT order_code FROM tickets GROUP BY order_code
--   HAVING count(DISTINCT user_id) > 1 OR count(DISTINCT showtime_id) > 1;

BEGIN;

-- A06-5: at most one live (PENDING or BOOKED) ticket per seat and showtime. A second INSERT fails with 23505,
-- which PaymentService.createPaymentUrl turns into "seats ... already booked".
CREATE UNIQUE INDEX IF NOT EXISTS ux_ticket_active_seat
  ON tickets (showtime_id, seat_id)
  WHERE status IN ('PENDING', 'BOOKED');

-- A seat appears once per order; also the index behind lookups by order_code.
CREATE UNIQUE INDEX IF NOT EXISTS ux_ticket_order_seat
  ON tickets (order_code, seat_id);

-- A06-8 / A01-7: tickets has one row per seat, so order_code cannot be UNIQUE by itself. Instead an order code may
-- belong to one user and one showtime only, so two orders can never share (and merge under) one code.
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE tickets
  ADD CONSTRAINT ex_ticket_order_code_user
  EXCLUDE USING gist (order_code WITH =, user_id WITH <>);

ALTER TABLE tickets
  ADD CONSTRAINT ex_ticket_order_code_showtime
  EXCLUDE USING gist (order_code WITH =, showtime_id WITH <>);

COMMIT;

-- Rollback:
--   ALTER TABLE tickets DROP CONSTRAINT IF EXISTS ex_ticket_order_code_showtime;
--   ALTER TABLE tickets DROP CONSTRAINT IF EXISTS ex_ticket_order_code_user;
--   DROP INDEX IF EXISTS ux_ticket_order_seat;
--   DROP INDEX IF EXISTS ux_ticket_active_seat;
