import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * OWASP A07-9: pure TOTP (RFC 6238 over RFC 4226 HOTP) with node:crypto only.
 * HMAC-SHA1, 30 s step, 6 digits, ±1 step clock drift, timing-safe comparison and replay protection
 * (a step equal to or older than the last accepted one is refused).
 */
export const TOTP_STEP_SECONDS = 30;
export const TOTP_DIGITS = 6;
/** accepted clock drift, in steps on each side */
export const TOTP_WINDOW = 1;
/** RFC 4226 recommends at least 160 bits */
export const TOTP_SECRET_BYTES = 20;
export const TOTP_ISSUER = 'CinemaBooking';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** RFC 4648 base32 without padding (what authenticator apps expect in otpauth URLs). */
export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

/** Accepts lower case, spaces and '=' padding; throws on any other character. */
export function base32Decode(input: string): Buffer {
  const clean = input.replace(/[\s=]/g, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx < 0) throw new Error('Invalid base32 character');
    value = ((value << 5) | idx) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** New random shared secret (20 bytes), base32. */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(TOTP_SECRET_BYTES));
}

/** RFC 4226 HOTP: dynamic truncation of HMAC-SHA1(key, counter as 8-byte big endian). */
export function hotp(key: Buffer, counter: number, digits = TOTP_DIGITS): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const mac = createHmac('sha1', key).update(msg).digest();
  const offset = mac[mac.length - 1] & 0x0f;
  const bin = (mac.readUInt32BE(offset) & 0x7fffffff) % 10 ** digits;
  return bin.toString().padStart(digits, '0');
}

/** RFC 6238 time step T = floor(unixSeconds / 30). */
export function timeStep(nowMs: number = Date.now()): number {
  return Math.floor(nowMs / 1000 / TOTP_STEP_SECONDS);
}

export function totpAt(secretBase32: string, nowMs: number, digits = TOTP_DIGITS): string {
  return hotp(base32Decode(secretBase32), timeStep(nowMs), digits);
}

export interface VerifyTotpOptions {
  now?: number;
  /** last step already accepted for this secret (replay protection); null = none */
  lastStep?: number | null;
  window?: number;
}

/**
 * Returns the matched time step (to be stored as the new last step) or null when the code is malformed, wrong,
 * outside the ±window, or a replay (step <= lastStep). Every candidate is compared with timingSafeEqual.
 */
export function verifyTotp(secretBase32: string, code: unknown, opts: VerifyTotpOptions = {}): number | null {
  if (typeof code !== 'string') return null;
  const trimmed = code.replace(/\s/g, '');
  if (!/^\d{6}$/.test(trimmed)) return null;
  let key: Buffer;
  try {
    key = base32Decode(secretBase32);
  } catch {
    return null;
  }
  if (key.length === 0) return null;
  const window = opts.window ?? TOTP_WINDOW;
  const current = timeStep(opts.now ?? Date.now());
  const given = Buffer.from(trimmed);
  let matched: number | null = null;
  for (let step = current - window; step <= current + window; step++) {
    if (step < 0) continue;
    const ok = timingSafeEqual(Buffer.from(hotp(key, step)), given);
    if (ok && matched === null) matched = step;
  }
  if (matched === null) return null;
  const last = opts.lastStep;
  if (last !== null && last !== undefined && matched <= last) return null;
  return matched;
}

/** otpauth://totp/Issuer:label?secret=...&issuer=... (Key Uri Format used by Google Authenticator & co). */
export function otpauthUrl(secretBase32: string, label: string, issuer = TOTP_ISSUER): string {
  const iss = encodeURIComponent(issuer);
  return (
    `otpauth://totp/${iss}:${encodeURIComponent(label)}?secret=${secretBase32}&issuer=${iss}` +
    `&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_STEP_SECONDS}`
  );
}
