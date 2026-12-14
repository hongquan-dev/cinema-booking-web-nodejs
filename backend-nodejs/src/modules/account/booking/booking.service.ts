import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { randomInt } from 'crypto';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { formatLocalDateTime, isBefore, nowLocalDate, nowLocalDateTime, plusMinutes } from '../../../common/local-date-time';
import { isOwnerOrAdmin } from '../../../common/ownership';
import { Page, PageRequest } from '../../../common/page';
import { securityLog } from '../../../common/security-log';
import { Showtime } from '../../../entities/showtime.entity';
import { Ticket } from '../../../entities/ticket.entity';
import { User } from '../../../entities/user.entity';
import { createRefundRequest } from '../payment/payment-ledger';
import { paymentExpiresAt } from '../payment/payment-window';
import { JavaIllegalArgumentException, JavaNullPointerException, javaTrim } from '../common/java-compat';
import { HIBERNATE_SQL, offsetOf, springPage, translateSqlError } from '../common/spring-data';
import {
  OrderDetailResponse,
  OrderListResponse,
  SeatWithStatusResponse,
  UserOrderResponse,
} from './dto/booking.dto';
import { LIKE_ESCAPE, likeContainingOrNull } from '../../../common/sql-like';
import { loadCheckins } from '../checkin/checkin-store';

const ENTITY = 'com.example.cinema_booking_backend.entity';

/** OWASP A06-7: a paid (BOOKED) order can be cancelled up to this many minutes before the showtime starts. */
export const CANCEL_CUTOFF_MINUTES = 60;

/** OWASP A01-7/A06-8: Crockford base32 (no I, L, O, U); 12 symbols = 60 random bits per order code. */
const ORDER_CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const ORDER_CODE_RANDOM_LENGTH = 12;
const ORDER_CODE_MAX_ATTEMPTS = 5;

/**
 * OWASP A04 (NOT IN JAVA): row-locks every ticket of an order. Shared by the VNPay IPN (PaymentService.processIpn)
 * and cancelBooking so both take the locks in the same (id) order - no deadlock - and the second one waits for the
 * first to commit, then reads the committed status (READ COMMITTED: each later statement sees the new data).
 */
export const LOCK_ORDER_TICKETS_SQL = 'SELECT t.id FROM tickets t WHERE t.order_code = $1 ORDER BY t.id FOR UPDATE';

/** LocalDate.parse(ISO_LOCAL_DATE) validity (calendar-checked). */
function isValidLocalDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const y = +m[1];
  const mo = +m[2];
  const d = +m[3];
  if (mo < 1 || mo > 12 || d < 1) return false;
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1];
  return d <= days;
}

/** BigDecimal sum of 2-decimal amounts without binary floating point drift. */
function sumMoney(values: number[]): number {
  return values.reduce((acc, v) => acc + Math.round(v * 100), 0) / 100;
}

/**
 * Loads entities (with their EAGER graph) for ids returned by a plain SQL query, keeping the SQL row order
 * (Hibernate runs the plain query and fetches EAGER associations separately, so row order is that of the plain query).
 */
async function loadInOrder<T extends { id: string }>(m: EntityManager, entity: new () => T, ids: string[]): Promise<T[]> {
  if (ids.length === 0) return [];
  const loaded = await m.find(entity, { where: { id: In(ids) } as any });
  const byId = new Map(loaded.map((e) => [e.id, e]));
  return ids.map((id) => byId.get(id)).filter((e): e is T => e !== undefined);
}

