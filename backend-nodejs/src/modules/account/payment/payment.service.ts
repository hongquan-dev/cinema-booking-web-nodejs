import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { Request } from 'express';
import { DataSource, In, QueryFailedError } from 'typeorm';
import { isAfter, isBefore, nowLocalDateTime, plusMinutes } from '../../../common/local-date-time';
import { securityLog } from '../../../common/security-log';
import { appConfig } from '../../../config';
import { type DayType, MovieFormat, type PaymentMethod, SeatType } from '../../../entities/enums';
import { Seat } from '../../../entities/seat.entity';
import { Showtime } from '../../../entities/showtime.entity';
import { Ticket } from '../../../entities/ticket.entity';
import type { User } from '../../../entities/user.entity';
import { TicketPriceService } from '../../scheduling/ticket-price/ticket-price.service';
import { BookingService, LOCK_ORDER_TICKETS_SQL } from '../booking/booking.service';
import { JavaIllegalArgumentException } from '../common/java-compat';
import { HIBERNATE_SQL, translateSqlError } from '../common/spring-data';
import type { CreatePaymentDto } from './dto/create-payment.dto';
import { createRefundRequest, recordPaymentTransaction } from './payment-ledger';
import { PAYMENT_EXPIRE_MINUTES, paymentExpiresAt } from './payment-window';
import { javaUrlEncode, VNPAYConfig } from './vnpay.config';
import { type VnpQuery, verifyVnpaySignature } from './vnpay-verify';

export type VnpIpnResponse = { RspCode: string; Message: string };

export type PaymentForbiddenCode = 'ADMIN_CANNOT_BOOK';

/** 403 of POST /api/payment/create-url (see PaymentService.assertMayBook). */
export class PaymentForbiddenError extends Error {
  constructor(
    public readonly code: PaymentForbiddenCode,
    message: string,
  ) {
    super(message);
  }
}

export const PENDING_ORDER_EXISTS = 'PENDING_ORDER_EXISTS';

/** 409 of POST /api/payment/create-url: the user already holds an unpaid (PENDING) order. */
export class PendingOrderExistsError extends Error {
  readonly code = PENDING_ORDER_EXISTS;
  constructor(public readonly orderCode: string | null) {
    super('You already have an order awaiting payment. Please complete it or wait for it to expire.');
  }
}

/**
 * How the customer pays an order: `paymentUrl` is the VNPay page to open; for SEPAY it is null and the frontend shows
 * the QR code of `orderCode` (GET /api/payment/sepay/:orderCode).
 */
export interface PaymentStart {
  orderCode: string;
  paymentMethod: PaymentMethod;
  paymentUrl: string | null;
}

/** The user's unpaid order, as GET /api/payment/pending returns it. */
export interface PendingOrder {
  orderCode: string;
  showtimeId: string | null;
  movieName: string | null;
  roomName: string | null;
  startTime: string | null;
  seats: string[];
  /** VND */
  totalAmount: number;
  createdAt: string | null;
  /** createdAt + PAYMENT_EXPIRE_MINUTES = the vnp_ExpireDate of the order (server local time) */
  paymentExpiresAt: string | null;
  /** false once the VNPay window is over: the order can then only be cancelled (or waits for the cleanup job) */
  payable: boolean;
}

/** yyyyMMddHHmmss of a LocalDateTime string */
const vnpDate = (ldt: string) => ldt.slice(0, 19).replace(/[-T:]/g, '');

const SEAT_LOCK_SQL =
  'SELECT count(t.id) AS count FROM tickets t WHERE t.showtime_id = $1 AND t.seat_id = ANY($2::uuid[]) ' +
  "AND (t.status = 'BOOKED' OR t.status = 'PENDING')";

