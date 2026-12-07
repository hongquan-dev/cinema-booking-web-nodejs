import type { Response } from 'express';
import type { DataSource, Repository } from 'typeorm';
import type { JwtUtil } from '../../../../auth/jwt.util';
import type { CloudinaryService } from '../../../../common/cloudinary.service';
import type { MailService } from '../../../../common/mail.service';
import { validateBody, ValidationError } from '../../../../common/validation';
import type { User } from '../../../../entities/user.entity';
import type { VerificationToken } from '../../../../entities/verification-token.entity';
import { MeController } from '../../user/me.controller';
import { UserController } from '../../user/user.controller';
import { UserService } from '../../user/user.service';
import { AuthController } from '../auth.controller';
import { AuthService } from '../auth.service';
import type { UserDetailsServiceImpl } from '../user-details.service';
import { SIGNUP_SCHEMA, SignUpDto } from './signup.dto';

/** Express response stub: login sets the refresh cookie (OWASP A04-1). */
const fakeRes = { cookie: jest.fn(), clearCookie: jest.fn() } as unknown as Response;

const VICTIM_ID = '00000000-0000-0000-0000-000000000001';

const validSignup = () => ({
  username: 'new_user',
  password: 'Secret#123',
  email: 'new@gmail.com',
  phoneNumber: '0912345678',
});

function makeAuth() {
  const userRepository = {
    exists: jest.fn(async () => false),
    findOne: jest.fn(async () => null),
    save: jest.fn(async (u: User) => ({ ...u, id: u.id ?? 'generated-id' }) as User),
  };
  const authService = new AuthService(userRepository as unknown as Repository<User>);
  const controller = new AuthController(
    authService,
    {} as JwtUtil,
    {} as UserDetailsServiceImpl,
    userRepository as unknown as Repository<User>,
  );
  return { controller, authService, userRepository };
}

function makeUsers() {
  const db: Record<string, User> = {
    u1: {
      id: 'u1',
      username: 'alice',
      password: 'hash',
      email: 'alice@gmail.com',
      phoneNumber: '0900000001',
      fullName: 'Alice',
      address: null,
      role: 'ROLE_USER',
      isVerified: true,
    } as unknown as User,
  };
  const userRepository = {
    findOne: jest.fn(async ({ where }: { where: { id: string } }) => db[where.id] ?? null),
    exists: jest.fn(async () => false),
    save: jest.fn(async (u: User) => u),
  };
  const service = new UserService(
    userRepository as unknown as Repository<User>,
    {} as Repository<VerificationToken>,
    {} as DataSource,
    {} as CloudinaryService,
    {} as MailService,
  );
  const admin = new UserController(service, {} as Repository<VerificationToken>, {} as Repository<User>);
  return { me: new MeController(service), admin, db };
}

describe('validateBody (OWASP A05-4, A08-7)', () => {
  it('keeps only whitelisted fields and nulls absent optional ones', () => {
    const dto = validateBody<SignUpDto>({ ...validSignup(), id: VICTIM_ID, role: 'ROLE_ADMIN', verified: true }, SIGNUP_SCHEMA);
    expect(dto).toEqual({ ...validSignup(), fullName: null, address: null });
  });

  it.each([
    [{ username: 'ab' }, 'username must be between 4 and 30 characters'],
    [{ username: "bad'name" }, 'username may only contain letters, digits, "_" and "."'],
    [{ email: 'not-an-email' }, 'email is not a valid email address'],
    [{ phoneNumber: '12345' }, 'phoneNumber must be 10 digits starting with 0'],
    [{ password: 'short' }, 'password must be between 8 and 72 characters'],
    [{ password: 12345678 }, 'password must be a string'],
    [{ username: undefined }, 'username is required'],
    [{ fullName: '<script>' }, "fullName may only contain letters, spaces and . ' -"],
  ])('rejects %j', (patch, message) => {
    const run = () => validateBody<SignUpDto>({ ...validSignup(), ...patch }, SIGNUP_SCHEMA);
    expect(run).toThrow(ValidationError);
    expect(run).toThrow(message);
  });

  it("accepts Unicode names such as \"Nguyễn Văn O'Brien\"", () => {
    const dto = validateBody<SignUpDto>({ ...validSignup(), fullName: "Nguyễn Văn O'Brien" }, SIGNUP_SCHEMA);
    expect(dto.fullName).toBe("Nguyễn Văn O'Brien");
  });
});

