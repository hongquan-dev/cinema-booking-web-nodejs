import { hostname } from 'node:os';
import type { SecurityRecord } from './security-log';
import { withTimeout } from './timeout';

/*
 * OWASP A09-7: alert channel. Every SECURITY_ALERT record (security-alerts.ts) is POSTed as JSON to
 * ALERT_WEBHOOK_URL, in a shape accepted by a Slack incoming webhook (`text`) and readable by any other receiver
 * (event, severity, count, window, ts, instance). No personal data: the rule key (username / ip / user id / order
 * code), userId, ip and requestId of the alert are NEVER sent; the admin looks them up in the logs by `ts` + `event`.
 *
 * - disabled when the URL is empty;
 * - fire and forget: notify() returns at once, the POST has a short timeout and its failure is only reported;
 * - anti-spam: at most one POST per rule (alert type) per minIntervalMs, whatever the key.
 */

export type AlertSeverity = 'critical' | 'high' | 'medium';

export interface AlertWebhookSettings {
  url: string;
  minIntervalMs: number;
  timeoutMs: number;
}

export interface AlertWebhookPayload {
  event: string;
  severity: AlertSeverity;
  count: number;
  window: string;
  ts: string;
  instance: string;
  text: string;
}

export interface AlertNotifier {
  notify(alert: SecurityRecord): void;
}

const SEVERITY: Record<string, AlertSeverity> = {
  PAYMENT_TAMPERING: 'critical',
  PAYMENT_NEEDS_REFUND: 'critical',
  ROLE_GRANTED_ADMIN: 'critical',
  ADMIN_MASS_DELETE: 'critical',
  LOGIN_STUFFING_IP: 'high',
  TOKEN_ABUSE_IP: 'high',
  ACCESS_DENIED_PROBE: 'high',
  LOGIN_BRUTE_FORCE_USER: 'high',
};

export function severityOf(rule: string): AlertSeverity {
  return SEVERITY[rule] ?? 'medium';
}

/** Rule names are constants of security-alerts.ts; keep only safe characters anyway. */
function safeName(v: unknown): string {
  return String(v ?? 'UNKNOWN').replace(/[^\w.-]/g, '_').slice(0, 64);
}

export function defaultInstanceName(): string {
  const raw = process.env.ALERT_INSTANCE_NAME?.trim() || hostname() || 'unknown';
  return raw.replace(/[^\w.-]/g, '_').slice(0, 64);
}

/** ALERT record -> webhook body (whitelist of non-personal fields). */
export function buildAlertPayload(alert: SecurityRecord, instance: string): AlertWebhookPayload {
  const event = safeName(alert.rule);
  const severity = severityOf(event);
  const count = typeof alert.count === 'number' ? alert.count : 1;
  const windowSec = typeof alert.windowSec === 'number' ? alert.windowSec : 0;
  const window = `${windowSec}s`;
  const ts = typeof alert.at === 'string' && !Number.isNaN(Date.parse(alert.at)) ? alert.at : new Date().toISOString();
  return {
    event,
    severity,
    count,
    window,
    ts,
    instance,
    text: `[${severity.toUpperCase()}] ${event}: ${count} event(s) in ${window} on ${instance} at ${ts} - check SECURITY_ALERT in the logs`,
  };
}

export class AlertWebhook implements AlertNotifier {
  private readonly lastSent = new Map<string, number>();

  constructor(
    private readonly settings: () => AlertWebhookSettings,
    private readonly onError: (message: string) => void = () => undefined,
    private readonly fetchFn: typeof fetch = (...args) => fetch(...args),
    private readonly now: () => number = Date.now,
    private readonly instance: () => string = defaultInstanceName,
  ) {}

  /** Starts the POST (if enabled and not rate limited) and returns the promise, which never rejects. */
  notify(alert: SecurityRecord): Promise<void> | undefined {
    const { url, minIntervalMs, timeoutMs } = this.settings();
    if (!url) return undefined;
    const payload = buildAlertPayload(alert, this.instance());
    const t = this.now();
    const last = this.lastSent.get(payload.event);
    if (last !== undefined && t - last < minIntervalMs) return undefined;
    this.lastSent.set(payload.event, t);

    return this.post(url, payload, timeoutMs).catch((e: unknown) => {
      try {
        this.onError(`alert webhook failed: ${e instanceof Error ? e.name + ': ' + e.message : String(e)}`.slice(0, 200));
      } catch {
        // reporting must never throw
      }
    });
  }

  private async post(url: string, payload: AlertWebhookPayload, timeoutMs: number): Promise<void> {
    const res = await withTimeout(
      Promise.resolve().then(() =>
        this.fetchFn(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(timeoutMs),
          redirect: 'error',
        }),
      ),
      timeoutMs,
      'alert webhook',
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  }
}
