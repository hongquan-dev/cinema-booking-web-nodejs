import type { Request } from 'express';
import type { DataSource } from 'typeorm';
import { setSecurityLogSink } from '../../../common/security-log';
import type { Ticket } from '../../../entities/ticket.entity';
import type { User } from '../../../entities/user.entity';
import type { TicketPriceService } from '../../scheduling/ticket-price/ticket-price.service';
import { PaymentService } from './payment.service';
import { SepayController } from './sepay.controller';
import { SepayService } from './sepay.service';
import { sepaySignature, verifySepaySignature } from './sepay-verify';
import { buildVietQr, crc16 } from './vietqr';

const SECRET = 'sepay-test-secret';
const ACCOUNT = '0123456789';
const ORDER = '261214ABCDEFGH1234';
const ENV = {
  SEPAY_WEBHOOK_SECRET: SECRET,
  SEPAY_ACCOUNT_NUMBER: ACCOUNT,
  SEPAY_ACCOUNT_NAME: 'NGUYEN VAN A',
  SEPAY_CODE_PREFIX: 've',
};

const savedEnv = { ...process.env };
beforeEach(() => Object.assign(process.env, ENV));
afterAll(() => {
  process.env = savedEnv;
});

let lines: string[];
let prevSink: ReturnType<typeof setSecurityLogSink>;
beforeEach(() => {
  lines = [];
  prevSink = setSecurityLogSink((l) => lines.push(l));
});
afterEach(() => setSecurityLogSink(prevSink));
const events = () => lines.map((l) => JSON.parse(l));

/** A webhook body as documented by SePay. */
const webhook = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: 92704,
  gateway: 'MBBank',
  transactionDate: '2026-12-14 11:08:33',
  accountNumber: ACCOUNT,
  subAccount: null,
  code: `VE${ORDER}`,
  content: `VE${ORDER}-CHUYEN TIEN-OQCH0001`,
  transferType: 'in',
  description: 'NGUYEN VAN B chuyen tien',
  transferAmount: 200000,
  accumulated: 0,
  referenceCode: 'FT26349000001',
  ...overrides,
});

function makeTickets(status: string, overrides: Partial<Ticket> = {}): Ticket[] {
  return [1, 2].map((i) => ({
    id: `t${i}`,
    orderCode: ORDER,
    status,
    finalPrice: 100000,
    paymentMethod: 'SEPAY',
    createdAt: '2099-12-01T10:00:00',
    user: { id: 'u1' },
    seat: { seatNumber: `A${i}` },
    showtime: { id: 's1', startTime: '2099-12-05T19:30:00' },
    ...overrides,
  })) as unknown as Ticket[];
}

function makeService(tickets: Ticket[], opts: { replay?: boolean; dbError?: boolean } = {}) {
  const inserts: Record<string, unknown[][]> = { payment_transactions: [], refund_requests: [] };
  const m = {
    query: jest.fn(async (sql: string, params: unknown[] = []) => {
      const table = /^INSERT INTO (\w+)/.exec(sql)?.[1];
      if (table) {
        inserts[table].push(params);
        return opts.replay ? [] : [{ id: 'x' }];
      }
      if (sql.startsWith('SELECT t.id FROM tickets')) {
        if (opts.dbError) throw new Error('connection lost');
        return tickets.map((t) => ({ id: t.id }));
      }
      return [];
    }),
    find: jest.fn(async () => tickets),
    save: jest.fn(async (x: unknown) => x),
  };
  const ds = {
    transaction: jest.fn(async (cb: (mgr: typeof m) => unknown) => cb(m)),
    manager: m,
  } as unknown as DataSource;
  return { svc: new SepayService(ds), ds, m, inserts };
}

/** [amount, reason, transaction_ref] of the queued refunds */
const refunds = (inserts: Record<string, unknown[][]>) => inserts.refund_requests.map((p) => [p[3], p[4], p[6]]);

