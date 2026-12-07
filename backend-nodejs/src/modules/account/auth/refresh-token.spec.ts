import type { Request, Response } from 'express';
import type { DataSource, Repository } from 'typeorm';
import { JwtUtil } from '../../../auth/jwt.util';
import {
  hashToken,
  isAllowedOrigin,
  readCookie,
  REFRESH_COOKIE_NAME,
  sameHash,
  setRefreshCookie,
} from '../../../auth/refresh-token';
import { REFRESH_GRACE_MS } from '../../../auth/refresh-grace';
import { SecurityMiddleware } from '../../../auth/security.middleware';
import type { CloudinaryService } from '../../../common/cloudinary.service';
import type { MailService } from '../../../common/mail.service';
import { setSecurityLogSink } from '../../../common/security-log';
import { User } from '../../../entities/user.entity';
import type { VerificationToken } from '../../../entities/verification-token.entity';
import { bcryptEncode } from '../common/java-compat';
import { UserService } from '../user/user.service';
import { fakeUsersQueryBuilder } from '../../../testing/fake-users-query-builder';
import { AuthController, REFRESH_INVALID_MESSAGE } from './auth.controller';
import { AuthService } from './auth.service';
import type { UserDetailsServiceImpl } from './user-details.service';

/* OWASP A04-1, A04-2, A07-5, A07-7: hashed + rotated refresh token in an HttpOnly cookie, sessions revoked. */

const PASSWORD = 'correct horse battery';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-0123456789';
process.env.CORS_ORIGINS = 'http://localhost:5173';

let lines: string[];
let prevSink: ReturnType<typeof setSecurityLogSink>;
beforeEach(() => {
  lines = [];
  prevSink = setSecurityLogSink((l) => lines.push(l));
});
afterEach(() => {
  setSecurityLogSink(prevSink);
  delete process.env.REFRESH_COOKIE_SECURE;
  delete process.env.REFRESH_COOKIE_SAMESITE;
});
const events = () => lines.map((l) => JSON.parse(l) as Record<string, unknown>);

/** In-memory users table with exactly one row (findOne / save / update with equality criteria). */
function makeDb() {
  const row = Object.assign(new User(), {
    id: 'u1',
    username: 'alice',
    email: 'alice@gmail.com',
    password: bcryptEncode(PASSWORD),
    role: 'ROLE_USER',
    refreshTokenHash: null,
    tokenVersion: 0,
  }) as User;
  const copy = () => Object.assign(new User(), row);
  const repo = {
    exists: jest.fn(async () => false),
    findOne: jest.fn(async ({ where }: { where: Partial<User> }) =>
      Object.entries(where).every(([k, v]) => (row as any)[k] === v) ? copy() : null,
    ),
    save: jest.fn(async (u: User) => Object.assign(row, u) && copy()),
    update: jest.fn(async (where: Partial<User>, set: Partial<User>) => {
      if (!Object.entries(where).every(([k, v]) => (row as any)[k] === v)) return { affected: 0 };
      Object.assign(row, set);
      return { affected: 1 };
    }),
    createQueryBuilder: fakeUsersQueryBuilder((id) => (row.id === id ? (row as unknown as Record<string, unknown>) : null)),
  };
  const jwtUtil = new JwtUtil();
  const controller = new AuthController(
    new AuthService(repo as unknown as Repository<User>),
    jwtUtil,
    {} as UserDetailsServiceImpl,
    repo as unknown as Repository<User>,
  );
  return { row, repo, jwtUtil, controller };
}

function makeRes() {
  const cookies: Record<string, { value: string; options: Record<string, unknown> } | null> = {};
  const res = {
    cookie: jest.fn((name: string, value: string, options: Record<string, unknown>) => {
      cookies[name] = { value, options };
    }),
    clearCookie: jest.fn((name: string) => {
      cookies[name] = null;
    }),
  };
  return { res: res as unknown as Response, mock: res, cookies };
}

const reqWith = (token: string | null, origin?: string) =>
  ({ headers: { ...(token ? { cookie: `theme=dark; ${REFRESH_COOKIE_NAME}=${token}` } : {}), ...(origin ? { origin } : {}) } }) as unknown as Request;

