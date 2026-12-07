import { randomBytes } from 'node:crypto';
import type { Response } from 'express';
import type { FindOperator, Repository } from 'typeorm';
import { totpAt } from '../../../auth/totp';
import type { JwtUtil } from '../../../auth/jwt.util';
import { SecurityMiddleware } from '../../../auth/security.middleware';
import type { User } from '../../../entities/user.entity';
import { AuthController } from '../auth/auth.controller';
import { AuthService, LOGIN_FAILED_MESSAGE } from '../auth/auth.service';
import { LOGIN_MAX_FAILURES } from '../auth/login-attempts';
import type { UserDetailsServiceImpl } from '../auth/user-details.service';
import { bcryptEncode } from '../common/java-compat';
import { MfaController } from './mfa.controller';
import { MFA_SETUP_FAILED_MESSAGE, MfaService } from './mfa.service';
import { hashToken, REFRESH_COOKIE_NAME } from '../../../auth/refresh-token';
import { fakeUsersQueryBuilder } from '../../../testing/fake-users-query-builder';

const PASSWORD = 'correct horse battery';
const HASH = bcryptEncode(PASSWORD);
const fakeRes = { cookie: jest.fn(), clearCookie: jest.fn() } as unknown as Response;
const ENV_KEYS = ['MFA_ENCRYPTION_KEY', 'ADMIN_MFA_REQUIRED'] as const;
const savedEnv: Record<string, string | undefined> = {};

beforeAll(() => {
  for (const k of ENV_KEYS) savedEnv[k] = process.env[k];
  process.env.MFA_ENCRYPTION_KEY = randomBytes(32).toString('base64');
});
afterAll(() => {
  for (const k of ENV_KEYS) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
  }
});

/** In-memory users table; update() honours IsNull()/Equal() on mfaLastStep (compare-and-set). */
function makeRepo() {
  const rows: Record<string, User> = {
    u1: { id: 'u1', username: 'admin', password: HASH, role: 'ROLE_ADMIN', tokenVersion: 0, mfaEnabled: false, mfaSecretEnc: null, mfaLastStep: null } as User,
  };
  const find = (where: Partial<User>) => Object.values(rows).find((r) => (where.id ? r.id === where.id : r.username === where.username)) ?? null;
  const repo = {
    findOne: jest.fn(async ({ where }: { where: Partial<User> }) => {
      const r = find(where);
      return r ? ({ ...r } as User) : null;
    }),
    update: jest.fn(async (where: Record<string, unknown>, patch: Partial<User>) => {
      const r = find(where as Partial<User>);
      if (!r) return { affected: 0 };
      if ('mfaLastStep' in where) {
        const op = where.mfaLastStep as FindOperator<number>;
        const ok = op.type === 'isNull' ? r.mfaLastStep == null : r.mfaLastStep === op.value;
        if (!ok) return { affected: 0 };
      }
      Object.assign(r, patch);
      return { affected: 1 };
    }),
    save: jest.fn(async (u: User) => Object.assign(rows[u.id], u)),
    exists: jest.fn(async () => false),
    createQueryBuilder: fakeUsersQueryBuilder((id) => rows[id] as unknown as Record<string, unknown>),
  };
  return { rows, repo: repo as unknown as Repository<User>, mock: repo };
}

function makeAll() {
  const { rows, repo, mock } = makeRepo();
  const jwtUtil = { generateAccessToken: () => 'access', generateRefreshToken: () => 'refresh' } as unknown as JwtUtil;
  const mfaService = new MfaService(repo);
  const mfa = new MfaController(mfaService, jwtUtil, repo);
  const authService = new AuthService(repo);
  const auth = new AuthController(authService, jwtUtil, {} as UserDetailsServiceImpl, repo);
  const me = rows.u1;
  return { rows, mock, mfa, mfaService, auth, me };
}

const body = (r: { body?: unknown }) => r.body as Record<string, any>;

/** setup + enable; returns the secret */
async function enroll(ctx: ReturnType<typeof makeAll>) {
  const setup = await ctx.mfa.setup(ctx.me, { currentPassword: PASSWORD });
  const secret = body(setup).data.secret as string;
  const res = await ctx.mfa.enable(ctx.me, { code: totpAt(secret, Date.now()) }, fakeRes);
  expect(res.statusCode).toBe(200);
  return secret;
}