describe('VietQR payload', () => {
  it('computes CRC-16/CCITT-FALSE (standard check value)', () => {
    expect(crc16('123456789')).toBe('29B1');
  });

  it('is the same payload as the QR image of SePay (vietqr.app/img) for the same transfer', () => {
    expect(buildVietQr({ bankBin: '970422', accountNumber: ACCOUNT, amount: 200000, content: `VE${ORDER}` })).toBe(
      '00020101021238540010A00000072701240006970422011001234567890208QRIBFTTA530370454062000005802VN' +
        '62240820VE261214ABCDEFGH12346304AD0D',
    );
  });

  it('refuses values a bank would alter or reject', () => {
    const ok = { bankBin: '970422', accountNumber: ACCOUNT, amount: 1000, content: 'VE1' };
    expect(() => buildVietQr({ ...ok, amount: 0 })).toThrow(/amount/);
    expect(() => buildVietQr({ ...ok, amount: 10.5 })).toThrow(/amount/);
    expect(() => buildVietQr({ ...ok, content: 'vé xem phim' })).toThrow(/content/);
    expect(() => buildVietQr({ ...ok, accountNumber: '' })).toThrow(/account/);
  });
});

describe('verifySepaySignature', () => {
  const rawBody = Buffer.from('{"id":1}');
  const now = 1_800_000_000_000;
  const timestamp = String(now / 1000);
  const signature = sepaySignature(SECRET, timestamp, rawBody);

  it('accepts "sha256=" + HMAC-SHA256("<timestamp>.<raw body>")', () => {
    expect(signature).toMatch(/^sha256=[0-9a-f]{64}$/);
    expect(verifySepaySignature({ signature, timestamp, rawBody }, SECRET, now)).toBe(true);
  });

  it.each([
    ['a modified body', { rawBody: Buffer.from('{"id":2}') }],
    ['another timestamp', { timestamp: String(now / 1000 + 1) }],
    ['no signature', { signature: undefined }],
    ['no timestamp', { timestamp: undefined }],
    ['no raw body', { rawBody: undefined }],
  ])('refuses %s', (_name, change) => {
    expect(verifySepaySignature({ signature, timestamp, rawBody, ...change }, SECRET, now)).toBe(false);
  });

  it('refuses an old webhook, another secret and an unset secret', () => {
    expect(verifySepaySignature({ signature, timestamp, rawBody }, SECRET, now + 301_000)).toBe(false);
    expect(verifySepaySignature({ signature, timestamp, rawBody }, 'other', now)).toBe(false);
    const unsigned = sepaySignature('', timestamp, rawBody);
    expect(verifySepaySignature({ signature: unsigned, timestamp, rawBody }, '', now)).toBe(false);
  });
});

describe('order code of a transfer', () => {
  it.each([
    ['the code SePay recognized', { code: `VE${ORDER}`, content: '' }],
    ['the content when SePay recognized none', { code: null, content: `MBVCB.123.VE${ORDER}.CT tu 999` }],
    ['lower case content', { code: null, content: `ve${ORDER.toLowerCase()} chuyen tien` }],
    ['content with spaces added by the bank', { code: null, content: `VE261214 ABCDEF GH1234` }],
  ])('reads %s', (_name, body) => {
    expect(SepayService.orderCodeOf(body)).toBe(ORDER);
  });

  it('finds none in an unrelated transfer', () => {
    expect(SepayService.orderCodeOf({ code: null, content: 'tra tien com trua' })).toBeNull();
    expect(SepayService.orderCodeOf({ code: 'VE261214ABC', content: 'VE261214ABC' })).toBeNull();
  });
});

