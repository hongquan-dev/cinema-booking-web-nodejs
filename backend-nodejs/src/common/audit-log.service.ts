import { Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { AuditLog } from '../entities/audit-log.entity';
import { securityLog, type SecurityRecord } from './security-log';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** columns of audit_logs; every other field of the record goes into `details` */
const COLUMN_FIELDS = new Set(['at', 'event', 'outcome', 'userId', 'ip', 'requestId', 'action', 'resource', 'targetId', 'status']);

/** PostgreSQL undefined_table: migrations/002-audit-logs.sql not applied. */
function isUndefinedTable(e: unknown): boolean {
  const err = e as { code?: unknown; driverError?: { code?: unknown } } | null;
  return err?.code === '42P01' || err?.driverError?.code === '42P01';
}

function str(v: unknown, max: number): string | null {
  if (v == null || v === '') return null;
  const s = String(v);
  return s.length > max ? s.slice(0, max) : s;
}

/** ADMIN_ACTION security record (already sanitized by securityLog) -> audit_logs row. */
export function toAuditRow(record: SecurityRecord): Partial<AuditLog> {
  const details: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(record)) if (!COLUMN_FIELDS.has(k) && v !== undefined) details[k] = v;
  const at = new Date(record.at);
  const status = typeof record.status === 'number' && Number.isInteger(record.status) ? record.status : null;
  return {
    at: Number.isNaN(at.getTime()) ? new Date() : at,
    event: str(record.event, 50) ?? 'UNKNOWN',
    outcome: str(record.outcome, 10),
    actorId: typeof record.userId === 'string' && UUID.test(record.userId) ? record.userId : null,
    ip: str(record.ip, 45),
    requestId: str(record.requestId, 64),
    action: str(record.action, 200),
    targetType: str(record.resource, 50),
    targetId: str(record.targetId, 100),
    status: status != null && status >= -32768 && status <= 32767 ? status : null,
    details: Object.keys(details).length > 0 ? details : null,
  };
}

/**
 * OWASP A09-3: writes audit records into the append-only audit_logs table (migrations/002-audit-logs.sql),
 * in addition to the stdout JSON line. Fire and forget: the request never waits for, nor fails because of,
 * the INSERT. The first DB failure is logged once (AUDIT_LOG_WRITE_FAILED, level ERROR), later ones are silent;
 * a missing table (42P01) also stops further attempts until the next restart.
 */
@Injectable()
export class AuditLogService {
  private disabled = false;
  private failureLogged = false;
  private pending = new Set<Promise<void>>();

  constructor(@Optional() @InjectRepository(AuditLog) private readonly repository?: Repository<AuditLog>) {}

  record(record: SecurityRecord): void {
    if (this.disabled || !this.repository) return;
    let p: Promise<void>;
    try {
      p = Promise.resolve(this.repository.insert(toAuditRow(record) as Parameters<Repository<AuditLog>['insert']>[0])).then(
        () => undefined,
        (e: unknown) => this.onError(e),
      );
    } catch (e) {
      this.onError(e);
      return;
    }
    this.pending.add(p);
    void p.finally(() => this.pending.delete(p));
  }

  /** Resolves when every write started so far has settled (tests, graceful shutdown). */
  async flush(): Promise<void> {
    await Promise.all([...this.pending]);
  }

  private onError(e: unknown): void {
    const missingTable = isUndefinedTable(e);
    if (missingTable) this.disabled = true;
    if (this.failureLogged) return;
    this.failureLogged = true;
    const code = (e as { code?: unknown } | null)?.code ?? (e as { driverError?: { code?: unknown } } | null)?.driverError?.code;
    securityLog('AUDIT_LOG_WRITE_FAILED', {
      outcome: 'error',
      level: 'ERROR',
      code: typeof code === 'string' ? code : null,
      reason: missingTable ? 'audit_logs table missing (apply migrations/002-audit-logs.sql)' : 'database error',
      writesDisabled: missingTable,
    });
  }
}
