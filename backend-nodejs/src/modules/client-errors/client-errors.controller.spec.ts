import type { AddressInfo } from 'node:net';
import express, { json, type NextFunction, type Request, type Response } from 'express';
import { isPublicRoute } from '../../auth/security.middleware';
import { RATE_LIMIT_RULES, rateLimitMiddleware } from '../../common/rate-limit';
import { ResponseEntity } from '../../common/response-entity';
import { setSecurityLogSink } from '../../common/security-log';
import {
  CLIENT_ERROR_PARSER_OPTIONS,
  CLIENT_ERROR_PATH,
  ClientErrorsController,
  pathOnly,
  sanitizeClientError,
} from './client-errors.controller';

describe('POST /api/client-errors (OWASP A09-8)', () => {
  let lines: string[];
  let prev: ReturnType<typeof setSecurityLogSink>;
  beforeEach(() => {
    lines = [];
    prev = setSecurityLogSink((l) => lines.push(l));
  });
  afterEach(() => setSecurityLogSink(prev));
  const logged = () => lines.map((l) => JSON.parse(l));
  const controller = new ClientErrorsController();

  describe('Origin check', () => {
    const prevCors = process.env.CORS_ORIGINS;
    beforeAll(() => (process.env.CORS_ORIGINS = 'https://cinema.example'));
    afterAll(() => {
      if (prevCors === undefined) delete process.env.CORS_ORIGINS;
      else process.env.CORS_ORIGINS = prevCors;
    });
    const req = (origin?: string) => ({ headers: origin ? { origin } : {} }) as unknown as Request;

    it('a foreign Origin is ignored: 204, nothing logged', () => {
      expect(controller.report({ message: 'spam' }, req('https://evil.example')).statusCode).toBe(204);
      expect(lines).toEqual([]);
    });

    it('an allowed Origin or no Origin is logged', () => {
      controller.report({ message: 'a' }, req('https://cinema.example'));
      controller.report({ message: 'b' }, req());
      expect(logged().map((e) => e.message)).toEqual(['a', 'b']);
    });
  });

  it('answers 204 with no body and logs one CLIENT_ERROR line', () => {
    const res = controller.report({ message: 'TypeError: x is undefined', component: 'SeatMap' });
    expect(res).toBeInstanceOf(ResponseEntity);
    expect(res.statusCode).toBe(204);
    expect(res.body).toBeUndefined();
    expect(logged()).toEqual([
      expect.objectContaining({ event: 'CLIENT_ERROR', level: 'WARN', message: 'TypeError: x is undefined', component: 'SeatMap' }),
    ]);
  });

  it('keeps only the whitelisted string fields', () => {
    controller.report({
      message: 'boom',
      stack: 'at a (b.js:1)',
      url: '/booking',
      component: 'App',
      userAgent: 'Mozilla/5.0',
      token: 'eyJ.secret',
      email: 'alice@example.com',
      extra: { nested: true },
      level: 'ALERT',
      event: 'AUTH_LOGIN_SUCCESS',
    });
    const rec = logged()[0];
    expect(rec).toMatchObject({ event: 'CLIENT_ERROR', level: 'WARN', message: 'boom', stack: 'at a (b.js:1)', url: '/booking', component: 'App', userAgent: 'Mozilla/5.0' });
    expect(lines[0]).not.toContain('eyJ.secret');
    expect(lines[0]).not.toContain('alice@example.com');
    expect(rec).not.toHaveProperty('extra');
    expect(rec).not.toHaveProperty('token');
  });

  it('drops non-string values and logs nothing for an empty / invalid body, still 204', () => {
    expect(sanitizeClientError({ message: 42, stack: ['x'], url: { a: 1 }, component: null })).toEqual({});
    for (const body of [undefined, null, 'text', [1, 2], {}]) {
      expect(controller.report(body).statusCode).toBe(204);
    }
    expect(lines).toEqual([]);
  });

  it('cuts message to 500 and stack to 4000 characters', () => {
    const r = sanitizeClientError({ message: 'm'.repeat(2000), stack: 's'.repeat(10_000) });
    expect(r.message).toHaveLength(503);
    expect(r.stack).toHaveLength(4003);
    controller.report({ message: 'm'.repeat(2000), stack: 's'.repeat(10_000) });
    const rec = logged()[0];
    expect(rec.message.length).toBeLessThanOrEqual(503);
    expect(rec.stack.length).toBeGreaterThan(3000); // not cut down to the generic 300 characters
    expect(rec.stack.length).toBeLessThanOrEqual(4003);
  });

  it('url: only the path is kept (no query string, no fragment, no origin)', () => {
    expect(pathOnly('https://cinema.example/payment/result?vnp_SecureHash=abc&token=t#x')).toBe('/payment/result');
    expect(pathOnly('/reset?email=a@b.c')).toBe('/reset');
    controller.report({ message: 'x', url: 'https://cinema.example/user/tickets?code=SECRET123#frag' });
    expect(logged()[0].url).toBe('/user/tickets');
    expect(lines[0]).not.toContain('SECRET123');
  });

  it('escapes CR/LF so a report cannot forge log lines', () => {
    controller.report({ message: 'x\n{"level":"ALERT","event":"FAKE"}', stack: 'a\r\nb' });
    expect(lines).toHaveLength(1);
    const rec = logged()[0];
    expect(rec.message).toBe('x\\n{"level":"ALERT","event":"FAKE"}');
    expect(rec.stack).toBe('a\\r\\nb');
  });

  it('is a public route (no token needed) and rate limited to 10 per minute per IP', () => {
    expect(isPublicRoute('POST', CLIENT_ERROR_PATH)).toBe(true);
    const rule = RATE_LIMIT_RULES.find((r) => r.name === 'client-errors');
    expect(rule).toMatchObject({ method: 'POST', limit: 10, windowMs: 60_000 });

    const mw = rateLimitMiddleware(RATE_LIMIT_RULES, () => 0);
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      const res = {
        statusCode: 200,
        setHeader: () => undefined,
        status(c: number) {
          this.statusCode = c;
          return this;
        },
        json() {
          return this;
        },
      };
      const next = jest.fn();
      mw({ method: 'POST', path: CLIENT_ERROR_PATH, ip: '198.51.100.1' } as Request, res as unknown as Response, next as NextFunction);
      statuses.push(next.mock.calls.length ? 204 : res.statusCode);
    }
    expect(statuses.slice(0, 10).every((s) => s === 204)).toBe(true);
    expect(statuses[10]).toBe(429);
  });

  describe('dedicated body parser (8kb)', () => {
    let server: ReturnType<ReturnType<typeof express>['listen']>;
    let base: string;
    beforeAll(async () => {
      const app = express();
      app.use(CLIENT_ERROR_PATH, json(CLIENT_ERROR_PARSER_OPTIONS));
      app.post(CLIENT_ERROR_PATH, (req, res) => {
        res.status(controller.report(req.body).statusCode).end();
      });
      app.use((err: { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
        res.status(err.status ?? 500).end();
      });
      await new Promise<void>((r) => (server = app.listen(0, '127.0.0.1', () => r())));
      base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    });
    afterAll(() => new Promise((r) => server.close(r)));

    const post = (body: string, type = 'application/json') =>
      fetch(base + CLIENT_ERROR_PATH, { method: 'POST', headers: { 'Content-Type': type }, body });

    it('accepts a small JSON (also as text/plain for sendBeacon) -> 204', async () => {
      expect((await post(JSON.stringify({ message: 'small' }))).status).toBe(204);
      expect((await post(JSON.stringify({ message: 'beacon' }), 'text/plain')).status).toBe(204);
      expect(logged().map((r) => r.message)).toEqual(['small', 'beacon']);
    });

    it('rejects a body over 8kb with 413 before it is logged', async () => {
      const res = await post(JSON.stringify({ message: 'x'.repeat(9 * 1024) }));
      expect(res.status).toBe(413);
      expect(lines).toEqual([]);
    });
  });
});