describe('SepayService.processWebhook', () => {
  it('books a PENDING order paid in full and records the transfer', async () => {
    const tickets = makeTickets('PENDING');
    const { svc, m, inserts } = makeService(tickets);
    expect(await svc.processWebhook(webhook())).toBe(true);
    expect(tickets.map((t) => t.status)).toEqual(['BOOKED', 'BOOKED']);
    expect(m.save).toHaveBeenCalledTimes(1);
    expect(inserts.payment_transactions[0].slice(1, 8)).toEqual([
      ORDER,
      92704,
      200000,
      'MBBank',
      '2026-12-14T11:08:33',
      'FT26349000001',
      'CONFIRMED',
    ]);
    expect(refunds(inserts)).toEqual([]);
    expect(events()).toContainEqual(expect.objectContaining({ event: 'PAYMENT_CONFIRMED', orderCode: ORDER }));
  });

  it('a webhook sent again (same SePay id) changes nothing', async () => {
    const tickets = makeTickets('BOOKED');
    const { svc, m, inserts } = makeService(tickets, { replay: true });
    expect(await svc.processWebhook(webhook())).toBe(true);
    expect(m.save).not.toHaveBeenCalled();
    expect(refunds(inserts)).toEqual([]);
    expect(events()).toContainEqual(expect.objectContaining({ event: 'PAYMENT_IPN_REPLAY' }));
  });

  it('too little money: the order stays PENDING and the transfer is queued for refund', async () => {
    const tickets = makeTickets('PENDING');
    const { svc, m, inserts } = makeService(tickets);
    expect(await svc.processWebhook(webhook({ transferAmount: 199999 }))).toBe(true);
    expect(tickets[0].status).toBe('PENDING');
    expect(m.save).not.toHaveBeenCalled();
    expect(refunds(inserts)).toEqual([[199999, 'UNDERPAID', 'SEPAY-92704']]);
  });

  it('too much money: the order is booked and only the excess is queued for refund', async () => {
    const tickets = makeTickets('PENDING');
    const { svc, inserts } = makeService(tickets);
    await svc.processWebhook(webhook({ transferAmount: 250000 }));
    expect(tickets[0].status).toBe('BOOKED');
    expect(refunds(inserts)).toEqual([[50000, 'OVERPAID', 'SEPAY-92704']]);
  });

  it.each([
    ['BOOKED', 'DUPLICATE_PAYMENT'],
    ['EXPIRED', 'PAID_AFTER_EXPIRY'],
    ['CANCELLED', 'PAID_AFTER_CANCELLATION'],
  ])('a transfer for a %s order is refunded (%s), never applied', async (status, reason) => {
    const tickets = makeTickets(status);
    const { svc, m, inserts } = makeService(tickets);
    expect(await svc.processWebhook(webhook())).toBe(true);
    expect(tickets[0].status).toBe(status);
    expect(m.save).not.toHaveBeenCalled();
    expect(inserts.payment_transactions[0][7]).toBe('NEEDS_REFUND');
    expect(refunds(inserts)).toEqual([[200000, reason, 'SEPAY-92704']]);
  });

  it.each([
    ['outgoing transfers', { transferType: 'out' }],
    ['transfers without an order code', { code: null, content: 'tra tien com trua' }],
  ])('acknowledges %s without touching the database or logging the content', async (_name, change) => {
    const { svc, ds } = makeService(makeTickets('PENDING'));
    expect(await svc.processWebhook(webhook(change))).toBe(true);
    expect(ds.transaction).not.toHaveBeenCalled();
    expect(lines.join()).not.toMatch(/com trua|NGUYEN VAN B/);
  });

  it('refuses a transfer to another account, accepts one to the virtual account', async () => {
    const other = makeService(makeTickets('PENDING'));
    expect(await other.svc.processWebhook(webhook({ accountNumber: '999' }))).toBe(false);
    expect(other.ds.transaction).not.toHaveBeenCalled();

    const tickets = makeTickets('PENDING');
    expect(await makeService(tickets).svc.processWebhook(webhook({ accountNumber: '999', subAccount: ACCOUNT }))).toBe(true);
    expect(tickets[0].status).toBe('BOOKED');
  });

  it.each([{ id: undefined }, { transferAmount: -5 }, { transferAmount: 'abc' }])('refuses a malformed body %j', async (change) => {
    const { svc, ds } = makeService(makeTickets('PENDING'));
    expect(await svc.processWebhook(webhook(change))).toBe(false);
    expect(ds.transaction).not.toHaveBeenCalled();
  });
});

