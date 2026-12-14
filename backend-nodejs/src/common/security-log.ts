import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { appConfig } from '../config';
import { AlertWebhook, type AlertNotifier } from './alert-webhook';
import { AlertEngine } from './security-alerts';

/*
 * OWASP A09-1/A09-2/A09-5/A09-6: structured security / audit events.
 *
 * Every event is ONE JSON line on stdout: {at, level, event, outcome, userId, ip, requestId, method, path, ...}.
 * - who/where come from the request context (requestContextMiddleware), so services need no `req` parameter;
 * - values under sensitive keys (password, token, signature, secret, ...) are replaced by "[REDACTED]",
 *   personal data keys (email, phone, address, ...) by "[PII]";
 * - CR/LF and other control characters inside strings are escaped (no forged log lines, A09 log injection);
 * - the path never contains the query string (A09-6).
 * Each event also feeds the alert rules (security-alerts.ts), which add a level "ALERT" line when a threshold is hit.
 */

export type SecurityEvent =
  | 'AUTH_LOGIN_SUCCESS'
  | 'AUTH_LOGIN_FAILED'
  | 'AUTH_LOGIN_LOCKED' // refused: (username, IP) pair locked or username throttled (field `scope`)
  | 'AUTH_ACCOUNT_LOCKED' // this failure locked the (username, client IP) pair
  | 'AUTH_ACCOUNT_THROTTLED' // OWASP A07-1: too many failures on this username from all clients (short 429)
  | 'AUTH_MFA_REQUIRED' // OWASP A07-9: right password, MFA code missing (no token issued)
  | 'AUTH_LOGOUT'
  | 'AUTH_REFRESH_FAILED'
  | 'AUTH_REFRESH_REUSE' // OWASP A07-7: rotated-out refresh token replayed -> all sessions of the user revoked
  | 'AUTH_TOKEN_INVALID' // 401: bad/expired Bearer token
  | 'AUTH_UNAUTHENTICATED' // 401: protected route without token
  | 'ACCESS_DENIED' // 403
  | 'RATE_LIMITED' // 429
  | 'USER_SIGNUP'
  | 'USER_PASSWORD_CHANGED'
  | 'USER_PASSWORD_CHANGE_FAILED'
  | 'USER_ROLE_CHANGED'
  | 'MFA_SETUP' // OWASP A07-9: new pending TOTP secret generated
  | 'MFA_SETUP_FAILED' // wrong current password on setup
  | 'MFA_ENABLED'
  | 'MFA_ENABLE_FAILED'
  | 'MFA_DISABLED'
  | 'MFA_DISABLE_FAILED'
  | 'MFA_LOCKED' // too many wrong MFA codes on setup/disable (429)
  | 'MFA_UNAVAILABLE' // MFA used while MFA_ENCRYPTION_KEY is missing (503)
  | 'USER_EMAIL_CHANGED' // OWASP A07-8
  | 'USER_EMAIL_CHANGE_FAILED' // OWASP A07-8: current password missing or wrong
  | 'PAYMENT_CREATED'
  | 'PAYMENT_REFUSED' // OWASP A06-10/A07-6: create-url by an admin or an unverified account (403)
  | 'PAYMENT_CONFIRMED'
  | 'PAYMENT_FAILED' // VNPay reported a failed/cancelled payment
  | 'PAYMENT_SIGNATURE_INVALID'
  | 'PAYMENT_MERCHANT_INVALID'
  | 'PAYMENT_AMOUNT_MISMATCH'
  | 'PAYMENT_ORDER_NOT_FOUND'
  | 'PAYMENT_IPN_DUPLICATE'
  | 'PAYMENT_NEEDS_REFUND'
  | 'PAYMENT_IPN_ERROR'
  | 'PAYMENT_IPN_REPLAY' // OWASP A08-B2: vnp_TransactionNo already in payment_transactions
  | 'PAYMENT_TRANSFER_IGNORED' // SePay webhook of a transfer that is not for an order (other use of the account)
  | 'PAYMENT_LEDGER_UNAVAILABLE' // payment_transactions / refund_requests missing (migration 004 not applied)
  | 'REFUND_REQUESTED' // OWASP A06-7: refund_requests row created
  | 'REFUND_DUPLICATE' // OWASP A08-B2: refund already queued for this order and reason (replay)
  | 'REFUND_PROCESSED' // admin marked a refund request REFUNDED / REJECTED
  | 'ORDER_CANCELLED'
  | 'CHECKIN_SESSION_CREATED' // counter check-in: QR code shown for an order (admin)
  | 'CHECKIN_SUCCESS' // order checked in (QR / CODE by its owner, MANUAL by an admin)
  | 'CHECKIN_REFUSED' // invalid / expired code, order not BOOKED, outside the window, already checked in
  | 'CHECKIN_WRONG_USER' // a valid code scanned by an account that does not own the order
  | 'CHECKIN_UNAVAILABLE' // order_checkins / checkin_sessions missing (migration 006 not applied)
  | 'TICKETS_PRINTED' // admin printed the tickets of a checked-in order
  | 'ADMIN_ACTION'
  | 'HTTP_SERVER_ERROR'
  | 'DB_ERROR_MASKED' // OWASP A10-11: database details replaced by a generic message in a 4xx body
  | 'EXTERNAL_SERVICE_ERROR' // OWASP A10-4/A10-5: AI/MinIO storage/... call failed or timed out
  | 'UNHANDLED_REJECTION' // OWASP A10-10
  | 'UNCAUGHT_EXCEPTION'
  | 'AUDIT_LOG_WRITE_FAILED' // OWASP A09-3: INSERT into audit_logs failed (logged once, see audit-log.service.ts)
  | 'CLIENT_ERROR'; // OWASP A09-8: error reported by the browser through POST /api/client-errors

