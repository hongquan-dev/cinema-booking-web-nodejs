import { User } from './user.entity';

describe('User.toJSON never exposes secrets (OWASP A04-5)', () => {
  const user = Object.assign(new User(), {
    id: 'u1',
    username: 'alice',
    password: '$2a$12$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234',
    email: 'alice@gmail.com',
    phoneNumber: '0901234567',
    fullName: 'Alice',
    address: null,
    avatar: null,
    refreshTokenHash: 'f'.repeat(64),
    tokenVersion: 7,
    role: 'ROLE_USER',
    isVerified: true,
    createdAt: '2026-01-01T00:00:00',
    updatedAt: '2026-01-02T00:00:00',
  });
  (user as unknown as Record<string, unknown>).refreshToken = 'legacy-plaintext-token';

  it('omits password, refreshToken, refreshTokenHash and tokenVersion', () => {
    const json = user.toJSON() as Record<string, unknown>;
    for (const k of ['password', 'refreshToken', 'refreshTokenHash', 'tokenVersion']) expect(json).not.toHaveProperty(k);
    const text = JSON.stringify(user);
    expect(text).not.toContain('$2a$');
    expect(text).not.toContain('f'.repeat(64));
    expect(text).not.toContain('legacy-plaintext-token');
  });

  it('keeps the other Jackson fields', () => {
    expect(JSON.parse(JSON.stringify({ data: user })).data).toEqual({
      id: 'u1',
      username: 'alice',
      email: 'alice@gmail.com',
      phoneNumber: '0901234567',
      role: 'ROLE_USER',
      verified: true,
      createdAt: '2026-01-01T00:00:00',
      updatedAt: '2026-01-02T00:00:00',
      fullName: 'Alice',
      address: null,
      avatar: null,
      authorities: [{ authority: 'ROLE_USER' }],
      accountNonExpired: true,
      accountNonLocked: true,
      credentialsNonExpired: true,
      enabled: true,
    });
  });
});
