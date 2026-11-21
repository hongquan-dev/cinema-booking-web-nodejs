import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { randomInt } from 'crypto';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { formatLocalDateTime, nowLocalDate } from '../../../common/local-date-time';
import { Page, PageRequest } from '../../../common/page';
import { Seat } from '../../../entities/seat.entity';
import { Showtime } from '../../../entities/showtime.entity';
import { Ticket } from '../../../entities/ticket.entity';
import { User } from '../../../entities/user.entity';
import { JavaIllegalArgumentException, JavaNullPointerException, javaTrim, requireId } from '../common/java-compat';
import { HIBERNATE_SQL, offsetOf, springPage, translateSqlError } from '../common/spring-data';
import {
  BookingRequest,
  OrderDetailResponse,
  OrderListResponse,
  SeatWithStatusResponse,
  TicketListResponse,
} from './dto/booking.dto';

const ENTITY = 'com.example.cinema_booking_backend.entity';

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
      "AND (CAST($2 AS text) IS NULL OR LOWER(CAST(m.movie_name AS text)) LIKE LOWER(('%' || CAST($2 AS text) || '%'))) " +
      "AND (CAST($3 AS text) IS NULL OR LOWER(CAST(t.order_code AS text)) LIKE LOWER(('%' || CAST($3 AS text) || '%'))) " +
      'GROUP BY t.order_code, t.showtime_id, t.status';
    const params = [filterDate, movieFilter, codeFilter];

    const rows: any[] = await this.dataSource.query(
      `SELECT t.order_code, t.showtime_id, SUM(t.final_price) AS final_price, t.status, MAX(t.created_at) AS create_at ${from} ` +
        'ORDER BY MAX(t.created_at) DESC OFFSET $4 ROWS FETCH FIRST $5 ROWS ONLY',
      [...params, offsetOf(pr), size],
    );

    const showtimeIds = [...new Set(rows.map((r) => r.showtime_id as string))];
    const showtimes = await loadInOrder(this.dataSource.manager, Showtime, showtimeIds);
    const byId = new Map(showtimes.map((s) => [s.id, s]));

    const content: OrderListResponse[] = rows.map((r) => ({
      orderCode: r.order_code,
      showtime: byId.get(r.showtime_id) ?? null,
      finalPrice: r.final_price == null ? null : Number(r.final_price),
      status: r.status,
      createAt: formatLocalDateTime(r.create_at),
    }));

    return springPage(content, pr, async () => {
      // JAVA-PARITY: Spring Data derives "select count(t) ... GROUP BY ..." which returns one row per group;
      // a single group yields that group's TICKET count, several groups yield the number of groups.
      const totals: { count: string | number }[] = await this.dataSource.query(`SELECT count(t.id) AS count ${from}`, params);
      return totals.length === 1 ? Number(totals[0].count) : totals.length;
    });
  }

  async getOrderDetailByCode(orderCode: string): Promise<OrderDetailResponse> {
    const tickets = await this.findByOrderCode(this.dataSource.manager, orderCode);

    if (tickets.length === 0) {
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
    };
  }

  private determinePrice(seat: Seat, request: BookingRequest, showtime: Showtime): number {
    if (seat.seatType == null) {
      throw new JavaNullPointerException(
        `Cannot invoke "String.toUpperCase()" because the return value of "${ENTITY}.Seat.getSeatType()" is null`,
      );
    }
    switch (seat.seatType.toUpperCase()) {
      case 'VIP':
        return request.priceVip != null ? request.priceVip : showtime.basePrice;
      case 'SWEETBOX':
        return request.priceSweetbox != null ? request.priceSweetbox : showtime.basePrice;
      case 'STANDARD':
      default:
        return request.priceStandard != null ? request.priceStandard : showtime.basePrice;
    }
  }

  async getTicketsByUserId(userId: string, page: number, size: number): Promise<Page<TicketListResponse>> {
    if (page < 1) throw new JavaIllegalArgumentException('Page number must be at least 1');
    if (size <= 0) throw new JavaIllegalArgumentException('Page size must be greater than 0');

    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) throw new Error('User not found');

    const pr = PageRequest.of(page - 1, size);
    const where = "WHERE t.user_id = $1 AND t.status IN ('BOOKED', 'CANCELLED')";
    const rows: { id: string }[] = await this.dataSource.query(
      `SELECT t.id FROM tickets t ${where} ORDER BY t.created_at DESC OFFSET $2 ROWS FETCH FIRST $3 ROWS ONLY`,
      [userId, offsetOf(pr), size],
    );
    const tickets = await loadInOrder(this.dataSource.manager, Ticket, rows.map((r) => r.id));
    const ticketPage = await springPage(tickets, pr, async () => {
      const [{ count }] = await this.dataSource.query(`SELECT count(t.id) AS count FROM tickets t ${where}`, [userId]);
      return Number(count);
    });

    return ticketPage.map((ticket) => ({
      orderCode: ticket.orderCode,
      showtime: ticket.showtime,
      seat: ticket.seat,
      finalPrice: ticket.finalPrice,
      status: ticket.status,
      createAt: ticket.createdAt,
    }));
  }

  /** @Transactional(rollbackFor = Exception.class) */
  async cancelBooking(orderCode: string): Promise<void> {
    await this.dataSource.transaction(async (m) => {
      const tickets = await this.findByOrderCode(m, orderCode);

      if (tickets.length === 0) {
        throw new Error('No tickets found with order code: ' + orderCode);
      }

      const firstTicket = tickets[0];
      if (firstTicket.status === 'CANCELLED') {
        throw new Error('Order is already cancelled.');
      }

      // JAVA-PARITY: no ownership check and no "showtime already started" check (commented out in Java).
      for (const ticket of tickets) ticket.status = 'CANCELLED';

      try {
        await m.save(tickets);
      } catch (e) {
        throw translateSqlError(e, HIBERNATE_SQL.updateTicket);
      }
    });
  }

  /** ticketRepository.findByOrderCode (plain query order). */
  private async findByOrderCode(m: EntityManager, orderCode: string): Promise<Ticket[]> {
    const rows: { id: string }[] = await m.query('SELECT t.id FROM tickets t WHERE t.order_code = $1', [orderCode]);
    return loadInOrder(m, Ticket, rows.map((r) => r.id));
  }

  /** yyMMdd + random 100..999, retried until unused. */
  static async generateUniqueOrderCode(m: EntityManager): Promise<string> {
    const d = nowLocalDate(); // yyyy-MM-dd
    const prefix = d.slice(2, 4) + d.slice(5, 7) + d.slice(8, 10);
    let orderCode: string;
    let exists: boolean;
    do {
      const randomNumber = randomInt(900) + 100;
      orderCode = prefix + randomNumber;
      const r = await m.query('SELECT 1 FROM tickets t WHERE t.order_code = $1 LIMIT 1', [orderCode]);
      exists = r.length > 0;
    } while (exists);
    return orderCode;
  }

  /** @Transactional(rollbackFor = Exception.class) */
  async createBooking(request: BookingRequest): Promise<Ticket[]> {
    return this.dataSource.transaction(async (m) => {
      const showtime = await m.findOne(Showtime, { where: { id: requireId(request.showtimeId) } });
      if (!showtime) throw new Error('Showtime not found');

      // NOT IN JAVA (safety): serialize concurrent bookings of the same showtime. The Java code only does
      // check-then-insert without any lock, so two parallel requests could both book the same seat.
      // The row lock makes the existence check + insert atomic between Node requests; results are unchanged.
      await m.query('SELECT s.id FROM showtimes s WHERE s.id = $1 FOR UPDATE', [showtime.id]);

      const user = await m.findOne(User, { where: { id: requireId(request.userId) } });
      if (!user) throw new Error('User not found');

      const sharedOrderCode = await BookingService.generateUniqueOrderCode(m);

      const savedTickets: Ticket[] = [];

      if (request.seatIds == null) {
        throw new JavaNullPointerException(
          'Cannot invoke "java.util.List.iterator()" because the return value of "com.example.cinema_booking_backend.dto.ticket.BookingRequest.getSeatIds()" is null',
        );
      }
      for (const seatId of request.seatIds) {
        // existsByShowtimeIdAndSeatIdAndStatus(showtimeId, seatId, BOOKED) - null seatId -> IS NULL
        // JAVA-PARITY: only BOOKED tickets block the seat here; PENDING ones (VNPay in progress) do not.
        const occupied = await m.query(
          `SELECT 1 FROM tickets t WHERE t.showtime_id = $1 AND ${seatId == null ? 't.seat_id IS NULL' : 't.seat_id = $3'} AND t.status = $2 LIMIT 1`,
          seatId == null ? [request.showtimeId, 'BOOKED'] : [request.showtimeId, 'BOOKED', seatId],
        );
        if (occupied.length > 0) {
          throw new Error('Seat ' + seatId + ' is already occupied!');
        }

        const seat = await m.findOne(Seat, { where: { id: requireId(seatId) } });
        if (!seat) throw new Error('Seat not found: ' + seatId);

        const ticket = new Ticket();
        ticket.orderCode = sharedOrderCode;
        ticket.showtime = showtime;
        ticket.seat = seat;
        ticket.user = user;
        ticket.status = 'BOOKED';
        ticket.finalPrice = this.determinePrice(seat, request, showtime);

        try {
          savedTickets.push(await m.save(ticket));
        } catch (e) {
          throw translateSqlError(e, HIBERNATE_SQL.insertTicket);
        }
      }

      return savedTickets;
    });
  }
}
