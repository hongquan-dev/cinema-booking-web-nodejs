import type { Request, Response } from 'express';
import type { DataSource, Repository } from 'typeorm';
import type { JwtUtil } from '../../../auth/jwt.util';
import type { CloudinaryService } from '../../../common/cloudinary.service';
import type { MailService } from '../../../common/mail.service';
import { checkPasswordPolicy } from '../../../common/validation';
import type { User } from '../../../entities/user.entity';
import type { VerificationToken } from '../../../entities/verification-token.entity';
import { bcryptEncode } from '../common/java-compat';
import { UserService } from '../user/user.service';
import { AuthController } from './auth.controller';
import { AuthService, LOGIN_FAILED_MESSAGE, LOGIN_LOCKED_MESSAGE, SIGNUP_FAILED_MESSAGE } from './auth.service';
import { ACCOUNT_SOFT_MAX_FAILURES, ACCOUNT_SOFT_MAX_LOCK_MS, LOGIN_MAX_FAILURES, LoginAttempts, LoginThrottle } from './login-attempts';
import type { UserDetailsServiceImpl } from './user-details.service';
import { fakeUsersQueryBuilder } from '../../../testing/fake-users-query-builder';

/** Express response stub: login sets the refresh cookie (OWASP A04-1). */
const fakeRes = { cookie: jest.fn(), clearCookie: jest.fn() } as unknown as Response;

const PASSWORD = 'correct horse battery';
const HASH = bcryptEncode(PASSWORD);

function makeAuth(existing: Partial<User> | null = { id: 'u1', username: 'alice', password: HASH, role: 'ROLE_USER' }) {
  const userRepository = {
    exists: jest.fn(async () => false),
    findOne: jest.fn(async ({ where }: { where: { username: string } }) =>
      existing && where.username === existing.username ? ({ ...existing } as User) : null,
    ),
    save: jest.fn(async (u: User) => ({ ...u, id: u.id ?? 'generated-id' }) as User),
    update: jest.fn(async () => ({ affected: 1 })),
    createQueryBuilder: fakeUsersQueryBuilder((id) => (existing && existing.id === id ? (existing as Record<string, unknown>) : null)),
  };
  const authService = new AuthService(userRepository as unknown as Repository<User>);
  const jwtUtil = { generateAccessToken: () => 'access', generateRefreshToken: () => 'refresh' } as unknown as JwtUtil;
  const controller = new AuthController(
    authService,
    jwtUtil,
    {} as UserDetailsServiceImpl,
    userRepository as unknown as Repository<User>,
  );
  return { controller, authService, userRepository };
}

const messageOf = (r: { body?: unknown }) => (r.body as { message: string }).message;

describe('POST /api/auth/login: uniform errors (OWASP A07-2)', () => {
  it('answers the same 401 + message for an unknown username and a wrong password', async () => {
    const { controller } = makeAuth();
    const unknown = await controller.signIn({ username: 'nobody', password: PASSWORD }, fakeRes);
    const wrong = await controller.signIn({ username: 'alice', password: 'not the password' }, fakeRes);
    expect(unknown.statusCode).toBe(401);
    expect(wrong.statusCode).toBe(401);
    expect(messageOf(unknown)).toBe(LOGIN_FAILED_MESSAGE);
    expect(unknown.body).toEqual(wrong.body);
  });

  it('still logs in with the right password', async () => {
    const { controller } = makeAuth();
    const ok = await controller.signIn({ username: 'alice', password: PASSWORD }, fakeRes);
    expect(ok.statusCode).toBe(200);
    expect(messageOf(ok)).toBe('Login successful');
  });
});

