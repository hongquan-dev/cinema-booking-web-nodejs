import { randomBytes } from 'node:crypto';
import { assertMfaEncryptionKey } from '../common/startup-checks';
import { User } from '../entities/user.entity';
import { checkUserTotp, decryptMfaSecret, encryptMfaSecret, MfaUnavailableError, parseMfaKey, requireMfaKey } from './mfa';
import { base32Decode, base32Encode, generateTotpSecret, hotp, otpauthUrl, timeStep, totpAt, verifyTotp } from './totp';

// RFC 6238 Appendix B (SHA1 seed "12345678901234567890", 8 digits)
const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890', 'ascii'));
const RFC_VECTORS: [number, string][] = [
  [59, '94287082'],
  [1111111109, '07081804'],
  [1111111111, '14050471'],
  [1234567890, '89005924'],
  [2000000000, '69279037'],
  [20000000000, '65353130'],
];

describe('TOTP (RFC 6238, OWASP A07-9)', () => {
  it.each(RFC_VECTORS)('matches the RFC 6238 SHA1 vector at T=%i', (t, expected) => {
    expect(totpAt(RFC_SECRET, t * 1000, 8)).toBe(expected);
  });

  it('matches the RFC 4226 HOTP vectors (6 digits)', () => {
    const key = Buffer.from('12345678901234567890', 'ascii');
    expect([0, 1, 2, 9].map((c) => hotp(key, c))).toEqual(['755224', '287082', '359152', '520489']);
  });

  it('base32 round-trips and generates 20-byte secrets', () => {
    expect(RFC_SECRET).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(base32Decode(RFC_SECRET.toLowerCase()).toString('ascii')).toBe('12345678901234567890');
    const s = generateTotpSecret();
    expect(s).toMatch(/^[A-Z2-7]{32}$/);
    expect(base32Decode(s)).toHaveLength(20);
    expect(generateTotpSecret()).not.toBe(s);
    expect(() => base32Decode('abc1')).toThrow();
  });

  it('accepts ±1 step of drift, not ±2', () => {
    const now = 1_700_000_000_000;
    const step = timeStep(now);
    const codeAt = (s: number) => hotp(base32Decode(RFC_SECRET), s);
    expect(verifyTotp(RFC_SECRET, codeAt(step), { now })).toBe(step);
    expect(verifyTotp(RFC_SECRET, codeAt(step - 1), { now })).toBe(step - 1);
    expect(verifyTotp(RFC_SECRET, codeAt(step + 1), { now })).toBe(step + 1);
    expect(verifyTotp(RFC_SECRET, codeAt(step - 2), { now })).toBeNull();
    expect(verifyTotp(RFC_SECRET, codeAt(step + 2), { now })).toBeNull();
  });

  it('refuses replays (step <= last used step) and malformed codes', () => {
    const now = 1_700_000_000_000;
    const step = timeStep(now);
    const code = totpAt(RFC_SECRET, now);
    expect(verifyTotp(RFC_SECRET, code, { now, lastStep: step })).toBeNull();
    expect(verifyTotp(RFC_SECRET, code, { now, lastStep: step + 1 })).toBeNull();
    expect(verifyTotp(RFC_SECRET, code, { now, lastStep: step - 1 })).toBe(step);
    for (const bad of ['', '12345', '1234567', 'abcdef', null, 123456, undefined]) {
      expect(verifyTotp(RFC_SECRET, bad, { now })).toBeNull();
    }
  });

  it('builds the otpauth URL with issuer CinemaBooking and the username label', () => {
    expect(otpauthUrl('ABC', 'admin user')).toBe(
      'otpauth://totp/CinemaBooking:admin%20user?secret=ABC&issuer=CinemaBooking&algorithm=SHA1&digits=6&period=30',
    );
  });
});

describe('MFA secret encryption (AES-256-GCM)', () => {
  const key = randomBytes(32);

  it('round-trips, uses a random IV and never contains the plaintext', () => {
    const a = encryptMfaSecret(RFC_SECRET, key, 'u1');
    const b = encryptMfaSecret(RFC_SECRET, key, 'u1');
    expect(a).not.toBe(b);
    expect(a).not.toContain(RFC_SECRET);
    expect(decryptMfaSecret(a, key, 'u1')).toBe(RFC_SECRET);
  });

  it('fails with another key, another user (AAD) or a tampered value', () => {
    const enc = encryptMfaSecret(RFC_SECRET, key, 'u1');
    expect(() => decryptMfaSecret(enc, randomBytes(32), 'u1')).toThrow();
    expect(() => decryptMfaSecret(enc, key, 'u2')).toThrow();
    const raw = Buffer.from(enc.slice(3), 'base64');
    raw[raw.length - 1] ^= 1;
    expect(() => decryptMfaSecret('v1:' + raw.toString('base64'), key, 'u1')).toThrow();
  });

  it('checkUserTotp: right code -> step, undecryptable secret -> null, no key -> MfaUnavailableError', () => {
    const now = 1_700_000_000_000;
    const user = { id: 'u1', mfaSecretEnc: encryptMfaSecret(RFC_SECRET, key, 'u1'), mfaLastStep: null };
    expect(checkUserTotp(user, totpAt(RFC_SECRET, now), key, now)).toBe(timeStep(now));
    expect(checkUserTotp({ ...user, id: 'u2' }, totpAt(RFC_SECRET, now), key, now)).toBeNull();
    expect(checkUserTotp({ ...user, mfaSecretEnc: null }, totpAt(RFC_SECRET, now), key, now)).toBeNull();
    expect(() => requireMfaKey('')).toThrow(MfaUnavailableError);
    expect(() => requireMfaKey('c2hvcnQ=')).toThrow(MfaUnavailableError);
  });

  it('MFA_ENCRYPTION_KEY: unset is allowed, a wrong length or non-base64 value refuses to start', () => {
    expect(parseMfaKey(undefined)).toBeNull();
    expect(parseMfaKey(key.toString('base64'))).toEqual(key);
    expect(() => assertMfaEncryptionKey('')).not.toThrow();
    expect(() => assertMfaEncryptionKey(randomBytes(16).toString('base64'))).toThrow(/32 bytes/);
    expect(() => assertMfaEncryptionKey('not base64 !!')).toThrow(/base64/);
    expect(() => assertMfaEncryptionKey('', true)).toThrow(/ADMIN_MFA_REQUIRED/);
    const secretKey = randomBytes(32).toString('base64');
    let msg = '';
    try {
      assertMfaEncryptionKey(secretKey.slice(0, 20));
    } catch (e) {
      msg = (e as Error).message;
    }
    expect(msg).not.toContain(secretKey.slice(0, 20));
  });

  it('User JSON never contains the MFA secret or last step', () => {
    const user = Object.assign(new User(), {
      id: 'u1', username: 'admin', email: 'a@b.c', role: 'ROLE_ADMIN',
      mfaEnabled: true, mfaSecretEnc: 'v1:SECRETVALUE', mfaLastStep: 123456,
    });
    const text = JSON.stringify(user);
    expect(text).not.toContain('SECRETVALUE');
    expect(text).not.toMatch(/mfaSecret|mfaLastStep|123456/);
  });
});