async function login(controller: AuthController, rememberMe = false) {
  const { res, cookies } = makeRes();
  const response = await controller.signIn({ username: 'alice', password: PASSWORD, rememberMe }, res);
  return { response, token: cookies[REFRESH_COOKIE_NAME]!.value, options: cookies[REFRESH_COOKIE_NAME]!.options };
}

describe('refresh-token helpers', () => {
  it('hashes with SHA-256 hex and compares hashes in constant time', () => {
    expect(hashToken('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(sameHash(hashToken('a'), hashToken('a'))).toBe(true);
    expect(sameHash(hashToken('a'), hashToken('b'))).toBe(false);
    expect(sameHash(hashToken('a'), null)).toBe(false);
  });

  it('reads one cookie from the Cookie header', () => {
    expect(readCookie('a=1; refresh_token=x.y.z; b=2', 'refresh_token')).toBe('x.y.z');
    expect(readCookie('a=1', 'refresh_token')).toBeNull();
    expect(readCookie(undefined, 'refresh_token')).toBeNull();
  });

  it('sets HttpOnly, SameSite=Strict, Path=/api/auth; Secure follows REFRESH_COOKIE_SECURE', () => {
    const { res, cookies } = makeRes();
    setRefreshCookie(res, 't', 1000);
    expect(cookies[REFRESH_COOKIE_NAME]!.options).toEqual({
      httpOnly: true,
      secure: false,
      sameSite: 'strict',
      path: '/api/auth',
      maxAge: 1000,
    });
    process.env.REFRESH_COOKIE_SECURE = 'true';
    process.env.REFRESH_COOKIE_SAMESITE = 'lax';
    setRefreshCookie(res, 't', 1000);
    expect(cookies[REFRESH_COOKIE_NAME]!.options).toMatchObject({ secure: true, sameSite: 'lax' });
    process.env.REFRESH_COOKIE_SAMESITE = 'none';
    expect(() => setRefreshCookie(res, 't', 1000)).toThrow(/REFRESH_COOKIE_SAMESITE/);
  });

  it('accepts no Origin or an origin of CORS_ORIGINS only', () => {
    expect(isAllowedOrigin(reqWith(null))).toBe(true);
    expect(isAllowedOrigin(reqWith(null, 'http://localhost:5173'))).toBe(true);
    expect(isAllowedOrigin(reqWith(null, 'https://evil.example'))).toBe(false);
  });
});

describe('POST /api/auth/login (OWASP A04-1/A04-2)', () => {
  it('sends the refresh token only as a cookie and stores only its hash', async () => {
    const { controller, row } = makeDb();
    const { response, token, options } = await login(controller, true);
    expect(response.statusCode).toBe(200);
    expect((response.body as { refreshToken: unknown }).refreshToken).toBeNull();
    expect(JSON.stringify(response.body)).not.toContain(token);
    expect(row.refreshTokenHash).toBe(hashToken(token));
    expect(row.refreshTokenHash).not.toContain(token);
    expect(options).toMatchObject({ httpOnly: true, path: '/api/auth', sameSite: 'strict' });
    expect(options.maxAge).toBeGreaterThan(6 * 864e5);
    expect(JSON.stringify(row)).not.toContain(token);
  });
});

describe('POST /api/auth/refresh: rotation and reuse detection (OWASP A07-7)', () => {
  it('rotates the token: new cookie, new hash, new access token', async () => {
    const { controller, row, jwtUtil } = makeDb();
    const { token } = await login(controller);
    const { res, cookies } = makeRes();
    const r = await controller.refreshToken(reqWith(token, 'http://localhost:5173'), res);
    expect(r.statusCode).toBe(200);
    const next = cookies[REFRESH_COOKIE_NAME]!.value;
    expect(next).not.toBe(token);
    expect(row.refreshTokenHash).toBe(hashToken(next));
    const access = (r.body as { accessToken: string }).accessToken;
    expect(JwtUtil.versionOf(jwtUtil.extractClaims(access))).toBe(row.tokenVersion);
    // remaining lifetime kept, not extended
    expect(jwtUtil.extractClaims(next).exp).toBe(jwtUtil.extractClaims(token).exp);
  });

  it('revokes every session and logs AUTH_REFRESH_REUSE when a rotated-out token is replayed', async () => {
    const { controller, row } = makeDb();
    const { token: first } = await login(controller);
    const a = makeRes();
    await controller.refreshToken(reqWith(first), a.res);
    const second = a.cookies[REFRESH_COOKIE_NAME]!.value;
    const versionBefore = row.tokenVersion;
    const t0 = Date.now();
    controller.refreshGrace.now = () => t0 + REFRESH_GRACE_MS + 1; // outside the grace window

    const replay = makeRes();
    const r = await controller.refreshToken(reqWith(first), replay.res);
    expect(r.statusCode).toBe(401);
    expect(r.body).toBe(REFRESH_INVALID_MESSAGE);
    expect(events().some((e) => e.event === 'AUTH_REFRESH_FAILED' && e.reason === 'reuse_detected')).toBe(true);
    expect(replay.mock.clearCookie).toHaveBeenCalledWith(REFRESH_COOKIE_NAME, expect.objectContaining({ path: '/api/auth' }));
    expect(row.refreshTokenHash).toBeNull();
    expect(row.tokenVersion).toBe(versionBefore + 1);
    expect(events().some((e) => e.event === 'AUTH_REFRESH_REUSE' && e.userId === 'u1')).toBe(true);
    expect(lines.join('\n')).not.toContain(first);

    // the legitimate (newest) token is dead too
    expect((await controller.refreshToken(reqWith(second), makeRes().res)).statusCode).toBe(401);
  });

  it('a token superseded by a newer login is refused without revoking the new session', async () => {
    const { controller, row } = makeDb();
    const { token: old } = await login(controller);
    const { token: current } = await login(controller);
    const r = await controller.refreshToken(reqWith(old), makeRes().res);
    expect(r.statusCode).toBe(401);
    expect(row.refreshTokenHash).toBe(hashToken(current));
    expect(events().some((e) => e.event === 'AUTH_REFRESH_REUSE')).toBe(false);
  });

  it('refuses a missing cookie (401), and a foreign Origin (403)', async () => {
    const { controller } = makeDb();
    const { token } = await login(controller);
    expect((await controller.refreshToken(reqWith(null), makeRes().res)).statusCode).toBe(401);
    expect((await controller.refreshToken(reqWith(token, 'https://evil.example'), makeRes().res)).statusCode).toBe(403);
  });

  it('a guest probe without cookie is not logged (cannot feed TOKEN_ABUSE_IP); a bad cookie is', async () => {
    const { controller } = makeDb();
    lines = [];
    await controller.refreshToken(reqWith(null), makeRes().res);
    expect(events().filter((e) => e.event === 'AUTH_REFRESH_FAILED')).toHaveLength(0);
    await controller.refreshToken(reqWith('not-a-jwt'), makeRes().res);
    expect(events().filter((e) => e.event === 'AUTH_REFRESH_FAILED')).toHaveLength(1);
  });
});

describe('session revocation (OWASP A07-5)', () => {
  function makeService(repo: unknown) {
    return new UserService(
      repo as Repository<User>,
      {} as Repository<VerificationToken>,
      {} as DataSource,
      {} as CloudinaryService,
      {} as MailService,
    );
  }

  it('changing the password revokes the refresh token and the access tokens already issued', async () => {
    const { controller, row, repo, jwtUtil } = makeDb();
    const { response, token } = await login(controller);
    const access = (response.body as { accessToken: string }).accessToken;

    await makeService(repo).changePassword('alice', { oldPassword: PASSWORD, newPassword: 'a brand new passphrase' });
    expect(row.refreshTokenHash).toBeNull();
    expect((await controller.refreshToken(reqWith(token), makeRes().res)).statusCode).toBe(401);

    const middleware = new SecurityMiddleware(jwtUtil, repo as unknown as Repository<User>);
    const res: Record<string, jest.Mock> = { end: jest.fn(), json: jest.fn() };
    res.status = jest.fn(() => res);
    const next = jest.fn();
    const req = { path: '/api/users/me', method: 'GET', headers: { authorization: `Bearer ${access}` } };
    await middleware.use(req as unknown as Request, res as unknown as Response, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
    expect(events().some((e) => e.event === 'AUTH_TOKEN_INVALID' && e.reason === 'revoked')).toBe(true);
  });

  it('logout revokes the session and clears the cookie', async () => {
    const { controller, row, repo } = makeDb();
    const { token } = await login(controller);
    const principal = (await repo.findOne({ where: { username: 'alice' } }))!;
    const out = makeRes();
    const r = await controller.logout(principal, reqWith(token, 'http://localhost:5173'), out.res);
    expect(r.statusCode).toBe(200);
    expect(out.mock.clearCookie).toHaveBeenCalledWith(REFRESH_COOKIE_NAME, expect.objectContaining({ httpOnly: true }));
    expect(row.refreshTokenHash).toBeNull();
    expect((await controller.refreshToken(reqWith(token), makeRes().res)).statusCode).toBe(401);
  });
});

describe('token type claim: access vs refresh', () => {
  function bearer(jwtUtil: JwtUtil, repo: unknown, token: string) {
    const middleware = new SecurityMiddleware(jwtUtil, repo as Repository<User>);
    const res: Record<string, jest.Mock> = { end: jest.fn(), json: jest.fn() };
    res.status = jest.fn(() => res);
    const next = jest.fn();
    const req = { path: '/api/users/me', method: 'GET', headers: { authorization: `Bearer ${token}` } };
    return middleware.use(req as unknown as Request, res as unknown as Response, next).then(() => ({ res, next, req }));
  }

  it('a refresh token used as Bearer -> 401 (wrong_token_type); the access token passes', async () => {
    const { controller, repo, jwtUtil } = makeDb();
    const { response, token } = await login(controller);
    expect(jwtUtil.extractClaims(token).typ).toBe('refresh');
    const refused = await bearer(jwtUtil, repo, token);
    expect(refused.res.status).toHaveBeenCalledWith(401);
    expect(refused.next).not.toHaveBeenCalled();
    expect(events().some((e) => e.event === 'AUTH_TOKEN_INVALID' && e.reason === 'wrong_token_type')).toBe(true);

    const access = (response.body as { accessToken: string }).accessToken;
    expect(jwtUtil.extractClaims(access).typ).toBe('access');
    const ok = await bearer(jwtUtil, repo, access);
    expect(ok.next).toHaveBeenCalled();
  });

  it('an access token in the refresh cookie -> 401, nothing rotated or revoked', async () => {
    const { controller, row } = makeDb();
    const { response, token } = await login(controller);
    const access = (response.body as { accessToken: string }).accessToken;
    const version = row.tokenVersion;
    const r = await controller.refreshToken(reqWith(access), makeRes().res);
    expect(r.statusCode).toBe(401);
    expect(r.body).toBe(REFRESH_INVALID_MESSAGE);
    expect(row.tokenVersion).toBe(version);
    expect(row.refreshTokenHash).toBe(hashToken(token));
    expect(events().some((e) => e.event === 'AUTH_REFRESH_FAILED' && e.reason === 'wrong_token_type')).toBe(true);
  });
});

describe('refresh grace window (parallel refreshes)', () => {
  it('the rotated-out token presented again within 10 s gets an access token, no cookie, nothing revoked', async () => {
    const { controller, row, jwtUtil } = makeDb();
    const { token } = await login(controller);
    const t0 = Date.now();
    controller.refreshGrace.now = () => t0;
    const a = makeRes();
    expect((await controller.refreshToken(reqWith(token), a.res)).statusCode).toBe(200);
    const rotated = a.cookies[REFRESH_COOKIE_NAME]!.value;
    const version = row.tokenVersion;

    controller.refreshGrace.now = () => t0 + REFRESH_GRACE_MS - 1;
    const b = makeRes();
    const r = await controller.refreshToken(reqWith(token), b.res);
    expect(r.statusCode).toBe(200);
    const access = (r.body as { accessToken: string }).accessToken;
    expect(jwtUtil.extractClaims(access).typ).toBe('access');
    expect(JwtUtil.versionOf(jwtUtil.extractClaims(access))).toBe(version);
    expect(b.mock.cookie).not.toHaveBeenCalled();
    expect(b.mock.clearCookie).not.toHaveBeenCalled();
    expect(row.tokenVersion).toBe(version);
    expect(row.refreshTokenHash).toBe(hashToken(rotated));
    expect(events().some((e) => e.event === 'AUTH_REFRESH_REUSE')).toBe(false);
    // the cookie of the winning refresh keeps working
    expect((await controller.refreshToken(reqWith(rotated), makeRes().res)).statusCode).toBe(200);
  });

  it('a token two rotations old is not in the window (only the last rotated-out token is)', async () => {
    const { controller, row } = makeDb();
    const { token: first } = await login(controller);
    const a = makeRes();
    await controller.refreshToken(reqWith(first), a.res);
    await controller.refreshToken(reqWith(a.cookies[REFRESH_COOKIE_NAME]!.value), makeRes().res);
    const version = row.tokenVersion;
    expect((await controller.refreshToken(reqWith(first), makeRes().res)).statusCode).toBe(401);
    expect(row.tokenVersion).toBe(version + 1);
  });
});

describe('refresh: one generic 401 message, reason only in the security log', () => {
  it.each([
    ['missing', null],
    ['invalid', 'not-a-jwt'],
  ])('%s', async (reason, cookie) => {
    const { controller } = makeDb();
    const r = await controller.refreshToken(reqWith(cookie), makeRes().res);
    expect(r.statusCode).toBe(401);
    expect(r.body).toBe(REFRESH_INVALID_MESSAGE);
    if (cookie) expect(events().some((e) => e.event === 'AUTH_REFRESH_FAILED' && String(e.reason).startsWith(reason))).toBe(true);
  });

  it('superseded token and expired token: same body', async () => {
    const { controller, jwtUtil } = makeDb();
    const { token: old } = await login(controller);
    await login(controller);
    const superseded = await controller.refreshToken(reqWith(old), makeRes().res);
    const expired = await controller.refreshToken(reqWith(jwtUtil.generateRefreshToken('alice', false, 0, -10)), makeRes().res);
    expect(superseded.body).toBe(REFRESH_INVALID_MESSAGE);
    expect(expired.body).toBe(REFRESH_INVALID_MESSAGE);
    const reasons = events().filter((e) => e.event === 'AUTH_REFRESH_FAILED').map((e) => e.reason);
    expect(reasons).toEqual(expect.arrayContaining(['revoked_or_superseded', 'expired']));
  });
});

describe('atomic token_version bump (no full-entity save)', () => {
  it('login and logout increment token_version in one UPDATE ... RETURNING, never save()', async () => {
    const { controller, row, repo } = makeDb();
    await login(controller);
    expect(row.tokenVersion).toBe(1);
    const { token } = await login(controller);
    expect(row.tokenVersion).toBe(2);
    const principal = (await repo.findOne({ where: { username: 'alice' } }))!;
    await controller.logout(principal, reqWith(token), makeRes().res);
    expect(row.tokenVersion).toBe(3);
    expect(row.refreshTokenHash).toBeNull();
    expect(repo.createQueryBuilder).toHaveBeenCalledTimes(3);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('a login whose version was bumped again meanwhile does not store its refresh token (newer change wins)', async () => {
    const { controller, row, repo } = makeDb();
    // a concurrent logout lands between the bump and the hash write of this login
    const casUpdate = repo.update.getMockImplementation()!;
    repo.update.mockImplementationOnce(async (where, set) => {
      row.tokenVersion += 1;
      row.refreshTokenHash = null;
      return casUpdate(where, set); // WHERE id = ? AND token_version = <this login's version> -> 0 rows
    });
    const { token } = await login(controller);
    expect(row.refreshTokenHash).toBeNull();
    expect((await controller.refreshToken(reqWith(token), makeRes().res)).statusCode).toBe(401);
  });
});
