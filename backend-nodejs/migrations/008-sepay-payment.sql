-- 008-sepay-payment.sql: bank transfer by VietQR code, confirmed by the SePay webhook (SepayService).
--
-- tickets.payment_method          : method chosen at checkout, VNPAY or SEPAY (NULL = order older than this migration, VNPay).
-- payment_transactions            : also one row per bank transfer that carries the code of an existing order.
--   provider                      : VNPAY | SEPAY
--   sepay_id                      : SePay transaction id, the UNIQUE replay guard of the webhook (SePay re-sends webhooks)
--   reference_code                : bank reference (FT...), to find the transfer in the bank statement
-- refund_requests.transaction_ref : the transfer to give back ("SEPAY-<id>"). Every bank transfer is real money, so one
--   order may need several refunds for the same reason; NULL (VNPay, cancellations) keeps one per order and reason.
--
-- Apply BEFORE starting the new backend (it selects tickets.payment_method), as the owner of the tables:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend-nodejs/migrations/008-sepay-payment.sql
-- Idempotent. No new table: the grants of scripts/db/create-app-role.sql already cover it.
BEGIN;

ALTER TABLE tickets ADD COLUMN IF NOT EXISTS payment_method VARCHAR(10) NULL;
ALTER TABLE tickets DROP CONSTRAINT IF EXISTS ck_tickets_payment_method;
ALTER TABLE tickets ADD CONSTRAINT ck_tickets_payment_method CHECK (payment_method IN ('VNPAY', 'SEPAY'));

ALTER TABLE payment_transactions ADD COLUMN IF NOT EXISTS provider VARCHAR(10) NOT NULL DEFAULT 'VNPAY';
ALTER TABLE payment_transactions ADD COLUMN IF NOT EXISTS sepay_id BIGINT NULL;
ALTER TABLE payment_transactions ADD COLUMN IF NOT EXISTS reference_code VARCHAR(100) NULL;
ALTER TABLE payment_transactions DROP CONSTRAINT IF EXISTS ck_payment_transactions_provider;
ALTER TABLE payment_transactions ADD CONSTRAINT ck_payment_transactions_provider
  CHECK (provider IN ('VNPAY', 'SEPAY') AND (provider = 'SEPAY') = (sepay_id IS NOT NULL));
CREATE UNIQUE INDEX IF NOT EXISTS ux_payment_transactions_sepay_id ON payment_transactions (sepay_id);

-- 004's fallback replay key is for VNPay IPNs only: two transfers of the same amount in the same second are two payments
DROP INDEX IF EXISTS ux_payment_transactions_no_txn;
CREATE UNIQUE INDEX ux_payment_transactions_no_txn
  ON payment_transactions (order_code, COALESCE(pay_date, TIMESTAMP '1970-01-01 00:00:00'), amount)
  WHERE vnp_transaction_no IS NULL AND provider = 'VNPAY';

ALTER TABLE refund_requests ADD COLUMN IF NOT EXISTS transaction_ref VARCHAR(50) NULL;
ALTER TABLE refund_requests DROP CONSTRAINT IF EXISTS ux_refund_requests_order_reason;
CREATE UNIQUE INDEX IF NOT EXISTS ux_refund_requests_order_reason_ref
  ON refund_requests (order_code, reason, (COALESCE(transaction_ref, '')));
ALTER TABLE refund_requests DROP CONSTRAINT IF EXISTS ck_refund_requests_reason;
ALTER TABLE refund_requests ADD CONSTRAINT ck_refund_requests_reason
  CHECK (reason IN ('USER_CANCELLED', 'ADMIN_CANCELLED', 'PAID_AFTER_EXPIRY', 'PAID_AFTER_CANCELLATION',
                    'UNDERPAID', 'OVERPAID', 'DUPLICATE_PAYMENT'));

COMMIT;
