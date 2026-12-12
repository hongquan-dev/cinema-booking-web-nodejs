import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { createHash, randomBytes, randomInt, randomUUID } from 'crypto';
import { DataSource, EntityManager, In } from 'typeorm';
import { formatLocalDateTime, isAfter, isBefore, nowLocalDateTime, plusMinutes } from '../../../common/local-date-time';
import { securityLog } from '../../../common/security-log';
import type { CheckinSessionStatus } from '../../../entities/checkin-session.entity';
import type { CheckinMethod } from '../../../entities/order-checkin.entity';
import { Ticket } from '../../../entities/ticket.entity';
import type { User } from '../../../entities/user.entity';
import { CANCEL_CUTOFF_MINUTES, LOCK_ORDER_TICKETS_SQL } from '../booking/booking.service';
import { isUndefinedTable } from '../payment/payment-ledger';
import { loadCheckins, logCheckinUnavailable } from './checkin-store';

/*
 * NOT IN JAVA: counter check-in by QR code (migrations/006-checkin.sql).
 *
 * 1. An admin opens a session for a BOOKED order (createSession): a random token (in the QR code, only its SHA-256
 *    is stored) and a 6-digit code, both valid CHECKIN_SESSION_TTL_SECONDS. Opening a new one closes the previous.
 * 2. The customer, logged in on their own device, scans the QR code or types the code (scan). The order is checked
 *    in only when the scanning account OWNS the order; a scan by another account is counted on the session (the
 *    admin sees it) and does not consume it.
 * 3. The admin screen polls getSession until SUCCESS, then prints the tickets (recordPrint).
 * MANUAL check-in (admin, after checking an ID) covers a customer who cannot log in.
 *
 * Check-in is open from CHECKIN_OPENS_MINUTES before the showtime until it ends, for BOOKED orders only, once.
 * Lock order: checkin_sessions rows, then the order's tickets (LOCK_ORDER_TICKETS_SQL) - the same in every method.
 */

/** Check-in opens this many minutes before the showtime starts (and closes when it ends). */
export const CHECKIN_OPENS_MINUTES = 30;
/** Life of one QR code / 6-digit code. */
export const CHECKIN_SESSION_TTL_SECONDS = 120;
const SHORT_CODE_MAX_ATTEMPTS = 5;

// A paid order can no longer be cancelled once check-in is open, so a checked-in order is never cancelled/refunded.
// (Checked at load time; the spec also asserts it.)
if (CANCEL_CUTOFF_MINUTES < CHECKIN_OPENS_MINUTES) {
  throw new Error('CANCEL_CUTOFF_MINUTES must be >= CHECKIN_OPENS_MINUTES');
}

export type CheckinErrorCode =
  | 'CHECKIN_ORDER_NOT_FOUND'
  | 'CHECKIN_NOT_BOOKED'
  | 'CHECKIN_ALREADY_DONE'
  | 'CHECKIN_TOO_EARLY'
  | 'CHECKIN_TOO_LATE'
  | 'CHECKIN_INVALID_CODE'
  | 'CHECKIN_WRONG_USER'
  | 'CHECKIN_SESSION_NOT_FOUND'
  | 'CHECKIN_NOT_CHECKED_IN'
  | 'CHECKIN_UNAVAILABLE';

const ERROR_STATUS: Record<CheckinErrorCode, number> = {
  CHECKIN_ORDER_NOT_FOUND: 404,
  CHECKIN_NOT_BOOKED: 409,
  CHECKIN_ALREADY_DONE: 409,
  CHECKIN_TOO_EARLY: 409,
  CHECKIN_TOO_LATE: 409,
  CHECKIN_INVALID_CODE: 400,
  CHECKIN_WRONG_USER: 403,
  CHECKIN_SESSION_NOT_FOUND: 404,
  CHECKIN_NOT_CHECKED_IN: 409,
  CHECKIN_UNAVAILABLE: 503,
};

export class CheckinError extends Error {
  readonly status: number;
  constructor(
    readonly code: CheckinErrorCode,
    message: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'CheckinError';
    this.status = ERROR_STATUS[code];
  }
}

