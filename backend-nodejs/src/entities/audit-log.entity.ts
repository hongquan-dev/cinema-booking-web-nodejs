import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/**
 * OWASP A09-3 (NOT IN JAVA): durable, append-only audit trail of admin writes, created by
 * migrations/002-audit-logs.sql (synchronize=false, the decorators only document the schema).
 * Rows are only ever INSERTed (AuditLogService); UPDATE / DELETE / TRUNCATE are refused by a trigger.
 */
@Entity({ name: 'audit_logs' })
export class AuditLog {
  /** BIGSERIAL: returned as a string by the pg driver */
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: string;

  @Column({ type: 'timestamptz' })
  at: Date;

  @Column({ type: 'varchar', length: 50 })
  event: string;

  @Column({ type: 'varchar', length: 10, nullable: true })
  outcome: string | null;

  /** no FK: the trail must survive the deletion of the user */
  @Column({ type: 'uuid', name: 'actor_id', nullable: true })
  actorId: string | null;

  @Column({ type: 'varchar', length: 45, nullable: true })
  ip: string | null;

  @Column({ type: 'varchar', name: 'request_id', length: 64, nullable: true })
  requestId: string | null;

  /** e.g. "PUT /api/admin/ticket-prices/:id" */
  @Column({ type: 'varchar', length: 200, nullable: true })
  action: string | null;

  /** e.g. "ticket-prices" */
  @Column({ type: 'varchar', name: 'target_type', length: 50, nullable: true })
  targetType: string | null;

  @Column({ type: 'varchar', name: 'target_id', length: 100, nullable: true })
  targetId: string | null;

  @Column({ type: 'smallint', nullable: true })
  status: number | null;

  /** remaining, already redacted fields (changes, error, method, path, level) */
  @Column({ type: 'jsonb', nullable: true })
  details: Record<string, unknown> | null;
}
