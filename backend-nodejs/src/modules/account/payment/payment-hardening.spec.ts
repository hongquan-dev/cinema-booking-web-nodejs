import { type DataSource, QueryFailedError, type Repository } from 'typeorm';
import { setSecurityLogSink } from '../../../common/security-log';
import type { Showtime } from '../../../entities/showtime.entity';
import type { Ticket } from '../../../entities/ticket.entity';
import type { User } from '../../../entities/user.entity';
import { TicketCleanupService } from '../../scheduling/ticket-cleanup/ticket-cleanup.service';
import type { TicketPriceService } from '../../scheduling/ticket-price/ticket-price.service';
import { BookingService, LOCK_ORDER_TICKETS_SQL } from '../booking/booking.service';
import { PaymentService } from './payment.service';
import { createRefundRequest, LedgerUnavailableError, REFUND_DUPLICATE } from './payment-ledger';
import { PAYMENT_EXPIRE_MINUTES, PENDING_EXPIRY_MINUTES } from './payment-window';
import { buildSignData } from './vnpay-verify';
import { VNPAYConfig } from './vnpay.config';

const SECRET = 'TESTSECRET';
const TMN = 'TMN01';
const ALICE = { id: 'u1', role: 'ROLE_USER' } as unknown as User;

beforeAll(() => {
  process.env.VNPAY_HASH_SECRET = SECRET;
  process.env.VNPAY_TMN_CODE = TMN;
});

let lines: string[];
let prevSink: ReturnType<typeof setSecurityLogSink>;
const prevNodeEnv = process.env.NODE_ENV;
beforeEach(() => {
  lines = [];
  prevSink = setSecurityLogSink((l) => lines.push(l));
});
afterEach(() => {
  setSecurityLogSink(prevSink);
  if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = prevNodeEnv;
});
const events = () => lines.map((l) => JSON.parse(l));

function ipnQuery(overrides: Record<string, string> = {}): Record<string, string> {
  const params = {
    vnp_TmnCode: TMN,
    vnp_TxnRef: 'ORDER1',
    vnp_Amount: '20000000',
    vnp_ResponseCode: '00',
    vnp_TransactionStatus: '00',
    vnp_TransactionNo: '14012345',
    vnp_BankCode: 'NCB',
    vnp_PayDate: '20261207153000',
    ...overrides,
  };
  return { ...params, vnp_SecureHash: VNPAYConfig.hmacSHA512(SECRET, buildSignData(params)) };
}

function makeTickets(status: string, n = 2, total = 200000): Ticket[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `t${i}`,
    orderCode: 'ORDER1',
    status,
    finalPrice: total / n,
    user: { id: 'u1' },
    showtime: { startTime: '2099-12-05T19:30:00' },
  })) as unknown as Ticket[];
}

interface ManagerOpts {
  missingTable?: boolean;
  /** runs when the ticket rows are locked (simulates a concurrent transaction that committed first) */
  onLock?: () => void;
  /** answers of the ledger INSERTs: true = a row was inserted, false = ON CONFLICT DO NOTHING */
  inserted?: (table: string) => boolean;
}

function makeManager(tickets: Ticket[], opts: ManagerOpts = {}) {
  const sql: { text: string; params: unknown[] }[] = [];
  const m = {
    query: jest.fn(async (text: string, params: unknown[] = []) => {
      sql.push({ text, params });
      const insert = /^INSERT INTO (payment_transactions|refund_requests)/.exec(text);
      if (insert) {
        if (opts.missingTable) {
          throw new QueryFailedError(text, params, Object.assign(new Error('relation does not exist'), { code: '42P01' }));
        }
        return (opts.inserted?.(insert[1]) ?? true) ? [{ id: 'x' }] : [];
      }
      if (text === LOCK_ORDER_TICKETS_SQL) {
        opts.onLock?.();
        return tickets.map((t) => ({ id: t.id }));
      }
      return [];
    }),
    find: jest.fn(async () => tickets.map((t) => ({ ...t }))),
    save: jest.fn(async (x: unknown) => x),
  };
  const ds = {
    transaction: jest.fn(async (cb: (mgr: typeof m) => unknown) => cb(m)),
    manager: m,
    query: jest.fn(async () => []),
  } as unknown as DataSource;
  const inserts = (table: string) => sql.filter((s) => s.text.startsWith(`INSERT INTO ${table}`));
  return { m, ds, sql, inserts };
}

const booking = (ds: DataSource) =>
  new BookingService(ds, {} as Repository<Showtime>, { findOne: jest.fn(async () => ALICE) } as unknown as Repository<User>);