/** Port of services/user/PaymentService.java */
@Injectable()
export class PaymentService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly ticketPriceService: TicketPriceService,
  ) {}

  /**
   * @Transactional
   * OWASP A06-1/A06-3/A01-8 (deviates from Java): the buyer is the authenticated user, each ticket price comes
   * from the ticket_prices table (same criteria as GET /api/admin/ticket-prices/calculate used by the frontend),
   * seats must be active seats of the showtime's room, and a user may hold only one PENDING order at a time.
   */
  async createPaymentUrl(dto: CreatePaymentDto, user: User, request: Request): Promise<PaymentStart> {
    PaymentService.assertMayBook(user);
    const { paymentMethod } = dto;
    // refused before anything is created: an order must never be payable without a webhook to confirm it
    if (paymentMethod === 'SEPAY' && !appConfig.sepay.configured) {
      throw new JavaIllegalArgumentException('Bank transfer payment is not available at the moment.');
    }
    let order: Record<string, unknown> = {};
    const start = await this.dataSource.transaction(async (m): Promise<PaymentStart> => {
      // serialize concurrent orders of the same user (pending-order limit below)
      await m.query('SELECT u.id FROM users u WHERE u.id = $1 FOR UPDATE', [user.id]);
      const pending: { order_code?: string }[] = await m.query(
        "SELECT t.order_code FROM tickets t WHERE t.user_id = $1 AND t.status = 'PENDING' LIMIT 1",
        [user.id],
      );
      if (pending.length > 0) throw new PendingOrderExistsError(pending[0].order_code ?? null);

      const showtime = await m.findOne(Showtime, { where: { id: dto.showtimeId } });
      if (showtime == null) {
        throw new JavaIllegalArgumentException('User information or showtime details do not exist.');
      }
      // OWASP A06-6: no tickets for a showtime that has already started
      if (!isAfter(showtime.startTime, nowLocalDateTime())) {
        throw new JavaIllegalArgumentException('This showtime has already started.');
      }

      // NOT IN JAVA (safety): serialize concurrent payments/bookings for the same showtime so the
      // "seat already taken" count below and the PENDING inserts are atomic between Node requests.
      await m.query('SELECT s.id FROM showtimes s WHERE s.id = $1 FOR UPDATE', [showtime.id]);

      const found = await m.find(Seat, {
        where: { id: In(dto.seatIds), room: { id: showtime.room.id }, isActive: true },
      });
      const seatsById = new Map(found.map((s) => [s.id.toLowerCase(), s]));
      const seats = dto.seatIds.map((id) => seatsById.get(id));
      if (seats.some((s) => s == null)) {
        throw new JavaIllegalArgumentException('One or more selected seats are invalid for this showtime.');
      }

      const seatTaken = 'One or more selected seats are currently being processed or already booked.';
      const [{ count }] = await m.query(SEAT_LOCK_SQL, [showtime.id, dto.seatIds]);
      if (Number(count) > 0) {
        throw new JavaIllegalArgumentException(seatTaken);
      }

      const orderCode = await BookingService.generateUniqueOrderCode(m);
      const priceBySeatType = new Map<SeatType, number>();
      let totalCents = 0;
      for (const seat of seats as Seat[]) {
        const seatType = PaymentService.seatTypeOf(seat);
        let price = priceBySeatType.get(seatType);
        if (price === undefined) {
          price = await this.priceFor(showtime, seatType);
          priceBySeatType.set(seatType, price);
        }
        totalCents += Math.round(price * 100);

        const ticket = new Ticket();
        ticket.orderCode = orderCode;
        ticket.user = user;
        ticket.showtime = showtime;
        ticket.seat = seat;
        ticket.status = 'PENDING';
        ticket.finalPrice = price;
        ticket.paymentMethod = paymentMethod;
        try {
          await m.save(ticket);
        } catch (e) {
          // OWASP A06-5: last line of defence, the ux_ticket_active_seat partial unique index (migrations/001)
          if (PaymentService.isUniqueViolation(e, 'ux_ticket_active_seat')) throw new JavaIllegalArgumentException(seatTaken);
          throw translateSqlError(e, HIBERNATE_SQL.insertTicket);
        }
      }

      // vnp_Amount = total VND x 100, the unit processIpn compares against (orderAmount)
      const amount = String(totalCents);
      const now = nowLocalDateTime();
      order = { orderCode, amount, showtimeId: showtime.id, seatCount: seats.length, paymentMethod };
      const paymentUrl =
        paymentMethod === 'SEPAY'
          ? null
          : PaymentService.vnpayUrl(orderCode, amount, now, plusMinutes(now, PAYMENT_EXPIRE_MINUTES), request);
      return { orderCode, paymentMethod, paymentUrl };
    });
    // OWASP A09-2 (after commit); the signed URL itself is never logged
    securityLog('PAYMENT_CREATED', { outcome: 'success', userId: user.id, ...order });
    return start;
  }

  /**
   * Signed VNPay URL of an order. The dates are the server's local wall-clock time (JAVA-PARITY: the Java
   * Calendar was created in "Etc/GMT+7" but formatted in the JVM default zone), so the server must run in GMT+7
   * (TZ=Asia/Ho_Chi_Minh) or VNPay answers Error code=15 (expired).
   */
  static vnpayUrl(orderCode: string, amount: string, createDate: string, expireDate: string, request: Request): string {
    const vnpParams = new Map<string, string | null>();
    vnpParams.set('vnp_Version', '2.1.0');
    vnpParams.set('vnp_Command', 'pay');
    vnpParams.set('vnp_TmnCode', appConfig.vnpay.tmnCode);
    vnpParams.set('vnp_Amount', amount);
    vnpParams.set('vnp_CurrCode', 'VND');
    vnpParams.set('vnp_TxnRef', orderCode);
    vnpParams.set('vnp_OrderInfo', 'Thanh toan ve xem phim cho don hang: ' + orderCode);
    vnpParams.set('vnp_OrderType', 'other');
    vnpParams.set('vnp_Locale', 'vn');
    vnpParams.set('vnp_ReturnUrl', appConfig.vnpay.returnUrl);
    vnpParams.set('vnp_IpAddr', VNPAYConfig.getIpAddress(request));
    vnpParams.set('vnp_CreateDate', vnpDate(createDate));
    vnpParams.set('vnp_ExpireDate', vnpDate(expireDate));
    return PaymentService.buildPaymentUrl(appConfig.vnpay.url, appConfig.vnpay.hashSecret, vnpParams);
  }

  /** Summary of the tickets of ONE order (all PENDING, same order code). */
  static toPendingOrder(tickets: Ticket[], now: string): PendingOrder {
    const first = tickets[0];
    const createdAt = tickets.reduce<string | null>(
      (min, t) => (t.createdAt != null && (min == null || t.createdAt < min) ? t.createdAt : min),
      null,
    );
    const expiresAt = paymentExpiresAt(createdAt);
    const startTime = first.showtime?.startTime ?? null;
    return {
      orderCode: first.orderCode,
      showtimeId: first.showtime?.id ?? null,
      movieName: first.showtime?.movie?.movieName ?? null,
      roomName: first.showtime?.room?.name ?? null,
      startTime,
      seats: tickets.map((t) => t.seat?.seatNumber ?? '').filter((s) => s !== '').sort(),
      totalAmount: tickets.reduce((sum, t) => sum + Number(t.finalPrice ?? 0), 0),
      createdAt,
      paymentExpiresAt: expiresAt,
      payable: expiresAt != null && isBefore(now, expiresAt) && (startTime == null || isBefore(now, startTime)),
    };
  }

  /** The user's unpaid order (a user holds at most one, see createPaymentUrl), or null. */
  async getPendingOrder(user: User): Promise<PendingOrder | null> {
    const rows: { id: string }[] = await this.dataSource.query(
      "SELECT t.id FROM tickets t WHERE t.user_id = $1 AND t.status = 'PENDING' ORDER BY t.created_at, t.id",
      [user.id],
    );
    if (rows.length === 0) return null;
    const tickets = await this.dataSource.manager.find(Ticket, { where: { id: In(rows.map((r) => r.id)) } });
    if (tickets.length === 0) return null;
    const orderCode = tickets[0].orderCode;
    return PaymentService.toPendingOrder(
      tickets.filter((t) => t.orderCode === orderCode),
      nowLocalDateTime(),
    );
  }

  /**
   * Resumes the user's own PENDING order with the method it was created with (payment page closed before paying):
   * a SEPAY order answers its order code (QR page), a VNPAY order a new VNPay URL. Same vnp_TxnRef and
   * amount, so the IPN still matches the order; vnp_ExpireDate stays the ORIGINAL deadline, so resuming never
   * extends how long the seats are held. Errors: JavaIllegalArgumentException -> 400 + message.
   */
  async resumePaymentUrl(orderCode: string, user: User, request: Request): Promise<PaymentStart> {
    PaymentService.assertMayBook(user);
    let order: Record<string, unknown> = {};
    const start = await this.dataSource.transaction(async (m): Promise<PaymentStart> => {
      const rows: { id: string }[] = await m.query(LOCK_ORDER_TICKETS_SQL, [orderCode]);
      const tickets = rows.length === 0 ? [] : await m.find(Ticket, { where: { id: In(rows.map((r) => r.id)) } });
      // someone else's order answers like an unknown one (OWASP A01)
      if (tickets.length === 0 || tickets.some((t) => t.user?.id !== user.id)) {
        throw new JavaIllegalArgumentException('Order not found.');
      }
      if (tickets.some((t) => t.status !== 'PENDING')) {
        throw new JavaIllegalArgumentException('This order is no longer awaiting payment.');
      }
      const now = nowLocalDateTime();
      const pendingOrder = PaymentService.toPendingOrder(tickets, now);
      if (!pendingOrder.payable || pendingOrder.paymentExpiresAt == null) {
        throw new JavaIllegalArgumentException('The payment time of this order has expired. Please cancel it and book again.');
      }
      const amount = String(Math.round(PaymentService.orderAmount(tickets)));
      const paymentMethod = tickets[0].paymentMethod ?? 'VNPAY';
      const seatCount = tickets.length;
      order = { orderCode, amount, showtimeId: pendingOrder.showtimeId, seatCount, paymentMethod, resumed: true };
      const paymentUrl =
        paymentMethod === 'SEPAY'
          ? null
          : PaymentService.vnpayUrl(orderCode, amount, now, pendingOrder.paymentExpiresAt, request);
      return { orderCode, paymentMethod, paymentUrl };
    });
    securityLog('PAYMENT_CREATED', { outcome: 'success', userId: user.id, ...order });
    return start;
  }

  /**
   * OWASP A01-12/A06-10 (admins do not buy tickets; the client-side check alone was bypassable). NOT IN JAVA.
   * Throws PaymentForbiddenError -> 403 {message, code}. A verified email is NOT required to book (product decision:
   * the A07-6 email-verification gate was removed; `isVerified` is only shown in the profile/admin pages).
   */
  static assertMayBook(user: User): void {
    const refuse = (code: PaymentForbiddenCode, message: string) => {
      securityLog('PAYMENT_REFUSED', { outcome: 'failure', userId: user.id, reason: code });
      throw new PaymentForbiddenError(code, message);
    };
    if (user.role === 'ROLE_ADMIN') refuse('ADMIN_CANNOT_BOOK', 'Administrator accounts cannot book tickets');
  }

  /** The sorted query / hash-data loop of createPaymentUrl, byte-for-byte. */
  static buildPaymentUrl(vnpUrl: string, hashSecret: string | null, vnpParams: Map<string, string | null>): string {
    const fieldNames = [...vnpParams.keys()].sort();
    let hashData = '';
    let query = '';
    for (let i = 0; i < fieldNames.length; i++) {
      const fieldName = fieldNames[i];
      const fieldValue = vnpParams.get(fieldName);
      if (fieldValue != null && fieldValue.length > 0) {
        hashData += fieldName + '=' + javaUrlEncode(fieldValue, 'US-ASCII');
        query += javaUrlEncode(fieldName, 'US-ASCII') + '=' + javaUrlEncode(fieldValue, 'US-ASCII');
        if (i + 1 < fieldNames.length) {
          query += '&';
          hashData += '&';
        }
      }
    }
    let queryUrl = query;
    const vnpSecureHash = VNPAYConfig.hmacSHA512(hashSecret, hashData);
    queryUrl += '&vnp_SecureHash=' + vnpSecureHash;
    return vnpUrl + '?' + queryUrl;
  }

  /**
   * VNPay IPN (server-to-server call) - confirms or cancels an order (A08-2, A08-3, A08-5). A successful result
   * is also applied by the Return URL (processReturn); cancelling on a failed payment is left to the IPN.
   * NOT IN JAVA: signature, merchant, amount and PENDING-status checks; idempotent on replay.
   * Returns VNPay's RspCode contract: 00 ok, 01 order not found, 02 already confirmed, 04 invalid amount,
   * 97 invalid signature, 99 other error.
   */
  async processIpn(query: VnpQuery): Promise<VnpIpnResponse> {
    return this.applyVnpayResult(query, 'ipn');
  }

  /**
   * Applies a VNPay-signed payment result to its order: the IPN body, or the Return URL query (same fields,
   * same vnp_SecureHash). Checks signature, merchant, amount and PENDING status; idempotent per
   * vnp_TransactionNo (payment ledger), so a result applied by the Return URL and then by the IPN is a replay.
   */
  private async applyVnpayResult(query: VnpQuery, source: 'ipn' | 'return'): Promise<VnpIpnResponse> {
    const q = query as Record<string, string>;
    // OWASP A09-2: fields for reconciliation; never vnp_SecureHash
    const ipn = { source, orderCode: q.vnp_TxnRef, transactionNo: q.vnp_TransactionNo, amount: q.vnp_Amount };
    if (!verifyVnpaySignature(query, appConfig.vnpay.hashSecret)) {
      securityLog('PAYMENT_SIGNATURE_INVALID', { outcome: 'failure', ...ipn });
      return { RspCode: '97', Message: 'Invalid signature' };
    }
    if (q.vnp_TmnCode !== appConfig.vnpay.tmnCode) {
      securityLog('PAYMENT_MERCHANT_INVALID', { outcome: 'failure', ...ipn });
      return { RspCode: '99', Message: 'Invalid merchant' };
    }

    try {
      return await this.dataSource.transaction(async (m): Promise<VnpIpnResponse> => {
        // row lock: concurrent/replayed IPNs for the same order are serialized
        // (same statement and lock order as BookingService.cancelBooking)
        const rows: { id: string }[] = await m.query(LOCK_ORDER_TICKETS_SQL, [q.vnp_TxnRef]);
        const tickets = rows.length ? await m.find(Ticket, { where: rows.map((r) => ({ id: r.id })) }) : [];
        if (tickets.length === 0) {
          securityLog('PAYMENT_ORDER_NOT_FOUND', { outcome: 'failure', ...ipn });
          return { RspCode: '01', Message: 'Order not found' };
        }
        const userId = tickets[0].user?.id ?? null;

        const expected = PaymentService.orderAmount(tickets);
        // vnp_Amount = trunc(total * 100); allow only the sub-unit rounding of the per-seat price split
        if (!/^\d+$/.test(q.vnp_Amount ?? '') || Math.abs(Number(q.vnp_Amount) - expected) >= 1) {
          securityLog('PAYMENT_AMOUNT_MISMATCH', { outcome: 'failure', userId, ...ipn, expected });
          return { RspCode: '04', Message: 'Invalid amount' };
        }

        const paid = q.vnp_ResponseCode === '00' && q.vnp_TransactionStatus === '00';
        const pending = tickets.every((t) => t.status === 'PENDING');
        const needsRefund = !pending && paid && tickets.some((t) => t.status !== 'BOOKED');

        // OWASP A08-B2: every signature-valid IPN goes to the ledger, in this transaction; a known
        // vnp_TransactionNo is a replay. A missing table (migration 004 not applied) only logs an ALERT.
        const recorded = await recordPaymentTransaction(m, {
          orderCode: q.vnp_TxnRef,
          query: q,
          status: pending ? 'CONFIRMED' : needsRefund ? 'NEEDS_REFUND' : 'IGNORED',
        });
        if (recorded === 'REPLAY') {
          securityLog('PAYMENT_IPN_REPLAY', { level: 'INFO', userId, ...ipn, status: tickets[0].status });
          return { RspCode: '02', Message: 'Order already confirmed' };
        }

        if (!pending) {
          // never revive an EXPIRED/CANCELLED order (seat may be resold) nor flip a BOOKED one
          if (needsRefund) {
            securityLog('PAYMENT_NEEDS_REFUND', { outcome: 'failure', userId, ...ipn, status: tickets[0].status });
            // OWASP A06-7: queue the refund of the money VNPay took (paid amount, not the order total)
            await createRefundRequest(m, {
              orderCode: q.vnp_TxnRef,
              userId,
              amount: Number(q.vnp_Amount) / 100,
              reason: tickets.some((t) => t.status === 'EXPIRED') ? 'PAID_AFTER_EXPIRY' : 'PAID_AFTER_CANCELLATION',
            });
          } else {
            securityLog('PAYMENT_IPN_DUPLICATE', { level: 'INFO', userId, ...ipn, status: tickets[0].status });
          }
          return { RspCode: '02', Message: 'Order already confirmed' };
        }

        const status = paid ? 'BOOKED' : 'CANCELLED';
        for (const ticket of tickets) ticket.status = status;
        try {
          await m.save(tickets);
        } catch (e) {
          throw translateSqlError(e, HIBERNATE_SQL.updateTicket);
        }
        securityLog(paid ? 'PAYMENT_CONFIRMED' : 'PAYMENT_FAILED', {
          outcome: paid ? 'success' : 'failure',
          userId,
          ...ipn,
          responseCode: q.vnp_ResponseCode,
          transactionStatus: q.vnp_TransactionStatus,
        });
        return { RspCode: '00', Message: 'Confirm Success' };
      });
    } catch (e) {
      securityLog('PAYMENT_IPN_ERROR', { outcome: 'error', ...ipn, error: e instanceof Error ? e.message : String(e) });
      return { RspCode: '99', Message: 'Unknown error' };
    }
  }

  /**
   * VNPay Return URL (browser redirect, called by the frontend with the full vnp_* query string).
   * Verifies the signature and the caller's ownership, then reports the order status.
   * Response shape kept from Java: { status: SUCCESS | FAILED | PENDING, message }.
   *
   * PRODUCT DECISION (deviates from the IPN-only design of OWASP A08-4/A08-6): a SUCCESSFUL, signature-valid
   * result of a PENDING order is also confirmed here, through the same checks as the IPN (applyVnpayResult), so
   * bookings complete without a public IPN URL (local runs). The data is signed by VNPay with the hash secret,
   * so it cannot be forged by the browser. Failed/cancelled results are left to the IPN: the order stays
   * PENDING and the user can resume or cancel it. An order is still only confirmed by the IPN when the user
   * never comes back to the return page (closed browser).
   */
  async processReturn(query: VnpQuery, currentUser: User | null): Promise<Record<string, string>> {
    if (!verifyVnpaySignature(query, appConfig.vnpay.hashSecret)) {
      securityLog('PAYMENT_SIGNATURE_INVALID', { outcome: 'failure', source: 'return', orderCode: (query as Record<string, string>).vnp_TxnRef });
      return { status: 'INVALID_SIGNATURE', message: 'Invalid payment signature.' };
    }
    const q = query as Record<string, string>;
    const findTickets = () =>
      q.vnp_TxnRef ? this.dataSource.manager.find(Ticket, { where: { orderCode: q.vnp_TxnRef } }) : Promise.resolve([]);
    let tickets = await findTickets();
    const isOwner =
      currentUser != null && (currentUser.role === 'ROLE_ADMIN' || tickets.every((t) => t.user?.id === currentUser.id));
    if (tickets.length === 0 || !isOwner) {
      return { status: 'NOT_FOUND', message: 'No matching order found.' };
    }

    const paid = q.vnp_ResponseCode === '00' && q.vnp_TransactionStatus === '00';
    if (paid && tickets.some((t) => t.status === 'PENDING')) {
      await this.applyVnpayResult(query, 'return');
      tickets = await findTickets();
    }

    if (tickets.every((t) => t.status === 'BOOKED')) return { status: 'SUCCESS', message: 'Booking successfully.' };
    if (tickets.some((t) => t.status === 'PENDING') && q.vnp_ResponseCode === '00') {
      return { status: 'PENDING', message: 'Payment is being processed.' };
    }
    return { status: 'FAILED', message: 'Booking failed.' };
  }

  /** Server-side order total in VNPay units (VND x 100). */
  static orderAmount(tickets: Ticket[]): number {
    return tickets.reduce((sum, t) => sum + Number(t.finalPrice ?? 0), 0) * 100;
  }

  /** ADULT price of one seat type for a showtime, from the ticket_prices table. */
  private async priceFor(showtime: Showtime, seatType: SeatType): Promise<number> {
    const { movieFormat, dayType, time } = PaymentService.pricingCriteria(showtime);
    const config = await this.ticketPriceService.calculatePrice(movieFormat, seatType, dayType, 'ADULT', time);
    return Number(config.ticketPrice);
  }

  /** PostgreSQL unique_violation (23505) on the given constraint/index. */
  static isUniqueViolation(e: unknown, constraint: string): boolean {
    const d = e instanceof QueryFailedError ? ((e as any).driverError ?? {}) : {};
    return d.code === '23505' && d.constraint === constraint;
  }

  /** Seat.seatType, case-insensitive; unknown/null types are priced as STANDARD (as BookingService did). */
  static seatTypeOf(seat: Seat): SeatType {
    const t = (seat.seatType ?? '').toUpperCase();
    return (SeatType as readonly string[]).includes(t) ? (t as SeatType) : 'STANDARD';
  }

  /**
   * Same criteria as the booking pages send to /api/admin/ticket-prices/calculate:
   * movieFormat "_" + showtime.format (or the format itself, e.g. IMAX), Fri/Sat/Sun = WEEKEND, start time HH:mm.
   */
  static pricingCriteria(showtime: Showtime): { movieFormat: MovieFormat; dayType: DayType; time: string } {
    const format = (showtime.format ?? '').toUpperCase();
    const movieFormat = [`_${format}`, format].find((f) => (MovieFormat as readonly string[]).includes(f));
    if (movieFormat == null) {
      throw new JavaIllegalArgumentException('Unsupported showtime format: ' + showtime.format);
    }
    const [y, mo, d] = showtime.startTime.slice(0, 10).split('-').map(Number);
    const weekday = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
    const dayType: DayType = weekday === 0 || weekday === 5 || weekday === 6 ? 'WEEKEND' : 'WEEKDAY';
    return { movieFormat: movieFormat as MovieFormat, dayType, time: showtime.startTime.slice(11, 16) };
  }
}
