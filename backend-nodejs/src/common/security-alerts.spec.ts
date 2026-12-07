import { ALERT_RULES, AlertEngine } from './security-alerts';
import type { SecurityRecord } from './security-log';

const rec = (event: string, extra: Partial<SecurityRecord> = {}): SecurityRecord => ({
  at: '2026-01-01T00:00:00.000Z',
  level: 'WARN',
  event,
  userId: null,
  ip: '10.0.0.1',
  requestId: null,
  ...extra,
});

describe('AlertEngine (OWASP A09-7)', () => {
  let now: number;
  let engine: AlertEngine;
  beforeEach(() => {
    now = 0;
    engine = new AlertEngine(ALERT_RULES, () => now);
  });

  it('fires LOGIN_BRUTE_FORCE_USER at 10 failures for one username within 5 minutes, once per window', () => {
    const fire = () => engine.observe(rec('AUTH_LOGIN_FAILED', { username: 'alice', ip: `ip-${now}` }));
    for (let i = 0; i < 9; i++, now += 1000) expect(fire()).toEqual([]);
    const [alert] = fire();
    expect(alert).toMatchObject({ level: 'ALERT', event: 'SECURITY_ALERT', rule: 'LOGIN_BRUTE_FORCE_USER', key: 'alice', count: 10, windowSec: 300 });
    now += 1000;
    expect(fire()).toEqual([]); // no flood inside the same window
    now += 5 * 60_000;
    expect(fire()).toEqual([]); // old hits slid out of the window
  });

  it('does not fire when the failures are spread over more than the window', () => {
    for (let i = 0; i < 20; i++, now += 60_000) {
      expect(engine.observe(rec('AUTH_LOGIN_FAILED', { username: 'bob', ip: `ip-${i}` }))).toEqual([]);
    }
  });

  it('counts per key: ACCESS_DENIED by user, 5 per minute', () => {
    for (let i = 0; i < 4; i++) {
      expect(engine.observe(rec('ACCESS_DENIED', { userId: 'u1' }))).toEqual([]);
      expect(engine.observe(rec('ACCESS_DENIED', { userId: 'u2' }))).toEqual([]);
    }
    expect(engine.observe(rec('ACCESS_DENIED', { userId: 'u1' }))[0]).toMatchObject({ rule: 'ACCESS_DENIED_PROBE', key: 'u1' });
  });

  it('alerts immediately on payment tampering and needed refunds', () => {
    expect(engine.observe(rec('PAYMENT_AMOUNT_MISMATCH'))[0].rule).toBe('PAYMENT_TAMPERING');
    expect(engine.observe(rec('PAYMENT_NEEDS_REFUND', { orderCode: 'O1' }))[0].rule).toBe('PAYMENT_NEEDS_REFUND');
  });

  it('applies the `when` condition (role granted ADMIN, successful admin DELETEs)', () => {
    expect(engine.observe(rec('USER_ROLE_CHANGED', { targetUserId: 't', to: 'ROLE_USER' }))).toEqual([]);
    expect(engine.observe(rec('USER_ROLE_CHANGED', { targetUserId: 't', to: 'ROLE_ADMIN' }))[0].rule).toBe('ROLE_GRANTED_ADMIN');

    const del = (outcome: string) => engine.observe(rec('ADMIN_ACTION', { userId: 'admin', method: 'DELETE', outcome } as any));
    for (let i = 0; i < 30; i++) expect(del('failure')).toEqual([]);
    for (let i = 0; i < 19; i++) expect(del('success')).toEqual([]);
    expect(del('success')[0]).toMatchObject({ rule: 'ADMIN_MASS_DELETE', key: 'admin', count: 20 });
  });

  it('ignores events of no rule and records without a grouping key', () => {
    expect(engine.observe(rec('AUTH_LOGIN_SUCCESS', { username: 'a' }))).toEqual([]);
    const custom = new AlertEngine([{ name: 'R', events: ['E'], threshold: 1, windowMs: 1000, keyBy: (r) => r.username }], () => now);
    expect(custom.observe(rec('E'))).toEqual([]);
    expect(custom.observe(rec('E', { username: 'x' }))).toHaveLength(1);
  });
});
