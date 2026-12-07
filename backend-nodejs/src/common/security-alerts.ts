import type { SecurityRecord } from './security-log';

/*
 * OWASP A09-7: alert rules evaluated in process on every security event (sliding window, in memory,
 * per instance). When a rule reaches its threshold an extra log line with level "ALERT" is written;
 * the log shipper / monitoring (Loki, ELK, CloudWatch, ...) only has to forward `level="ALERT"` lines
 * to the admin channel. One alert per rule+key per window (no flood). Documented in
 * docs/owasp/A09-logging-alerting-failures.md (B4).
 */

export interface AlertRule {
  name: string;
  events: readonly string[];
  /** alert when the number of matching events in the window reaches this value */
  threshold: number;
  windowMs: number;
  /** grouping key (username, ip, ...); records without a key are ignored. Default: one global counter */
  keyBy?: (r: SecurityRecord) => unknown;
  /** extra condition on the record */
  when?: (r: SecurityRecord) => boolean;
}

const MINUTE = 60_000;
const MAX_KEYS = 10_000;

export const ALERT_RULES: readonly AlertRule[] = [
  // brute force on one account
  { name: 'LOGIN_BRUTE_FORCE_USER', events: ['AUTH_LOGIN_FAILED', 'AUTH_LOGIN_LOCKED'], threshold: 10, windowMs: 5 * MINUTE, keyBy: (r) => r.username },
  // credential stuffing from one IP
  { name: 'LOGIN_STUFFING_IP', events: ['AUTH_LOGIN_FAILED', 'AUTH_LOGIN_LOCKED'], threshold: 50, windowMs: 5 * MINUTE, keyBy: (r) => r.ip },
  // probing admin routes
  { name: 'ACCESS_DENIED_PROBE', events: ['ACCESS_DENIED'], threshold: 5, windowMs: MINUTE, keyBy: (r) => r.userId ?? r.ip },
  // forged / stolen tokens
  { name: 'TOKEN_ABUSE_IP', events: ['AUTH_TOKEN_INVALID', 'AUTH_REFRESH_FAILED'], threshold: 20, windowMs: 5 * MINUTE, keyBy: (r) => r.ip },
  // payment tampering: alert immediately
  { name: 'PAYMENT_TAMPERING', events: ['PAYMENT_SIGNATURE_INVALID', 'PAYMENT_AMOUNT_MISMATCH', 'PAYMENT_MERCHANT_INVALID'], threshold: 1, windowMs: MINUTE, keyBy: (r) => r.ip ?? 'unknown' },
  // money taken for an order that can no longer be honoured: refund by hand
  { name: 'PAYMENT_NEEDS_REFUND', events: ['PAYMENT_NEEDS_REFUND'], threshold: 1, windowMs: MINUTE, keyBy: (r) => r.orderCode },
  // privilege escalation must be confirmed by a person
  { name: 'ROLE_GRANTED_ADMIN', events: ['USER_ROLE_CHANGED'], threshold: 1, windowMs: MINUTE, keyBy: (r) => r.targetUserId, when: (r) => r.to === 'ROLE_ADMIN' },
  // mass cancellation
  { name: 'ORDER_CANCEL_SPIKE', events: ['ORDER_CANCELLED'], threshold: 20, windowMs: 10 * MINUTE },
  // mass deletion by one admin account (stolen admin session)
  { name: 'ADMIN_MASS_DELETE', events: ['ADMIN_ACTION'], threshold: 20, windowMs: 5 * MINUTE, keyBy: (r) => r.userId, when: (r) => r.method === 'DELETE' && r.outcome === 'success' },
  // server errors
  { name: 'SERVER_ERROR_SPIKE', events: ['HTTP_SERVER_ERROR', 'PAYMENT_IPN_ERROR'], threshold: 20, windowMs: 5 * MINUTE },
];

interface Bucket {
  hits: number[];
  alertedUntil: number;
}

export class AlertEngine {
  private readonly buckets = new Map<string, Bucket>();

  constructor(
    private readonly rules: readonly AlertRule[] = ALERT_RULES,
    private readonly now: () => number = Date.now,
  ) {}

  /** Count `record` against every rule; returns the ALERT records to write (usually none). */
  observe(record: SecurityRecord): SecurityRecord[] {
    const alerts: SecurityRecord[] = [];
    const t = this.now();
    for (const rule of this.rules) {
      if (!rule.events.includes(record.event) || (rule.when && !rule.when(record))) continue;
      const rawKey = rule.keyBy ? rule.keyBy(record) : '*';
      if (rawKey == null || rawKey === '') continue;
      const key = String(rawKey);
      const id = `${rule.name}|${key}`;

      let bucket = this.buckets.get(id);
      if (!bucket) {
        if (this.buckets.size >= MAX_KEYS) this.sweep(t);
        bucket = { hits: [], alertedUntil: 0 };
        this.buckets.set(id, bucket);
      }
      bucket.hits = bucket.hits.filter((h) => h > t - rule.windowMs);
      bucket.hits.push(t);
      if (bucket.hits.length > rule.threshold) bucket.hits.splice(0, bucket.hits.length - rule.threshold);
      if (bucket.hits.length >= rule.threshold && t >= bucket.alertedUntil) {
        bucket.alertedUntil = t + rule.windowMs;
        alerts.push({
          at: new Date(t).toISOString(),
          level: 'ALERT',
          event: 'SECURITY_ALERT',
          rule: rule.name,
          key,
          count: bucket.hits.length,
          windowSec: rule.windowMs / 1000,
          trigger: record.event,
          userId: record.userId,
          ip: record.ip,
          requestId: record.requestId,
        });
      }
    }
    return alerts;
  }

  private sweep(t: number) {
    for (const [id, b] of this.buckets) {
      if (b.alertedUntil <= t && (b.hits.length === 0 || b.hits[b.hits.length - 1] <= t - 10 * MINUTE)) this.buckets.delete(id);
    }
    for (const id of this.buckets.keys()) {
      if (this.buckets.size < MAX_KEYS) break;
      this.buckets.delete(id);
    }
  }
}
