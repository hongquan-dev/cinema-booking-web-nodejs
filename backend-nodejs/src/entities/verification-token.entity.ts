import { randomUUID } from 'crypto';
import { BeforeInsert, Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { LocalDateTimeColumn } from '../common/db-columns';
import { nowLocalDateTime, plusMinutes } from '../common/local-date-time';
import { jsonOf } from './json';
import { User } from './user.entity';

@Entity({ name: 'verification_tokens' })
export class VerificationToken {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'varchar', name: 'token', nullable: true })
  token: string | null;

  @LocalDateTimeColumn('expiry_date')
  expiryDate: string | null;

  @ManyToOne(() => User, { eager: true, nullable: false })
  @JoinColumn({ name: 'user_id' })
  user: User;

  /** new VerificationToken(token, user, expiryTimeInMinutes) */
  static of(token: string, user: User, expiryTimeInMinutes: number) {
    const t = new VerificationToken();
    t.token = token;
    t.user = user;
    t.expiryDate = plusMinutes(nowLocalDateTime(), expiryTimeInMinutes);
    return t;
  }

  @BeforeInsert()
  protected onCreate() {
    if (!this.id) this.id = randomUUID();
  }

  toJSON() {
    return jsonOf(this, ['id', 'token', 'expiryDate', 'user']);
  }
}
