import type { Request } from 'express';
import { type DataSource, QueryFailedError } from 'typeorm';
import type { Seat } from '../../../entities/seat.entity';
import type { Showtime } from '../../../entities/showtime.entity';
import type { Ticket } from '../../../entities/ticket.entity';
import type { User } from '../../../entities/user.entity';
import type { TicketPriceService } from '../../scheduling/ticket-price/ticket-price.service';
import { type CreatePaymentDto, MAX_SEATS_PER_ORDER, validateCreatePayment } from './dto/create-payment.dto';
import { PaymentService, PendingOrderExistsError } from './payment.service';
import { ValidationError } from '../../../common/validation';
import { buildSignData, verifyVnpaySignature } from './vnpay-verify';
import { VNPAYConfig } from './vnpay.config';

const SECRET = 'TESTSECRET';
const TMN = 'TMN01';

beforeAll(() => {
  process.env.VNPAY_HASH_SECRET = SECRET;
  process.env.VNPAY_TMN_CODE = TMN;
  process.env.VNPAY_URL = 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html';
  process.env.VNPAY_RETURN_URL = 'http://localhost:5173/payment-result';
});

function sign(params: Record<string, string>): Record<string, string> {
  return { ...params, vnp_SecureHash: VNPAYConfig.hmacSHA512(SECRET, buildSignData(params)) };
}

function ipnQuery(overrides: Record<string, string> = {}): Record<string, string> {
  return sign({
    vnp_TmnCode: TMN,
    vnp_TxnRef: 'ORDER1',
    vnp_Amount: '20000000', // 200,000 VND
    vnp_ResponseCode: '00',
    vnp_TransactionStatus: '00',
    vnp_TransactionNo: '123',
    vnp_OrderInfo: 'Thanh toan ve xem phim cho don hang: ORDER1',
    ...overrides,
  });
}

function makeTickets(status: string, n = 2, total = 200000, userId = 'u1'): Ticket[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `t${i}`,
    orderCode: 'ORDER1',
    status,
    finalPrice: total / n,
    user: { id: userId },
  })) as unknown as Ticket[];
}

function makeService(tickets: Ticket[]) {
  const save = jest.fn(async (x: unknown) => x);
  const m = {
    query: jest.fn(async () => tickets.map((t) => ({ id: t.id }))),
    find: jest.fn(async () => tickets),
    save,
  };
  const ds = {
    transaction: jest.fn(async (cb: (mgr: typeof m) => unknown) => cb(m)),
    manager: { find: jest.fn(async () => tickets) },
  } as unknown as DataSource;
  return { svc: new PaymentService(ds, {} as TicketPriceService), save };
}

describe('verifyVnpaySignature', () => {
  it('accepts a correctly signed query', () => {
    expect(verifyVnpaySignature(ipnQuery(), SECRET)).toBe(true);
  });
  it('rejects a tampered value', () => {
    expect(verifyVnpaySignature({ ...ipnQuery(), vnp_Amount: '100' }, SECRET)).toBe(false);
  });
  it('rejects missing hash and non-string params', () => {
    const { vnp_SecureHash: _h, ...unsigned } = ipnQuery();
    expect(verifyVnpaySignature(unsigned, SECRET)).toBe(false);
    expect(verifyVnpaySignature({ ...ipnQuery(), vnp_TxnRef: ['a', 'b'] }, SECRET)).toBe(false);
  });
});