describe('Account lockout (OWASP A07-1)', () => {
  it(`locks after ${LOGIN_MAX_FAILURES} failures, even with the right password, then unlocks`, async () => {
    const { controller, authService } = makeAuth();
    for (let i = 0; i < LOGIN_MAX_FAILURES; i++) {
      expect((await controller.signIn({ username: 'alice', password: 'wrong-password' }, fakeRes)).statusCode).toBe(401);
    }
    const locked = await controller.signIn({ username: 'alice', password: PASSWORD }, fakeRes);
    expect(locked.statusCode).toBe(429);
    expect(messageOf(locked)).toBe(LOGIN_LOCKED_MESSAGE);

    authService.loginAttempts.recordSuccess('alice', 'unknown'); // lock expired / cleared
    expect((await controller.signIn({ username: 'alice', password: PASSWORD }, fakeRes)).statusCode).toBe(200);
  });

  it('locks unknown usernames the same way (no enumeration through the lockout)', async () => {
    const { controller } = makeAuth();
    for (let i = 0; i < LOGIN_MAX_FAILURES; i++) await controller.signIn({ username: 'ghost', password: 'whatever1' }, fakeRes);
    expect((await controller.signIn({ username: 'ghost', password: 'whatever1' }, fakeRes)).statusCode).toBe(429);
  });

  it('doubles the lock duration and resets on success', () => {
    let now = 0;
    const attempts = new LoginAttempts(3, () => now);
    for (let i = 0; i < 3; i++) attempts.recordFailure('Bob');
    expect(attempts.lockedFor('bob')).toBe(60_000);
    now += 60_000;
    expect(attempts.lockedFor('bob')).toBe(0);
    attempts.recordFailure('bob');
    expect(attempts.lockedFor('bob')).toBe(120_000);
    attempts.recordSuccess('bob');
    expect(attempts.lockedFor('bob')).toBe(0);
  });
});

describe('Lockout per (username, client IP), soft throttle per username (OWASP A07-1)', () => {
  const from = (ip: string) => ({ ip }) as unknown as Request;
  const tryLogin = (controller: AuthController, password: string, ip: string) =>
    controller.signIn({ username: 'alice', password }, fakeRes, from(ip));

  it('an attacker locks only his own address: the owner still logs in from another IP', async () => {
    const { controller } = makeAuth();
    for (let i = 0; i < LOGIN_MAX_FAILURES; i++) expect((await tryLogin(controller, 'wrong-password', '6.6.6.6')).statusCode).toBe(401);
    const locked = await tryLogin(controller, PASSWORD, '6.6.6.6');
    expect(locked.statusCode).toBe(429);
    expect(messageOf(locked)).toBe(LOGIN_LOCKED_MESSAGE);
    expect((await tryLogin(controller, PASSWORD, '10.0.0.7')).statusCode).toBe(200);
  });

  it(`${ACCOUNT_SOFT_MAX_FAILURES} failures from many IPs -> short 429 for the username (at most 5 minutes)`, async () => {
    const { controller, authService } = makeAuth();
    for (let i = 0; i < ACCOUNT_SOFT_MAX_FAILURES; i++) {
      expect((await tryLogin(controller, 'wrong-password', `198.51.100.${i}`)).statusCode).toBe(401);
    }
    const throttled = await tryLogin(controller, PASSWORD, '10.0.0.7');
    expect(throttled.statusCode).toBe(429);
    expect(messageOf(throttled)).toBe(LOGIN_LOCKED_MESSAGE); // same generic message
    const lock = authService.loginAttempts.lockedFor('alice', '10.0.0.7');
    expect(lock.scope).toBe('account');
    expect(lock.ms).toBeLessThanOrEqual(ACCOUNT_SOFT_MAX_LOCK_MS);
  });

  it('soft lock is capped at 5 minutes, the pair lock grows up to 1 hour', () => {
    let now = 0;
    const throttle = new LoginThrottle(() => now);
    for (let i = 0; i < 40; i++) throttle.recordFailure('bob', `ip${i % 2}`);
    expect(throttle.perAccount.lockedFor('bob')).toBe(ACCOUNT_SOFT_MAX_LOCK_MS);
    expect(throttle.lockedFor('bob', 'ip0')).toEqual({ ms: 60 * 60_000, scope: 'client' });
    expect(throttle.lockedFor('bob', 'ip9')).toEqual({ ms: ACCOUNT_SOFT_MAX_LOCK_MS, scope: 'account' });
    now += ACCOUNT_SOFT_MAX_LOCK_MS;
    expect(throttle.lockedFor('bob', 'ip9')).toEqual({ ms: 0, scope: null });
    expect(throttle.lockedFor('bob', 'ip0').scope).toBe('client');
  });
});

