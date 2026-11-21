import { randomUUID } from 'crypto';
import { BeforeInsert, BeforeUpdate, Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { DecimalColumn, LocalDateTimeColumn } from '../common/db-columns';
import { nowLocalDateTime } from '../common/local-date-time';
import type { TicketStatus } from './enums';
import { jsonOf } from './json';
import { Seat } from './seat.entity';
import { Showtime } from './showtime.entity';
import { User } from './user.entity';

@Entity({ name: 'tickets' })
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
