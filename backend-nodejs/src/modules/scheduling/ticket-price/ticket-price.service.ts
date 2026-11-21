import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Page, PageRequest } from '../../../common/page';
import { CustomerType, DayType, MovieFormat, SeatType, TicketPrice } from '../../../entities';
import { IllegalArgumentError, hibernateStatementError, springPage } from '../common/java-support';
import {
  readBigDecimal,
  readEnum,
  readLocalDateTime,
  readLocalTime,
  readString,
  readUuid,
} from '../common/jackson';

const INSERT_SQL =
  'insert into ticket_prices (created_at,customer_type,day_type,description,end_range,movie_format,seat_type,start_range,ticket_price,updated_at,id) values (?,?,?,?,?,?,?,?,?,?,?)';
const UPDATE_SQL =
  'update ticket_prices set created_at=?,customer_type=?,day_type=?,description=?,end_range=?,movie_format=?,seat_type=?,start_range=?,ticket_price=?,updated_at=? where id=?';
const DELETE_SQL = 'delete from ticket_prices where id=?';

/** @RequestBody TicketPrice: Jackson binds every entity property (id/createdAt/updatedAt included). */
export interface TicketPriceBody {
  id: string | null;
  seatType: SeatType | null;
  movieFormat: MovieFormat | null;
  dayType: DayType | null;
  startRange: string | null;
  endRange: string | null;
  customerType: CustomerType | null;
  ticketPrice: number | null;
  description: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export function bindTicketPrice(body: Record<string, unknown>): TicketPriceBody {
  return {
    id: readUuid(body.id),
    seatType: readEnum(body.seatType, SeatType),
    movieFormat: readEnum(body.movieFormat, MovieFormat),
    dayType: readEnum(body.dayType, DayType),
    startRange: readLocalTime(body.startRange),
    endRange: readLocalTime(body.endRange),
    customerType: readEnum(body.customerType, CustomerType),
    ticketPrice: readBigDecimal(body.ticketPrice),
    description: readString(body.description),
    createdAt: readLocalDateTime(body.createdAt),
    updatedAt: readLocalDateTime(body.updatedAt),
  };
}

const COPIED_FIELDS = [
  'seatType',
  'movieFormat',
  'dayType',
  'startRange',
  'endRange',
  'customerType',
  'ticketPrice',
  'description',
] as const;

/** Port of services/admin/TicketPriceService.java */
@Injectable()
export class TicketPriceService {
  constructor(@InjectRepository(TicketPrice) private readonly ticketPriceRepository: Repository<TicketPrice>) {}

  /** ticketPriceRepository.save(ticketPrice) - persist, or merge when the body carried an id. */
  async createTicketPrice(body: TicketPriceBody): Promise<TicketPrice> {
    if (body.id != null) return this.merge(body);
    const entity = new TicketPrice();
    for (const f of COPIED_FIELDS) (entity as any)[f] = body[f];
    entity.createdAt = body.createdAt;
    entity.updatedAt = body.updatedAt;
    try {
      return await this.ticketPriceRepository.save(entity); // @BeforeInsert overrides createdAt/updatedAt
    } catch (e) {
      throw hibernateStatementError(e, INSERT_SQL);
    }
  }

  /**
   * JAVA-PARITY: the entity is bound straight from the request body, so a client-supplied "id" makes
   * SimpleJpaRepository.save() call em.merge(): an existing row is overwritten (createdAt included),
   * an unknown id fails with Hibernate's optimistic-lock message.
   */
  private async merge(body: TicketPriceBody): Promise<TicketPrice> {
    const existing = await this.ticketPriceRepository.findOne({ where: { id: body.id! } });
    if (!existing) {
      throw new Error(
        `Row was updated or deleted by another transaction (or unsaved-value mapping was incorrect): [com.example.cinema_booking_backend.entity.TicketPrice#${body.id}]`,
      );
    }
    for (const f of COPIED_FIELDS) (existing as any)[f] = body[f];
    existing.createdAt = body.createdAt;
    existing.updatedAt = body.updatedAt;
    try {
      return await this.ticketPriceRepository.save(existing);
    } catch (e) {
      throw hibernateStatementError(e, UPDATE_SQL);
    }
  }

  async getAllTicketPricesPaged(page: number, size: number): Promise<Page<TicketPrice>> {
    if (page < 1) throw new IllegalArgumentError('Page number must be at least 1');
    if (size <= 0) throw new IllegalArgumentError('Page size must be greater than 0');

    const pr = PageRequest.of(page - 1, size);
    const content = await this.ticketPriceRepository.find({
      order: { ticketPrice: 'ASC' },
      skip: pr.offset,
      take: pr.size,
    });
    return springPage(content, pr, () => this.ticketPriceRepository.count());
  }

  async getTicketPriceById(id: string): Promise<TicketPrice> {
    const tp = await this.ticketPriceRepository.findOne({ where: { id } });
    if (!tp) throw new Error('Ticket price config not found: ' + id);
    return tp;
  }

  async updateTicketPrice(id: string, details: TicketPriceBody): Promise<TicketPrice> {
    const existing = await this.getTicketPriceById(id);
    for (const f of COPIED_FIELDS) (existing as any)[f] = details[f];
    try {
      return await this.ticketPriceRepository.save(existing);
    } catch (e) {
      throw hibernateStatementError(e, UPDATE_SQL);
    }
  }

  async deleteTicketPrice(id: string): Promise<void> {
    const existing = await this.getTicketPriceById(id);
    try {
      await this.ticketPriceRepository.delete({ id: existing.id });
    } catch (e) {
      throw hibernateStatementError(e, DELETE_SQL);
    }
  }

  /** findSpecificPrice: ... AND :checkTime BETWEEN tp.startRange AND tp.endRange (Optional -> unique result) */
  async calculatePrice(
    format: MovieFormat,
    seat: SeatType,
    day: DayType,
    customer: CustomerType,
    time: string,
  ): Promise<TicketPrice> {
    const rows = await this.ticketPriceRepository
      .createQueryBuilder('tp')
      .where('tp.movie_format = :format', { format })
      .andWhere('tp.seat_type = :seat', { seat })
      .andWhere('tp.day_type = :day', { day })
      .andWhere('tp.customer_type = :customer', { customer })
      .andWhere('CAST(:time AS time) BETWEEN tp.start_range AND tp.end_range', { time })
      .getMany();
    if (rows.length > 1) {
      throw new Error(`Query did not return a unique result: ${rows.length} results were returned`);
    }
    if (rows.length === 0) throw new Error('No ticket price configuration found for the selected criteria');
    return rows[0];
  }
}
