import type { DataSource } from 'typeorm';
import { fromNaiveEpoch, nowLocalDateTime, plusMinutes, toNaiveEpoch } from '../../../common/local-date-time';
import type { Ticket } from '../../../entities/ticket.entity';
import type { User } from '../../../entities/user.entity';
import { CheckinError, CheckinService, checkinRefusal, hashToken, returnedRows } from './checkin.service';

const ALICE = { id: 'u1', username: 'alice', role: 'ROLE_USER', fullName: 'Alice' } as unknown as User;
const BOB = { id: 'u2', username: 'bob', role: 'ROLE_USER', fullName: 'Bob' } as unknown as User;
const ADMIN = { id: 'a1', username: 'admin', role: 'ROLE_ADMIN', fullName: 'Admin' } as unknown as User;
const TOKEN = 'A'.repeat(43);

const inMinutes = (minutes: number) => plusMinutes(nowLocalDateTime(), minutes);

function makeTickets(owner: User, status = 'BOOKED', startTime = inMinutes(10)): Ticket[] {
  const showtime = {
    id: 's1',
    startTime,
    endTime: fromNaiveEpoch(toNaiveEpoch(startTime) + 7_200_000),
    movie: { movieName: 'Movie' },
    room: { name: 'R1', cinema: { name: 'C1' } },
  };
  return ['A2', 'A1'].map((seatNumber, i) => ({
    id: `t${i}`,
    orderCode: 'ORDER1',
    status,
    user: owner,
    showtime,
    seat: { seatNumber },
  })) as unknown as Ticket[];
}

interface FakeSession {
  id: string;
  order_code: string;
  token_hash: string;
  short_code: string;
  status: string;
  expires_at: string;
  wrong_user_attempts: number;
  last_wrong_username: string | null;
  created_by: string;
}

/** In-memory stand-in for the SQL the service sends (dispatched on the statement text). */
function makeService(tickets: Ticket[], sessions: FakeSession[] = [], checkedIn: string[] = []) {
  const checkins = new Map<string, { method: string }>(checkedIn.map((c) => [c, { method: 'QR' }]));
  const inserted: unknown[][] = [];
  const query = jest.fn(async (sql: string, p: any[] = []) => {
    if (sql.startsWith('INSERT INTO order_checkins')) {
      if (checkins.has(p[0])) return [];
      const method = sql.includes("'MANUAL'") ? 'MANUAL' : p[2];
      checkins.set(p[0], { method });
      inserted.push(p);
      return [{ order_code: p[0] }];
    }
    if (sql.startsWith('SELECT t.id FROM tickets')) return tickets.map((t) => ({ id: t.id }));
    if (sql.includes('FROM checkin_sessions s WHERE s.token_hash')) return sessions.filter((s) => s.token_hash === p[0]);
    if (sql.includes('FROM checkin_sessions s WHERE s.short_code'))
      return sessions.filter((s) => s.short_code === p[0] && s.status === 'WAITING');
    if (sql.includes('FROM checkin_sessions s WHERE s.id')) return sessions.filter((s) => s.id === p[0]);
    if (sql.startsWith('UPDATE checkin_sessions SET wrong_user_attempts')) {
      const s = sessions.find((x) => x.id === p[0])!;
      s.wrong_user_attempts++;
      s.last_wrong_username = p[1];
      return [];
    }
    if (sql.startsWith("UPDATE checkin_sessions SET status = 'SUCCESS'")) {
      sessions.find((x) => x.id === p[0])!.status = 'SUCCESS';
      return [];
    }
    if (sql.startsWith("UPDATE checkin_sessions SET status = 'CANCELLED', completed_at = $2 WHERE order_code")) {
      sessions.filter((x) => x.order_code === p[0] && x.status === 'WAITING').forEach((x) => (x.status = 'CANCELLED'));
      return [];
    }
    if (sql.startsWith("UPDATE checkin_sessions SET status = 'CANCELLED', completed_at = $2 WHERE id")) {
      sessions.filter((x) => x.id === p[0]).forEach((x) => (x.status = 'CANCELLED'));
      return [];
    }
    if (sql.startsWith('UPDATE checkin_sessions')) return [];
    if (sql.startsWith('UPDATE order_checkins SET print_count')) {
      // like TypeORM's postgres driver: UPDATE ... RETURNING -> [rows, affectedCount]
      const c = checkins.get(p[0]) as { method: string; printCount?: number } | undefined;
      if (!c) return [[], 0];
      c.printCount = (c.printCount ?? 0) + 1;
      return [[{ print_count: c.printCount, printed_at: p[1] }], 1];
    }
    if (sql.startsWith('SELECT 1 FROM order_checkins')) return checkins.has(p[0]) ? [{}] : [];
    if (sql.includes('FROM order_checkins c')) {
      return [...checkins].map(([code, c]) => ({ order_code: code, checked_in_at: nowLocalDateTime(), method: c.method, printed_at: null, print_count: 0 }));
    }
    if (sql.startsWith('INSERT INTO checkin_sessions')) {
      sessions.push({ id: p[0], order_code: p[1], token_hash: p[2], short_code: p[3], status: 'WAITING', created_by: p[4], expires_at: p[6], wrong_user_attempts: 0, last_wrong_username: null });
      return [{ id: p[0] }];
    }
    throw new Error('unexpected SQL: ' + sql);
  });
  const m = { query, find: jest.fn(async () => tickets) };
  const ds = { transaction: jest.fn(async (cb: (mgr: typeof m) => unknown) => cb(m)), manager: m, query } as unknown as DataSource;
  return { svc: new CheckinService(ds), sessions, inserted, checkins };
}

