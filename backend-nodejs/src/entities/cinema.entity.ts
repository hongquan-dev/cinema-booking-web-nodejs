import { randomUUID } from 'crypto';
import { BeforeInsert, BeforeUpdate, Column, Entity, PrimaryColumn } from 'typeorm';
import { LocalDateTimeColumn } from '../common/db-columns';
import { nowLocalDateTime } from '../common/local-date-time';
import { jsonOf } from './json';

@Entity({ name: 'cinemas' })
export class Cinema {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'varchar', name: 'name' })
  name: string;

  @Column({ type: 'text', name: 'address' })
  address: string;

  @Column({ type: 'varchar', name: 'phone_number', length: 20, nullable: true })
  phoneNumber: string | null;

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
    return jsonOf(this, ['id', 'name', 'address', 'phoneNumber', 'createdAt', 'updatedAt']);
  }
}