describe('PaymentService.processIpn', () => {
  it('confirms a PENDING order with valid signature and amount', async () => {
    const tickets = makeTickets('PENDING');
    const { svc, save } = makeService(tickets);
    await expect(svc.processIpn(ipnQuery())).resolves.toEqual({ RspCode: '00', Message: 'Confirm Success' });
    expect(save).toHaveBeenCalled();
    expect(tickets.every((t) => t.status === 'BOOKED')).toBe(true);
  });

  it('cancels a PENDING order when payment failed', async () => {
    const tickets = makeTickets('PENDING');
    const { svc } = makeService(tickets);
    const r = await svc.processIpn(ipnQuery({ vnp_ResponseCode: '24', vnp_TransactionStatus: '02' }));
    expect(r.RspCode).toBe('00');
    expect(tickets.every((t) => t.status === 'CANCELLED')).toBe(true);
  });

  it('returns 97 on a tampered signature and writes nothing', async () => {
    const tickets = makeTickets('PENDING');
    const { svc, save } = makeService(tickets);
    const r = await svc.processIpn({ ...ipnQuery(), vnp_ResponseCode: '00', vnp_Amount: '100' });
    expect(r.RspCode).toBe('97');
    expect(save).not.toHaveBeenCalled();
    expect(tickets[0].status).toBe('PENDING');
  });

  it('returns 99 for another merchant', async () => {
    const { svc } = makeService(makeTickets('PENDING'));
    expect((await svc.processIpn(ipnQuery({ vnp_TmnCode: 'OTHER' }))).RspCode).toBe('99');
  });

  it('returns 04 when the amount does not match', async () => {
    const tickets = makeTickets('PENDING');
    const { svc, save } = makeService(tickets);
    expect((await svc.processIpn(ipnQuery({ vnp_Amount: '100' }))).RspCode).toBe('04');
    expect(save).not.toHaveBeenCalled();
  });

  it('returns 01 when the order does not exist', async () => {
    const { svc } = makeService([]);
    expect((await svc.processIpn(ipnQuery())).RspCode).toBe('01');
  });

  it('is idempotent: a replayed IPN on a BOOKED order returns 02 without writing', async () => {
    const tickets = makeTickets('BOOKED');
    const { svc, save } = makeService(tickets);
    expect((await svc.processIpn(ipnQuery())).RspCode).toBe('02');
    expect(save).not.toHaveBeenCalled();
  });

  it('never revives an EXPIRED order', async () => {
    const tickets = makeTickets('EXPIRED');
    const { svc, save } = makeService(tickets);
    expect((await svc.processIpn(ipnQuery())).RspCode).toBe('02');
    expect(save).not.toHaveBeenCalled();
    expect(tickets[0].status).toBe('EXPIRED');
  });
});

describe('PaymentService.processReturn', () => {
  const owner = { id: 'u1', role: 'ROLE_USER' } as unknown as User;
  const other = { id: 'u2', role: 'ROLE_USER' } as unknown as User;

  it('rejects a bad signature', async () => {
    const { svc } = makeService(makeTickets('BOOKED'));
    const r = await svc.processReturn({ ...ipnQuery(), vnp_TxnRef: 'X' }, owner);
    expect(r.status).toBe('INVALID_SIGNATURE');
  });

  it('reports SUCCESS for a BOOKED order and FAILED for a cancelled one, without writing', async () => {
    const booked = makeService(makeTickets('BOOKED'));
    expect((await booked.svc.processReturn(ipnQuery(), owner)).status).toBe('SUCCESS');
    expect(booked.save).not.toHaveBeenCalled();
    const failed = makeService(makeTickets('CANCELLED'));
    expect((await failed.svc.processReturn(ipnQuery({ vnp_ResponseCode: '24' }), owner)).status).toBe('FAILED');
    expect(failed.save).not.toHaveBeenCalled();
  });

  it('confirms a PENDING order from a successful signed result (no IPN needed)', async () => {
    const tickets = makeTickets('PENDING');
    const { svc, save } = makeService(tickets);
    expect((await svc.processReturn(ipnQuery(), owner)).status).toBe('SUCCESS');
    expect(save).toHaveBeenCalled();
    expect(tickets.every((t) => t.status === 'BOOKED')).toBe(true);
  });

  it('leaves a PENDING order untouched for a failed/cancelled payment (resume or cancel later)', async () => {
    const tickets = makeTickets('PENDING');
    const { svc, save } = makeService(tickets);
    await svc.processReturn(ipnQuery({ vnp_ResponseCode: '24', vnp_TransactionStatus: '02' }), owner);
    expect(save).not.toHaveBeenCalled();
    expect(tickets.every((t) => t.status === 'PENDING')).toBe(true);
  });

  it('never confirms with a tampered amount or for another user', async () => {
    const tampered = makeTickets('PENDING');
    const t = makeService(tampered);
    expect((await t.svc.processReturn({ ...ipnQuery(), vnp_Amount: '100' }, owner)).status).toBe('INVALID_SIGNATURE');
    expect(t.save).not.toHaveBeenCalled();
    const wrongAmount = makeService(makeTickets('PENDING'));
    await wrongAmount.svc.processReturn(ipnQuery({ vnp_Amount: '100' }), owner);
    expect(wrongAmount.save).not.toHaveBeenCalled();
    const notMine = makeService(makeTickets('PENDING'));
    expect((await notMine.svc.processReturn(ipnQuery(), other)).status).toBe('NOT_FOUND');
    expect(notMine.save).not.toHaveBeenCalled();
  });

  it("hides another user's order", async () => {
    const { svc } = makeService(makeTickets('BOOKED'));
    expect((await svc.processReturn(ipnQuery(), other)).status).toBe('NOT_FOUND');
  });
});

