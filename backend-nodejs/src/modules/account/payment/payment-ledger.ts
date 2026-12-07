import { randomUUID } from 'crypto';
import { type EntityManager, QueryFailedError } from 'typeorm';
import { nowLocalDateTime } from '../../../common/local-date-time';
import { securityLog } from '../../../common/security-log';
import type { PaymentTransactionStatus } from '../../../entities/payment-transaction.entity';
import type { RefundReason } from '../../../entities/refund-request.entity';

/*
 * OWASP A08-B2/A06-7 (NOT IN JAVA): payment ledger (payment_transactions) and refund queue (refund_requests),
 * written with the caller's EntityManager so they commit or roll back together with the ticket update.
 *
 * Both tables come from migrations/004-payment-transactions.sql. While it has not been applied, PostgreSQL answers
 * 42P01 (undefined_table) and an ALERT is logged. Then:
 * - NODE_ENV=production: fail closed - LedgerUnavailableError is thrown, the caller's transaction rolls back (the
 *   IPN answers RspCode 99 so VNPay sends it again later; a cancellation fails) - nothing is confirmed without its
 *   ledger row / refund request;
 * - otherwise (dev/test): the write is undone with a SAVEPOINT (an error would otherwise abort the whole
 *   transaction) and the caller carries on.
 */

export const LEDGER_UNAVAILABLE = 'UNAVAILABLE' as const;

/** Thrown (production only) when a ledger table is missing: the surrounding transaction must roll back. */
export class LedgerUnavailableError extends Error {
  constructor(readonly table: string) {
    super(`Payment ledger table ${table} is missing`);
    this.name = 'LedgerUnavailableError';
  }
}

/** PostgreSQL undefined_table (42P01). */
export function isUndefinedTable(e: unknown): boolean {
  const d = e instanceof QueryFailedError ? ((e as { driverError?: unknown }).driverError ?? e) : e;
  return (d as { code?: unknown } | null)?.code === '42P01';
}

async function inSavepoint<T>(
  m: EntityManager,
  table: string,
  context: Record<string, unknown>,
  write: () => Promise<T>,
): Promise<T | typeof LEDGER_UNAVAILABLE> {
  await m.query('SAVEPOINT ledger_write');
  try {
    const result = await write();
    await m.query('RELEASE SAVEPOINT ledger_write');
    return result;
  } catch (e) {
    if (!isUndefinedTable(e)) throw e;
    const failClosed = process.env.NODE_ENV === 'production';
    securityLog('PAYMENT_LEDGER_UNAVAILABLE', {
      level: 'ALERT',
      outcome: 'error',
      table,
      ...context,
      failClosed,
      error: 'table missing, apply migrations/004-payment-transactions.sql',
    });
    if (failClosed) throw new LedgerUnavailableError(table);
    await m.query('ROLLBACK TO SAVEPOINT ledger_write');
    return LEDGER_UNAVAILABLE;
  }
}

/** vnp_PayDate yyyyMMddHHmmss -> LocalDateTime "yyyy-MM-ddTHH:mm:ss" (null when absent or malformed). */
export function vnpPayDate(s: unknown): string | null {
  const r = typeof s === 'string' ? /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(s) : null;
  return r ? `${r[1]}-${r[2]}-${r[3]}T${r[4]}:${r[5]}:${r[6]}` : null;
}

/** vnp_TransactionNo, or null when VNPay sent none / "0" (no replay detection possible for those). */
export function vnpTransactionNo(s: unknown): string | null {
  return typeof s === 'string' && s.length > 0 && s.length <= 50 && !/^0+$/.test(s) ? s : null;
}

const str = (s: unknown, max: number) => (typeof s === 'string' && s.length > 0 ? s.slice(0, max) : null);

export interface IpnTransaction {
  orderCode: string;
  query: Record<string, string>;
  status: PaymentTransactionStatus;
}

/**
 * Inserts the IPN into payment_transactions. RECORDED: new row; REPLAY: already recorded (the caller answers
 * RspCode 02 and changes nothing); UNAVAILABLE: table missing outside production (ALERT logged).
 * Replay key: vnp_transaction_no (UNIQUE); when VNPay sent none / "0", (order_code, pay_date, amount)
 * (partial unique index ux_payment_transactions_no_txn). ON CONFLICT DO NOTHING without a target covers both.
 */
export async function recordPaymentTransaction(
  m: EntityManager,
  tx: IpnTransaction,
): Promise<'RECORDED' | 'REPLAY' | typeof LEDGER_UNAVAILABLE> {
  const q = tx.query;
  const transactionNo = vnpTransactionNo(q.vnp_TransactionNo);
  return inSavepoint(m, 'payment_transactions', { orderCode: tx.orderCode, transactionNo }, async () => {
    const rows: unknown[] = await m.query(
      'INSERT INTO payment_transactions (id, order_code, vnp_transaction_no, amount, response_code, ' +
        'transaction_status, bank_code, pay_date, status, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ' +
        'ON CONFLICT DO NOTHING RETURNING id',
      [
        randomUUID(),
        tx.orderCode,
        transactionNo,
        Number(q.vnp_Amount) / 100,
        str(q.vnp_ResponseCode, 10),
        str(q.vnp_TransactionStatus, 10),
        str(q.vnp_BankCode, 20),
        vnpPayDate(q.vnp_PayDate),
        tx.status,
        nowLocalDateTime(),
      ],
    );
    return Array.isArray(rows) && rows.length > 0 ? 'RECORDED' : 'REPLAY';
  });
}

export interface NewRefundRequest {
  orderCode: string;
  userId: string | null;
  /** VND */
  amount: number;
  reason: RefundReason;
}

export const REFUND_DUPLICATE = 'DUPLICATE' as const;

/**
 * Queues a PENDING refund request; returns its id, DUPLICATE when this order already has a refund request for
 * this reason (UNIQUE (order_code, reason): a replayed IPN never queues the money twice), or UNAVAILABLE when the
 * table is missing outside production (ALERT logged).
 */
export async function createRefundRequest(
  m: EntityManager,
  refund: NewRefundRequest,
): Promise<string | typeof REFUND_DUPLICATE | typeof LEDGER_UNAVAILABLE> {
  const id = randomUUID();
  // ownerId, not userId: securityLog's userId is the actor (current request)
  const { userId: ownerId, ...rest } = refund;
  const context = { ...rest, ownerId };
  const result = await inSavepoint(m, 'refund_requests', context, async () => {
    const rows: unknown[] = await m.query(
      'INSERT INTO refund_requests (id, order_code, user_id, amount, reason, status, created_at) ' +
        "VALUES ($1, $2, $3, $4, $5, 'PENDING', $6) ON CONFLICT (order_code, reason) DO NOTHING RETURNING id",
      [id, refund.orderCode, refund.userId, refund.amount, refund.reason, nowLocalDateTime()],
    );
    return Array.isArray(rows) && rows.length > 0 ? id : REFUND_DUPLICATE;
  });
  if (result === REFUND_DUPLICATE) {
    securityLog('REFUND_DUPLICATE', { level: 'INFO', ...context });
  } else if (result !== LEDGER_UNAVAILABLE) {
    securityLog('REFUND_REQUESTED', { outcome: 'success', refundId: id, ...context });
  }
  return result;
}
