import type { NextFunction, Request, Response } from 'express';
import { parseTrustProxy, RATE_LIMIT_MESSAGE, RATE_LIMIT_RULES, rateLimitMiddleware } from './rate-limit';

function call(mw: ReturnType<typeof rateLimitMiddleware>, method: string, path: string, ip = '10.0.0.1') {
  const res = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: undefined as unknown,
    setHeader(k: string, v: string) {
      this.headers[k] = v;
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(b: unknown) {
      this.body = b;
      return this;
    },
  };
  const next = jest.fn() as NextFunction;
  mw({ method, path, ip } as Request, res as unknown as Response, next);
  return { res, passed: (next as jest.Mock).mock.calls.length === 1 };
}

describe('rateLimitMiddleware (OWASP A07-1)', () => {
  it('answers 429 + Retry-After once the per-IP limit is exceeded, then resets after the window', () => {
    let now = 0;
    const mw = rateLimitMiddleware(RATE_LIMIT_RULES, () => now);
    for (let i = 0; i < 10; i++) expect(call(mw, 'POST', '/api/auth/login').passed).toBe(true);
    const blocked = call(mw, 'POST', '/api/auth/login');
    expect(blocked.passed).toBe(false);
    expect(blocked.res.statusCode).toBe(429);
    expect(blocked.res.body).toEqual({ message: RATE_LIMIT_MESSAGE });
    expect(blocked.res.headers['Retry-After']).toBe('60');

    expect(call(mw, 'POST', '/api/auth/login', '10.0.0.2').passed).toBe(true); // other IP
    expect(call(mw, 'POST', '/api/auth/signup').passed).toBe(true); // other bucket
    now += 60_000;
    expect(call(mw, 'POST', '/api/auth/login').passed).toBe(true);
  });

  it.each([
    ['/api/auth/signup', 5],
    ['/api/auth/refresh', 30],
    ['/api/users/me/change-password', 5],
    ['/api/admin/users/change-password/abc', 5],
    ['/api/users/me/send-verification', 3],
    ['/api/admin/users/abc/send-verification', 3],
    ['/api/chatbot/ask', 20],
    ['/api/payment/create-url', 10],
  ])('limits POST %s to %d requests', (path, limit) => {
    const mw = rateLimitMiddleware();
    for (let i = 0; i < limit; i++) expect(call(mw, 'POST', path).passed).toBe(true);
    expect(call(mw, 'POST', path).res.statusCode).toBe(429);
  });

  it('ignores other routes and methods', () => {
    const mw = rateLimitMiddleware();
    for (let i = 0; i < 50; i++) {
      expect(call(mw, 'GET', '/api/movies').passed).toBe(true);
      expect(call(mw, 'OPTIONS', '/api/auth/login').passed).toBe(true);
    }
  });
});

describe('parseTrustProxy', () => {
  it.each([
    [undefined, undefined],
    ['', undefined],
    ['false', undefined],
    ['true', true],
    ['1', 1],
    ['loopback, 10.0.0.0/8', 'loopback, 10.0.0.0/8'],
  ])('%j -> %j', (raw, expected) => {
    expect(parseTrustProxy(raw)).toBe(expected);
  });
});
