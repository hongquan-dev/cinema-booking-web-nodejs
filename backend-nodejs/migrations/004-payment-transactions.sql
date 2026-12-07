-- 004-payment-transactions.sql  (OWASP A08-B2, A06-7)
--
-- payment_transactions: one row per signature-valid VNPay IPN (PaymentService.processIpn), written in the same
--   transaction as the ticket update. The UNIQUE vnp_transaction_no is the replay guard (INSERT ... ON CONFLICT
--   DO NOTHING -> RspCode 02). status: CONFIRMED (applied to a PENDING order), NEEDS_REFUND (paid for an EXPIRED /
--   CANCELLED order), IGNORED (duplicate on a BOOKED order, failed payment on a closed order, ...).
-- refund_requests: money to give back, created when a paid (BOOKED) order is cancelled (BookingService.cancelBooking)
--   and when VNPay confirms a payment for an EXPIRED / CANCELLED order. Processed by an admin through
--   GET/PUT /api/admin/refunds (the actual refund is made in the VNPay merchant portal / refund API).
--
-- Applied by hand, once, after 001-003 (synchronize=false, the schema belongs to Spring):
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend-nodejs/migrations/004-payment-transactions.sql
--
-- Until it is applied the ledger writes fail with 42P01 and are logged as PAYMENT_LEDGER_UNAVAILABLE (level ALERT).
-- NODE_ENV=production fails closed: the IPN is rolled back and answers RspCode 99 (VNPay retries), a paid-order
-- cancellation fails. Elsewhere the write is rolled back to a savepoint and the application carries on.
-- /api/admin/refunds answers 500. Times are local wall-clock (timestamp without time zone), like tickets.created_at.

BEGIN;

CREATE TABLE IF NOT EXISTS payment_transactions (
  id                 UUID          PRIMARY KEY,
  order_code         VARCHAR(50)   NOT NULL,       -- tickets.order_code (vnp_TxnRef); no FK: order_code is not unique
  vnp_transaction_no VARCHAR(50),                  -- NULL when VNPay sends none / "0"
  amount             NUMERIC(12,2) NOT NULL,       -- VND (vnp_Amount / 100)
  response_code      VARCHAR(10),
  transaction_status VARCHAR(10),
  bank_code          VARCHAR(20),
  pay_date           TIMESTAMP,                    -- vnp_PayDate (GMT+7)
  status             VARCHAR(20)   NOT NULL,
  created_at         TIMESTAMP     NOT NULL DEFAULT LOCALTIMESTAMP,
  CONSTRAINT ux_payment_transactions_vnp_transaction_no UNIQUE (vnp_transaction_no),
  CONSTRAINT ck_payment_transactions_status CHECK (status IN ('CONFIRMED', 'IGNORED', 'NEEDS_REFUND'))
);

CREATE INDEX IF NOT EXISTS ix_payment_transactions_order_code ON payment_transactions (order_code);

-- Replay guard for IPNs without a vnp_TransactionNo (NULL / "0"; UNIQUE treats NULLs as distinct):
-- one row per (order_code, pay_date, amount). The INSERT uses ON CONFLICT DO NOTHING (no target) for both keys.
CREATE UNIQUE INDEX IF NOT EXISTS ux_payment_transactions_no_txn
  ON payment_transactions (order_code, COALESCE(pay_date, TIMESTAMP '1970-01-01 00:00:00'), amount)
  WHERE vnp_transaction_no IS NULL;

CREATE TABLE IF NOT EXISTS refund_requests (
  id           UUID          PRIMARY KEY,
  order_code   VARCHAR(50)   NOT NULL,
  user_id      UUID,                               -- order owner; no FK: the record must survive the user
  amount       NUMERIC(12,2) NOT NULL,             -- VND
  reason       VARCHAR(30)   NOT NULL,
  status       VARCHAR(20)   NOT NULL DEFAULT 'PENDING',
  created_at   TIMESTAMP     NOT NULL DEFAULT LOCALTIMESTAMP,
  processed_at TIMESTAMP,
  processed_by UUID,                               -- admin users.id (from the JWT)
  CONSTRAINT ck_refund_requests_status CHECK (status IN ('PENDING', 'REFUNDED', 'REJECTED')),
  CONSTRAINT ck_refund_requests_reason
    CHECK (reason IN ('USER_CANCELLED', 'ADMIN_CANCELLED', 'PAID_AFTER_EXPIRY', 'PAID_AFTER_CANCELLATION')),
  CONSTRAINT ck_refund_requests_processed
    CHECK ((status = 'PENDING') = (processed_at IS NULL AND processed_by IS NULL)),
  -- at most one refund per order and reason: a replayed IPN / repeated cancel never queues the money twice
  -- (INSERT ... ON CONFLICT (order_code, reason) DO NOTHING)
  CONSTRAINT ux_refund_requests_order_reason UNIQUE (order_code, reason)
);

CREATE INDEX IF NOT EXISTS ix_refund_requests_status_created ON refund_requests (status, created_at);
CREATE INDEX IF NOT EXISTS ix_refund_requests_order_code ON refund_requests (order_code);

COMMIT;