/** Port of services/user/BookingService.java */
@Injectable()
export class BookingService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Showtime) private readonly showtimeRepository: Repository<Showtime>,
    @InjectRepository(User) private readonly userRepository: Repository<User>,
  ) {}

  async getSeatsLayoutByShowtime(showtimeId: string): Promise<SeatWithStatusResponse[]> {
    const showtime = await this.showtimeRepository.findOne({ where: { id: showtimeId } });
    if (!showtime) throw new Error('Showtime not found');

    // seatRepository.findByRoomId (no ORDER BY)
    const allSeats: any[] = await this.dataSource.query(
      'SELECT s.id, s.seat_number, s.seat_type, s.row_index, s.col_index, s.color_code, s.is_active FROM seats s WHERE s.room_id = $1',
      [showtime.room.id],
    );

    // ticketRepository.findReservedSeatIdsByShowtimeId
    const reserved: { seat_id: string | null }[] = await this.dataSource.query(
      "SELECT t.seat_id FROM tickets t WHERE t.showtime_id = $1 AND t.status IN ('BOOKED', 'PENDING')",
      [showtimeId],
    );
    const reservedSeatIds = new Set(reserved.map((r) => r.seat_id));

    return allSeats.map((seat) => {
      let isReserved = reservedSeatIds.has(seat.id);
      if (!isReserved) {
        if (seat.is_active == null) {
          throw new JavaNullPointerException(
            `Cannot invoke "java.lang.Boolean.booleanValue()" because the return value of "${ENTITY}.Seat.getIsActive()" is null`,
          );
        }
        isReserved = !seat.is_active;
      }
      return {
        id: seat.id,
        seatNumber: seat.seat_number,
        seatType: seat.seat_type,
        rowIndex: seat.row_index,
        colIndex: seat.col_index,
        colorCode: seat.color_code,
        price: showtime.basePrice,
        reserved: isReserved,
      };
    });
  }

  async getAllTicketsFiltered(
    dateStr: string | null,
    movieTitle: string | null,
    orderCode: string | null,
    page: number,
    size: number,
  ): Promise<Page<OrderListResponse>> {
    if (page < 1) throw new JavaIllegalArgumentException('Page number must be at least 1');
    if (size <= 0) throw new JavaIllegalArgumentException('Page size must be greater than 0');
    const pr = PageRequest.of(page - 1, size);

    let filterDate: string | null = null;
    if (dateStr != null && dateStr.length > 0) {
      if (!isValidLocalDate(dateStr)) throw new Error('Invalid date format. Please use yyyy-MM-dd');
      filterDate = dateStr;
    }

    const movieFilter = movieTitle != null && javaTrim(movieTitle).length > 0 ? javaTrim(movieTitle) : null;
    const codeFilter = orderCode != null && javaTrim(orderCode).length > 0 ? javaTrim(orderCode) : null;

    const from =
      'FROM tickets t JOIN showtimes s ON s.id = t.showtime_id JOIN movies m ON m.id = s.movie_id ' +
      'WHERE (CAST($1 AS date) IS NULL OR CAST(t.created_at AS date) = CAST($1 AS date)) ' +
      // OWASP A05-3 (deviates from Java): '%', '_' and '\' in the filters are matched literally
      `AND (CAST($2 AS text) IS NULL OR LOWER(CAST(m.movie_name AS text)) LIKE LOWER(CAST($2 AS text)) ${LIKE_ESCAPE}) ` +
      `AND (CAST($3 AS text) IS NULL OR LOWER(CAST(t.order_code AS text)) LIKE LOWER(CAST($3 AS text)) ${LIKE_ESCAPE}) ` +
      'GROUP BY t.order_code, t.showtime_id, t.status';
    const params = [filterDate, likeContainingOrNull(movieFilter), likeContainingOrNull(codeFilter)];

    const rows: any[] = await this.dataSource.query(
      `SELECT t.order_code, t.showtime_id, SUM(t.final_price) AS final_price, t.status, MAX(t.created_at) AS create_at ${from} ` +
        'ORDER BY MAX(t.created_at) DESC OFFSET $4 ROWS FETCH FIRST $5 ROWS ONLY',
      [...params, offsetOf(pr), size],
    );

    const showtimeIds = [...new Set(rows.map((r) => r.showtime_id as string))];
    const showtimes = await loadInOrder(this.dataSource.manager, Showtime, showtimeIds);
    const byId = new Map(showtimes.map((s) => [s.id, s]));
    const checkins = await loadCheckins(this.dataSource.manager, rows.map((r) => r.order_code as string));

    const content: OrderListResponse[] = rows.map((r) => ({
      orderCode: r.order_code,
      showtime: byId.get(r.showtime_id) ?? null,
      finalPrice: r.final_price == null ? null : Number(r.final_price),
      status: r.status,
      createAt: formatLocalDateTime(r.create_at),
      checkedInAt: checkins.get(r.order_code)?.checkedInAt ?? null,
    }));

    return springPage(content, pr, async () => {
      // JAVA-PARITY: Spring Data derives "select count(t) ... GROUP BY ..." which returns one row per group;
      // a single group yields that group's TICKET count, several groups yield the number of groups.
      const totals: { count: string | number }[] = await this.dataSource.query(`SELECT count(t.id) AS count ${from}`, params);
      return totals.length === 1 ? Number(totals[0].count) : totals.length;
    });
  }

  /** OWASP A01-6 (deviates from Java): only the order's owner or an admin; others get "not found". */
  async getOrderDetailByCode(orderCode: string, me: User): Promise<OrderDetailResponse> {
    const tickets = await this.findByOrderCode(this.dataSource.manager, orderCode);

    if (tickets.length === 0 || !tickets.every((t) => isOwnerOrAdmin(t.user?.id, me))) {
      throw new Error('Order not found with code: ' + orderCode);
    }

    const firstTicket = tickets[0];
    const showtime = firstTicket.showtime;
    const user = firstTicket.user;

    if (user == null) {
      throw new JavaNullPointerException(`Cannot invoke "${ENTITY}.User.getFullName()" because "user" is null`);
    }
    if (showtime == null) {
      throw new JavaNullPointerException(`Cannot invoke "${ENTITY}.Showtime.getMovie()" because "showtime" is null`);
    }

    const seats: OrderDetailResponse['seats'] = [];
    const prices: number[] = [];
    for (const t of tickets) {
      if (t.seat == null) {
        throw new JavaNullPointerException(
          `Cannot invoke "${ENTITY}.Seat.getSeatNumber()" because the return value of "${ENTITY}.Ticket.getSeat()" is null`,
        );
      }
      seats.push({ seatNumber: t.seat.seatNumber, seatType: t.seat.seatType, price: t.finalPrice });
      if (t.finalPrice == null) {
        throw new JavaNullPointerException('Cannot read field "intCompact" because "augend" is null');
      }
      prices.push(t.finalPrice);
    }
    const total = sumMoney(prices);
    const checkin = (await loadCheckins(this.dataSource.manager, [firstTicket.orderCode])).get(firstTicket.orderCode) ?? null;

    return {
      orderCode: firstTicket.orderCode,
      status: firstTicket.status,
      createdAt: firstTicket.createdAt,
      customerName: user.fullName,
      userName: user.username,
      email: user.email,
      verify: user.isVerified,
      phoneNumber: user.phoneNumber,
      movieName: showtime.movie.movieName,
      theaterName: showtime.room.cinema.name,
      roomName: showtime.room.name,
      roomType: showtime.room.roomType,
      startTime: showtime.startTime,
      endTime: showtime.endTime,
      seats,
      totalAmount: total,
      discount: 0,
      finalTotalAmount: total,
      checkedInAt: checkin?.checkedInAt ?? null,
      checkinMethod: checkin?.method ?? null,
      printedAt: checkin?.printedAt ?? null,
      printCount: checkin?.printCount ?? 0,
    };
  }

  /**
   * NOT IN JAVA: the user's orders (PENDING, BOOKED, CANCELLED), newest first, paged BY ORDER: each entry groups
   * the tickets (seats) booked together. PENDING is listed so the user can resume its payment or cancel it.
   */
  async getOrdersByUserId(userId: string, page: number, size: number): Promise<Page<UserOrderResponse>> {
    if (page < 1) throw new JavaIllegalArgumentException('Page number must be at least 1');
    if (size <= 0) throw new JavaIllegalArgumentException('Page size must be greater than 0');

    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) throw new Error('User not found');

    const pr = PageRequest.of(page - 1, size);
    const where = "WHERE t.user_id = $1 AND t.status IN ('PENDING', 'BOOKED', 'CANCELLED')";
    const orderRows: { order_code: string }[] = await this.dataSource.query(
      `SELECT t.order_code, MAX(t.created_at) AS last_at FROM tickets t ${where} GROUP BY t.order_code ` +
        'ORDER BY last_at DESC, t.order_code OFFSET $2 ROWS FETCH FIRST $3 ROWS ONLY',
      [userId, offsetOf(pr), size],
    );
    const codes = orderRows.map((r) => r.order_code);
    const ticketRows: { id: string }[] = codes.length
      ? await this.dataSource.query(`SELECT t.id FROM tickets t ${where} AND t.order_code = ANY($2::varchar[])`, [
          userId,
          codes,
        ])
      : [];
    const tickets = await loadInOrder(this.dataSource.manager, Ticket, ticketRows.map((r) => r.id));
    const byOrder = new Map<string, Ticket[]>(codes.map((c) => [c, []]));
    for (const t of tickets) byOrder.get(t.orderCode)?.push(t);

    const checkins = await loadCheckins(this.dataSource.manager, codes);
    const orders = codes.map((code) => ({
      ...BookingService.toUserOrder(code, byOrder.get(code) ?? []),
      checkedInAt: checkins.get(code)?.checkedInAt ?? null,
    }));
    return springPage(orders, pr, async () => {
      const [{ count }] = await this.dataSource.query(
        `SELECT count(DISTINCT t.order_code) AS count FROM tickets t ${where}`,
        [userId],
      );
      return Number(count);
    });
  }

  /** One order of getOrdersByUserId from its tickets (all of one order code). */
  static toUserOrder(orderCode: string, tickets: Ticket[]): UserOrderResponse {
    const sorted = [...tickets].sort((a, b) =>
      (a.seat?.seatNumber ?? '').localeCompare(b.seat?.seatNumber ?? '', 'en', { numeric: true }),
    );
    const createAt = sorted.reduce<string | null>(
      (min, t) => (t.createdAt != null && (min == null || t.createdAt < min) ? t.createdAt : min),
      null,
    );
    // an order's tickets share one status; PENDING wins so a half-updated order can still be resumed/cancelled
    const status = sorted.some((t) => t.status === 'PENDING') ? 'PENDING' : (sorted[0]?.status ?? null);
    return {
      orderCode,
      showtime: sorted[0]?.showtime ?? null,
      status,
      totalPrice: sorted.reduce((sum, t) => sum + Number(t.finalPrice ?? 0), 0),
      createAt,
      // vnp_ExpireDate of an unpaid order, for the "pay now" countdown (null otherwise)
      paymentExpiresAt: status === 'PENDING' ? paymentExpiresAt(createAt) : null,
      tickets: sorted.map((t) => ({ seat: t.seat, finalPrice: t.finalPrice })),
      checkedInAt: null,
    };
  }

  /**
   * @Transactional(rollbackFor = Exception.class)
   * OWASP A01-6/A06-7 (deviates from Java): only the owner or an admin may cancel (others get "not found");
   * only PENDING/BOOKED orders; a BOOKED order only until CANCEL_CUTOFF_MINUTES before the showtime
   * and only while it is not checked in (its tickets may already be printed).
   * A PENDING (unpaid) order may be cancelled any time, which releases its seats.
   */
  async cancelBooking(orderCode: string, me: User): Promise<void> {
    await this.dataSource.transaction(async (m) => {
      // OWASP A04: lock first, then decide (status + refund) on the locked rows. Without the lock a concurrent
      // IPN could set BOOKED after our read and we would overwrite it with CANCELLED without queuing a refund.
      const tickets = await this.lockByOrderCode(m, orderCode);

      if (tickets.length === 0 || !tickets.every((t) => isOwnerOrAdmin(t.user?.id, me))) {
        throw new Error('No tickets found with order code: ' + orderCode);
      }

      const firstTicket = tickets[0];
      if (firstTicket.status === 'CANCELLED') {
        throw new Error('Order is already cancelled.');
      }
      if (tickets.some((t) => t.status !== 'PENDING' && t.status !== 'BOOKED')) {
        throw new Error('Only pending or booked orders can be cancelled.');
      }
      if (tickets.some((t) => t.status === 'BOOKED')) {
        const startTime = firstTicket.showtime?.startTime;
        if (startTime == null || !isBefore(nowLocalDateTime(), plusMinutes(startTime, -CANCEL_CUTOFF_MINUTES))) {
          throw new Error(`Orders can only be cancelled at least ${CANCEL_CUTOFF_MINUTES} minutes before the showtime.`);
        }
        // check-in takes the same ticket locks (LOCK_ORDER_TICKETS_SQL), so it is either committed and seen here or
        // waits for this cancellation and then refuses the order
        if ((await loadCheckins(m, [orderCode])).has(orderCode)) {
          throw new Error('Checked-in orders cannot be cancelled.');
        }
      }

      const previousStatus = firstTicket.status;
      const paidTickets = tickets.filter((t) => t.status === 'BOOKED');
      for (const ticket of tickets) ticket.status = 'CANCELLED';

      try {
        await m.save(tickets);
      } catch (e) {
        throw translateSqlError(e, HIBERNATE_SQL.updateTicket);
      }
      // OWASP A09-2: a cancelled BOOKED order is paid money to give back
      securityLog('ORDER_CANCELLED', {
        outcome: 'success',
        orderCode,
        ownerId: tickets[0].user?.id ?? null,
        previousStatus,
        ticketCount: tickets.length,
      });
      // OWASP A06-7: a cancelled paid order is queued for refund (same transaction; a missing
      // refund_requests table only logs an ALERT). The VNPay refund itself is done by an admin.
      if (paidTickets.length > 0) {
        const ownerId = tickets[0].user?.id ?? null;
        await createRefundRequest(m, {
          orderCode,
          userId: ownerId,
          amount: paidTickets.reduce((sum, t) => sum + Number(t.finalPrice ?? 0), 0),
          reason: ownerId === me.id ? 'USER_CANCELLED' : 'ADMIN_CANCELLED',
        });
      }
    });
  }

  /** ticketRepository.findByOrderCode (plain query order). */
  private async findByOrderCode(m: EntityManager, orderCode: string): Promise<Ticket[]> {
    const rows: { id: string }[] = await m.query('SELECT t.id FROM tickets t WHERE t.order_code = $1', [orderCode]);
    return loadInOrder(m, Ticket, rows.map((r) => r.id));
  }

  /** ticketRepository.findByOrderCode with SELECT ... FOR UPDATE (LOCK_ORDER_TICKETS_SQL); loaded after the lock. */
  private async lockByOrderCode(m: EntityManager, orderCode: string): Promise<Ticket[]> {
    const rows: { id: string }[] = await m.query(LOCK_ORDER_TICKETS_SQL, [orderCode]);
    return loadInOrder(m, Ticket, rows.map((r) => r.id));
  }

  /** OWASP A01-7 (deviates from Java's yyMMdd + 100..999): yyMMdd + 12 CSPRNG base32 symbols (60 bits). */
  static newOrderCode(): string {
    const d = nowLocalDate(); // yyyy-MM-dd
    let code = d.slice(2, 4) + d.slice(5, 7) + d.slice(8, 10);
    for (let i = 0; i < ORDER_CODE_RANDOM_LENGTH; i++) code += ORDER_CODE_ALPHABET[randomInt(ORDER_CODE_ALPHABET.length)];
    return code;
  }

  /** OWASP A06-8: bounded retries (no endless loop while holding row locks); fails closed. */
  static async generateUniqueOrderCode(m: EntityManager): Promise<string> {
    for (let attempt = 0; attempt < ORDER_CODE_MAX_ATTEMPTS; attempt++) {
      const orderCode = BookingService.newOrderCode();
      const r = await m.query('SELECT 1 FROM tickets t WHERE t.order_code = $1 LIMIT 1', [orderCode]);
      if (r.length === 0) return orderCode;
    }
    throw new Error('Could not generate an order code, please try again.');
  }
}
