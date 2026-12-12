import { Column, Entity, PrimaryColumn } from 'typeorm';
import { LocalDateTimeColumn } from '../common/db-columns';

/** QR: QR code scanned; CODE: 6-digit code typed by the customer; MANUAL: admin, after checking an ID. */
export const CheckinMethod = ['QR', 'CODE', 'MANUAL'] as const;
export type CheckinMethod = (typeof CheckinMethod)[number];

/**
 * NOT IN JAVA: counter check-in of an order (the tickets sharing an order_code), created by
 * migrations/006-checkin.sql (synchronize=false, the decorators only document the schema). Written and read with
 * SQL by CheckinService / checkin-store.ts. user_id / checked_in_by have no FK so the record survives the user.
 */
@Entity({ name: 'order_checkins' })
export class OrderCheckin {
  @PrimaryColumn({ type: 'varchar', name: 'order_code', length: 50 })
  orderCode: string;

  @Column({ type: 'uuid', name: 'user_id', nullable: true })
  userId: string | null;

  @Column({ type: 'varchar', name: 'method', length: 10 })
  method: CheckinMethod;

  @LocalDateTimeColumn('checked_in_at', { nullable: false })
  checkedInAt: string;

  @Column({ type: 'uuid', name: 'checked_in_by', nullable: true })
  checkedInBy: string | null;

  @LocalDateTimeColumn('printed_at')
  printedAt: string | null;

  @Column({ type: 'integer', name: 'print_count', default: 0 })
  printCount: number;
}
