import type { DataSource, EntityManager, Repository } from 'typeorm';
import { fromNaiveEpoch, nowLocalDateTime, plusMinutes, toNaiveEpoch } from '../../../common/local-date-time';
import type { Showtime } from '../../../entities/showtime.entity';
import type { Ticket } from '../../../entities/ticket.entity';
import type { User } from '../../../entities/user.entity';
import { BookingController } from './booking.controller';
import { BookingService, CANCEL_CUTOFF_MINUTES } from './booking.service';

const ALICE = { id: 'u1', username: 'alice', role: 'ROLE_USER', fullName: 'Alice' } as unknown as User;
const BOB = { id: 'u2', username: 'bob', role: 'ROLE_USER', fullName: 'Bob' } as unknown as User;
const ADMIN = { id: 'a1', username: 'admin', role: 'ROLE_ADMIN', fullName: 'Admin' } as unknown as User;
const USER_ID = '11111111-1111-4111-8111-111111111111';

const inMinutes = (minutes: number) => plusMinutes(nowLocalDateTime(), minutes);

function makeShowtime(startTime: string): Showtime {
  return {
    id: 's1',
    startTime,
    endTime: fromNaiveEpoch(toNaiveEpoch(startTime) + 7_200_000),
    movie: { movieName: 'Movie' },
    room: { name: 'R1', roomType: '2D', cinema: { name: 'C1' } },
  } as unknown as Showtime;
}

function makeTickets(owner: User, status: string, startTime = inMinutes(24 * 60)): Ticket[] {
  const showtime = makeShowtime(startTime);
  return ['A1', 'A2'].map((seatNumber, i) => ({
    id: `t${i}`,
    orderCode: 'ORDER1',
    status,
    finalPrice: 50000,
    createdAt: '2026-12-01T10:00:00',
    user: owner,
    showtime,
    seat: { seatNumber, seatType: 'STANDARD' },
  })) as unknown as Ticket[];
}

function makeService(tickets: Ticket[]) {
  const saved: Ticket[][] = [];
  const m = {
    query: jest.fn(async () => tickets.map((t) => ({ id: t.id }))),
    find: jest.fn(async () => tickets),
    save: jest.fn(async (x: Ticket[]) => saved.push(x)),
  };
  const ds = {
    transaction: jest.fn(async (cb: (mgr: typeof m) => unknown) => cb(m)),
    manager: m,
    query: jest.fn(async () => []),
  } as unknown as DataSource;
  const userRepository = { findOne: jest.fn(async () => ALICE) } as unknown as Repository<User>;
  const svc = new BookingService(ds, {} as Repository<Showtime>, userRepository);
  return { svc, saved, ds };
}

describe('BookingService.getOrderDetailByCode (OWASP A01-6)', () => {
  it('returns the order to its owner and to an admin', async () => {
    const { svc } = makeService(makeTickets(ALICE, 'BOOKED'));
    await expect(svc.getOrderDetailByCode('ORDER1', ALICE)).resolves.toMatchObject({ orderCode: 'ORDER1', totalAmount: 100000 });
    await expect(svc.getOrderDetailByCode('ORDER1', ADMIN)).resolves.toMatchObject({ customerName: 'Alice' });
  });

  it('answers "not found" to another user', async () => {
    const { svc } = makeService(makeTickets(ALICE, 'BOOKED'));
    await expect(svc.getOrderDetailByCode('ORDER1', BOB)).rejects.toThrow('Order not found with code: ORDER1');
  });
});

describe('BookingService.cancelBooking (OWASP A01-6, A06-7)', () => {
  it('lets the owner cancel a BOOKED order well before the showtime', async () => {
    const { svc, saved } = makeService(makeTickets(ALICE, 'BOOKED'));
    await svc.cancelBooking('ORDER1', ALICE);
    expect(saved[0].map((t) => t.status)).toEqual(['CANCELLED', 'CANCELLED']);
  });

  it("refuses another user's order as if it did not exist", async () => {
    const { svc, saved } = makeService(makeTickets(ALICE, 'BOOKED'));
    await expect(svc.cancelBooking('ORDER1', BOB)).rejects.toThrow('No tickets found with order code: ORDER1');
    expect(saved).toHaveLength(0);
  });

  it('refuses a BOOKED order inside the cut-off or after the start', async () => {
    for (const minutes of [CANCEL_CUTOFF_MINUTES - 5, -30]) {
      const { svc, saved } = makeService(makeTickets(ALICE, 'BOOKED', inMinutes(minutes)));
      await expect(svc.cancelBooking('ORDER1', ALICE)).rejects.toThrow(/at least 60 minutes/);
      await expect(svc.cancelBooking('ORDER1', ADMIN)).rejects.toThrow(/at least 60 minutes/);
      expect(saved).toHaveLength(0);
    }
  });

  it('refuses a BOOKED order that is already checked in, even for an admin', async () => {
    for (const me of [ALICE, ADMIN]) {
      const { svc, saved, ds } = makeService(makeTickets(ALICE, 'BOOKED'));
      (ds.manager.query as jest.Mock).mockImplementation(async (sql: string) =>
        sql.includes('order_checkins')
          ? [{ order_code: 'ORDER1', checked_in_at: '2026-12-14T10:00:00', method: 'QR', printed_at: null, print_count: 0 }]
          : [{ id: 't0' }, { id: 't1' }],
      );
      await expect(svc.cancelBooking('ORDER1', me)).rejects.toThrow(/Checked-in orders cannot be cancelled/);
      expect(saved).toHaveLength(0);
    }
  });

  it('allows cancelling an unpaid PENDING order at any time, but not EXPIRED/CANCELLED ones', async () => {
    const pending = makeService(makeTickets(ALICE, 'PENDING', inMinutes(10)));
    await pending.svc.cancelBooking('ORDER1', ALICE);
    expect(pending.saved).toHaveLength(1);

    await expect(makeService(makeTickets(ALICE, 'EXPIRED')).svc.cancelBooking('ORDER1', ALICE)).rejects.toThrow(
      /Only pending or booked/,
    );
    await expect(makeService(makeTickets(ALICE, 'CANCELLED')).svc.cancelBooking('ORDER1', ALICE)).rejects.toThrow(
      /already cancelled/,
    );
  });
});

