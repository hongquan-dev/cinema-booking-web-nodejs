import type { Response } from 'express';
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
import { LOGIN_MAX_FAILURES, LoginAttempts } from './login-attempts';
import type { UserDetailsServiceImpl } from './user-details.service';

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

    authService.loginAttempts.recordSuccess('alice'); // lock expired / cleared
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
    const userRepository = { findOne: jest.fn(async () => ({ ...user })), save: jest.fn() };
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
    expect(userRepository.save).not.toHaveBeenCalled();
    await service.changePassword('alice', { oldPassword: PASSWORD, newPassword: 'a brand new passphrase' });
    expect(userRepository.save).toHaveBeenCalledTimes(1);
  });
});