describe('POST /api/auth/signup (OWASP A07-2, A07-3)', () => {
  const valid = { username: 'new_user', password: 'a long passphrase', email: 'new@gmail.com', phoneNumber: '0912345678' };

  it('does not say which field is already taken', async () => {
    const { controller, userRepository } = makeAuth();
    userRepository.exists.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const res = await controller.signUp(valid);
    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ message: SIGNUP_FAILED_MESSAGE, data: null });
    expect(userRepository.save).not.toHaveBeenCalled();
  });

  it('enforces the password policy', async () => {
    const { controller, userRepository } = makeAuth();
    const common = await controller.signUp({ ...valid, password: 'password123' });
    expect(messageOf(common)).toBe('password is too common, please choose another one');
    const withName = await controller.signUp({ ...valid, password: 'xx-New_User-2024' });
    expect(messageOf(withName)).toBe('password must not contain the username or email');
    expect(userRepository.save).not.toHaveBeenCalled();
  });
});

describe('checkPasswordPolicy (OWASP A07-3, A07-4)', () => {
  it.each([
    [null, 'password is required'],
    ['short', 'password must be at least 8 characters'],
    ['é'.repeat(37), 'password must be at most 72 bytes'],
    ['aaaaaaaaaa', 'password is too common, please choose another one'],
    ['ABCD1234', 'password is too common, please choose another one'],
  ])('rejects %j', (pw, message) => {
    expect(() => checkPasswordPolicy(pw)).toThrow(message);
  });

  it('accepts spaces, quotes, Unicode and no composition rules', () => {
    expect(checkPasswordPolicy(`mật khẩu "dài" it's;<ok>`)).toBeTruthy();
    expect(checkPasswordPolicy('lowercaseonly')).toBe('lowercaseonly');
  });
});

describe('change password: server-side policy (OWASP A07-3)', () => {
  it('rejects a weak new password with 400 before changing anything', async () => {
    const user = { id: 'u1', username: 'alice', email: 'alice@gmail.com', password: HASH } as User;
    const row = { ...user, tokenVersion: 0 } as Record<string, unknown>;
    const userRepository = { findOne: jest.fn(async () => ({ ...user })), save: jest.fn(), createQueryBuilder: fakeUsersQueryBuilder(() => row) };
    const service = new UserService(
      userRepository as unknown as Repository<User>,
      {} as Repository<VerificationToken>,
      {} as DataSource,
      {} as CloudinaryService,
      {} as MailService,
    );
    await expect(service.changePassword('alice', { oldPassword: PASSWORD, newPassword: '1234567' })).rejects.toThrow(
      'newPassword must be at least 8 characters',
    );
    await expect(service.changePassword('alice', { oldPassword: PASSWORD, newPassword: 'alice-2024!' })).rejects.toThrow(
      'newPassword must not contain the username or email',
    );
    expect(userRepository.createQueryBuilder).not.toHaveBeenCalled();
    await service.changePassword('alice', { oldPassword: PASSWORD, newPassword: 'a brand new passphrase' });
    // OWASP A07-5: one atomic UPDATE (password + token_version + 1 + refresh_token_hash = NULL), no full-entity save()
    expect(userRepository.createQueryBuilder).toHaveBeenCalledTimes(1);
    expect(userRepository.save).not.toHaveBeenCalled();
    expect(row.tokenVersion).toBe(1);
    expect(row.password).not.toBe(HASH);
    expect(row.refreshTokenHash).toBeNull();
  });
});
