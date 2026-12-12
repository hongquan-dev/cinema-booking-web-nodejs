import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { LocalDateTimeColumn } from '../common/db-columns';

export const CheckinSessionStatus = ['WAITING', 'SUCCESS', 'EXPIRED', 'CANCELLED'] as const;
export type CheckinSessionStatus = (typeof CheckinSessionStatus)[number];

/**
 * NOT IN JAVA: one QR code shown at the counter for an order, created by migrations/006-checkin.sql
 * (synchronize=false, the decorators only document the schema). Only the SHA-256 of the token is stored; the token
 * itself lives in the QR code. A scan by another account does not consume the session.
 */
@Entity({ name: 'checkin_sessions' })
@Index('ix_checkin_sessions_order_code', ['orderCode'])
@Index('ux_checkin_sessions_waiting_short_code', ['shortCode'], { unique: true, where: `"status" = 'WAITING'` })
export class CheckinSession {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'varchar', name: 'order_code', length: 50 })
  orderCode: string;

  @Column({ type: 'char', name: 'token_hash', length: 64, unique: true })
  tokenHash: string;

  @Column({ type: 'char', name: 'short_code', length: 6 })
  shortCode: string;

  @Column({ type: 'varchar', name: 'status', length: 10 })
  status: CheckinSessionStatus;

  @Column({ type: 'uuid', name: 'created_by', nullable: true })
  createdBy: string | null;

  @LocalDateTimeColumn('created_at', { nullable: false, update: false })
  createdAt: string;

  @LocalDateTimeColumn('expires_at', { nullable: false })
  expiresAt: string;

  @LocalDateTimeColumn('completed_at')
  completedAt: string | null;

  @Column({ type: 'integer', name: 'wrong_user_attempts', default: 0 })
  wrongUserAttempts: number;

  @Column({ type: 'varchar', name: 'last_wrong_username', length: 255, nullable: true })
  lastWrongUsername: string | null;
}