describe('cancelBooking vs. a concurrent IPN (row lock, OWASP A04)', () => {
  it('locks the order tickets with the same statement as the IPN, before reading them', async () => {
    const { ds, m } = makeManager(makeTickets('PENDING'));
    await booking(ds).cancelBooking('ORDER1', ALICE);
    expect(m.query.mock.calls[0]).toEqual([LOCK_ORDER_TICKETS_SQL, ['ORDER1']]);
    expect(m.query.mock.invocationCallOrder[0]).toBeLessThan(m.find.mock.invocationCallOrder[0]);

    const ipn = makeManager(makeTickets('PENDING'));
    await new PaymentService(ipn.ds, {} as TicketPriceService).processIpn(ipnQuery());
    expect(ipn.m.query.mock.calls[0]).toEqual([LOCK_ORDER_TICKETS_SQL, ['ORDER1']]);
    expect(LOCK_ORDER_TICKETS_SQL).toMatch(/ORDER BY t\.id FOR UPDATE$/);
  });

  it('IPN booked the order while cancel waited for the lock -> decides on BOOKED and queues the refund', async () => {
    const tickets = makeTickets('PENDING');
    // the IPN commits BOOKED while cancelBooking waits on FOR UPDATE; the load after the lock sees it
    const { ds, m, inserts } = makeManager(tickets, { onLock: () => tickets.forEach((t) => (t.status = 'BOOKED')) });
    await booking(ds).cancelBooking('ORDER1', ALICE);
    const saved = m.save.mock.calls[0][0] as Ticket[];
    expect(saved.every((t) => t.status === 'CANCELLED')).toBe(true);
    const [refund] = inserts('refund_requests');
    expect(refund.params.slice(1, 5)).toEqual(['ORDER1', 'u1', 200000, 'USER_CANCELLED']);
    expect(events()).toContainEqual(expect.objectContaining({ event: 'ORDER_CANCELLED', previousStatus: 'BOOKED' }));
  });
});

describe('refund de-duplication (OWASP A08-B2)', () => {
  it('IPN without vnp_TransactionNo: the INSERT relies on ON CONFLICT DO NOTHING (no target) -> replay answers 02', async () => {
    const tickets = makeTickets('EXPIRED');
    const { ds, inserts } = makeManager(tickets, { inserted: (t) => t !== 'payment_transactions' });
    const r = await new PaymentService(ds, {} as TicketPriceService).processIpn(ipnQuery({ vnp_TransactionNo: '0' }));
    expect(r.RspCode).toBe('02');
    const [tx] = inserts('payment_transactions');
    expect(tx.text).toMatch(/ON CONFLICT DO NOTHING RETURNING id$/);
    expect(tx.params[2]).toBeNull();
    expect(inserts('refund_requests')).toHaveLength(0);
    expect(events()).toContainEqual(expect.objectContaining({ event: 'PAYMENT_IPN_REPLAY' }));
  });

  it('a second refund for the same order and reason is DUPLICATE (ON CONFLICT DO NOTHING)', async () => {
    const { m, inserts } = makeManager([], { inserted: () => false });
    const r = await createRefundRequest(m as never, { orderCode: 'ORDER1', userId: 'u1', amount: 1, reason: 'PAID_AFTER_EXPIRY' });
    expect(r).toBe(REFUND_DUPLICATE);
    expect(inserts('refund_requests')[0].text).toMatch(/ON CONFLICT \(order_code, reason, \(COALESCE\(transaction_ref, ''\)\)\) DO NOTHING RETURNING id$/);
    expect(events()).toContainEqual(expect.objectContaining({ event: 'REFUND_DUPLICATE' }));
    expect(events().some((e) => e.event === 'REFUND_REQUESTED')).toBe(false);
  });
});

describe('missing ledger table in production fails closed (OWASP A08-B2)', () => {
  it('IPN: no confirmation, RspCode 99 (VNPay retries), ALERT logged', async () => {
    process.env.NODE_ENV = 'production';
    const tickets = makeTickets('PENDING');
    const { ds, m, sql } = makeManager(tickets, { missingTable: true });
    const r = await new PaymentService(ds, {} as TicketPriceService).processIpn(ipnQuery());
    expect(r).toEqual({ RspCode: '99', Message: 'Unknown error' });
    expect(m.save).not.toHaveBeenCalled();
    expect(sql.map((s) => s.text)).not.toContain('ROLLBACK TO SAVEPOINT ledger_write');
    expect(events()).toContainEqual(
      expect.objectContaining({ event: 'PAYMENT_LEDGER_UNAVAILABLE', level: 'ALERT', failClosed: true }),
    );
  });

  it('cancelling a paid order throws (transaction rolls back) instead of cancelling without a refund', async () => {
    process.env.NODE_ENV = 'production';
    const { ds } = makeManager(makeTickets('BOOKED'), { missingTable: true });
    await expect(booking(ds).cancelBooking('ORDER1', ALICE)).rejects.toBeInstanceOf(LedgerUnavailableError);
  });

  it('outside production the IPN still confirms (savepoint rollback)', async () => {
    process.env.NODE_ENV = 'test';
    const tickets = makeTickets('PENDING');
    const { ds } = makeManager(tickets, { missingTable: true });
    expect((await new PaymentService(ds, {} as TicketPriceService).processIpn(ipnQuery())).RspCode).toBe('00');
  });
});

describe('PENDING clean-up waits for vnp_ExpireDate + grace (OWASP A04)', () => {
  it('expires PENDING tickets only after PENDING_EXPIRY_MINUTES (> payment window)', async () => {
    expect(PAYMENT_EXPIRE_MINUTES).toBe(15);
    expect(PENDING_EXPIRY_MINUTES).toBe(20);
    const query = jest.fn(async (..._args: unknown[]) => [[], 0]);
    jest.useFakeTimers({ now: new Date('2026-12-07T10:00:00') });
    try {
      await new TicketCleanupService({ query } as unknown as DataSource).releaseExpiredTickets();
    } finally {
      jest.useRealTimers();
    }
    const [, params] = query.mock.calls[0] as [string, unknown[]];
    expect(params.slice(0, 2)).toEqual(['EXPIRED', 'PENDING']);
    expect(String(params[2])).toMatch(/^2026-12-07T09:40:00/);
  });
});