export type Outcome = 'success' | 'failure' | 'error';
export type SecurityLevel = 'INFO' | 'WARN' | 'ERROR' | 'ALERT';

export interface SecurityRecord {
  at: string;
  level: SecurityLevel;
  event: string;
  outcome?: Outcome;
  userId: string | null;
  ip: string | null;
  requestId: string | null;
  method?: string;
  path?: string;
  [key: string]: unknown;
}

const SENSITIVE_KEY = /pass(word)?|pwd|token|secret|signature|securehash|authorization|cookie|otp|cvv|card|hash/i;
const PII_KEY = /email|phone|address|full_?name|birth|identity/i;
const MAX_STRING = 300;
const MAX_ARRAY = 20;
const MAX_DEPTH = 4;

/** Escape CR/LF/other control characters so a value can never start a new log line. */
export function escapeControl(s: string): string {
  // eslint-disable-next-line no-control-regex
  return s.replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, (c) => {
    if (c === '\r') return '\\r';
    if (c === '\n') return '\\n';
    if (c === '\t') return '\\t';
    return '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0');
  });
}

/** Copy of `value` that is safe to log: redacted keys, escaped and truncated strings, bounded size. */
export function sanitize(value: unknown, depth = 0, maxString = MAX_STRING): unknown {
  if (value == null || typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const s = value.length > maxString ? value.slice(0, maxString) + '...' : value;
    return escapeControl(s);
  }
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (depth >= MAX_DEPTH) return '[Object]';
  if (Array.isArray(value)) return value.slice(0, MAX_ARRAY).map((v) => sanitize(v, depth + 1, maxString));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const key = escapeControl(k.slice(0, 64));
      if (SENSITIVE_KEY.test(k)) out[key] = '[REDACTED]';
      else if (PII_KEY.test(k)) out[key] = '[PII]';
      else out[key] = sanitize(v, depth + 1, maxString);
    }
    return out;
  }
  return '[' + typeof value + ']';
}

// ---------------------------------------------------------------- request context

