import type { DataSource, Repository } from 'typeorm';
import type { CloudinaryService } from '../../../common/cloudinary.service';
import type { MailService } from '../../../common/mail.service';
import { setSecurityLogSink } from '../../../common/security-log';
import type { User } from '../../../entities/user.entity';
import type { VerificationToken } from '../../../entities/verification-token.entity';
import { bcryptEncode } from '../common/java-compat';
import { MeController } from './me.controller';
import { EMAIL_CHANGE_LOCKED_MESSAGE, maskEmail, UserService } from './user.service';

const PASSWORD = 'correct horse battery';
const HASH = bcryptEncode(PASSWORD, 4);
const flush = () => new Promise((r) => setImmediate(r));

function makeController(sendHtml: jest.Mock = jest.fn(async () => undefined)) {
  const alice = {
    id: 'u1',
    username: 'alice',
    fullName: '<b>Alice</b>',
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
    { sendHtml } as unknown as MailService,
  );
  return { controller: new MeController(service), service, userRepository, alice, sendHtml };
}

describe('PUT /api/users/me email change hardening (OWASP A07-8)', () => {
  let lines: string[];
  let prev: ReturnType<typeof setSecurityLogSink>;
  beforeEach(() => {
    lines = [];
    prev = setSecurityLogSink((l) => lines.push(l));
  });
  afterEach(() => setSecurityLogSink(prev));
  const events = () => lines.map((l) => JSON.parse(l));

  it('answers 429 after 5 wrong currentPassword, even with the right one, without saving', async () => {
    const { controller, userRepository, alice } = makeController();
    for (let i = 0; i < 5; i++) {
      const res = await controller.updateMe(alice, { email: 'new@example.com', currentPassword: 'wrong password!' });
      expect(res.statusCode).toBe(400);
    }
    const locked = await controller.updateMe(alice, { email: 'new@example.com', currentPassword: PASSWORD });
    expect(locked.statusCode).toBe(429);
    expect(locked.body).toEqual({ message: EMAIL_CHANGE_LOCKED_MESSAGE });
    expect(userRepository.save).not.toHaveBeenCalled();
    expect(alice.email).toBe('alice@example.com');
    expect(events()).toContainEqual(expect.objectContaining({ event: 'USER_EMAIL_CHANGE_FAILED', reason: 'locked', targetUserId: 'u1' }));
    expect(lines.join('\n')).not.toContain('wrong password!');
  });

  it('does not count a missing password, and a success resets the counter', async () => {
    const { controller, service, alice } = makeController();
    for (let i = 0; i < 6; i++) await controller.updateMe(alice, { email: 'new@example.com' });
    expect(service.emailChangeAttempts.lockedFor('u1')).toBe(0);
    for (let i = 0; i < 4; i++) await controller.updateMe(alice, { email: 'new@example.com', currentPassword: 'nope nope' });
    const ok = await controller.updateMe(alice, { email: 'new@example.com', currentPassword: PASSWORD });
    expect(ok.statusCode).toBe(200);
    // counter reset: 4 more failures do not lock
    for (let i = 0; i < 4; i++) await controller.updateMe(alice, { email: 'other@example.com', currentPassword: 'nope nope' });
    expect(service.emailChangeAttempts.lockedFor('u1')).toBe(0);
  });

  it('other profile fields stay editable while the email change is locked', async () => {
    const { controller, alice } = makeController();
    for (let i = 0; i < 5; i++) await controller.updateMe(alice, { email: 'new@example.com', currentPassword: 'bad bad bad' });
    const res = await controller.updateMe(alice, { address: 'Hanoi' });
    expect(res.statusCode).toBe(200);
  });

  it('notifies the OLD address after a successful change, HTML-escaped, new address masked', async () => {
    const { controller, alice, sendHtml } = makeController();
    const res = await controller.updateMe(alice, { email: 'newaddr@example.org', currentPassword: PASSWORD });
    expect(res.statusCode).toBe(200);
    await flush();
    expect(sendHtml).toHaveBeenCalledTimes(1);
    const [to, , html] = sendHtml.mock.calls[0];
    expect(to).toBe('alice@example.com');
    expect(html).toContain('&lt;b&gt;Alice&lt;/b&gt;');
    expect(html).not.toContain('<b>Alice</b>');
    expect(html).toContain('ne***@example.org');
    expect(html).not.toContain('newaddr@example.org');
  });

  it('a mail failure does not fail the request and is only logged (no address)', async () => {
    const sendHtml = jest.fn(async () => {
      throw Object.assign(new Error('550 rejected <alice@example.com>'), { code: 'EENVELOPE' });
    });
    const { controller, alice } = makeController(sendHtml);
    const res = await controller.updateMe(alice, { email: 'new@example.com', currentPassword: PASSWORD });
    expect(res.statusCode).toBe(200);
    await flush();
    expect(events()).toContainEqual(
      expect.objectContaining({ event: 'EXTERNAL_SERVICE_ERROR', service: 'mail', purpose: 'email-change-notice', code: 'EENVELOPE' }),
    );
    expect(lines.join('\n')).not.toContain('alice@example.com');
  });

  it('does not notify when the email did not change', async () => {
    const { controller, alice, sendHtml } = makeController();
    await controller.updateMe(alice, { address: 'Hue' });
    await flush();
    expect(sendHtml).not.toHaveBeenCalled();
  });

  it('maskEmail keeps 2 characters and the domain', () => {
    expect(maskEmail('bob@x.io')).toBe('bo***@x.io');
    expect(maskEmail('a@x.io')).toBe('a***@x.io');
    expect(maskEmail('nope')).toBe('***');
  });
});