describe('POST /api/payment/sepay-webhook', () => {
  function request(body: unknown, secret = SECRET) {
    const rawBody = Buffer.from(JSON.stringify(body));
    const timestamp = String(Math.floor(Date.now() / 1000));
    const headers = { 'x-sepay-signature': sepaySignature(secret, timestamp, rawBody), 'x-sepay-timestamp': timestamp };
    return { headers, rawBody, body } as unknown as Request;
  }

  it('answers 200 {"success": true} to a valid webhook', async () => {
    const { svc } = makeService(makeTickets('PENDING'));
    const res = await new SepayController(svc).webhook(request(webhook()));
    expect([res.statusCode, res.body]).toEqual([200, { success: true }]);
  });

  it('answers 401 to a bad signature and changes nothing', async () => {
    const { svc, ds } = makeService(makeTickets('PENDING'));
    const res = await new SepayController(svc).webhook(request(webhook(), 'forged'));
    expect([res.statusCode, res.body]).toEqual([401, { success: false }]);
    expect(ds.transaction).not.toHaveBeenCalled();
    expect(events()).toContainEqual(expect.objectContaining({ event: 'PAYMENT_SIGNATURE_INVALID', source: 'sepay' }));
  });

  it('answers 500 on a database error, so that SePay sends the webhook again', async () => {
    const { svc } = makeService(makeTickets('PENDING'), { dbError: true });
    const res = await new SepayController(svc).webhook(request(webhook()));
    expect([res.statusCode, res.body]).toEqual([500, { success: false }]);
  });
});

describe('paying an order by transfer', () => {
  const me = { id: 'u1', role: 'ROLE_USER' } as unknown as User;
  const expressRequest = { rawHeaders: [], socket: { remoteAddress: '127.0.0.1' } } as unknown as Request;

  beforeEach(() => jest.useFakeTimers().setSystemTime(new Date(2099, 11, 1, 10, 5, 0)));
  afterEach(() => jest.useRealTimers());

  it('GET sepay/:orderCode gives the owner the QR code of a PENDING order', async () => {
    const order = await makeService(makeTickets('PENDING')).svc.getOrder(ORDER, me);
    expect(order).toMatchObject({ status: 'PENDING', payable: true, paymentExpiresAt: '2099-12-01T10:15:00' });
    expect(order?.transfer).toEqual({
      qrContent: buildVietQr({ bankBin: '970422', accountNumber: ACCOUNT, amount: 200000, content: `VE${ORDER}` }),
      bankName: 'MBBank',
      accountNumber: ACCOUNT,
      accountName: 'NGUYEN VAN A',
      content: `VE${ORDER}`,
      amount: 200000,
    });
  });

  it('gives no QR code once the order is paid, expired, or a VNPay order; nothing to another user', async () => {
    expect(await makeService(makeTickets('BOOKED')).svc.getOrder(ORDER, me)).toMatchObject({ status: 'BOOKED', payable: false, transfer: null });
    const late = makeTickets('PENDING', { createdAt: '2099-12-01T09:40:00' });
    expect(await makeService(late).svc.getOrder(ORDER, me)).toMatchObject({ status: 'PENDING', payable: false, transfer: null });
    const vnpay = makeTickets('PENDING', { paymentMethod: null });
    expect(await makeService(vnpay).svc.getOrder(ORDER, me)).toMatchObject({ paymentMethod: 'VNPAY', transfer: null });
    expect(await makeService(makeTickets('PENDING')).svc.getOrder(ORDER, { id: 'u2' } as User)).toBeNull();
    expect(await makeService([]).svc.getOrder(ORDER, me)).toBeNull();
  });

  it('resumes a SEPAY order with its order code instead of a VNPay URL', async () => {
    const { ds } = makeService(makeTickets('PENDING'));
    const start = await new PaymentService(ds, {} as TicketPriceService).resumePaymentUrl(ORDER, me, expressRequest);
    expect(start).toEqual({ orderCode: ORDER, paymentMethod: 'SEPAY', paymentUrl: null });
  });

  it('refuses to create a SEPAY order while SePay is not configured, before touching the database', async () => {
    process.env.SEPAY_WEBHOOK_SECRET = '';
    const { ds } = makeService([]);
    const dto = { showtimeId: 's1', seatIds: ['a'], paymentMethod: 'SEPAY' as const };
    await expect(new PaymentService(ds, {} as TicketPriceService).createPaymentUrl(dto, me, expressRequest)).rejects.toThrow(
      /not available/,
    );
    expect(ds.transaction).not.toHaveBeenCalled();
  });
});
