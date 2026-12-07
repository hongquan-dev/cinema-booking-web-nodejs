import type { Repository } from 'typeorm';
import type { User } from '../../../entities/user.entity';
import { bcryptCost, bcryptEncode, bcryptMatches, bcryptNeedsRehash } from '../common/java-compat';
import { AuthService } from './auth.service';

const PASSWORD = 'correct horse battery';

describe('bcrypt cost (OWASP A04-6)', () => {
  afterEach(() => {
    delete process.env.BCRYPT_COST;
  });

  it.each([
    [undefined, 12],
    ['', 12],
    ['abc', 12],
    ['12', 12],
    ['13', 13],
    ['4', 10],
    ['10', 10],
    ['31', 14],
  ])('BCRYPT_COST=%j -> %d', (raw, expected) => {
    if (raw !== undefined) process.env.BCRYPT_COST = raw;
    expect(bcryptCost()).toBe(expected);
  });

  it('hashes with $2a$ and the configured cost, still verifiable', () => {
    process.env.BCRYPT_COST = '11';
    const hash = bcryptEncode(PASSWORD);
    expect(hash).toMatch(/^\$2a\$11\$/);
    expect(bcryptMatches(PASSWORD, hash)).toBe(true);
    expect(bcryptEncode(PASSWORD, 10)).toMatch(/^\$2a\$10\$/);
  });

  it('bcryptNeedsRehash only for a valid hash with a lower cost', () => {
    const h10 = bcryptEncode(PASSWORD, 10);
    expect(bcryptNeedsRehash(h10, 12)).toBe(true);
    expect(bcryptNeedsRehash(h10, 10)).toBe(false);
    expect(bcryptNeedsRehash(h10.replace('$2a$10$', '$2a$13$'), 12)).toBe(false);
    expect(bcryptNeedsRehash(null, 12)).toBe(false);
    expect(bcryptNeedsRehash('not-a-hash', 12)).toBe(false);
  });
});

describe('re-hash on login (OWASP A04-6)', () => {
  beforeEach(() => {
    process.env.BCRYPT_COST = '11';
  });
  afterEach(() => {
    delete process.env.BCRYPT_COST;
  });

  function makeService(password: string, update: jest.Mock) {
    const stored = { id: 'u1', username: 'alice', password, role: 'ROLE_USER' } as User;
    const userRepository = { findOne: jest.fn(async () => ({ ...stored })), update };
    return new AuthService(userRepository as unknown as Repository<User>);
  }

  it('upgrades a $2a$10$ hash (e.g. from the Java backend) and saves only the password column', async () => {
    const update = jest.fn(async () => ({ affected: 1 }));
    const user = await makeService(bcryptEncode(PASSWORD, 10), update).logIn('alice', PASSWORD);
    expect(update).toHaveBeenCalledTimes(1);
    const [criteria, patch] = update.mock.calls[0] as unknown as [object, { password: string }];
    expect(criteria).toEqual({ id: 'u1' });
    expect(Object.keys(patch)).toEqual(['password']);
    expect(patch.password).toMatch(/^\$2a\$11\$/);
    expect(bcryptMatches(PASSWORD, patch.password)).toBe(true);
    expect(user.password).toBe(patch.password); // the controller's later save() keeps the new hash
  });

  it('does not touch a hash that already has the configured cost', async () => {
    const update = jest.fn();
    await makeService(bcryptEncode(PASSWORD, 11), update).logIn('alice', PASSWORD);
    expect(update).not.toHaveBeenCalled();
  });

  it('a failed save is logged and does not block the login', async () => {
    const old = bcryptEncode(PASSWORD, 10);
    const update = jest.fn(async () => {
      throw new Error('db down');
    });
    const user = await makeService(old, update).logIn('alice', PASSWORD);
    expect(update).toHaveBeenCalledTimes(1);
    expect(user.username).toBe('alice');
    expect(user.password).toBe(old);
  });

  it('never re-hashes on a wrong password', async () => {
    const update = jest.fn();
    await expect(makeService(bcryptEncode(PASSWORD, 10), update).logIn('alice', 'wrong password!')).rejects.toThrow();
    expect(update).not.toHaveBeenCalled();
  });
});
