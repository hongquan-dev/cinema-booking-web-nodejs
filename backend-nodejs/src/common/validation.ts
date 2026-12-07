/*
 * OWASP A05-4 / A08-7: whitelist validation of JSON request bodies - the role of
 * `ValidationPipe({ whitelist: true })` + class-validator DTOs, without the dependency
 * (a BadRequestException thrown before the controller would be turned into an empty 401
 * by SpringErrorFilter, so controllers call validateBody() and answer 400 {message} themselves).
 *
 * Only the fields named in the schema are copied; every other property (id, role, password,
 * refreshToken, verified, ...) is dropped. Absent / null optional fields become null.
 */

export class ValidationError extends Error {}

export interface StringRule {
  type?: 'string';
  required?: boolean;
  min?: number;
  max: number;
  pattern?: RegExp;
  values?: readonly string[];
  /** Message used when `pattern` does not match. */
  message?: string;
}

export interface BooleanRule {
  type: 'boolean';
  required?: boolean;
}

export type FieldRule = StringRule | BooleanRule;

/** Validates `body` against `schema`; throws ValidationError with a readable message. */
export function validateBody<T>(body: Record<string, unknown>, schema: { [K in keyof T]-?: FieldRule }): T {
  const out: Record<string, unknown> = {};
  for (const [field, rule] of Object.entries(schema) as [string, FieldRule][]) {
    const v = Object.prototype.hasOwnProperty.call(body, field) ? body[field] : undefined;
    if (v === undefined || v === null) {
      if (rule.required) throw new ValidationError(`${field} is required`);
      out[field] = null;
      continue;
    }
    if (rule.type === 'boolean') {
      if (typeof v !== 'boolean') throw new ValidationError(`${field} must be a boolean`);
      out[field] = v;
      continue;
    }
    if (typeof v !== 'string') throw new ValidationError(`${field} must be a string`);
    const min = rule.min ?? (rule.required ? 1 : 0);
    if (v.length < min || v.length > rule.max) {
      throw new ValidationError(`${field} must be between ${min} and ${rule.max} characters`);
    }
    if (rule.values && !rule.values.includes(v)) {
      throw new ValidationError(`${field} must be one of: ${rule.values.join(', ')}`);
    }
    if (rule.pattern && !rule.pattern.test(v)) {
      throw new ValidationError(rule.message ?? `${field} has an invalid format`);
    }
    out[field] = v;
  }
  return out as T;
}

/*
 * OWASP A07-3 / A07-4: server-side password policy (NIST SP 800-63B): length over complexity,
 * every character allowed (spaces, Unicode, quotes, ...), no composition rules, but common /
 * context-specific passwords are refused. bcrypt only reads the first 72 bytes, so longer
 * passwords would be silently truncated. Login itself only checks LOGIN_SCHEMA lengths, so
 * accounts created before this policy can still sign in.
 */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_BYTES = 72;

/** Length rule for new passwords (the byte limit is checked by checkPasswordPolicy). */
export const PASSWORD_RULE: StringRule = { required: true, min: PASSWORD_MIN_LENGTH, max: PASSWORD_MAX_BYTES };

const COMMON_PASSWORDS = new Set([
  '12345678', '123456789', '1234567890', '87654321', '11111111', '00000000', '12341234', '11223344',
  'password', 'password1', 'password123', 'passw0rd', 'p@ssw0rd', 'p@ssword', 'qwertyui', 'qwerty123',
  'qwertyuiop', 'asdfghjk', 'abc12345', 'abcd1234', '1q2w3e4r', '1qaz2wsx', 'iloveyou', 'sunshine',
  'princess', 'football', 'baseball', 'welcome1', 'admin123', 'letmein1', 'trustno1', 'matkhau123',
]);

/**
 * Throws ValidationError when `password` breaks the policy. `ctx` holds the account's
 * username / email, which must not appear in the password.
 */
export function checkPasswordPolicy(
  password: string | null | undefined,
  ctx: { username?: string | null; email?: string | null } = {},
  field = 'password',
): string {
  if (password == null || password === '') throw new ValidationError(`${field} is required`);
  if (typeof password !== 'string') throw new ValidationError(`${field} must be a string`);
  if (password.length < PASSWORD_MIN_LENGTH) {
    throw new ValidationError(`${field} must be at least ${PASSWORD_MIN_LENGTH} characters`);
  }
  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) {
    throw new ValidationError(`${field} must be at most ${PASSWORD_MAX_BYTES} bytes`);
  }
  const lower = password.toLowerCase();
  if (COMMON_PASSWORDS.has(lower) || /^(.)\1*$/.test(password)) {
    throw new ValidationError(`${field} is too common, please choose another one`);
  }
  const names = [ctx.username, ctx.email?.split('@')[0]].filter((s): s is string => !!s && s.length >= 3);
  if (names.some((n) => lower.includes(n.toLowerCase()))) {
    throw new ValidationError(`${field} must not contain the username or email`);
  }
  return password;
}
