import type { Request } from 'express';
import { type DataSource, QueryFailedError, type Repository } from 'typeorm';
import { setSecurityLogSink } from '../../../common/security-log';
import type { RefundRequest } from '../../../entities/refund-request.entity';
import type { Showtime } from '../../../entities/showtime.entity';
import type { Ticket } from '../../../entities/ticket.entity';
import type { User } from '../../../entities/user.entity';
import type { TicketPriceService } from '../../scheduling/ticket-price/ticket-price.service';
import { BookingService } from '../booking/booking.service';
import { AdminRefundController } from './admin-refund.controller';
import { PaymentController } from './payment.controller';
import { PaymentForbiddenError, PaymentService } from './payment.service';
import { isUndefinedTable, vnpPayDate, vnpTransactionNo } from './payment-ledger';
import { RefundService } from './refund.service';
import { buildSignData } from './vnpay-verify';
import { VNPAYConfig } from './vnpay.config';

const SECRET = 'TESTSECRET';
const TMN = 'TMN01';
const SHOWTIME_ID = '11111111-1111-4111-8111-111111111111';
const SEAT_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const REFUND_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

beforeAll(() => {
  process.env.VNPAY_HASH_SECRET = SECRET;
  process.env.VNPAY_TMN_CODE = TMN;
});

let lines: string[];
let prevSink: ReturnType<typeof setSecurityLogSink>;
beforeEach(() => {
  lines = [];
  prevSink = setSecurityLogSink((l) => lines.push(l));
});
afterEach(() => setSecurityLogSink(prevSink));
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

function makeTickets(status: string, n = 2, total = 200000, userId = 'u1'): Ticket[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `t${i}`,
    orderCode: 'ORDER1',
    status,
    finalPrice: total / n,
    user: { id: userId },
    showtime: { startTime: '2099-12-05T19:30:00' },
  })) as unknown as Ticket[];
}

