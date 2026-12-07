import type { NextFunction, Request, Response } from 'express';
import { escapeControl, requestContextMiddleware, runWithRequest, sanitize, securityLog, setSecurityLogSink } from './security-log';

describe('securityLog (OWASP A09)', () => {
  let lines: string[];
  let prev: ReturnType<typeof setSecurityLogSink>;
  beforeEach(() => {
    lines = [];
    prev = setSecurityLogSink((l) => lines.push(l));
  });
  afterEach(() => setSecurityLogSink(prev));

  const req = (extra: Partial<Request> = {}) =>
    ({ method: 'POST', path: '/api/auth/login', ip: '10.0.0.7', ...extra }) as unknown as Request;

  it('writes one JSON line with event, outcome, level, time, userId, ip, request id and path', () => {
    runWithRequest(req({ user: { id: 'u-1' } } as any), () => securityLog('PAYMENT_CREATED', { outcome: 'success', orderCode: 'ABC' }), 'rid-1');
    expect(lines).toHaveLength(1);
    expect(lines[0]).not.toMatch(/[\r\n]/);
    const r = JSON.parse(lines[0]);
    expect(r).toMatchObject({
      level: 'INFO',
      event: 'PAYMENT_CREATED',
      outcome: 'success',
      userId: 'u-1',
      ip: '10.0.0.7',
      requestId: 'rid-1',
      method: 'POST',
      path: '/api/auth/login',
      orderCode: 'ABC',
    });
    expect(new Date(r.at).toISOString()).toBe(r.at);
  });

  it('derives WARN/ERROR levels and works outside a request', () => {
    securityLog('AUTH_LOGIN_FAILED', { outcome: 'failure', username: 'bob' });
    securityLog('PAYMENT_IPN_ERROR', { outcome: 'error' });
    const [a, b] = lines.map((l) => JSON.parse(l));
    expect(a).toMatchObject({ level: 'WARN', userId: null, ip: null, requestId: null, username: 'bob' });
    expect(b.level).toBe('ERROR');
  });

  it('redacts secrets and personal data, also nested', () => {
    securityLog('ADMIN_ACTION', {
      changes: { password: 'p@ss', newPassword: 'x', refreshToken: 't', vnp_SecureHash: 'h', email: 'a@b.c', phoneNumber: '0900', title: 'Dune', nested: { apiSecret: 's' } },
    });
    const r = JSON.parse(lines[0]);
    expect(r.changes).toEqual({
      password: '[REDACTED]',
      newPassword: '[REDACTED]',
      refreshToken: '[REDACTED]',
      vnp_SecureHash: '[REDACTED]',
      email: '[PII]',
      phoneNumber: '[PII]',
      title: 'Dune',
      nested: { apiSecret: '[REDACTED]' },
    });
    expect(lines[0]).not.toMatch(/p@ss|a@b\.c|0900/);
  });

  it('escapes CR/LF so a value cannot forge a log line (also in the request path)', () => {
    runWithRequest(req({ path: '/api/x\r\n{"event":"FAKE"}' }), () =>
      securityLog('AUTH_LOGIN_FAILED', { username: 'eve\n{"event":"AUTH_LOGIN_SUCCESS"}' }),
    );
    expect(lines).toHaveLength(1);
    expect(lines[0]).not.toMatch(/[\r\n]/);
    const r = JSON.parse(lines[0]);
    expect(r.username).toBe('eve\\n{"event":"AUTH_LOGIN_SUCCESS"}');
    expect(r.path).toBe('/api/x\\r\\n{"event":"FAKE"}');
    expect(escapeControl('a\tb\u0001 ')).toBe('a\\tb\\u0001\\u2028');
  });

  it('truncates long strings and bounds arrays / depth', () => {
    const out = sanitize({ s: 'x'.repeat(1000), a: Array(100).fill(1), d: { a: { b: { c: { e: 1 } } } } }) as any;
    expect(out.s.length).toBe(303);
    expect(out.a).toHaveLength(20);
    expect(out.d.a.b.c).toBe('[Object]');
  });

  it('requestContextMiddleware assigns a request id (or keeps a safe incoming one) and is idempotent', () => {
    const mw = requestContextMiddleware();
    const headers: Record<string, string> = {};
    const res = { setHeader: (k: string, v: string) => (headers[k] = v) } as unknown as Response;
    const r1 = { headers: { 'x-request-id': 'abc-123' }, method: 'GET', path: '/', ip: '1.1.1.1' } as unknown as Request;
    mw(r1, res, (() => {
      securityLog('ACCESS_DENIED');
      mw(r1, res, (() => securityLog('ACCESS_DENIED')) as NextFunction);
    }) as NextFunction);
    expect(lines.map((l) => JSON.parse(l).requestId)).toEqual(['abc-123', 'abc-123']);
    expect(headers['X-Request-Id']).toBe('abc-123');

    const r2 = { headers: { 'x-request-id': 'bad\nid' }, method: 'GET', path: '/', ip: '1.1.1.1' } as unknown as Request;
    mw(r2, res, (() => securityLog('ACCESS_DENIED')) as NextFunction);
    expect(JSON.parse(lines[2]).requestId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('writes an ALERT line when an alert rule fires', () => {
    securityLog('PAYMENT_SIGNATURE_INVALID', { outcome: 'failure', orderCode: 'X' });
    expect(lines).toHaveLength(2);
    expect(JSON.parse(lines[1])).toMatchObject({ level: 'ALERT', event: 'SECURITY_ALERT', rule: 'PAYMENT_TAMPERING', trigger: 'PAYMENT_SIGNATURE_INVALID' });
  });
});
