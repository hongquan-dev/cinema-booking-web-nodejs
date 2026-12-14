import type { Repository } from 'typeorm';
import type { User } from '../entities/user.entity';
import type { JwtUtil } from './jwt.util';
import { isPublicRoute, SecurityMiddleware } from './security.middleware';

const USERS: Record<string, Partial<User>> = {
  alice: { id: 'u1', username: 'alice', role: 'ROLE_USER' },
  admin: { id: 'a1', username: 'admin', role: 'ROLE_ADMIN' },
};

function makeMiddleware() {
  // token == username; a token that is not a known username is rejected by validateToken
  const jwtUtil = {
    extractUsername: (token: string) => token,
    extractClaims: (token: string) => ({ sub: token, typ: 'access' }),
    validateToken: (token: string, username: string) => token === username,
  } as unknown as JwtUtil;
  const userRepository = {
    findOne: jest.fn(async ({ where }: { where: { username: string } }) => USERS[where.username] ?? null),
  } as unknown as Repository<User>;
  return new SecurityMiddleware(jwtUtil, userRepository);
}

async function run(method: string, path: string, token?: string) {
  const req: any = { method, path, headers: token ? { authorization: `Bearer ${token}` } : {} };
  const res: any = {
    statusCode: 200,
    body: undefined as unknown,
    status: jest.fn(function (this: any, code: number) {
      this.statusCode = code;
      return this;
    }),
    json: jest.fn(function (this: any, body: unknown) {
      this.body = body;
      return this;
    }),
    end: jest.fn(function (this: any) {
      return this;
    }),
  };
  const next = jest.fn();
  await makeMiddleware().use(req, res, next);
  return { status: next.mock.calls.length ? 'next' : res.statusCode, body: res.body, req };
}

describe('SecurityMiddleware - ROLE_ADMIN for /api/admin/** (OWASP A01-1)', () => {
  it.each([
    ['GET', '/api/admin/dashboard/overview'],
    ['DELETE', '/api/admin/movie-show-dates/all'],
    ['GET', '/api/admin/users/u2'],
    ['PUT', '/api/admin/users/u2'],
    ['GET', '/api/admin/users'],
    ['POST', '/api/admin/posts'],
  ])('ROLE_USER %s %s -> 403', async (method, path) => {
    const r = await run(method, path, 'alice');
    expect(r.status).toBe(403);
    expect(r.body).toEqual({ message: 'Forbidden' });
  });

  it.each([
    ['GET', '/api/admin/dashboard/overview'],
    ['DELETE', '/api/admin/movie-show-dates/all'],
    ['PUT', '/api/admin/users/u2'],
  ])('ROLE_ADMIN %s %s -> passes', async (method, path) => {
    const r = await run(method, path, 'admin');
    expect(r.status).toBe('next');
    expect(r.req.user.username).toBe('admin');
  });

  it('no token on an admin route -> 401 (not 403)', async () => {
    expect((await run('GET', '/api/admin/dashboard/overview')).status).toBe(401);
  });

  it.each([
    ['GET', '/api/payment/vnpay-ipn'],
    ['POST', '/api/payment/sepay-webhook'],
    ['GET', '/api/admin/posts'],
    ['GET', '/api/admin/posts/p1'],
    ['GET', '/api/admin/movie-show-dates'],
    ['GET', '/api/admin/users/verify'],
    ['GET', '/api/admin/ticket-prices/calculate'],
    ['GET', '/api/admin/cinemas/oldest-id'],
    ['POST', '/api/auth/login'],
    ['GET', '/api/showtimes/grouped'],
  ])('public route %s %s stays public (anonymous and ROLE_USER)', async (method, path) => {
    expect((await run(method, path)).status).toBe('next');
    expect((await run(method, path, 'alice')).status).toBe('next');
  });

  describe('GET-only public admin routes (OWASP A02-8)', () => {
    const paths = ['/api/admin/ticket-prices/calculate', '/api/admin/users/verify', '/api/admin/cinemas/oldest-id'];
    const otherMethods = ['POST', 'PUT', 'PATCH', 'DELETE'];
    const cases = paths.flatMap((p) => otherMethods.map((m) => [m, p] as const));

    it.each(cases)('anonymous %s %s -> 401', async (method, path) => {
      expect((await run(method, path)).status).toBe(401);
    });

    it.each(cases)('ROLE_USER %s %s -> 403', async (method, path) => {
      const r = await run(method, path, 'alice');
      expect(r.status).toBe(403);
      expect(r.body).toEqual({ message: 'Forbidden' });
    });

    it.each(cases)('ROLE_ADMIN %s %s -> passes', async (method, path) => {
      expect((await run(method, path, 'admin')).status).toBe('next');
    });

    it('isPublicRoute: GET only', () => {
      for (const p of paths) {
        expect(isPublicRoute('GET', p)).toBe(true);
        for (const m of otherMethods) expect(isPublicRoute(m, p)).toBe(false);
      }
    });
  });

  it('ROLE_USER can reach /api/users/me; anonymous cannot', async () => {
    expect((await run('GET', '/api/users/me', 'alice')).status).toBe('next');
    expect((await run('GET', '/api/users/me')).status).toBe(401);
  });

  it('ROLE_USER on non-admin protected routes is unaffected', async () => {
    expect((await run('GET', '/api/bookings/my-tickets/u1', 'alice')).status).toBe('next');
  });
});

describe('SecurityMiddleware - booking routes (OWASP A01-8, A06-2)', () => {
  it('POST /api/bookings/book is no longer public', async () => {
    expect((await run('POST', '/api/bookings/book')).status).toBe(401);
  });

  it('POST /api/payment/create-url requires a JWT', async () => {
    expect((await run('POST', '/api/payment/create-url')).status).toBe(401);
    expect((await run('POST', '/api/payment/create-url', 'alice')).status).toBe('next');
  });
});
