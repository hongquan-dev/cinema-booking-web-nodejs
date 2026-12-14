import { CallHandler, ExecutionContext, Injectable, NestInterceptor, Optional } from '@nestjs/common';
import type { Request } from 'express';
import { tap } from 'rxjs/operators';
import { AuditLogService } from './audit-log.service';
import { ResponseEntity } from './response-entity';
import { messageOf } from './errors';
import { securityLog } from './security-log';

const ADMIN_PREFIX = '/api/admin/';
/** Customer care chat: opening a conversation marks it as read, which is not an admin decision worth a record. */
const SUPPORT_READ_PATH = /^\/api\/admin\/support\/conversations\/[^/]+\/read$/;
const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * OWASP A09-3: audit trail of every write (POST/PUT/PATCH/DELETE) under /api/admin/** - who, what route,
 * which target id, which fields (sensitive / personal values redacted by securityLog), result status.
 * Each record is written to stdout AND, through AuditLogService, into the append-only audit_logs table
 * (migrations/002-audit-logs.sql); the INSERT is fire-and-forget and never delays or fails the request.
 * OWASP A09-4: controllers turn errors into ResponseEntity 5xx without logging; those are logged here too.
 *
 * Registered AFTER ResponseEntityInterceptor (app.module.ts) so it is the inner one and sees the ResponseEntity.
 * Thrown errors are answered by SpringErrorFilter (which logs 5xx ones itself).
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(@Optional() private readonly auditLog?: AuditLogService) {}

  intercept(context: ExecutionContext, next: CallHandler) {
    if (context.getType() !== 'http') return next.handle();
    const req = context.switchToHttp().getRequest<Request>();
    const audited = !READ_METHODS.has(req.method) && req.path.startsWith(ADMIN_PREFIX) && !SUPPORT_READ_PATH.test(req.path);

    return next.handle().pipe(
      tap({
        next: (value) => {
          const status = value instanceof ResponseEntity ? value.statusCode : 200;
          if (audited) this.audit(req, status < 400 ? 'success' : 'failure', { status });
          if (status >= 500) {
            securityLog('HTTP_SERVER_ERROR', { outcome: 'error', status, message: errorMessageOf(value) });
          }
        },
        error: (e: unknown) => {
          if (audited) this.audit(req, 'error', { error: messageOf(e) });
        },
      }),
    );
  }

  private audit(req: Request, outcome: 'success' | 'failure' | 'error', extra: Record<string, unknown>) {
    const params = (req.params ?? {}) as Record<string, string>;
    const body = req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body) ? req.body : undefined;
    const resource = req.path.slice(ADMIN_PREFIX.length).split('/')[0];
    const record = securityLog('ADMIN_ACTION', {
      outcome,
      action: `${req.method} ${(req.route as { path?: string } | undefined)?.path ?? req.path}`,
      resource,
      targetId: params.id ?? Object.values(params)[0] ?? null,
      // private conversation with a customer: who answered which one is recorded, not what was written
      changes: resource === 'support' ? undefined : body,
      ...extra,
    });
    try {
      this.auditLog?.record(record);
    } catch {
      // the durable copy must never break the request (stdout line already written)
    }
  }
}

function errorMessageOf(value: unknown): unknown {
  const body = value instanceof ResponseEntity ? value.body : value;
  if (typeof body === 'string') return body;
  if (body && typeof body === 'object' && 'message' in body) return (body as { message: unknown }).message;
  return null;
}