const SHOWTIME_ID = '11111111-1111-4111-8111-111111111111';
const SEAT_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const SEAT_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const SEAT_C = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

describe('validateCreatePayment (OWASP A06-1, A06-3)', () => {
  it('keeps only showtimeId/seatIds and drops client userId/totalPrice', () => {
    const dto = validateCreatePayment({ showtimeId: SHOWTIME_ID, seatIds: [SEAT_A], userId: 'x', totalPrice: 1 });
    expect(dto).toEqual({ showtimeId: SHOWTIME_ID, seatIds: [SEAT_A], paymentMethod: 'VNPAY' });
  });

  it('accepts a known payment method only', () => {
    const body = { showtimeId: SHOWTIME_ID, seatIds: [SEAT_A] };
    expect(validateCreatePayment({ ...body, paymentMethod: 'SEPAY' }).paymentMethod).toBe('SEPAY');
    expect(() => validateCreatePayment({ ...body, paymentMethod: 'MOMO' })).toThrow(ValidationError);
  });

  it('rejects bad ids, empty, duplicate and too many seats', () => {
    expect(() => validateCreatePayment({ showtimeId: 'nope', seatIds: [SEAT_A] })).toThrow(ValidationError);
    expect(() => validateCreatePayment({ showtimeId: SHOWTIME_ID, seatIds: [] })).toThrow(ValidationError);
    expect(() => validateCreatePayment({ showtimeId: SHOWTIME_ID, seatIds: [SEAT_A, 5] })).toThrow(ValidationError);
    expect(() => validateCreatePayment({ showtimeId: SHOWTIME_ID, seatIds: [SEAT_A, SEAT_A] })).toThrow(ValidationError);
    const many = Array.from({ length: MAX_SEATS_PER_ORDER + 1 }, (_, i) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12, '0')}`);
    expect(() => validateCreatePayment({ showtimeId: SHOWTIME_ID, seatIds: many })).toThrow(/at most/);
  });
});

describe('PaymentService.createPaymentUrl (server-side price, OWASP A06-1)', () => {
  const me = { id: 'u1', role: 'ROLE_USER', isVerified: true } as unknown as User;
  const request = { rawHeaders: [], socket: { remoteAddress: '127.0.0.1' } } as unknown as Request;
  // 2099-12-05 is a Saturday -> WEEKEND (a future showtime: started showtimes are rejected, OWASP A06-6)
  const showtime = { id: SHOWTIME_ID, format: '2D', startTime: '2099-12-05T19:30:00', room: { id: 'r1' } } as Showtime;
  const seat = (id: string, seatType: string) => ({ id, seatType, room: { id: 'r1' }, isActive: true }) as Seat;
  const PRICES: Record<string, number> = { STANDARD: 75000, VIP: 90000.5 };

  function makeCreateService(
    opts: { seats?: Seat[]; pending?: boolean; taken?: number; showtime?: Showtime; saveError?: unknown } = {},
  ) {
    const saved: Ticket[] = [];
    const m = {
      query: jest.fn(async (sql: string) => {
        if (sql.includes("status = 'PENDING' LIMIT 1")) return opts.pending ? [{ '?column?': 1 }] : [];
        if (sql.includes('count(t.id)')) return [{ count: String(opts.taken ?? 0) }];
        return [];
      }),
      findOne: jest.fn(async () => opts.showtime ?? showtime),
      find: jest.fn(async () => opts.seats ?? [seat(SEAT_A, 'STANDARD'), seat(SEAT_B, 'vip')]),
      save: jest.fn(async (t: Ticket) => {
        if (opts.saveError) throw opts.saveError;
        return saved.push(t);
      }),
    };
    const ds = { transaction: jest.fn(async (cb: (mgr: typeof m) => unknown) => cb(m)) } as unknown as DataSource;
    const calculatePrice = jest.fn(async (_f: string, seatType: string) => ({ ticketPrice: PRICES[seatType] }));
    const tps = { calculatePrice } as unknown as TicketPriceService;
    return { svc: new PaymentService(ds, tps), saved, calculatePrice };
  }

  const dto: CreatePaymentDto = { showtimeId: SHOWTIME_ID, seatIds: [SEAT_A, SEAT_B], paymentMethod: 'VNPAY' };

  it('prices each seat from ticket_prices and signs vnp_Amount = total x 100', async () => {
    const { svc, saved, calculatePrice } = makeCreateService();
    const { paymentUrl } = await svc.createPaymentUrl(dto, me, request);
    expect(calculatePrice).toHaveBeenCalledWith('_2D', 'STANDARD', 'WEEKEND', 'ADULT', '19:30');
    expect(calculatePrice).toHaveBeenCalledWith('_2D', 'VIP', 'WEEKEND', 'ADULT', '19:30');
    expect(saved.map((t) => [t.finalPrice, t.status, t.user])).toEqual([
      [75000, 'PENDING', me],
      [90000.5, 'PENDING', me],
    ]);
    expect(new URL(paymentUrl as string).searchParams.get('vnp_Amount')).toBe('16500050');
    // the IPN check accepts exactly this amount
    expect(PaymentService.orderAmount(saved)).toBeCloseTo(16500050);
  });

  it('rejects seats that do not exist or are not in the showtime room', async () => {
    const { svc, saved } = makeCreateService({ seats: [seat(SEAT_A, 'STANDARD')] });
    await expect(svc.createPaymentUrl({ ...dto, seatIds: [SEAT_A, SEAT_C] }, me, request)).rejects.toThrow(/invalid/);
    expect(saved).toHaveLength(0);
  });

  it('rejects taken seats and a second PENDING order of the same user', async () => {
    await expect(makeCreateService({ taken: 1 }).svc.createPaymentUrl(dto, me, request)).rejects.toThrow(/already booked/);
    await expect(makeCreateService({ pending: true }).svc.createPaymentUrl(dto, me, request)).rejects.toThrow(/awaiting payment/);
    await expect(makeCreateService({ pending: true }).svc.createPaymentUrl(dto, me, request)).rejects.toBeInstanceOf(
      PendingOrderExistsError,
    );
  });

  it('rejects a showtime that has already started (OWASP A06-6)', async () => {
    const started = { ...showtime, startTime: '2020-01-04T10:00:00' } as Showtime;
    const { svc, saved } = makeCreateService({ showtime: started });
    await expect(svc.createPaymentUrl(dto, me, request)).rejects.toThrow(/already started/);
    expect(saved).toHaveLength(0);
  });

  it('maps a ux_ticket_active_seat unique violation to "already booked" (OWASP A06-5)', async () => {
    const dup = new QueryFailedError('INSERT', [], { code: '23505', constraint: 'ux_ticket_active_seat' } as any);
    await expect(makeCreateService({ saveError: dup }).svc.createPaymentUrl(dto, me, request)).rejects.toThrow(
      /already booked/,
    );
    const other = new QueryFailedError('INSERT', [], { code: '23505', constraint: 'other_idx' } as any);
    await expect(makeCreateService({ saveError: other }).svc.createPaymentUrl(dto, me, request)).rejects.toThrow(
      /could not execute statement/,
    );
  });
});

describe('PaymentService.pricingCriteria', () => {
  it('maps format and weekday like the booking pages', () => {
    const c = (format: string, startTime: string) => PaymentService.pricingCriteria({ format, startTime } as Showtime);
    expect(c('3D', '2026-12-07T09:05:00')).toEqual({ movieFormat: '_3D', dayType: 'WEEKDAY', time: '09:05' });
    expect(c('IMAX', '2026-12-04T20:00:00')).toEqual({ movieFormat: 'IMAX', dayType: 'WEEKEND', time: '20:00' });
    expect(() => c('4DX', '2026-12-07T09:05:00')).toThrow(/Unsupported/);
  });
});

describe('PaymentService pending order: list and resume', () => {
  const me = { id: 'u1', role: 'ROLE_USER', isVerified: false } as unknown as User;
  const request = { rawHeaders: [], socket: { remoteAddress: '127.0.0.1' } } as unknown as Request;
  const showtime = {
    id: SHOWTIME_ID,
    startTime: '2099-12-05T19:30:00',
    movie: { movieName: 'Mai' },
    room: { name: 'Phòng 01' },
  } as unknown as Showtime;
  const ticket = (seatNumber: string, over: Partial<Record<string, unknown>> = {}) =>
    ({
      id: 't-' + seatNumber,
      orderCode: 'ORDER1',
      user: me,
      showtime,
      seat: { seatNumber },
      status: 'PENDING',
      finalPrice: 75000,
      createdAt: '2099-12-01T10:00:00',
      ...over,
    }) as unknown as Ticket;

  it('summarizes an order: seats, total and the original VNPay deadline', () => {
    const order = PaymentService.toPendingOrder(
      [ticket('B2'), ticket('A1', { createdAt: '2099-12-01T09:59:58', finalPrice: 95000 })],
      '2099-12-01T10:05:00',
    );
    expect(order).toEqual({
      orderCode: 'ORDER1',
      showtimeId: SHOWTIME_ID,
      movieName: 'Mai',
      roomName: 'Phòng 01',
      startTime: '2099-12-05T19:30:00',
      seats: ['A1', 'B2'],
      totalAmount: 170000,
      createdAt: '2099-12-01T09:59:58',
      paymentExpiresAt: '2099-12-01T10:14:58',
      payable: true,
    });
    expect(PaymentService.toPendingOrder([ticket('A1')], '2099-12-01T10:15:00').payable).toBe(false);
  });

  function makeResumeService(tickets: Ticket[]) {
    const m = {
      query: jest.fn(async () => tickets.map((t) => ({ id: t.id }))),
      find: jest.fn(async () => tickets),
    };
    const ds = { transaction: jest.fn(async (cb: (mgr: typeof m) => unknown) => cb(m)) } as unknown as DataSource;
    return new PaymentService(ds, {} as TicketPriceService);
  }

  it('re-signs the same order code and amount with the original vnp_ExpireDate', async () => {
    jest.useFakeTimers().setSystemTime(new Date(2099, 11, 1, 10, 5, 0));
    try {
      const start = await makeResumeService([ticket('A1'), ticket('A2')]).resumePaymentUrl('ORDER1', me, request);
      const url = new URL(start.paymentUrl as string);
      expect(url.searchParams.get('vnp_TxnRef')).toBe('ORDER1');
      expect(url.searchParams.get('vnp_Amount')).toBe('15000000');
      expect(url.searchParams.get('vnp_CreateDate')).toBe('20991201100500');
      expect(url.searchParams.get('vnp_ExpireDate')).toBe('20991201101500');
      const params = Object.fromEntries(url.searchParams.entries());
      expect(verifyVnpaySignature(params, SECRET)).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it("refuses someone else's, non-pending and expired orders", async () => {
    jest.useFakeTimers().setSystemTime(new Date(2099, 11, 1, 10, 5, 0));
    try {
      const other = { id: 'u2' } as User;
      await expect(makeResumeService([]).resumePaymentUrl('X', me, request)).rejects.toThrow(/not found/);
      await expect(makeResumeService([ticket('A1', { user: other })]).resumePaymentUrl('ORDER1', me, request)).rejects.toThrow(
        /not found/,
      );
      await expect(makeResumeService([ticket('A1', { status: 'BOOKED' })]).resumePaymentUrl('ORDER1', me, request)).rejects.toThrow(
        /no longer awaiting/,
      );
      await expect(
        makeResumeService([ticket('A1', { createdAt: '2099-12-01T09:40:00' })]).resumePaymentUrl('ORDER1', me, request),
      ).rejects.toThrow(/expired/);
    } finally {
      jest.useRealTimers();
    }
  });
});
