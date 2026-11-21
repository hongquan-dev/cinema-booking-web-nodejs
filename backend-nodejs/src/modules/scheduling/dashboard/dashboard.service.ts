import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { compareLocal } from '../../../common/local-date-time';
import { Page, PageRequest } from '../../../common/page';
import type { TicketStatus } from '../../../entities';
import { IllegalArgumentError, javaGroupingByValues, npe, springPage } from '../common/java-support';
import { javaYearMonthParse, lengthOfMonth, pgTimestamp, yearMonthIsBefore } from '../common/java-time';
import { CinemaMonthlyRevenueResponse, CinemaRevenueResponse, MovieRevenueResponse } from './dto/revenue.dto';

const BOOKED_CANCELLED: TicketStatus[] = ['BOOKED', 'CANCELLED'];

/**
 * Hibernate 6 paging clause: "fetch first ? rows only" on the first page, "offset ? rows fetch first ? rows only"
 * after. The report queries have no ORDER BY (JAVA-PARITY: database order), so the SQL is kept as close as
 * possible to Hibernate's to get the same plan, hence the same row order.
 */
const pageClause = (pr: PageRequest) => (pr.offset > 0 ? ' OFFSET $3 ROWS FETCH FIRST $4 ROWS ONLY' : ' FETCH FIRST $3 ROWS ONLY');
const pageParams = (pr: PageRequest) => (pr.offset > 0 ? [pr.offset, pr.size] : [pr.size]);

/** BigDecimal additions done in JS: keep the 2-decimal scale of the numeric columns exact. */
const addMoney = (a: number, b: number) => Math.round((a + b) * 100) / 100;

/**
 * Port of services/admin/DashboardService.java (+ the TicketRepository / UserRepository queries it uses,
 * reimplemented here as SQL equivalent to the JPQL).
 */
