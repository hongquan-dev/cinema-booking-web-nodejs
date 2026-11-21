import { randomUUID } from 'crypto';
import { BeforeInsert, BeforeUpdate, Column, Entity, PrimaryColumn } from 'typeorm';
import { DecimalColumn, LocalDateTimeColumn, LocalTimeColumn } from '../common/db-columns';
import { nowLocalDateTime } from '../common/local-date-time';
import type { CustomerType, DayType, MovieFormat, SeatType } from './enums';
import { jsonOf } from './json';

@Entity({ name: 'ticket_prices' })
export class TicketPrice {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'varchar', name: 'seat_type', nullable: true })
  seatType: SeatType | null;

  @Column({ type: 'varchar', name: 'movie_format', nullable: true })
  movieFormat: MovieFormat | null;

  @Column({ type: 'varchar', name: 'day_type', nullable: true })
  dayType: DayType | null;

  /** LocalTime "HH:mm:ss" */
  @LocalTimeColumn('start_range', { nullable: false })
  startRange: string;

  @LocalTimeColumn('end_range', { nullable: false })
  endRange: string;

  @Column({ type: 'varchar', name: 'customer_type', nullable: true })
  customerType: CustomerType | null;

  @DecimalColumn('ticket_price', { precision: 10, scale: 2, nullable: false })
  ticketPrice: number;

  @Column({ type: 'varchar', name: 'description', nullable: true })
  description: string | null;

  @LocalDateTimeColumn('created_at')
  createdAt: string | null;

  @LocalDateTimeColumn('updated_at')
  updatedAt: string | null;

  @BeforeInsert()
  protected onCreate() {
    if (!this.id) this.id = randomUUID();
    this.createdAt = nowLocalDateTime();
    this.updatedAt = nowLocalDateTime();
  }

  @BeforeUpdate()
  protected onUpdate() {
    this.updatedAt = nowLocalDateTime();
  }

  toJSON() {
    return jsonOf(this, ['id', 'seatType', 'movieFormat', 'dayType', 'startRange', 'endRange', 'customerType', 'ticketPrice', 'description', 'createdAt', 'updatedAt']);
  }
}