function waitingSession(overrides: Partial<FakeSession> = {}): FakeSession {
  return {
    id: 'sess1',
    order_code: 'ORDER1',
    token_hash: hashToken(TOKEN),
    short_code: '123456',
    status: 'WAITING',
    expires_at: inMinutes(2),
    wrong_user_attempts: 0,
    last_wrong_username: null,
    created_by: ADMIN.id,
    ...overrides,
  };
}

afterEach(() => {
  delete process.env.CHECKIN_OPENS_MINUTES;
});

describe('check-in window', () => {
  it('is open any time before the showtime by default, until it ends', () => {
    const now = nowLocalDateTime();
    expect(checkinRefusal(makeTickets(ALICE, 'BOOKED', plusMinutes(now, 4 * 24 * 60)), now)).toBeNull();
    expect(checkinRefusal(makeTickets(ALICE, 'BOOKED', plusMinutes(now, -121)), now)?.code).toBe('CHECKIN_TOO_LATE');
  });

  it('opens CHECKIN_OPENS_MINUTES before the showtime when it is set', () => {
    process.env.CHECKIN_OPENS_MINUTES = '30';
    const now = nowLocalDateTime();
    expect(checkinRefusal(makeTickets(ALICE, 'BOOKED', plusMinutes(now, 31)), now)?.code).toBe('CHECKIN_TOO_EARLY');
    expect(checkinRefusal(makeTickets(ALICE, 'BOOKED', plusMinutes(now, 29)), now)).toBeNull();
    expect(checkinRefusal(makeTickets(ALICE, 'BOOKED', plusMinutes(now, -60)), now)).toBeNull(); // showtime running
    expect(checkinRefusal(makeTickets(ALICE, 'BOOKED', plusMinutes(now, -121)), now)?.code).toBe('CHECKIN_TOO_LATE');
  });

  it('only accepts paid (BOOKED) orders', () => {
    for (const status of ['PENDING', 'CANCELLED', 'EXPIRED']) {
      expect(checkinRefusal(makeTickets(ALICE, status), nowLocalDateTime())?.code).toBe('CHECKIN_NOT_BOOKED');
    }
    expect(checkinRefusal([], nowLocalDateTime())?.code).toBe('CHECKIN_ORDER_NOT_FOUND');
  });
});

describe('CheckinService.scan', () => {
  it('checks the order in when its owner scans a live QR code', async () => {
    const { svc, sessions, inserted } = makeService(makeTickets(ALICE), [waitingSession()]);
    const summary = await svc.scan(ALICE, { token: TOKEN, code: null });
    expect(summary).toMatchObject({ orderCode: 'ORDER1', method: 'QR', seats: ['A1', 'A2'], customerUsername: 'alice' });
    expect(sessions[0].status).toBe('SUCCESS');
    expect(inserted).toHaveLength(1);
  });

  it('accepts the 6-digit code as method CODE', async () => {
    const { svc } = makeService(makeTickets(ALICE), [waitingSession()]);
    await expect(svc.scan(ALICE, { token: null, code: '123456' })).resolves.toMatchObject({ method: 'CODE' });
  });

  it('refuses another account, counts the attempt and keeps the session usable', async () => {
    const { svc, sessions, inserted } = makeService(makeTickets(ALICE), [waitingSession()]);
    await expect(svc.scan(BOB, { token: TOKEN, code: null })).rejects.toMatchObject({ code: 'CHECKIN_WRONG_USER', status: 403 });
    expect(sessions[0]).toMatchObject({ status: 'WAITING', wrong_user_attempts: 1, last_wrong_username: 'bob' });
    expect(inserted).toHaveLength(0);
    // an admin is not the owner either
    await expect(svc.scan(ADMIN, { token: TOKEN, code: null })).rejects.toMatchObject({ code: 'CHECKIN_WRONG_USER' });
    // the owner can still use it
    await expect(svc.scan(ALICE, { token: TOKEN, code: null })).resolves.toMatchObject({ orderCode: 'ORDER1' });
  });

  it('refuses an unknown, expired or closed code', async () => {
    const { svc } = makeService(makeTickets(ALICE), [waitingSession({ expires_at: inMinutes(-1) })]);
    await expect(svc.scan(ALICE, { token: TOKEN, code: null })).rejects.toMatchObject({ code: 'CHECKIN_INVALID_CODE' });
    await expect(svc.scan(ALICE, { token: 'B'.repeat(43), code: null })).rejects.toMatchObject({ code: 'CHECKIN_INVALID_CODE' });
    const closed = makeService(makeTickets(ALICE), [waitingSession({ status: 'CANCELLED' })]);
    await expect(closed.svc.scan(ALICE, { token: TOKEN, code: null })).rejects.toBeInstanceOf(CheckinError);
  });

  it('answers the same success when the owner scans an already used QR code again', async () => {
    const { svc, inserted } = makeService(makeTickets(ALICE), [waitingSession()]);
    await svc.scan(ALICE, { token: TOKEN, code: null });
    await expect(svc.scan(ALICE, { token: TOKEN, code: null })).resolves.toMatchObject({ orderCode: 'ORDER1' });
    await expect(svc.scan(BOB, { token: TOKEN, code: null })).rejects.toMatchObject({ code: 'CHECKIN_INVALID_CODE' });
    expect(inserted).toHaveLength(1);
  });

  it('checks an order in only once', async () => {
    const { svc, sessions } = makeService(makeTickets(ALICE), [waitingSession()], ['ORDER1']);
    await expect(svc.scan(ALICE, { token: TOKEN, code: null })).rejects.toMatchObject({ code: 'CHECKIN_ALREADY_DONE' });
    expect(sessions[0].status).toBe('CANCELLED');
  });
});

