import { randomUUID } from 'crypto';
import { BeforeInsert, BeforeUpdate, Column, Entity, Exclusion, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { DecimalColumn, LocalDateTimeColumn } from '../common/db-columns';
import { nowLocalDateTime } from '../common/local-date-time';
import type { PaymentMethod, TicketStatus } from './enums';
import { jsonOf } from './json';
import { Seat } from './seat.entity';
import { Showtime } from './showtime.entity';
import { User } from './user.entity';

/**
 * DB constraints (OWASP A06-5/A06-8), created by migrations/001-ticket-constraints.sql (synchronize=false,
 * so these decorators only document the schema):
 * - one active (PENDING/BOOKED) ticket per seat and showtime;
 * - a seat appears once per order; an order code belongs to a single user and a single showtime.
 */
@Entity({ name: 'tickets' })
@Index('ux_ticket_active_seat', ['showtime', 'seat'], { unique: true, where: `"status" IN ('PENDING', 'BOOKED')` })
@Index('ux_ticket_order_seat', ['orderCode', 'seat'], { unique: true })
@Exclusion('ex_ticket_order_code_user', 'USING gist ("order_code" WITH =, "user_id" WITH <>)')
@Exclusion('ex_ticket_order_code_showtime', 'USING gist ("order_code" WITH =, "showtime_id" WITH <>)')
export class Ticket {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'varchar', name: 'order_code' })
  orderCode: string;

  @ManyToOne(() => Showtime, { eager: true, nullable: true })
  @JoinColumn({ name: 'showtime_id' })
  showtime: Showtime | null;

  @ManyToOne(() => Seat, { eager: true, nullable: true })
  @JoinColumn({ name: 'seat_id' })
  seat: Seat | null;

  @ManyToOne(() => User, { eager: true, nullable: true })
  @JoinColumn({ name: 'user_id' })
  user: User | null;

  @Column({ type: 'varchar', name: 'status', nullable: true })
  status: TicketStatus | null;

  @DecimalColumn('final_price')
  finalPrice: number | null;

  /** migrations/008; NULL = order older than it (VNPay) */
  @Column({ type: 'varchar', name: 'payment_method', length: 10, nullable: true })
  paymentMethod: PaymentMethod | null;

  /** @Column(updatable = false) */
  @LocalDateTimeColumn('created_at', { update: false })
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
    return jsonOf(this, ['id', 'orderCode', 'showtime', 'seat', 'user', 'status', 'finalPrice', 'createdAt', 'updatedAt']);
  }
}