/** EntityManager mock answering by SQL text; records every statement. */
function makeManager(tickets: Ticket[], opts: { replay?: boolean; missingTable?: boolean } = {}) {
  const sql: { text: string; params: unknown[] }[] = [];
  const m = {
    query: jest.fn(async (text: string, params: unknown[] = []) => {
      sql.push({ text, params });
      if (/^INSERT INTO (payment_transactions|refund_requests)/.test(text)) {
        if (opts.missingTable) {
          throw new QueryFailedError(text, params, Object.assign(new Error('relation does not exist'), { code: '42P01' }));
        }
        return text.startsWith('INSERT INTO payment_transactions') && opts.replay ? [] : [{ id: 'x' }];
      }
      if (text.startsWith('SELECT t.id FROM tickets')) return tickets.map((t) => ({ id: t.id }));
      return [];
    }),
    find: jest.fn(async () => tickets),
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

describe('POST /api/payment/create-url guards (OWASP A01-12/A06-10, A07-6)', () => {
  const request = { rawHeaders: [], socket: { remoteAddress: '127.0.0.1' } } as unknown as Request;
  const body = { showtimeId: SHOWTIME_ID, seatIds: [SEAT_A] };

  function makeController() {
    const ds = { transaction: jest.fn() } as unknown as DataSource;
    return { controller: new PaymentController(new PaymentService(ds, {} as TicketPriceService)), ds };
  }

  it('refuses an admin account with 403 before touching the database', async () => {
    const { controller, ds } = makeController();
    const admin = { id: 'a1', role: 'ROLE_ADMIN', isVerified: true } as unknown as User;
    const res = await controller.createPaymentUrl(body, admin, request);
    expect(res.statusCode).toBe(403);
    expect(res.body).toEqual({ message: 'Administrator accounts cannot book tickets', code: 'ADMIN_CANNOT_BOOK' });
    expect(ds.transaction).not.toHaveBeenCalled();
    expect(events()).toContainEqual(expect.objectContaining({ event: 'PAYMENT_REFUSED', reason: 'ADMIN_CANNOT_BOOK' }));
  });

  it('refuses a user whose email is not verified with 403 {message: "Email not verified"}', async () => {
    const { controller, ds } = makeController();
    const user = { id: 'u1', role: 'ROLE_USER', isVerified: false } as unknown as User;
    const res = await controller.createPaymentUrl(body, user, request);
    expect(res.statusCode).toBe(403);
    expect(res.body).toEqual({ message: 'Email not verified', code: 'EMAIL_NOT_VERIFIED' });
    expect(ds.transaction).not.toHaveBeenCalled();
  });

  it('lets a verified user through the guard', () => {
    expect(() => PaymentService.assertMayBook({ id: 'u1', role: 'ROLE_USER', isVerified: true } as User)).not.toThrow();
    expect(() => PaymentService.assertMayBook({ id: 'u1', role: 'ROLE_USER' } as User)).toThrow(PaymentForbiddenError);
  });
});

describe('IPN payment ledger (OWASP A08-B2)', () => {
  it('records a signature-valid IPN as CONFIRMED in the same transaction as the booking', async () => {
    const tickets = makeTickets('PENDING');
    const { ds, inserts, sql } = makeManager(tickets);
    const svc = new PaymentService(ds, {} as TicketPriceService);
    expect(await svc.processIpn(ipnQuery())).toEqual({ RspCode: '00', Message: 'Confirm Success' });
    expect(tickets.every((t) => t.status === 'BOOKED')).toBe(true);
    const [tx] = inserts('payment_transactions');
    expect(tx.params.slice(1, 9)).toEqual(['ORDER1', '14012345', 200000, '00', '00', 'NCB', '2026-12-07T15:30:00', 'CONFIRMED']);
    expect(sql.map((s) => s.text)).toEqual(expect.arrayContaining(['SAVEPOINT ledger_write', 'RELEASE SAVEPOINT ledger_write']));
    expect(ds.transaction).toHaveBeenCalledTimes(1);
  });

  it('a replayed vnp_TransactionNo answers 02 and changes nothing', async () => {
    const tickets = makeTickets('PENDING');
    const { ds, m, inserts } = makeManager(tickets, { replay: true });
    const svc = new PaymentService(ds, {} as TicketPriceService);
    expect(await svc.processIpn(ipnQuery())).toEqual({ RspCode: '02', Message: 'Order already confirmed' });
    expect(m.save).not.toHaveBeenCalled();
    expect(tickets[0].status).toBe('PENDING');
    expect(inserts('refund_requests')).toHaveLength(0);
    expect(events()).toContainEqual(expect.objectContaining({ event: 'PAYMENT_IPN_REPLAY' }));
  });

  it('does not record IPNs with a bad signature or a wrong amount', async () => {
    const { ds, inserts } = makeManager(makeTickets('PENDING'));
    const svc = new PaymentService(ds, {} as TicketPriceService);
    expect((await svc.processIpn({ ...ipnQuery(), vnp_Amount: '1' })).RspCode).toBe('97');
    expect((await svc.processIpn(ipnQuery({ vnp_Amount: '100' }))).RspCode).toBe('04');
    expect(inserts('payment_transactions')).toHaveLength(0);
  });

  it('a payment for an EXPIRED order is recorded NEEDS_REFUND and queues a PAID_AFTER_EXPIRY refund', async () => {
    const tickets = makeTickets('EXPIRED');
    const { ds, m, inserts } = makeManager(tickets);
    const svc = new PaymentService(ds, {} as TicketPriceService);
    expect((await svc.processIpn(ipnQuery())).RspCode).toBe('02');
    expect(m.save).not.toHaveBeenCalled();
    expect(tickets[0].status).toBe('EXPIRED');
    expect(inserts('payment_transactions')[0].params[8]).toBe('NEEDS_REFUND');
    const [refund] = inserts('refund_requests');
    expect(refund.params.slice(1, 5)).toEqual(['ORDER1', 'u1', 200000, 'PAID_AFTER_EXPIRY']);
  });

  it('a payment for a CANCELLED order queues a PAID_AFTER_CANCELLATION refund; a failed one does not', async () => {
    const paid = makeManager(makeTickets('CANCELLED'));
    await new PaymentService(paid.ds, {} as TicketPriceService).processIpn(ipnQuery());
    expect(paid.inserts('refund_requests')[0].params[4]).toBe('PAID_AFTER_CANCELLATION');

    const failed = makeManager(makeTickets('CANCELLED'));
    await new PaymentService(failed.ds, {} as TicketPriceService).processIpn(
      ipnQuery({ vnp_ResponseCode: '24', vnp_TransactionStatus: '02' }),
    );
    expect(failed.inserts('payment_transactions')[0].params[8]).toBe('IGNORED');
    expect(failed.inserts('refund_requests')).toHaveLength(0);
  });

  it('a missing table (42P01, migration 004 not applied) does not block the confirmation', async () => {
    const tickets = makeTickets('PENDING');
    const { ds, sql } = makeManager(tickets, { missingTable: true });
    const svc = new PaymentService(ds, {} as TicketPriceService);
    expect(await svc.processIpn(ipnQuery())).toEqual({ RspCode: '00', Message: 'Confirm Success' });
    expect(tickets.every((t) => t.status === 'BOOKED')).toBe(true);
    expect(sql.map((s) => s.text)).toContain('ROLLBACK TO SAVEPOINT ledger_write');
    expect(events()).toContainEqual(
      expect.objectContaining({ event: 'PAYMENT_LEDGER_UNAVAILABLE', level: 'ALERT', table: 'payment_transactions' }),
    );
  });

  it('other database errors still abort the IPN (99, VNPay retries)', async () => {
    const tickets = makeTickets('PENDING');
    const { ds, m } = makeManager(tickets);
    m.query.mockImplementation(async (text: string) => {
      if (text.startsWith('INSERT INTO payment_transactions')) throw new Error('connection lost');
      return text.startsWith('SELECT t.id') ? tickets.map((t) => ({ id: t.id })) : [];
    });
    expect((await new PaymentService(ds, {} as TicketPriceService).processIpn(ipnQuery())).RspCode).toBe('99');
  });

  it('helpers: pay date, transaction number, undefined table', () => {
    expect(vnpPayDate('20261207153000')).toBe('2026-12-07T15:30:00');
    expect(vnpPayDate('2026-12-07')).toBeNull();
    expect(vnpTransactionNo('0')).toBeNull();
    expect(vnpTransactionNo(undefined)).toBeNull();
    expect(vnpTransactionNo('14012345')).toBe('14012345');
    expect(isUndefinedTable({ code: '42P01' })).toBe(true);
    expect(isUndefinedTable(new Error('x'))).toBe(false);
  });
});

describe('cancelling a paid order queues a refund (OWASP A06-7)', () => {
  const ALICE = { id: 'u1', role: 'ROLE_USER' } as unknown as User;
  const ADMIN = { id: 'a1', role: 'ROLE_ADMIN' } as unknown as User;
  const makeBooking = (tickets: Ticket[], opts: { missingTable?: boolean } = {}) => {
    const mgr = makeManager(tickets, opts);
    const userRepository = { findOne: jest.fn(async () => ALICE) } as unknown as Repository<User>;
    return { ...mgr, svc: new BookingService(mgr.ds, {} as Repository<Showtime>, userRepository) };
  };

  it('owner cancels a BOOKED order -> USER_CANCELLED refund of the paid amount', async () => {
    const { svc, inserts } = makeBooking(makeTickets('BOOKED'));
    await svc.cancelBooking('ORDER1', ALICE);
    const [refund] = inserts('refund_requests');
    expect(refund.params.slice(1, 5)).toEqual(['ORDER1', 'u1', 200000, 'USER_CANCELLED']);
    expect(events()).toContainEqual(expect.objectContaining({ event: 'REFUND_REQUESTED', ownerId: 'u1' }));
  });

  it('admin cancels -> ADMIN_CANCELLED; an unpaid PENDING order creates no refund', async () => {
    const booked = makeBooking(makeTickets('BOOKED'));
    await booked.svc.cancelBooking('ORDER1', ADMIN);
    expect(booked.inserts('refund_requests')[0].params[4]).toBe('ADMIN_CANCELLED');

    const pending = makeBooking(makeTickets('PENDING'));
    await pending.svc.cancelBooking('ORDER1', ALICE);
    expect(pending.inserts('refund_requests')).toHaveLength(0);
  });

  it('a missing refund_requests table does not block the cancellation', async () => {
    const tickets = makeTickets('BOOKED');
    const { svc, m } = makeBooking(tickets, { missingTable: true });
    await expect(svc.cancelBooking('ORDER1', ALICE)).resolves.toBeUndefined();
    expect(m.save).toHaveBeenCalled();
    expect(tickets.every((t) => t.status === 'CANCELLED')).toBe(true);
    expect(events()).toContainEqual(expect.objectContaining({ event: 'PAYMENT_LEDGER_UNAVAILABLE', level: 'ALERT' }));
  });
});

describe('GET/PUT /api/admin/refunds', () => {
  const ADMIN = { id: 'a1', role: 'ROLE_ADMIN' } as unknown as User;
  function makeController(refund: Partial<RefundRequest> | null) {
    const rows = refund ? [refund as RefundRequest] : [];
    const m = {
      query: jest.fn(async (_sql: string, _params?: unknown[]) => (refund ? [{ id: REFUND_ID }] : [])),
      findOne: jest.fn(async () => refund),
      save: jest.fn(async (r: unknown) => r),
      findAndCount: jest.fn(async () => [rows, rows.length]),
    };
    const ds = {
      transaction: jest.fn(async (cb: (mgr: typeof m) => unknown) => cb(m)),
      manager: m,
    } as unknown as DataSource;
    return { controller: new AdminRefundController(new RefundService(ds)), m };
  }

  it('lists by status, newest first, paged', async () => {
    const { controller, m } = makeController({ id: REFUND_ID, status: 'PENDING' });
    const res = await controller.list('PENDING', 2, 10);
    expect(res.statusCode).toBe(200);
    expect(m.findAndCount).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ where: { status: 'PENDING' }, skip: 10, take: 10, order: { createdAt: 'DESC', id: 'ASC' } }),
    );
    expect((res.body as unknown as { data: { totalElements: number } }).data.totalElements).toBe(1);
    expect((await controller.list(null, 1, 500)).statusCode).toBe(400);
  });

  it('marks a PENDING request REFUNDED with processed_by from the JWT', async () => {
    const refund = { id: REFUND_ID, orderCode: 'ORDER1', status: 'PENDING', amount: 200000 } as Partial<RefundRequest>;
    const { controller, m } = makeController(refund);
    const res = await controller.process(REFUND_ID, { status: 'REFUNDED', processedBy: 'someone-else' }, ADMIN);
    expect(res.statusCode).toBe(200);
    expect(refund).toMatchObject({ status: 'REFUNDED', processedBy: 'a1' });
    expect(refund.processedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(m.query.mock.calls[0][0]).toMatch(/FOR UPDATE/);
    expect(events()).toContainEqual(expect.objectContaining({ event: 'REFUND_PROCESSED', status: 'REFUNDED' }));
  });

  it('refuses a second processing (400), an unknown id (404) and a bad status (400)', async () => {
    const done = makeController({ id: REFUND_ID, status: 'REJECTED' });
    expect((await done.controller.process(REFUND_ID, { status: 'REFUNDED' }, ADMIN)).statusCode).toBe(400);
    expect(done.m.save).not.toHaveBeenCalled();

    const missing = makeController(null);
    expect((await missing.controller.process(REFUND_ID, { status: 'REFUNDED' }, ADMIN)).statusCode).toBe(404);

    const pending = makeController({ id: REFUND_ID, status: 'PENDING' });
    expect((await pending.controller.process(REFUND_ID, { status: 'PENDING' }, ADMIN)).statusCode).toBe(400);
    expect((await pending.controller.process(REFUND_ID, {}, ADMIN)).statusCode).toBe(400);
    expect(pending.m.save).not.toHaveBeenCalled();
  });
});
