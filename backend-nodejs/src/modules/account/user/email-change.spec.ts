import type { DataSource, Repository } from 'typeorm';
import type { CloudinaryService } from '../../../common/cloudinary.service';
import type { MailService } from '../../../common/mail.service';
import { setSecurityLogSink } from '../../../common/security-log';
import type { User } from '../../../entities/user.entity';
import type { VerificationToken } from '../../../entities/verification-token.entity';
import { bcryptEncode } from '../common/java-compat';
import { MeController } from './me.controller';
import { UserService } from './user.service';

const PASSWORD = 'correct horse battery';
const HASH = bcryptEncode(PASSWORD, 4);

function makeController() {
  const alice = {
    id: 'u1',
    username: 'alice',
    email: 'alice@example.com',
    password: HASH,
    role: 'ROLE_USER',
    isVerified: true,
  } as unknown as User;
  const userRepository = {
    findOne: jest.fn(async () => alice),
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
  return { controller: new MeController(service), service, userRepository, alice };
}

describe('PUT /api/users/me email change needs the current password (OWASP A07-8)', () => {
  let lines: string[];
  let prev: ReturnType<typeof setSecurityLogSink>;
  beforeEach(() => {
    lines = [];
    prev = setSecurityLogSink((l) => lines.push(l));
  });
  afterEach(() => setSecurityLogSink(prev));
  const events = () => lines.map((l) => JSON.parse(l));

  it('refuses a new email without currentPassword (400) and logs it', async () => {
    const { controller, userRepository, alice } = makeController();
    const res = await controller.updateMe(alice, { email: 'new@example.com' });
    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ message: 'Current password is required to change the email' });
    expect(userRepository.save).not.toHaveBeenCalled();
    expect(alice.email).toBe('alice@example.com');
    expect(events()).toContainEqual(expect.objectContaining({ event: 'USER_EMAIL_CHANGE_FAILED', targetUserId: 'u1' }));
  });

  it('refuses a wrong currentPassword (400), never logging the password', async () => {
    const { controller, userRepository, alice } = makeController();
    const res = await controller.updateMe(alice, { email: 'new@example.com', currentPassword: 'wrong password!' });
    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ message: 'Current password is incorrect' });
    expect(userRepository.save).not.toHaveBeenCalled();
    expect(lines.join('\n')).not.toContain('wrong password!');
    expect(events()).toContainEqual(expect.objectContaining({ event: 'USER_EMAIL_CHANGE_FAILED', outcome: 'failure' }));
  });

  it('changes the email with the right password, resets isVerified and never stores currentPassword', async () => {
    const { controller, userRepository, alice } = makeController();
    const res = await controller.updateMe(alice, { email: 'new@example.com', currentPassword: PASSWORD });
    expect(res.statusCode).toBe(200);
    expect(alice.email).toBe('new@example.com');
    expect(alice.isVerified).toBe(false);
    expect(alice.password).toBe(HASH);
    expect(userRepository.save.mock.calls[0][0]).not.toHaveProperty('currentPassword');
    expect(events()).toContainEqual(expect.objectContaining({ event: 'USER_EMAIL_CHANGED', targetUserId: 'u1' }));
  });

  it('does not ask for the password when the email is unchanged (case-insensitive) or absent', async () => {
    const { controller, alice } = makeController();
    expect((await controller.updateMe(alice, { fullName: 'Alice B' })).statusCode).toBe(200);
    expect((await controller.updateMe(alice, { email: 'ALICE@example.com' })).statusCode).toBe(200);
    expect(alice.isVerified).toBe(true);
  });

  it('the admin route (PUT /api/admin/users/{id}) does not need the target user password', async () => {
    const { service, alice } = makeController();
    await service.updateProfile('u1', { email: 'byadmin@example.com' } as any, true);
    expect(alice.email).toBe('byadmin@example.com');
    expect(alice.isVerified).toBe(false);
  });
});