describe('MFA setup / enable / disable (OWASP A07-9)', () => {
  it('setup returns a pending secret (encrypted at rest) without enabling MFA', async () => {
    const ctx = makeAll();
    const res = await ctx.mfa.setup(ctx.me, { currentPassword: PASSWORD });
    expect(res.statusCode).toBe(200);
    const { secret, otpauthUrl } = body(res).data;
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(otpauthUrl).toBe(`otpauth://totp/CinemaBooking:admin?secret=${secret}&issuer=CinemaBooking&algorithm=SHA1&digits=6&period=30`);
    expect(ctx.rows.u1.mfaEnabled).toBe(false);
    expect(ctx.rows.u1.mfaSecretEnc).toMatch(/^v1:/);
    expect(ctx.rows.u1.mfaSecretEnc).not.toContain(secret);
    expect(body(await ctx.mfa.status(ctx.me)).data).toEqual({ enabled: false });
  });

  it('enable needs a valid code, then refuses a second setup', async () => {
    const ctx = makeAll();
    const secret = body(await ctx.mfa.setup(ctx.me, { currentPassword: PASSWORD })).data.secret;
    const bad = await ctx.mfa.enable(ctx.me, { code: '000000' === totpAt(secret, Date.now()) ? '111111' : '000000' }, fakeRes);
    expect(bad.statusCode).toBe(400);
    expect(ctx.rows.u1.mfaEnabled).toBe(false);
    const ok = await ctx.mfa.enable(ctx.me, { code: totpAt(secret, Date.now()) }, fakeRes);
    expect(ok.statusCode).toBe(200);
    expect(ctx.rows.u1.mfaEnabled).toBe(true);
    expect(ctx.rows.u1.mfaLastStep).toEqual(expect.any(Number));
    expect((await ctx.mfa.setup(ctx.me, { currentPassword: PASSWORD })).statusCode).toBe(400);
    expect(body(await ctx.mfa.status(ctx.me)).data).toEqual({ enabled: true });
  });

  it('enable without setup -> 400; missing code -> 400', async () => {
    const ctx = makeAll();
    expect((await ctx.mfa.enable(ctx.me, { code: '123456' }, fakeRes)).statusCode).toBe(400);
    expect((await ctx.mfa.enable(ctx.me, {}, fakeRes)).statusCode).toBe(400);
  });

  it('wrong codes are limited: 429 after 5', async () => {
    const ctx = makeAll();
    await ctx.mfa.setup(ctx.me, { currentPassword: PASSWORD });
    const codes: number[] = [];
    for (let i = 0; i < LOGIN_MAX_FAILURES + 1; i++) codes.push((await ctx.mfa.enable(ctx.me, { code: 'abcdef' }, fakeRes)).statusCode);
    expect(codes.slice(0, LOGIN_MAX_FAILURES - 1)).toEqual(Array(LOGIN_MAX_FAILURES - 1).fill(400));
    expect(codes.slice(LOGIN_MAX_FAILURES - 1)).toEqual([429, 429]);
  });

  it('disable needs the current password AND a fresh code', async () => {
    const ctx = makeAll();
    const secret = await enroll(ctx);
    const usedCode = totpAt(secret, Date.now());
    expect((await ctx.mfa.disable(ctx.me, { currentPassword: 'wrong password', code: usedCode }, fakeRes)).statusCode).toBe(400);
    // the code used to enable cannot be replayed
    expect((await ctx.mfa.disable(ctx.me, { currentPassword: PASSWORD, code: usedCode }, fakeRes)).statusCode).toBe(400);
    expect(ctx.rows.u1.mfaEnabled).toBe(true);
    ctx.rows.u1.mfaLastStep! -= 2; // pretend the enable happened a minute ago
    const ok = await ctx.mfa.disable(ctx.me, { currentPassword: PASSWORD, code: totpAt(secret, Date.now()) }, fakeRes);
    expect(ok.statusCode).toBe(200);
    expect(ctx.rows.u1.mfaEnabled).toBe(false);
    expect(ctx.rows.u1.mfaSecretEnc).toBeNull();
  });

  it('setup needs the current password (a stolen access token alone cannot enrol an authenticator)', async () => {
    const ctx = makeAll();
    expect((await ctx.mfa.setup(ctx.me, {})).statusCode).toBe(400);
    const wrong = await ctx.mfa.setup(ctx.me, { currentPassword: 'not the password' });
    expect(wrong.statusCode).toBe(400);
    expect(body(wrong).message).toBe(MFA_SETUP_FAILED_MESSAGE);
    expect(ctx.rows.u1.mfaSecretEnc).toBeNull();
    // wrong passwords share the 5-failure lock of the MFA routes
    const codes: number[] = [];
    for (let i = 1; i < LOGIN_MAX_FAILURES; i++) codes.push((await ctx.mfa.setup(ctx.me, { currentPassword: 'nope' })).statusCode);
    expect(codes.at(-1)).toBe(429);
    expect((await ctx.mfa.setup(ctx.me, { currentPassword: PASSWORD })).statusCode).toBe(429);
  });

  it('enable and disable revoke every other session and start a new one for the caller', async () => {
    const ctx = makeAll();
    ctx.rows.u1.tokenVersion = 4;
    ctx.rows.u1.refreshTokenHash = 'old-session-hash';
    const secret = body(await ctx.mfa.setup(ctx.me, { currentPassword: PASSWORD })).data.secret;
    const res = { cookie: jest.fn(), clearCookie: jest.fn() } as unknown as Response;
    const on = await ctx.mfa.enable(ctx.me, { code: totpAt(secret, Date.now()) }, res);
    expect(on.statusCode).toBe(200);
    expect(body(on).accessToken).toBe('access');
    expect(ctx.rows.u1.tokenVersion).toBe(5);
    expect(ctx.rows.u1.refreshTokenHash).toBe(hashToken('refresh'));
    expect(res.cookie).toHaveBeenCalledWith(REFRESH_COOKIE_NAME, 'refresh', expect.objectContaining({ httpOnly: true }));

    ctx.rows.u1.mfaLastStep! -= 2;
    const off = await ctx.mfa.disable(ctx.me, { currentPassword: PASSWORD, code: totpAt(secret, Date.now()) }, res);
    expect(off.statusCode).toBe(200);
    expect(body(off).accessToken).toBe('access');
    expect(ctx.rows.u1.tokenVersion).toBe(6);
    expect(ctx.mock.save).not.toHaveBeenCalled();
  });

  it('a failed enable/disable revokes nothing', async () => {
    const ctx = makeAll();
    await ctx.mfa.setup(ctx.me, { currentPassword: PASSWORD });
    expect((await ctx.mfa.enable(ctx.me, { code: 'abcdef' }, fakeRes)).statusCode).toBe(400);
    expect(ctx.rows.u1.tokenVersion).toBe(0);
  });

  it('without MFA_ENCRYPTION_KEY: 503 MFA_UNAVAILABLE', async () => {
    const ctx = makeAll();
    const key = process.env.MFA_ENCRYPTION_KEY;
    delete process.env.MFA_ENCRYPTION_KEY;
    try {
      const res = await ctx.mfa.setup(ctx.me, { currentPassword: PASSWORD });
      expect(res.statusCode).toBe(503);
      expect(body(res).code).toBe('MFA_UNAVAILABLE');
    } finally {
      process.env.MFA_ENCRYPTION_KEY = key;
    }
  });
});

