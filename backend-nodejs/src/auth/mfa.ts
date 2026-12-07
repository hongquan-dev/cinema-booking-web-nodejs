import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { verifyTotp } from './totp';

/**
 * OWASP A07-9: TOTP secrets are stored encrypted (AES-256-GCM, users.mfa_secret_enc) with MFA_ENCRYPTION_KEY
 * (32 random bytes, base64). The user id is the additional authenticated data, so a ciphertext copied onto another
 * row does not decrypt. Format: "v1:" + base64(iv(12) | tag(16) | ciphertext).
 */
export const MFA_KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const PREFIX = 'v1:';
const HOW_TO_GENERATE = 'Generate one with: openssl rand -base64 32';

/** MFA is used but the server has no (valid) MFA_ENCRYPTION_KEY: 503, never a silent bypass. */
export class MfaUnavailableError extends Error {
  constructor() {
    super('Two-factor authentication is not configured on the server (MFA_ENCRYPTION_KEY is missing)');
  }
}

/** null = unset (MFA disabled); throws when set but not exactly 32 bytes of base64. Never echoes the key. */
export function parseMfaKey(raw: string | undefined): Buffer | null {
  const v = (raw ?? '').trim();
  if (v === '') return null;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(v)) {
    throw new Error(`MFA_ENCRYPTION_KEY must be base64. ${HOW_TO_GENERATE}`);
  }
  const key = Buffer.from(v, 'base64');
  if (key.length !== MFA_KEY_BYTES) {
    throw new Error(`MFA_ENCRYPTION_KEY must decode to ${MFA_KEY_BYTES} bytes (got ${key.length}). ${HOW_TO_GENERATE}`);
  }
  return key;
}

/** Key from the environment, or MfaUnavailableError when missing/invalid. */
export function requireMfaKey(raw: string | undefined = process.env.MFA_ENCRYPTION_KEY): Buffer {
  let key: Buffer | null = null;
  try {
    key = parseMfaKey(raw);
  } catch {
    key = null;
  }
  if (!key) throw new MfaUnavailableError();
  return key;
}

export function encryptMfaSecret(secret: string, key: Buffer, aad: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(aad, 'utf8'));
  const ct = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), ct]).toString('base64');
}

/** Throws when the value was tampered with, belongs to another user or was encrypted with another key. */
export function decryptMfaSecret(enc: string, key: Buffer, aad: string): string {
  if (!enc.startsWith(PREFIX)) throw new Error('Unknown MFA secret format');
  const raw = Buffer.from(enc.slice(PREFIX.length), 'base64');
  if (raw.length <= IV_BYTES + TAG_BYTES) throw new Error('Truncated MFA secret');
  const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, IV_BYTES));
  decipher.setAAD(Buffer.from(aad, 'utf8'));
  decipher.setAuthTag(raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
  return Buffer.concat([decipher.update(raw.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString('utf8');
}

export interface MfaUserFields {
  id: string;
  mfaSecretEnc: string | null;
  mfaLastStep: number | null;
}

/**
 * Checks a code against the user's stored (encrypted) secret. Returns the step to store in mfa_last_step, or null
 * (wrong / replayed / no secret). Throws MfaUnavailableError without a key; an undecryptable secret counts as wrong.
 */
export function checkUserTotp(user: MfaUserFields, code: unknown, key: Buffer = requireMfaKey(), now = Date.now()): number | null {
  if (!user.mfaSecretEnc) return null;
  let secret: string;
  try {
    secret = decryptMfaSecret(user.mfaSecretEnc, key, user.id);
  } catch {
    return null;
  }
  return verifyTotp(secret, code, { now, lastStep: user.mfaLastStep });
}