/** What the customer and the admin see about the order once it is checked in. */
export interface CheckinOrderSummary {
  orderCode: string;
  movieName: string | null;
  cinemaName: string | null;
  roomName: string | null;
  startTime: string | null;
  endTime: string | null;
  seats: string[];
  customerUsername: string | null;
  customerName: string | null;
  checkedInAt: string;
  method: CheckinMethod;
}

export interface CreatedSession {
  sessionId: string;
  /** goes into the QR code (/checkin?t=<token>); never stored, never logged */
  token: string;
  shortCode: string;
  expiresAt: string;
  ttlSeconds: number;
}

export interface SessionState {
  sessionId: string;
  orderCode: string;
  status: CheckinSessionStatus;
  expiresAt: string;
  wrongUserAttempts: number;
  lastWrongUsername: string | null;
  checkin: CheckinOrderSummary | null;
}

interface SessionRow {
  id: string;
  order_code: string;
  status: CheckinSessionStatus;
  expires_at: string;
  wrong_user_attempts: number;
  last_wrong_username: string | null;
}

const SESSION_COLUMNS = 's.id, s.order_code, s.status, s.expires_at, s.wrong_user_attempts, s.last_wrong_username';

export const hashToken = (token: string) => createHash('sha256').update(token, 'utf8').digest('hex');
const newToken = () => randomBytes(32).toString('base64url');
const newShortCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0');

/** QR tokens are 43 base64url characters (32 bytes); short codes are 6 digits. */
export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
export const SHORT_CODE_PATTERN = /^\d{6}$/;

/** Why an order cannot be checked in now (null = it can). Tickets of one order code, already locked. */
export function checkinRefusal(tickets: Ticket[], now: string): CheckinError | null {
  if (tickets.length === 0) return new CheckinError('CHECKIN_ORDER_NOT_FOUND', 'Order not found');
  if (tickets.some((t) => t.status !== 'BOOKED')) {
    return new CheckinError('CHECKIN_NOT_BOOKED', 'Only paid (booked) orders can be checked in');
  }
  const showtime = tickets[0].showtime;
  if (showtime == null) return new CheckinError('CHECKIN_ORDER_NOT_FOUND', 'Order not found');
  const opensAt = plusMinutes(showtime.startTime, -CHECKIN_OPENS_MINUTES);
  if (isBefore(now, opensAt)) {
    return new CheckinError('CHECKIN_TOO_EARLY', `Check-in opens ${CHECKIN_OPENS_MINUTES} minutes before the showtime`, {
      opensAt,
    });
  }
  if (isAfter(now, showtime.endTime)) return new CheckinError('CHECKIN_TOO_LATE', 'The showtime has ended');
  return null;
}

type ScanResult = { ok: true; summary: CheckinOrderSummary } | { ok: false; error: CheckinError };