interface RequestContext {
  req: Request;
  requestId: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

/**
 * Express middleware (main.ts): request id + access to req.ip / req.user for every log line of the request.
 * Idempotent: main.ts mounts it again after the body parsers, whose stream callbacks lose the async context.
 */
export function requestContextMiddleware() {
  return (req: Request, res: Response, next: NextFunction) => {
    if (storage.getStore()?.req === req) return next();
    const r = req as Request & { requestId?: string };
    if (!r.requestId) {
      const header = req.headers['x-request-id'];
      r.requestId = typeof header === 'string' && /^[\w-]{1,64}$/.test(header) ? header : randomUUID();
      res.setHeader('X-Request-Id', r.requestId);
    }
    storage.run({ req, requestId: r.requestId }, next);
  };
}

export function runWithRequest<T>(req: Request, fn: () => T, requestId = 'test'): T {
  return storage.run({ req, requestId }, fn);
}

// ---------------------------------------------------------------- output

export type LogSink = (line: string) => void;
let sink: LogSink = (line) => process.stdout.write(line + '\n');

/** Replace the output (tests); returns the previous sink. */
export function setSecurityLogSink(next: LogSink): LogSink {
  const prev = sink;
  sink = next;
  return prev;
}

export const alertEngine = new AlertEngine();

/**
 * OWASP A09-7: ALERT records are also pushed to ALERT_WEBHOOK_URL (Slack-compatible, fire and forget, at most one
 * POST per rule per ALERT_WEBHOOK_MIN_INTERVAL_MS). Failures are logged as EXTERNAL_SERVICE_ERROR (no alert rule
 * counts that event, so no loop).
 */
let alertNotifier: AlertNotifier = new AlertWebhook(
  () => ({
    url: appConfig.alertWebhookUrl,
    minIntervalMs: appConfig.alertWebhookMinIntervalMs,
    timeoutMs: appConfig.alertWebhookTimeoutMs,
  }),
  (error) => securityLog('EXTERNAL_SERVICE_ERROR', { outcome: 'error', service: 'alert-webhook', error }),
);

/** Replace the alert notifier (tests); returns the previous one. */
export function setAlertNotifier(next: AlertNotifier): AlertNotifier {
  const prev = alertNotifier;
  alertNotifier = next;
  return prev;
}

function defaultLevel(event: string, outcome?: Outcome): SecurityLevel {
  if (outcome === 'error' || /ERROR/.test(event)) return 'ERROR';
  if (outcome === 'failure' || /FAILED|DENIED|INVALID|MISMATCH|LOCKED|REFUND|NOT_FOUND|UNAUTH|LIMITED/.test(event)) {
    return 'WARN';
  }
  return 'INFO';
}

/** Write one record (already sanitized) as a single JSON line. */
export function writeRecord(record: SecurityRecord): void {
  try {
    sink(JSON.stringify(record));
  } catch {
    // logging must never break the request
  }
}

/**
 * Log a security event. `data` holds the object of the action (orderCode, targetId, ...) and an optional
 * `outcome`; userId / ip / requestId / method / path default to the current request.
 */
export function securityLog(
  event: SecurityEvent,
  data: { outcome?: Outcome; userId?: string | null; level?: SecurityLevel; [key: string]: unknown } = {},
  options: { maxString?: number } = {},
): SecurityRecord {
  const ctx = storage.getStore();
  const req = ctx?.req;
  const { outcome, userId, level, ...rest } = data;
  const record: SecurityRecord = {
    at: new Date().toISOString(),
    level: level ?? defaultLevel(event, outcome),
    event,
    ...(outcome ? { outcome } : {}),
    userId: (userId ?? (req as any)?.user?.id ?? null) as string | null,
    ip: req ? (req.ip ?? req.socket?.remoteAddress ?? null) : null,
    requestId: ctx?.requestId ?? null,
    ...(req ? { method: req.method, path: req.path } : {}),
    ...(sanitize(rest, 0, options.maxString ?? MAX_STRING) as Record<string, unknown>),
  };
  for (const k of ['userId', 'ip', 'path'] as const) {
    if (typeof record[k] === 'string') record[k] = sanitize(record[k]) as string;
  }
  writeRecord(record);
  for (const alert of alertEngine.observe(record)) {
    writeRecord(alert);
    try {
      alertNotifier.notify(alert);
    } catch {
      // alerting must never break the request
    }
  }
  return record;
}
