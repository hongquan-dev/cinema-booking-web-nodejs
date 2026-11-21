import { randomUUID } from 'crypto';
import { BeforeInsert, Entity, PrimaryColumn } from 'typeorm';
import { LocalDateColumn } from '../common/db-columns';
import { jsonOf } from './json';

@Entity({ name: 'movie_show_dates' })
export class MovieShowDate {
  @PrimaryColumn('uuid')
  id: string;

  /** LocalDate "yyyy-MM-dd" */
  @LocalDateColumn('show_date', { nullable: false })
  showDate: string;

  @BeforeInsert()
  protected onCreate() {
    if (!this.id) this.id = randomUUID();
  }

  toJSON() {
    return jsonOf(this, ['id', 'showDate']);
  }
}