describe('POST /api/auth/login with MFA (OWASP A07-9)', () => {
  it('right password without otp -> 401 MFA_REQUIRED, no token, no cookie', async () => {
    const ctx = makeAll();
    await enroll(ctx);
    const res = { cookie: jest.fn(), clearCookie: jest.fn() } as unknown as Response;
    const r = await ctx.auth.signIn({ username: 'admin', password: PASSWORD }, res);
    expect(r.statusCode).toBe(401);
    expect(body(r)).toMatchObject({ message: 'MFA code required', code: 'MFA_REQUIRED', accessToken: null });
    expect(res.cookie).not.toHaveBeenCalled();
    expect(ctx.mock.save).not.toHaveBeenCalled();
  });

  it('wrong password with otp still answers the generic 401 (no MFA hint)', async () => {
    const ctx = makeAll();
    await enroll(ctx);
    const r = await ctx.auth.signIn({ username: 'admin', password: 'bad password', otp: '123456' }, fakeRes);
    expect(r.statusCode).toBe(401);
    expect(body(r).message).toBe(LOGIN_FAILED_MESSAGE);
    expect(body(r).code).toBeUndefined();
  });

  it('wrong otp -> generic 401, counted toward the lockout', async () => {
    const ctx = makeAll();
    await enroll(ctx);
    const statuses: number[] = [];
    for (let i = 0; i < LOGIN_MAX_FAILURES + 1; i++) {
      const r = await ctx.auth.signIn({ username: 'admin', password: PASSWORD, otp: 'xxxxxx' }, fakeRes);
      statuses.push(r.statusCode);
      if (r.statusCode === 401) expect(body(r)).toMatchObject({ message: LOGIN_FAILED_MESSAGE, accessToken: null });
    }
    expect(statuses.slice(0, LOGIN_MAX_FAILURES)).toEqual(Array(LOGIN_MAX_FAILURES).fill(401));
    expect(statuses[LOGIN_MAX_FAILURES]).toBe(429);
  });

  it('right otp -> 200 with token; the same code cannot be replayed', async () => {
    const ctx = makeAll();
    const secret = await enroll(ctx);
    ctx.rows.u1.mfaLastStep! -= 2;
    const code = totpAt(secret, Date.now());
    const ok = await ctx.auth.signIn({ username: 'admin', password: PASSWORD, otp: code }, fakeRes);
    expect(ok.statusCode).toBe(200);
    expect(body(ok).accessToken).toBe('access');
    const replay = await ctx.auth.signIn({ username: 'admin', password: PASSWORD, otp: code }, fakeRes);
    expect(replay.statusCode).toBe(401);
    expect(body(replay).message).toBe(LOGIN_FAILED_MESSAGE);
  });

  it('accounts without MFA log in as before (otp ignored)', async () => {
    const ctx = makeAll();
    const r = await ctx.auth.signIn({ username: 'admin', password: PASSWORD }, fakeRes);
    expect(r.statusCode).toBe(200);
  });
});