describe('POST /api/auth/signup (OWASP A01-2, A01-3)', () => {
  it('ignores id/role/verified/refreshToken and always inserts a new ROLE_USER', async () => {
    const { controller, userRepository } = makeAuth();
    const res = await controller.signUp({
      ...validSignup(),
      id: VICTIM_ID,
      role: 'ROLE_ADMIN',
      verified: true,
      refreshToken: 'stolen',
    });
    expect(res.statusCode).toBe(201);
    expect(userRepository.findOne).not.toHaveBeenCalled();
    const saved = userRepository.save.mock.calls[0][0] as User;
    expect(saved.id).toBeUndefined();
    expect(saved.role).toBe('ROLE_USER');
    expect(saved.isVerified).toBe(false);
    expect(saved.refreshTokenHash).toBeNull();
    expect(saved.password).not.toBe('Secret#123');
  });

  it('answers 400 with a clear message for invalid data', async () => {
    const { controller, userRepository } = makeAuth();
    const res = await controller.signUp({ ...validSignup(), phoneNumber: 'abc' });
    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ message: 'phoneNumber must be 10 digits starting with 0', data: null });
    expect(userRepository.save).not.toHaveBeenCalled();
  });
});

describe('POST /api/auth/login (OWASP A05-4)', () => {
  it('rejects over-long or missing credentials with 400', async () => {
    const { controller } = makeAuth();
    const long = await controller.signIn({ username: 'a'.repeat(51), password: 'x' }, fakeRes);
    expect(long.statusCode).toBe(400);
    expect((long.body as { message: string }).message).toBe('username must be between 1 and 50 characters');
    const missing = await controller.signIn({ username: 'alice' }, fakeRes);
    expect((missing.body as { message: string }).message).toBe('password is required');
  });

  it('no longer blacklists special characters in the password', async () => {
    const { controller, authService } = makeAuth();
    const logIn = jest.spyOn(authService, 'logIn').mockRejectedValue(new Error('stop'));
    await controller.signIn({ username: 'alice', password: `it's;<ok>"` }, fakeRes);
    expect(logIn).toHaveBeenCalledWith('alice', `it's;<ok>"`, null, 'unknown');
  });
});

describe('Profile update DTOs (OWASP A05-4, A08-7)', () => {
  it('PUT /api/users/me drops role/password/enabled and validates format', async () => {
    const { me, db } = makeUsers();
    const ok = await me.updateMe(db.u1, {
      fullName: 'Alice Mới',
      password: 'pwned',
      role: 'ROLE_ADMIN',
      enabled: false,
      verified: true,
    });
    expect(ok.statusCode).toBe(200);
    expect(db.u1.fullName).toBe('Alice Mới');
    expect(db.u1.password).toBe('hash');
    expect(db.u1.role).toBe('ROLE_USER');
    expect(db.u1.isVerified).toBe(true);

    const bad = await me.updateMe(db.u1, { email: 'x@' });
    expect(bad.statusCode).toBe(400);
    expect(bad.body).toEqual({ message: 'email is not a valid email address' });
  });

  it('PUT /api/admin/users/{id} accepts a valid role and rejects an unknown one', async () => {
    const { admin, db } = makeUsers();
    const bad = await admin.updateProfile('u1', { role: 'ROLE_ROOT' });
    expect(bad.statusCode).toBe(400);
    expect(bad.body).toEqual({ message: 'role must be one of: ROLE_USER, ROLE_ADMIN' });
    expect(db.u1.role).toBe('ROLE_USER');

    const ok = await admin.updateProfile('u1', { role: 'ROLE_ADMIN', password: 'pwned', id: VICTIM_ID });
    expect(ok.statusCode).toBe(200);
    expect(db.u1.role).toBe('ROLE_ADMIN');
    expect(db.u1.password).toBe('hash');
  });
});
