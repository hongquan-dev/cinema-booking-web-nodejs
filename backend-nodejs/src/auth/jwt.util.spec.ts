import * as jwt from 'jsonwebtoken';
import { JwtUtil } from './jwt.util';

const SECRET = 'jwt-util-spec-0123456789abcdefghijklmnopqrstuvwxyz';
const key = Buffer.from(SECRET, 'utf8');

/** A token signed with the right secret but chosen iss/aud (undefined = claim absent). */
function forge(opts: { issuer?: string; audience?: string }) {
  return jwt.sign({ ver: 0 }, key, { subject: 'alice', expiresIn: 60, algorithm: 'HS256', ...opts });
}

describe('JwtUtil iss/aud (OWASP A04-8)', () => {
  const saved = { ...process.env };
  beforeEach(() => {
    process.env.JWT_SECRET = SECRET;
    delete process.env.JWT_ISSUER;
    delete process.env.JWT_AUDIENCE;
  });
  afterAll(() => {
    process.env = saved;
  });

  const util = new JwtUtil();

  it('access and refresh tokens carry the default iss/aud and verify', () => {
    for (const token of [util.generateAccessToken('alice', 3), util.generateRefreshToken('alice', true, 3)]) {
      const decoded = jwt.decode(token) as jwt.JwtPayload;
      expect(decoded.iss).toBe('cinema-booking-api');
      expect(decoded.aud).toBe('cinema-booking-web');
      expect(util.extractClaims(token).sub).toBe('alice');
      expect(util.validateToken(token, 'alice')).toBe(true);
    }
  });

  it('honours JWT_ISSUER / JWT_AUDIENCE', () => {
    process.env.JWT_ISSUER = 'issuer-x';
    process.env.JWT_AUDIENCE = 'audience-y';
    const decoded = jwt.decode(util.generateAccessToken('alice')) as jwt.JwtPayload;
    expect(decoded).toMatchObject({ iss: 'issuer-x', aud: 'audience-y' });
    expect(() => util.extractClaims(forge({ issuer: 'cinema-booking-api', audience: 'cinema-booking-web' }))).toThrow(
      jwt.JsonWebTokenError,
    );
  });

  it.each([
    ['wrong iss', { issuer: 'evil-api', audience: 'cinema-booking-web' }, /issuer invalid/],
    ['wrong aud', { issuer: 'cinema-booking-api', audience: 'other-app' }, /audience invalid/],
    ['no iss', { audience: 'cinema-booking-web' }, /issuer invalid/],
    ['no aud', { issuer: 'cinema-booking-api' }, /audience invalid/],
    ['neither (Java-issued token)', {}, /invalid/],
  ])('rejects a token with %s on every verification path', (_label, opts, message) => {
    const token = forge(opts);
    expect(() => util.extractClaims(token)).toThrow(message);
    expect(() => util.extractUsername(token)).toThrow(message);
    expect(() => util.validateToken(token, 'alice')).toThrow(message);
  });

  it('accepts a forged-shape token only when iss and aud both match', () => {
    expect(util.extractUsername(forge({ issuer: 'cinema-booking-api', audience: 'cinema-booking-web' }))).toBe('alice');
  });
});