@Injectable()
export class CheckinService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /** Admin: opens a QR session for an order (closes the order's previous live session). */
  async createSession(orderCode: string, admin: User): Promise<CreatedSession> {
    return this.guard(async () => {
      const created = await this.dataSource.transaction(async (m) => {
        const now = nowLocalDateTime();
        // sessions first (lock order), then the order's tickets
        await m.query("UPDATE checkin_sessions SET status = 'EXPIRED' WHERE status = 'WAITING' AND expires_at <= $1", [now]);
        await m.query(
          "UPDATE checkin_sessions SET status = 'CANCELLED', completed_at = $2 WHERE order_code = $1 AND status = 'WAITING'",
          [orderCode, now],
        );
        const tickets = await this.lockOrder(m, orderCode);
        const refusal = checkinRefusal(tickets, now) ?? (await this.alreadyCheckedIn(m, orderCode));
        if (refusal) throw refusal;

        const token = newToken();
        const expiresAt = fromNowSeconds(now, CHECKIN_SESSION_TTL_SECONDS);
        for (let attempt = 0; attempt < SHORT_CODE_MAX_ATTEMPTS; attempt++) {
          const shortCode = newShortCode();
          const id = randomUUID();
          // ON CONFLICT DO NOTHING (no target) also covers the partial unique index on live short codes
          const rows: unknown[] = await m.query(
            'INSERT INTO checkin_sessions (id, order_code, token_hash, short_code, status, created_by, created_at, expires_at) ' +
              "VALUES ($1, $2, $3, $4, 'WAITING', $5, $6, $7) ON CONFLICT DO NOTHING RETURNING id",
            [id, orderCode, hashToken(token), shortCode, admin.id, now, expiresAt],
          );
          if (rows.length === 1) {
            return { sessionId: id, token, shortCode, expiresAt, ttlSeconds: CHECKIN_SESSION_TTL_SECONDS };
          }
        }
        throw new Error('Could not generate a check-in code, please try again.');
      });
      securityLog('CHECKIN_SESSION_CREATED', { outcome: 'success', orderCode, sessionId: created.sessionId });
      return created;
    }, orderCode);
  }

  /** Admin: state of a session, polled by the counter screen. */
  async getSession(sessionId: string): Promise<SessionState> {
    return this.guard(async () => {
      const rows: SessionRow[] = await this.dataSource.query(`SELECT ${SESSION_COLUMNS} FROM checkin_sessions s WHERE s.id = $1`, [
        sessionId,
      ]);
      const s = rows[0];
      if (!s) throw new CheckinError('CHECKIN_SESSION_NOT_FOUND', 'Check-in session not found');
      let status = s.status;
      if (status === 'WAITING' && !isBefore(nowLocalDateTime(), s.expires_at)) {
        status = 'EXPIRED';
        await this.dataSource.query("UPDATE checkin_sessions SET status = 'EXPIRED' WHERE id = $1 AND status = 'WAITING'", [s.id]);
      }
      return {
        sessionId: s.id,
        orderCode: s.order_code,
        status,
        expiresAt: formatLocalDateTime(s.expires_at) as string,
        wrongUserAttempts: Number(s.wrong_user_attempts ?? 0),
        lastWrongUsername: s.last_wrong_username,
        checkin: status === 'SUCCESS' ? ((await this.summaryOf(this.dataSource.manager, s.order_code))?.summary ?? null) : null,
      };
    });
  }

  /** Admin: closes a live session (dialog closed). No-op when it is not WAITING any more. */
  async cancelSession(sessionId: string): Promise<void> {
    await this.guard(async () => {
      await this.dataSource.query(
        "UPDATE checkin_sessions SET status = 'CANCELLED', completed_at = $2 WHERE id = $1 AND status = 'WAITING'",
        [sessionId, nowLocalDateTime()],
      );
    });
  }

  /** Customer: scanned QR token or typed 6-digit code. Only the owner of the order checks it in. */
  async scan(me: User, input: { token: string | null; code: string | null }): Promise<CheckinOrderSummary> {
    const method: CheckinMethod = input.token != null ? 'QR' : 'CODE';
    const result = await this.guard(() =>
      // the transaction COMMITS a refused scan (wrong-user counter); the error is thrown after it
      this.dataSource.transaction(async (m): Promise<ScanResult> => {
        const now = nowLocalDateTime();
        const rows: SessionRow[] =
          input.token != null
            ? await m.query(`SELECT ${SESSION_COLUMNS} FROM checkin_sessions s WHERE s.token_hash = $1 FOR UPDATE`, [
                hashToken(input.token),
              ])
            : await m.query(
                `SELECT ${SESSION_COLUMNS} FROM checkin_sessions s WHERE s.short_code = $1 AND s.status = 'WAITING' FOR UPDATE`,
                [input.code],
              );
        const s = rows[0];
        if (s?.status === 'SUCCESS') {
          // the same QR scanned again by its owner (double tap, page reload): answer the same success
          const done = await this.summaryOf(m, s.order_code);
          if (done && done.ownerId?.toLowerCase() === me.id.toLowerCase()) return { ok: true, summary: done.summary };
        }
        if (!s || s.status !== 'WAITING' || !isBefore(now, s.expires_at)) {
          return { ok: false, error: new CheckinError('CHECKIN_INVALID_CODE', 'The check-in code is invalid or has expired') };
        }

        const tickets = await this.lockOrder(m, s.order_code);
        const ownerId = tickets[0]?.user?.id;
        if (ownerId == null || ownerId.toLowerCase() !== me.id.toLowerCase()) {
          await m.query(
            'UPDATE checkin_sessions SET wrong_user_attempts = wrong_user_attempts + 1, last_wrong_username = $2 WHERE id = $1',
            [s.id, me.username],
          );
          securityLog('CHECKIN_WRONG_USER', { outcome: 'failure', orderCode: s.order_code, sessionId: s.id });
          return { ok: false, error: new CheckinError('CHECKIN_WRONG_USER', 'This order does not belong to your account') };
        }

        const refusal = checkinRefusal(tickets, now);
        if (refusal) return { ok: false, error: refusal };
        const inserted: unknown[] = await m.query(
          'INSERT INTO order_checkins (order_code, user_id, method, checked_in_at, checked_in_by) ' +
            'SELECT $1, $2, $3, $4, s.created_by FROM checkin_sessions s WHERE s.id = $5 ' +
            'ON CONFLICT (order_code) DO NOTHING RETURNING order_code',
          [s.order_code, ownerId, method, now, s.id],
        );
        if (inserted.length === 0) {
          await m.query("UPDATE checkin_sessions SET status = 'CANCELLED', completed_at = $2 WHERE id = $1", [s.id, now]);
          return { ok: false, error: new CheckinError('CHECKIN_ALREADY_DONE', 'This order is already checked in') };
        }
        await m.query("UPDATE checkin_sessions SET status = 'SUCCESS', completed_at = $2 WHERE id = $1", [s.id, now]);
        return { ok: true, summary: summaryFrom(tickets, { checkedInAt: now, method }) };
      }),
    );
    if (!result.ok) {
      if (result.error.code !== 'CHECKIN_WRONG_USER') {
        securityLog('CHECKIN_REFUSED', { outcome: 'failure', method, code: result.error.code });
      }
      throw result.error;
    }
    securityLog('CHECKIN_SUCCESS', { outcome: 'success', orderCode: result.summary.orderCode, method });
    return result.summary;
  }

  /** Admin: checks an order in without a scan (customer cannot log in; ID checked at the counter). */
  async manualCheckin(orderCode: string, admin: User): Promise<CheckinOrderSummary> {
    const summary = await this.guard(
      () =>
        this.dataSource.transaction(async (m) => {
          const now = nowLocalDateTime();
          await m.query(
            "UPDATE checkin_sessions SET status = 'CANCELLED', completed_at = $2 WHERE order_code = $1 AND status = 'WAITING'",
            [orderCode, now],
          );
          const tickets = await this.lockOrder(m, orderCode);
          const refusal = checkinRefusal(tickets, now);
          if (refusal) throw refusal;
          const inserted: unknown[] = await m.query(
            'INSERT INTO order_checkins (order_code, user_id, method, checked_in_at, checked_in_by) ' +
              "VALUES ($1, $2, 'MANUAL', $3, $4) ON CONFLICT (order_code) DO NOTHING RETURNING order_code",
            [orderCode, tickets[0].user?.id ?? null, now, admin.id],
          );
          if (inserted.length === 0) throw new CheckinError('CHECKIN_ALREADY_DONE', 'This order is already checked in');
          return summaryFrom(tickets, { checkedInAt: now, method: 'MANUAL' });
        }),
      orderCode,
    );
    securityLog('CHECKIN_SUCCESS', { outcome: 'success', orderCode, method: 'MANUAL' });
    return summary;
  }

  /** Admin: records that the tickets of a checked-in order were printed; returns the new print count. */
  async recordPrint(orderCode: string): Promise<{ printCount: number; printedAt: string }> {
    return this.guard(async () => {
      const rows = returnedRows<{ print_count: number; printed_at: string }>(
        await this.dataSource.query(
          'UPDATE order_checkins SET print_count = print_count + 1, printed_at = $2 WHERE order_code = $1 RETURNING print_count, printed_at',
          [orderCode, nowLocalDateTime()],
        ),
      );
      if (rows.length === 0) throw new CheckinError('CHECKIN_NOT_CHECKED_IN', 'The order is not checked in yet');
      const printCount = Number(rows[0].print_count);
      securityLog('TICKETS_PRINTED', { outcome: 'success', orderCode, printCount });
      return { printCount, printedAt: formatLocalDateTime(rows[0].printed_at) as string };
    }, orderCode);
  }

  private async lockOrder(m: EntityManager, orderCode: string): Promise<Ticket[]> {
    const rows: { id: string }[] = await m.query(LOCK_ORDER_TICKETS_SQL, [orderCode]);
    if (rows.length === 0) return [];
    const tickets = await m.find(Ticket, { where: { id: In(rows.map((r) => r.id)) } });
    return tickets.sort((a, b) => (a.seat?.seatNumber ?? '').localeCompare(b.seat?.seatNumber ?? '', 'en', { numeric: true }));
  }

  private async alreadyCheckedIn(m: EntityManager, orderCode: string): Promise<CheckinError | null> {
    const rows: unknown[] = await m.query('SELECT 1 FROM order_checkins c WHERE c.order_code = $1', [orderCode]);
    return rows.length > 0 ? new CheckinError('CHECKIN_ALREADY_DONE', 'This order is already checked in') : null;
  }

  private async summaryOf(m: EntityManager, orderCode: string): Promise<{ summary: CheckinOrderSummary; ownerId: string | null } | null> {
    const checkin = (await loadCheckins(m, [orderCode])).get(orderCode);
    if (!checkin) return null;
    const rows: { id: string }[] = await m.query('SELECT t.id FROM tickets t WHERE t.order_code = $1', [orderCode]);
    const tickets = rows.length ? await m.find(Ticket, { where: { id: In(rows.map((r) => r.id)) } }) : [];
    tickets.sort((a, b) => (a.seat?.seatNumber ?? '').localeCompare(b.seat?.seatNumber ?? '', 'en', { numeric: true }));
    return { summary: summaryFrom(tickets, checkin, orderCode), ownerId: tickets[0]?.user?.id ?? null };
  }

  /** Missing tables (migration 006 not applied) -> 503 CHECKIN_UNAVAILABLE instead of a generic 500. */
  private async guard<T>(work: () => Promise<T>, orderCode?: string): Promise<T> {
    try {
      return await work();
    } catch (e) {
      if (e instanceof CheckinError) {
        if (orderCode && e.code !== 'CHECKIN_UNAVAILABLE') {
          securityLog('CHECKIN_REFUSED', { outcome: 'failure', orderCode, code: e.code });
        }
        throw e;
      }
      if (isUndefinedTable(e)) {
        logCheckinUnavailable();
        throw new CheckinError('CHECKIN_UNAVAILABLE', 'Check-in is not available yet');
      }
      throw e;
    }
  }
}