describe('ADMIN_MFA_REQUIRED (OWASP A07-9)', () => {
  const users: Record<string, Partial<User>> = {
    admin: { id: 'a1', username: 'admin', role: 'ROLE_ADMIN', mfaEnabled: false },
    secured: { id: 'a2', username: 'secured', role: 'ROLE_ADMIN', mfaEnabled: true },
  };
  async function call(path: string, token: string) {
    const jwtUtil = { extractClaims: (t: string) => ({ sub: t, typ: 'access' }), validateToken: () => true } as unknown as JwtUtil;
    const repo = { findOne: jest.fn(async ({ where }: { where: { username: string } }) => users[where.username] ?? null) };
    const mw = new SecurityMiddleware(jwtUtil, repo as unknown as Repository<User>);
    const res: any = { statusCode: 200, body: undefined };
    res.status = (c: number) => ((res.statusCode = c), res);
    res.json = (b: unknown) => ((res.body = b), res);
    res.end = () => res;
    const next = jest.fn();
    await mw.use({ method: 'GET', path, headers: { authorization: `Bearer ${token}` } } as any, res, next);
    return { res, next };
  }
  afterEach(() => delete process.env.ADMIN_MFA_REQUIRED);

  it('true: admin without MFA gets 403 MFA_SETUP_REQUIRED on /api/admin/**, but can use /api/users/me/**', async () => {
    process.env.ADMIN_MFA_REQUIRED = 'true';
    const blocked = await call('/api/admin/users', 'admin');
    expect(blocked.res.statusCode).toBe(403);
    expect(blocked.res.body).toMatchObject({ code: 'MFA_SETUP_REQUIRED' });
    expect(blocked.next).not.toHaveBeenCalled();
    expect((await call('/api/users/me/mfa/setup', 'admin')).next).toHaveBeenCalled();
    expect((await call('/api/admin/users', 'secured')).next).toHaveBeenCalled();
  });

  it('default (false): admin without MFA keeps access', async () => {
    expect((await call('/api/admin/users', 'admin')).next).toHaveBeenCalled();
  });
});
