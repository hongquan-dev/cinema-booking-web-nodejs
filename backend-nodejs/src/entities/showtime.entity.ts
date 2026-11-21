import { randomUUID } from 'crypto';
import { BeforeInsert, BeforeUpdate, Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { DecimalColumn, LocalDateTimeColumn } from '../common/db-columns';
import { nowLocalDateTime, plusMinutes } from '../common/local-date-time';
import { jsonOf } from './json';
import { Movie } from './movie.entity';
import { Room } from './room.entity';

@Entity({ name: 'showtimes' })
export class Showtime {
  @PrimaryColumn('uuid')
  id: string;

  @ManyToOne(() => Movie, { eager: true, nullable: false })
  @JoinColumn({ name: 'movie_id' })
  movie: Movie;

  @ManyToOne(() => Room, { eager: true, nullable: false })
  @JoinColumn({ name: 'room_id' })
  room: Room;

  @LocalDateTimeColumn('start_time', { nullable: false })
  startTime: string;

  @LocalDateTimeColumn('end_time', { nullable: false })
  endTime: string;

  @Column({ type: 'varchar', name: 'format', length: 50 })
  format: string;

  @DecimalColumn('base_price', { precision: 10, scale: 2, nullable: false })
  basePrice: number;

  @LocalDateTimeColumn('created_at')
  createdAt: string | null;

  @LocalDateTimeColumn('updated_at')
  updatedAt: string | null;

  @BeforeInsert()
  protected onCreate() {
    if (!this.id) this.id = randomUUID();
    this.createdAt = nowLocalDateTime();
    this.updatedAt = nowLocalDateTime();
    this.calculateEndTime();
  }

  @BeforeUpdate()
  protected onUpdate() {
    this.updatedAt = nowLocalDateTime();
    this.calculateEndTime();
  }

  /** endTime = startTime + movie.duration + 20 minutes */
  calculateEndTime() {
    if (this.movie != null && this.startTime != null && this.movie.duration != null) {
      this.endTime = plusMinutes(this.startTime, this.movie.duration + 20);
    }
  }

  toJSON() {
    return jsonOf(this, ['id', 'movie', 'room', 'startTime', 'endTime', 'format', 'basePrice', 'createdAt', 'updatedAt']);
  }
}