/** TypeORM (postgres) answers an UPDATE/DELETE ... RETURNING with [rows, affectedCount], other statements with rows. */
export function returnedRows<T>(result: unknown): T[] {
  if (Array.isArray(result) && result.length === 2 && Array.isArray(result[0]) && typeof result[1] === 'number') {
    return result[0] as T[];
  }
  return result as T[];
}

function fromNowSeconds(now: string, seconds: number): string {
  return plusMinutes(now, seconds / 60);
}

function summaryFrom(
  tickets: Ticket[],
  checkin: { checkedInAt: string; method: CheckinMethod },
  orderCode = tickets[0]?.orderCode ?? '',
): CheckinOrderSummary {
  const showtime = tickets[0]?.showtime ?? null;
  const user = tickets[0]?.user ?? null;
  return {
    orderCode,
    movieName: showtime?.movie?.movieName ?? null,
    cinemaName: showtime?.room?.cinema?.name ?? null,
    roomName: showtime?.room?.name ?? null,
    startTime: showtime?.startTime ?? null,
    endTime: showtime?.endTime ?? null,
    seats: tickets.map((t) => t.seat?.seatNumber).filter((n): n is string => !!n),
    customerUsername: user?.username ?? null,
    customerName: user?.fullName ?? null,
    checkedInAt: formatLocalDateTime(checkin.checkedInAt) as string,
    method: checkin.method,
  };
}