describe('BookingService order codes (OWASP A01-7, A06-8)', () => {
  it('generates yyMMdd + 12 base32 symbols from a CSPRNG', () => {
    const codes = new Set(Array.from({ length: 200 }, () => BookingService.newOrderCode()));
    expect(codes.size).toBe(200);
    for (const code of codes) expect(code).toMatch(/^\d{6}[0-9A-HJKMNP-TV-Z]{12}$/);
  });

  it('retries a taken code a bounded number of times, then fails closed', async () => {
    const taken = { query: jest.fn(async () => [{ '?column?': 1 }]) } as unknown as EntityManager;
    await expect(BookingService.generateUniqueOrderCode(taken)).rejects.toThrow(/Could not generate an order code/);
    expect(taken.query).toHaveBeenCalledTimes(5);

    let calls = 0;
    const freeOnThird = { query: jest.fn(async () => (++calls < 3 ? [{}] : [])) } as unknown as EntityManager;
    await expect(BookingService.generateUniqueOrderCode(freeOnThird)).resolves.toMatch(/^\d{6}[0-9A-Z]{12}$/);
  });
});

describe('BookingController ownership (OWASP A01-6)', () => {
  function makeController() {
    const svc = {
      getOrdersByUserId: jest.fn(async () => ({
        getContent: () => [],
        getNumber: () => 0,
        getTotalElements: () => 0,
        getTotalPages: () => 0,
        getSize: () => 10,
      })),
      getAllTicketsFiltered: jest.fn(),
    };
    return { ctl: new BookingController(svc as unknown as BookingService), svc };
  }

  it('my-tickets uses the JWT user', async () => {
    const { ctl, svc } = makeController();
    const res = await ctl.getOwnTickets(ALICE, 1, 10);
    expect(res.statusCode).toBe(200);
    expect(svc.getOrdersByUserId).toHaveBeenCalledWith('u1', 1, 10);
  });

  it("my-tickets/{userId} of someone else is 404 for a user, allowed for an admin", async () => {
    const { ctl, svc } = makeController();
    const res = await ctl.getMyTickets(USER_ID, 1, 10, ALICE);
    expect(res.statusCode).toBe(404);
    expect(svc.getOrdersByUserId).not.toHaveBeenCalled();

    expect((await ctl.getMyTickets(USER_ID, 1, 10, ADMIN)).statusCode).toBe(200);
    expect(svc.getOrdersByUserId).toHaveBeenCalledWith(USER_ID, 1, 10);
  });

  it('GET /order (all orders) is admin only', async () => {
    const { ctl, svc } = makeController();
    const res = await ctl.getTicketsSearch(1, 10, null, null, null, ALICE);
    expect(res.statusCode).toBe(403);
    expect(res.body).toEqual({ message: 'Forbidden' });
    expect(svc.getAllTicketsFiltered).not.toHaveBeenCalled();
  });
});

describe('BookingService.toUserOrder (my-tickets grouped by order)', () => {
  const showtime = { id: 's1' } as unknown as Showtime;
  const t = (seatNumber: string, price: number, status = 'BOOKED', createdAt = '2026-12-09T18:00:00') =>
    ({ orderCode: 'O1', showtime, seat: { seatNumber }, finalPrice: price, status, createdAt }) as unknown as Ticket;

  it('groups the seats of one order: sorted seats, total, earliest createAt', () => {
    const order = BookingService.toUserOrder('O1', [t('A10', 80000), t('A2', 100000, 'BOOKED', '2026-12-09T17:59:59')]);
    expect(order).toEqual({
      orderCode: 'O1',
      checkedInAt: null,
      showtime,
      status: 'BOOKED',
      totalPrice: 180000,
      createAt: '2026-12-09T17:59:59',
      paymentExpiresAt: null,
      tickets: [
        { seat: { seatNumber: 'A2' }, finalPrice: 100000 },
        { seat: { seatNumber: 'A10' }, finalPrice: 80000 },
      ],
    });
  });

  it('gives a PENDING order its payment deadline', () => {
    const order = BookingService.toUserOrder('O1', [t('B1', 80000, 'PENDING')]);
    expect(order.status).toBe('PENDING');
    expect(order.paymentExpiresAt).toBe('2026-12-09T18:15:00');
  });
});
