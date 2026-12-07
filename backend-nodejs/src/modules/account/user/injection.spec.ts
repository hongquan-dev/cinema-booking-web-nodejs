import type { Response } from 'express';
import { DataSource, QueryFailedError, Repository } from 'typeorm';
import type { CloudinaryService } from '../../../common/cloudinary.service';
import type { MailService } from '../../../common/mail.service';
import { setSecurityLogSink } from '../../../common/security-log';
import type { User } from '../../../entities/user.entity';
import type { VerificationToken } from '../../../entities/verification-token.entity';
import { MeController } from './me.controller';
import { UserController } from './user.controller';
import { UserService } from './user.service';

const XSS = `<script>alert("x")</script>`;

function fakeRes() {
  const res = {
    statusCode: 0,
    body: '',
    headers: {} as Record<string, string>,
    setHeader(k: string, v: string) {
      res.headers[k] = v;
      return res;
    },
    status(c: number) {
      res.statusCode = c;
      return res;
    },
    type() {
      return res;
    },
    send(b: string) {
      res.body = b;
      return res;
    },
  };
  return res;
}

function makeService(over: { userRepository?: object; dataSource?: object; mailService?: object } = {}) {
  return new UserService(
    (over.userRepository ?? {}) as Repository<User>,
    {} as Repository<VerificationToken>,
    (over.dataSource ?? {}) as DataSource,
    {} as CloudinaryService,
    (over.mailService ?? {}) as MailService,
  );
}

describe('HTML escaping of user input (OWASP A05-1/A05-2)', () => {
  it('verification result page escapes the full name', async () => {
    const user = { id: 'u1', fullName: XSS, isVerified: false } as unknown as User;
    const tokenRepository = { findOne: jest.fn(async () => ({ token: 't', expiryDate: '2999-01-01T00:00:00', user })) };
    const m = { save: jest.fn(async () => undefined), remove: jest.fn(async () => undefined) };
    const userRepository = { manager: { transaction: jest.fn(async (cb: (x: unknown) => unknown) => cb(m)) } };
    const controller = new UserController(
      makeService(),
      tokenRepository as unknown as Repository<VerificationToken>,
      userRepository as unknown as Repository<User>,
    );
    const res = fakeRes();
    await controller.verifyUser('t', res as unknown as Response);
    expect(res.statusCode).toBe(200);
    expect(res.body).not.toContain('<script>');
    expect(res.body).toContain('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
    // the token in the URL never leaks through Referer or a cache
    expect(res.headers['Referrer-Policy']).toBe('no-referrer');
    expect(res.headers['Cache-Control']).toBe('no-store');
  });

  it('verification error pages also send no-referrer / no-store', async () => {
    const controller = new UserController(
      makeService(),
      { findOne: jest.fn(async () => null) } as unknown as Repository<VerificationToken>,
      {} as Repository<User>,
    );
    const res = fakeRes();
    await controller.verifyUser('unknown', res as unknown as Response);
    expect(res.statusCode).toBe(400);
    expect(res.headers).toEqual(expect.objectContaining({ 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' }));
  });

  it('verification e-mail escapes the full name', async () => {
    const m = { find: jest.fn(async () => []), remove: jest.fn(), save: jest.fn(async (t: unknown) => t) };
    const dataSource = { transaction: jest.fn(async (cb: (x: unknown) => unknown) => cb(m)) };
    const mailService = { sendHtml: jest.fn(async () => undefined) };
    const service = makeService({ dataSource, mailService });
    await service.sendVerificationEmail({ id: 'u1', email: 'a@example.com', fullName: XSS } as unknown as User);
    const html = (mailService.sendHtml.mock.calls[0] as unknown[])[2] as string;
    expect(html).not.toContain('<script>');
    expect(html).toContain('Xin chào <strong>&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;</strong>');
  });
});

describe('LIKE escaping in the user filter (OWASP A05-3)', () => {
  it('sends %, _ escaped with an ESCAPE clause', async () => {
    const query = jest.fn(async (sql: string) => (sql.startsWith('SELECT count') ? [{ count: 0 }] : []));
    const service = makeService({ userRepository: { query } });
    await service.getAllUsersPaged(1, 10, '100%', 'a_b@x', null);
    const [sql, params] = query.mock.calls[0] as unknown as [string, unknown[]];
    expect(sql).toContain("LIKE LOWER(CAST($1 AS varchar)) ESCAPE '\\'");
    expect(sql).not.toContain("'%' ||");
    expect(params.slice(0, 3)).toEqual(['%100\\%%', '%a\\_b@x%', null]);
  });
});

describe('4xx bodies never carry database details (OWASP A10-11)', () => {
  let prev: ReturnType<typeof setSecurityLogSink>;
  let lines: string[];
  beforeEach(() => {
    lines = [];
    prev = setSecurityLogSink((l) => lines.push(l));
  });
  afterEach(() => setSecurityLogSink(prev));

  it('PUT /api/users/me answers 400 "Invalid request" when the database fails', async () => {
    const driver = Object.assign(new Error('relation "users" does not exist'), { code: '42P01', severity: 'ERROR' });
    const userRepository = {
      findOne: jest.fn(async () => {
        throw new QueryFailedError('SELECT "User"."id" FROM "users" "User"', [], driver);
      }),
    };
    const controller = new MeController(makeService({ userRepository }));
    const res = await controller.updateMe({ id: 'u1' } as User, { fullName: 'A' });
    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ message: 'Invalid request' });
    expect(lines.map((l) => JSON.parse(l).event)).toContain('DB_ERROR_MASKED');
  });

  it('keeps the business message of the same endpoint', async () => {
    const userRepository = { findOne: jest.fn(async () => null) };
    const controller = new MeController(makeService({ userRepository }));
    const res = await controller.updateMe({ id: 'u1' } as User, { fullName: 'A' });
    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ message: 'User not found' });
  });
});