describe('CheckinService.createSession / manualCheckin', () => {
  it('creates a session with a 43-char token (only its hash stored) and a 6-digit code', async () => {
    const { svc, sessions } = makeService(makeTickets(ALICE));
    const created = await svc.createSession('ORDER1', ADMIN);
    expect(created.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(created.shortCode).toMatch(/^\d{6}$/);
    expect(sessions[0].token_hash).toBe(hashToken(created.token));
    expect(JSON.stringify(sessions)).not.toContain(created.token);
  });

  it('closes the previous live session of the order', async () => {
    const { svc, sessions } = makeService(makeTickets(ALICE), [waitingSession()]);
    await svc.createSession('ORDER1', ADMIN);
    expect(sessions.map((s) => s.status)).toEqual(['CANCELLED', 'WAITING']);
  });

  it('refuses an order that is already checked in, unpaid or outside the window', async () => {
    await expect(makeService(makeTickets(ALICE), [], ['ORDER1']).svc.createSession('ORDER1', ADMIN)).rejects.toMatchObject({
      code: 'CHECKIN_ALREADY_DONE',
    });
    await expect(makeService(makeTickets(ALICE, 'PENDING')).svc.createSession('ORDER1', ADMIN)).rejects.toMatchObject({
      code: 'CHECKIN_NOT_BOOKED',
    });
    process.env.CHECKIN_OPENS_MINUTES = '30';
    await expect(makeService(makeTickets(ALICE, 'BOOKED', inMinutes(120))).svc.createSession('ORDER1', ADMIN)).rejects.toMatchObject({
      code: 'CHECKIN_TOO_EARLY',
    });
  });

  it('manual check-in records MANUAL once', async () => {
    const { svc, checkins } = makeService(makeTickets(ALICE));
    await expect(svc.manualCheckin('ORDER1', ADMIN)).resolves.toMatchObject({ method: 'MANUAL' });
    expect(checkins.get('ORDER1')?.method).toBe('MANUAL');
    await expect(svc.manualCheckin('ORDER1', ADMIN)).rejects.toMatchObject({ code: 'CHECKIN_ALREADY_DONE' });
  });

  it('answers CHECKIN_UNAVAILABLE (503) while migration 006 is not applied', async () => {
    const { svc } = makeService(makeTickets(ALICE));
    const missing = Object.assign(new Error('relation "checkin_sessions" does not exist'), { code: '42P01' });
    (svc as any).dataSource.transaction = jest.fn(async () => {
      throw missing;
    });
    await expect(svc.createSession('ORDER1', ADMIN)).rejects.toMatchObject({ code: 'CHECKIN_UNAVAILABLE', status: 503 });
  });
});

describe('CheckinService.recordPrint', () => {
  it('counts the prints of a checked-in order', async () => {
    const { svc } = makeService(makeTickets(ALICE), [], ['ORDER1']);
    await expect(svc.recordPrint('ORDER1')).resolves.toMatchObject({ printCount: 1 });
    await expect(svc.recordPrint('ORDER1')).resolves.toMatchObject({ printCount: 2 });
  });

  it('refuses an order that is not checked in', async () => {
    const { svc } = makeService(makeTickets(ALICE));
    await expect(svc.recordPrint('ORDER1')).rejects.toMatchObject({ code: 'CHECKIN_NOT_CHECKED_IN' });
  });

  it('reads both result shapes of the driver', () => {
    expect(returnedRows([[{ a: 1 }], 1])).toEqual([{ a: 1 }]);
    expect(returnedRows([[], 0])).toEqual([]);
    expect(returnedRows([{ a: 1 }])).toEqual([{ a: 1 }]);
  });
});
