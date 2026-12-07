import type { DataSource, Repository } from 'typeorm';
import type { CloudinaryService } from '../../../common/cloudinary.service';
import type { MailService } from '../../../common/mail.service';
import type { User } from '../../../entities/user.entity';
import type { VerificationToken } from '../../../entities/verification-token.entity';
import { MeController } from './me.controller';
import { UserService } from './user.service';

function makeUser(id: string, username: string, role: 'ROLE_USER' | 'ROLE_ADMIN' = 'ROLE_USER'): User {
  return {
    id,
    username,
    email: `${username}@example.com`,
    fullName: `Full ${username}`,
    address: null,
    phoneNumber: null,
    role,
    isVerified: true,
    avatarUrl: null,
  } as unknown as User;
}

function makeController() {
  const db: Record<string, User> = {
    u1: makeUser('u1', 'alice'),
    u2: makeUser('u2', 'bob'),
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
  return { controller: new MeController(service), service, userRepository, db };
}

describe('MeController /api/users/me (OWASP A01-5, A01-11)', () => {
  it('GET returns the profile of the authenticated user only', async () => {
    const { controller, userRepository, db } = makeController();
    const res = await controller.getMe(db.u1);
    expect(res.statusCode).toBe(200);
    const body = res.body as { data: { id: string; username: string }; message: string };
    expect(body.data.id).toBe('u1');
    expect(body.data.username).toBe('alice');
    expect(body.message).toBe('Fetch user information successfully');
    expect(userRepository.findOne).toHaveBeenCalledWith({ where: { id: 'u1' } });
  });

  it('PUT updates the authenticated user even if the body names another id, and ignores role', async () => {
    const { controller, db } = makeController();
    const res = await controller.updateMe(db.u1, { id: '00000000-0000-0000-0000-000000000002', fullName: 'Alice New', role: 'ROLE_ADMIN' });
    expect(res.statusCode).toBe(200);
    expect((res.body as { id: string }).id).toBe('u1');
    expect(db.u1.fullName).toBe('Alice New');
    expect(db.u1.role).toBe('ROLE_USER');
    expect(db.u2.fullName).toBe('Full bob');
  });

  it('POST send-verification on an already verified account does not send mail', async () => {
    const { controller, db } = makeController();
    const res = await controller.requestMyVerification(db.u1);
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ message: 'Your account has already been verified' });
  });
});

describe('UserService.updateProfile role change (OWASP A01-4)', () => {
  it('changes role only when allowRoleChange is true (admin endpoint)', async () => {
    const { service, db } = makeController();
    await service.updateProfile('u2', { role: 'ROLE_ADMIN' } as any);
    expect(db.u2.role).toBe('ROLE_USER');
    await service.updateProfile('u2', { role: 'ROLE_ADMIN' } as any, true);
    expect(db.u2.role).toBe('ROLE_ADMIN');
  });
});
