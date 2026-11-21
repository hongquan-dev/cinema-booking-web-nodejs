import { randomUUID } from 'crypto';
import { BeforeInsert, BeforeUpdate, Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { DecimalColumn, LocalDateTimeColumn } from '../common/db-columns';
import { nowLocalDateTime } from '../common/local-date-time';
import { jsonOf } from './json';
import { Room } from './room.entity';

@Entity({ name: 'seats' })
export class Seat {
  @PrimaryColumn('uuid')
  id: string;

  @ManyToOne(() => Room, { eager: true, nullable: false })
  @JoinColumn({ name: 'room_id' })
  room: Room;

  @Column({ type: 'int', name: 'row_index' })
  rowIndex: number;

  @Column({ type: 'int', name: 'col_index' })
  colIndex: number;

  @Column({ type: 'varchar', name: 'seat_number', length: 10 })
  seatNumber: string;

  @Column({ type: 'varchar', name: 'seat_type', length: 50, nullable: true })
  seatType: string | null = 'STANDARD';

  @Column({ type: 'varchar', name: 'color_code', length: 10, nullable: true })
  colorCode: string | null = '#CBD5E1';

  /** BigDecimal(10,2) */
  @DecimalColumn('extra_price', { precision: 10, scale: 2 })
  extraPrice: number | null = 0;

  /** Java field `Boolean isActive` with getter getIsActive() -> JSON "isActive" */
  @Column({ type: 'boolean', name: 'is_active' })
  isActive: boolean | null = true;

  @LocalDateTimeColumn('created_at')
  createdAt: string | null;

  @LocalDateTimeColumn('updated_at')
  updatedAt: string | null;

  @BeforeInsert()
  protected onCreate() {
    if (!this.id) this.id = randomUUID();
    this.createdAt = nowLocalDateTime();
    this.updatedAt = nowLocalDateTime();
    if (this.extraPrice == null) this.extraPrice = 0;
    if (this.isActive == null) this.isActive = true;
  }

  @BeforeUpdate()
  protected onUpdate() {
    this.updatedAt = nowLocalDateTime();
  }

  toJSON() {
    return jsonOf(this, ['id', 'room', 'rowIndex', 'colIndex', 'seatNumber', 'seatType', 'colorCode', 'extraPrice', 'isActive', 'createdAt', 'updatedAt']);
  }
}