@Injectable()
export class DashboardService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /** calculateTotalRevenueByDate: SUM(finalPrice) WHERE status IN (BOOKED, CANCELLED) AND DATE(createdAt) = :date */
  async getRevenueByDate(date: string): Promise<number> {
    // JAVA-PARITY: DashboardService.java:35 counts CANCELLED tickets as revenue.
    const rows = await this.dataSource.query(
      'SELECT SUM(t.final_price) AS total FROM tickets t WHERE t.status IN ($1, $2) AND DATE(t.created_at) = $3',
      [...BOOKED_CANCELLED, date],
    );
    return rows[0]?.total ?? 0;
  }

  async getNewUsersCountByDateRange(startDate: string, endDate: string): Promise<number> {
    if (compareLocal(endDate, startDate) < 0) {
      throw new IllegalArgumentError('The end date must not be earlier than the start date');
    }
    // JAVA-PARITY: endDate.atTime(23, 59, 59) excludes anything in the last (fractional) second of the day.
    const rows = await this.dataSource.query(
      'SELECT COUNT(u.id) AS cnt FROM users u WHERE u.created_at >= $1 AND u.created_at <= $2',
      [`${startDate} 00:00:00`, `${endDate} 23:59:59`],
    );
    return Number(rows[0].cnt);
  }

  async getTotalTicketsByDateRange(startDate: string, endDate: string): Promise<number> {
    if (compareLocal(endDate, startDate) < 0) {
      throw new IllegalArgumentError('The end date must not be earlier than the start date');
    }
    // JAVA-PARITY: end = 23:59:59 (sub-second tail of the day excluded); CANCELLED tickets are counted.
    const rows = await this.dataSource.query(
      'SELECT COUNT(t.id) AS cnt FROM tickets t WHERE t.status IN ($1, $2) AND t.created_at >= $3 AND t.created_at <= $4',
      [...BOOKED_CANCELLED, `${startDate} 00:00:00`, `${endDate} 23:59:59`],
    );
    return Number(rows[0].cnt);
  }

  async getTotalRevenueByDateRange(startDate: string, endDate: string): Promise<number> {
    if (compareLocal(endDate, startDate) < 0) {
      throw new IllegalArgumentError('The end date must not be earlier than the start date');
    }
    // JAVA-PARITY: only BOOKED here (unlike /revenue), and the 23:59:59 upper bound.
    const rows = await this.dataSource.query(
      'SELECT SUM(t.final_price) AS total FROM tickets t WHERE t.status IN ($1) AND t.created_at BETWEEN $2 AND $3',
      ['BOOKED', `${startDate} 00:00:00`, `${endDate} 23:59:59`],
    );
    return rows[0]?.total ?? 0;
  }

  async getMovieRevenueReport(page: number, size: number): Promise<Page<MovieRevenueResponse>> {
    if (page < 1) throw new IllegalArgumentError('Page number must be at least 1');
    if (size <= 0) throw new IllegalArgumentError('Page size must be greater than 0');
    const pr = PageRequest.of(page - 1, size);

    const from =
      'FROM tickets t JOIN showtimes s ON s.id = t.showtime_id JOIN movies m ON m.id = s.movie_id ' +
      'WHERE t.status IN ($1, $2) GROUP BY m.movie_name';
    const rows = await this.dataSource.query(
      `SELECT m.movie_name AS name, COUNT(t.id) AS cnt, SUM(t.final_price) AS total ${from}${pageClause(pr)}`,
      [...BOOKED_CANCELLED, ...pageParams(pr)],
    );
    const content: MovieRevenueResponse[] = rows.map((r: any) => ({
      movieName: r.name,
      totalTickets: r.cnt == null ? null : Number(r.cnt),
      totalRevenue: r.total,
    }));
    return springPage(content, pr, () => this.groupedCount(from, BOOKED_CANCELLED));
  }

  async getAllCinemaRevenueReport(page: number, size: number): Promise<Page<CinemaRevenueResponse>> {
    if (page < 1) throw new IllegalArgumentError('Page number must be at least 1');
    if (size <= 0) throw new IllegalArgumentError('Page size must be greater than 0');
    const pr = PageRequest.of(page - 1, size);

    const from =
      'FROM tickets t JOIN showtimes s ON s.id = t.showtime_id JOIN rooms r ON r.id = s.room_id ' +
      'JOIN cinemas c ON c.id = r.cinema_id WHERE t.status IN ($1, $2) GROUP BY c.name';
    const rows = await this.dataSource.query(
      `SELECT c.name AS name, COUNT(t.id) AS cnt, SUM(t.final_price) AS total ${from}${pageClause(pr)}`,
      [...BOOKED_CANCELLED, ...pageParams(pr)],
    );
    const content: CinemaRevenueResponse[] = rows.map((r: any) => ({
      cinemaName: r.name,
      totalTickets: r.cnt == null ? null : Number(r.cnt),
      totalRevenue: r.total,
    }));
    return springPage(content, pr, () => this.groupedCount(from, BOOKED_CANCELLED));
  }

  /**
   * JAVA-PARITY: Spring Data derives the count query as `SELECT COUNT(t) ... GROUP BY x`, which returns one
   * row per group; JpaQueryExecution.PagedExecution then uses the single value when there is exactly one
   * group (=> totalItems = number of TICKETS of that group) and the number of rows otherwise
   * (verified: one cinema-name group with 6 tickets -> totalItems 6, totalPages 6).
   */
  private async groupedCount(from: string, params: unknown[]): Promise<number> {
    const totals = await this.dataSource.query(`SELECT COUNT(t.id) AS cnt ${from}`, params);
    return totals.length === 1 ? Number(totals[0].cnt) : totals.length;
  }

  async getCinemaRevenueByMonthRange(startMonth: string, endMonth: string): Promise<CinemaMonthlyRevenueResponse[]> {
    const startYM = javaYearMonthParse(startMonth);
    const endYM = javaYearMonthParse(endMonth);

    if (yearMonthIsBefore(endYM, startYM)) {
      throw new IllegalArgumentError('End month must not be earlier than start month');
    }

    const start = pgTimestamp(startYM.year, startYM.month, 1, '00:00:00');
    const end = pgTimestamp(endYM.year, endYM.month, lengthOfMonth(endYM.year, endYM.month), '23:59:59');

    const rawData: { name: string | null; created_at: string; cnt: number; total: number | null }[] =
      await this.dataSource.query(
        'SELECT c.name AS name, t.created_at AS created_at, COUNT(t.id) AS cnt, SUM(t.final_price) AS total ' +
          'FROM tickets t JOIN showtimes s ON s.id = t.showtime_id JOIN rooms r ON r.id = s.room_id ' +
          'JOIN cinemas c ON c.id = r.cinema_id ' +
          'WHERE t.status IN ($1, $2) AND t.created_at >= $3 AND t.created_at <= $4 GROUP BY c.name, t.created_at ' +
          // The JPQL has no ORDER BY; PostgreSQL answers Hibernate's statement with a sorted GroupAggregate,
          // i.e. rows ordered by (name, created_at). That order decides the HashMap bin order below, so it is
          // made explicit here (node-pg's unnamed statements may get a HashAggregate plan instead).
          'ORDER BY c.name, t.created_at',
        [...BOOKED_CANCELLED, start, end],
      );

    const monthOf = (createdAt: string) => `${createdAt.slice(5, 7)}/${createdAt.slice(0, 4)}`; // "MM/yyyy"
    const groups = new Map<string, typeof rawData>();
    for (const row of rawData) {
      const key = row.name + '_' + monthOf(row.created_at);
      const list = groups.get(key) ?? [];
      list.push(row);
      groups.set(key, list);
    }

    const results = new Map<string, CinemaMonthlyRevenueResponse>();
    for (const [key, list] of groups) {
      let tickets = 0;
      let revenue = 0;
      for (const row of list) tickets += Number(row.cnt);
      for (const row of list) {
        // JAVA-PARITY: BigDecimal::add on a NULL SUM (all final prices null) -> NPE
        if (row.total == null) throw npe('Cannot read field "intCompact" because "augend" is null');
        revenue = addMoney(revenue, row.total);
      }
      results.set(key, {
        cinemaName: list[0].name,
        monthYear: monthOf(list[0].created_at),
        totalTickets: tickets,
        totalRevenue: revenue,
      });
    }
    // JAVA-PARITY: Collectors.groupingBy(...).values() -> java.util.HashMap iteration order of the String keys.
    return javaGroupingByValues(results);
  }
}
