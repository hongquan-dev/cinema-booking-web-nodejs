import { AlertWebhook, buildAlertPayload, type AlertWebhookSettings } from './alert-webhook';
import { securityLog, setAlertNotifier, setSecurityLogSink, type SecurityRecord } from './security-log';
import { assertAlertWebhookUrl } from './startup-checks';

const URL_ = 'https://hooks.slack.test/services/T000/B000/XXXX';

function alert(rule: string, extra: Partial<SecurityRecord> = {}): SecurityRecord {
  return {
    at: '2026-12-07T10:00:00.000Z',
    level: 'ALERT',
    event: 'SECURITY_ALERT',
    rule,
    key: 'alice.secret@example.com',
    count: 10,
    windowSec: 300,
    trigger: 'AUTH_LOGIN_FAILED',
    userId: '5f0c1a52-8f5e-4c4b-9d0c-2b1e4a6f7c11',
    ip: '203.0.113.7',
    requestId: 'req-1',
    username: 'alice',
    token: 'eyJhbGciOi.secret.token',
    ...extra,
  };
}

function setup(settings: Partial<AlertWebhookSettings> = {}, fetchImpl?: jest.Mock) {
  let t = 1_000_000;
  const fetchFn = fetchImpl ?? jest.fn(async () => ({ ok: true, status: 200 }) as Response);
  const errors: string[] = [];
  const webhook = new AlertWebhook(
    () => ({ url: URL_, minIntervalMs: 300_000, timeoutMs: 50, ...settings }),
    (m) => errors.push(m),
    fetchFn as unknown as typeof fetch,
    () => t,
    () => 'api-1',
  );
  return { webhook, fetchFn, errors, advance: (ms: number) => (t += ms) };
}

describe('AlertWebhook (OWASP A09-7)', () => {
  it('POSTs a Slack-compatible JSON body {event, severity, count, window, ts, instance, text}', async () => {
    const { webhook, fetchFn } = setup();
    await webhook.notify(alert('PAYMENT_TAMPERING', { count: 1, windowSec: 60 }));
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(URL_);
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
    const body = JSON.parse(String(init.body));
    expect(body).toEqual({
      event: 'PAYMENT_TAMPERING',
      severity: 'critical',
      count: 1,
      window: '60s',
      ts: '2026-12-07T10:00:00.000Z',
      instance: 'api-1',
      text: expect.stringContaining('PAYMENT_TAMPERING'),
    });
  });

  it('never sends personal data or tokens (key, userId, ip, requestId, username, token)', async () => {
    const { webhook, fetchFn } = setup();
    await webhook.notify(alert('LOGIN_BRUTE_FORCE_USER'));
    const sent = String((fetchFn.mock.calls[0] as [string, RequestInit])[1].body);
    for (const secret of ['alice', '203.0.113.7', '5f0c1a52', 'req-1', 'eyJhbGciOi', 'example.com']) {
      expect(sent).not.toContain(secret);
    }
    expect(Object.keys(JSON.parse(sent)).sort()).toEqual(['count', 'event', 'instance', 'severity', 'text', 'ts', 'window']);
  });

  it('is disabled when the URL is empty', async () => {
    const { webhook, fetchFn } = setup({ url: '' });
    expect(webhook.notify(alert('PAYMENT_TAMPERING'))).toBeUndefined();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('anti-spam: at most one POST per alert type per minIntervalMs, other types are independent', async () => {
    const { webhook, fetchFn, advance } = setup({ minIntervalMs: 300_000 });
    await webhook.notify(alert('LOGIN_STUFFING_IP', { key: '1.1.1.1' }));
    await webhook.notify(alert('LOGIN_STUFFING_IP', { key: '2.2.2.2' })); // other key, same type: suppressed
    await webhook.notify(alert('ORDER_CANCEL_SPIKE'));
    expect(fetchFn).toHaveBeenCalledTimes(2);
    advance(299_999);
    await webhook.notify(alert('LOGIN_STUFFING_IP'));
    expect(fetchFn).toHaveBeenCalledTimes(2);
    advance(1);
    await webhook.notify(alert('LOGIN_STUFFING_IP'));
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it('returns at once; network errors, HTTP errors and timeouts are reported, never thrown', async () => {
    const failing = jest
      .fn()
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockImplementationOnce(() => new Promise(() => undefined)); // hangs
    const { webhook, errors } = setup({ minIntervalMs: 0, timeoutMs: 20 }, failing);
    await expect(webhook.notify(alert('A'))).resolves.toBeUndefined();
    await expect(webhook.notify(alert('A'))).resolves.toBeUndefined();
    await expect(webhook.notify(alert('A'))).resolves.toBeUndefined();
    expect(errors).toHaveLength(3);
    expect(errors[0]).toContain('fetch failed');
    expect(errors[1]).toContain('HTTP 500');
    expect(errors[2]).toContain('timed out');
    expect(errors.join(' ')).not.toContain('hooks.slack.test');
  });

  it('buildAlertPayload: unknown rules are "medium", rule names are reduced to safe characters', () => {
    const p = buildAlertPayload(alert('weird rule\n<x>'), 'i');
    expect(p.severity).toBe('medium');
    expect(p.event).toBe('weird_rule__x_');
  });
});

describe('securityLog -> alert notifier wiring', () => {
  let prevSink: ReturnType<typeof setSecurityLogSink>;
  beforeEach(() => {
    prevSink = setSecurityLogSink(() => undefined);
  });
  afterEach(() => setSecurityLogSink(prevSink));

  it('every ALERT record is handed to the notifier; a throwing notifier never breaks logging', () => {
    const seen: SecurityRecord[] = [];
    const prev = setAlertNotifier({
      notify: (a) => {
        seen.push(a);
        throw new Error('boom');
      },
    });
    try {
      expect(() => securityLog('PAYMENT_SIGNATURE_INVALID', { outcome: 'failure', ip: 'webhook-test-ip' })).not.toThrow();
      expect(() => securityLog('ORDER_CANCELLED', { outcome: 'success' })).not.toThrow();
    } finally {
      setAlertNotifier(prev);
    }
    expect(seen).toEqual([expect.objectContaining({ level: 'ALERT', rule: 'PAYMENT_TAMPERING' })]);
  });
});

describe('assertAlertWebhookUrl (startup check)', () => {
  it('accepts empty (disabled) and https', () => {
    expect(() => assertAlertWebhookUrl('', 'production')).not.toThrow();
    expect(() => assertAlertWebhookUrl(undefined, 'production')).not.toThrow();
    expect(() => assertAlertWebhookUrl(URL_, 'production')).not.toThrow();
  });
  it('allows http only outside production', () => {
    expect(() => assertAlertWebhookUrl('http://localhost:9000/hook', 'development')).not.toThrow();
    expect(() => assertAlertWebhookUrl('http://hooks.internal/T/secret', 'production')).toThrow(/https/);
  });
  it('rejects garbage and other schemes without echoing the URL', () => {
    expect(() => assertAlertWebhookUrl('not a url/secret-part', 'development')).toThrow(/ALERT_WEBHOOK_URL/);
    expect(() => assertAlertWebhookUrl('ftp://x/secret-part', 'development')).toThrow(/ALERT_WEBHOOK_URL/);
    try {
      assertAlertWebhookUrl('ftp://x/secret-part', 'development');
    } catch (e) {
      expect((e as Error).message).not.toContain('secret-part');
    }
  });
});
