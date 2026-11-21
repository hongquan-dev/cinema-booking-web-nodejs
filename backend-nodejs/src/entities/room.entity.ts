import { randomUUID } from 'crypto';
import { BeforeInsert, BeforeUpdate, Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { LocalDateTimeColumn } from '../common/db-columns';
import { nowLocalDateTime } from '../common/local-date-time';
import { Cinema } from './cinema.entity';
import { jsonOf } from './json';

@Entity({ name: 'rooms' })
export class Room {
  @PrimaryColumn('uuid')
  id: string;

  /** @ManyToOne(fetch = EAGER) */
  @ManyToOne(() => Cinema, { eager: true, nullable: false })
  @JoinColumn({ name: 'cinema_id' })
  cinema: Cinema;

  @Column({ type: 'varchar', name: 'name' })
  name: string;

  @Column({ type: 'varchar', name: 'room_type', length: 50, nullable: true })
  roomType: string | null = '2D';

  @Column({ type: 'int', name: 'rows_count' })
  rowsCount: number = 0;

  @Column({ type: 'int', name: 'cols_count' })
  colsCount: number = 0;

  @Column({ type: 'int', name: 'total_seats' })
  totalSeats: number = 0;

  @LocalDateTimeColumn('created_at')
  createdAt: string | null;

  @LocalDateTimeColumn('updated_at')
  updatedAt: string | null;

  @BeforeInsert()
  protected onCreate() {
    if (!this.id) this.id = randomUUID();
    this.createdAt = nowLocalDateTime();
    this.updatedAt = nowLocalDateTime();
    if (this.totalSeats === 0 && this.rowsCount > 0 && this.colsCount > 0) {
      this.totalSeats = this.rowsCount * this.colsCount;
    }
  }

  @BeforeUpdate()
  protected onUpdate() {
    this.updatedAt = nowLocalDateTime();
    this.totalSeats = this.rowsCount * this.colsCount;
  }

  toJSON() {
    return jsonOf(this, ['id', 'cinema', 'name', 'roomType', 'rowsCount', 'colsCount', 'totalSeats', 'createdAt', 'updatedAt']);
  }
}
