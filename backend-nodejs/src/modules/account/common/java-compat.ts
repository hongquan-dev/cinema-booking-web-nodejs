import * as bcrypt from 'bcryptjs';
import { appConfig } from '../../../config';

/**
 * Small re-implementations of JDK / Spring behaviour that the ACCOUNT group depends on
 * (exact exception messages, String.trim, Double.valueOf, UUID.fromString, BCrypt, ...).
 */

/** java.lang.String.trim(): strips chars <= U+0020 only (JS trim() also strips Unicode spaces). */
export function javaTrim(s: string): string {
  let start = 0;
  let end = s.length;
  while (start < end && s.charCodeAt(start) <= 0x20) start++;
  while (end > start && s.charCodeAt(end - 1) <= 0x20) end--;
  return s.substring(start, end);
}

/** `s == null || s.trim().isEmpty()` */
export const isNullOrBlank = (s: string | null | undefined) => s == null || javaTrim(s).length === 0;

/** Error carrying a Java NullPointerException "helpful" message. RuntimeException. */
export class JavaNullPointerException extends Error {}

/** Java IllegalArgumentException (and subclasses such as NumberFormatException). RuntimeException. */
export class JavaIllegalArgumentException extends Error {
  /** Java allows a null message; `e.getMessage()` then returns null. */
  constructor(message: string | null) {
    super(message ?? '');
    this.javaMessage = message;
  }
  readonly javaMessage: string | null;
}

export class JavaNumberFormatException extends JavaIllegalArgumentException {}

/** Java ClassCastException. RuntimeException. */
export class JavaClassCastException extends Error {}

export function isIllegalArgument(e: unknown): e is JavaIllegalArgumentException {
  return e instanceof JavaIllegalArgumentException;
}

/** e.getMessage() that also honours a Java null message carried by JavaIllegalArgumentException. */
export function javaMessageOf(e: unknown): string | null {
  if (e instanceof JavaIllegalArgumentException) return e.javaMessage;
  if (e instanceof Error) return e.message === '' ? null : e.message;
  return e == null ? null : String(e);
}

/**
 * Runtime Java class of a value produced by Jackson's untyped deserializer
 * (Map<String, Object> request bodies).
 */
export function jacksonUntypedClass(v: unknown): string {
  if (typeof v === 'string') return 'java.lang.String';
  if (typeof v === 'boolean') return 'java.lang.Boolean';
  if (typeof v === 'number') {
    if (Number.isInteger(v)) {
      if (v >= -2147483648 && v <= 2147483647) return 'java.lang.Integer';
      if (Number.isSafeInteger(v)) return 'java.lang.Long';
      return 'java.math.BigInteger';
    }
    return 'java.lang.Double';
  }
  if (Array.isArray(v)) return 'java.util.ArrayList';
  return 'java.util.LinkedHashMap';
}

/** `(Target) value` with a ClassCastException message identical to the JVM's (java.base classes). */
export function javaCast<T>(value: unknown, targetClass: 'java.lang.String' | 'java.util.List'): T {
  if (value == null) return null as T;
  const cls = jacksonUntypedClass(value);
  const ok =
    targetClass === 'java.lang.String' ? cls === 'java.lang.String' : cls === 'java.util.ArrayList';
  if (!ok) {
    throw new JavaClassCastException(
      `class ${cls} cannot be cast to class ${targetClass} (${cls} and ${targetClass} are in module java.base of loader 'bootstrap')`,
    );
  }
  return value as T;
}

/** Double.toString(double) (shortest repr; scientific outside [1e-3, 1e7)). */
export function javaDoubleToString(d: number): string {
  if (Number.isNaN(d)) return 'NaN';
  if (d === Infinity) return 'Infinity';
  if (d === -Infinity) return '-Infinity';
  if (d === 0) return Object.is(d, -0) ? '-0.0' : '0.0';
  const abs = Math.abs(d);
  if (abs >= 1e-3 && abs < 1e7) {
    const s = String(d);
    return s.includes('.') ? s : s + '.0';
  }
  // scientific: mantissa with at least one fractional digit, exponent without '+'
  const [mant, exp] = d.toExponential().split('e');
  const m = mant.includes('.') ? mant : mant + '.0';
  return `${m}E${Number(exp)}`;
}

/** Object.toString() of a Jackson untyped value (String, Integer, Double, Boolean, LinkedHashMap, ArrayList). */
export function javaToString(v: unknown): string {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'string') return v;
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'number') return Number.isInteger(v) && Math.abs(v) < 1e21 ? String(v) : javaDoubleToString(v);
  if (Array.isArray(v)) return '[' + v.map(javaToString).join(', ') + ']';
  return (
    '{' +
    Object.entries(v as Record<string, unknown>)
      .map(([k, x]) => `${k}=${javaToString(x)}`)
      .join(', ') +
    '}'
  );
}

/** Double.valueOf(String) - FloatingDecimal.readJavaFormatString (decimal + NaN/Infinity + hex floats). */
export function javaDoubleValueOf(input: string): number {
  const s = javaTrim(input);
  if (s.length === 0) throw new JavaNumberFormatException('empty String');
  const fail = () => new JavaNumberFormatException(`For input string: "${s}"`);
  const special = /^([+-]?)(NaN|Infinity)$/.exec(s);
  if (special) {
    if (special[2] === 'NaN') return NaN;
    return special[1] === '-' ? -Infinity : Infinity;
  }
  const dec = /^([+-]?)(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?[fFdD]?$/.exec(s);
  if (dec) return Number(`${dec[1]}${dec[2]}${dec[3] ?? ''}`);
  const hex = /^([+-]?)0[xX]([0-9a-fA-F]*)(?:\.([0-9a-fA-F]*))?[pP]([+-]?\d+)[fFdD]?$/.exec(s);
  if (hex && (hex[2] || hex[3])) {
    const intPart = hex[2] || '0';
    const frac = hex[3] ?? '';
    let mant = 0;
    for (const c of intPart + frac) mant = mant * 16 + parseInt(c, 16);
    const value = mant * Math.pow(2, Number(hex[4]) - 4 * frac.length);
    return hex[1] === '-' ? -value : value;
  }
  throw fail();
}

/** `(long) d` (saturating, NaN -> 0) printed with String.valueOf(long). */
export function javaDoubleToLongString(d: number): string {
  if (Number.isNaN(d)) return '0';
  const max = 9223372036854775807n;
  const min = -9223372036854775808n;
  if (d >= 9223372036854775807) return max.toString();
  if (d <= -9223372036854775808) return min.toString();
  return BigInt(Math.trunc(d)).toString();
}

/** Long.parseLong(s, begin, end, 16) as used by UUID.fromString1 (JDK 21). */
function parseHexLong(s: string, begin: number, end: number): bigint {
  const err = (i: number) =>
    new JavaNumberFormatException(`Error at index ${i - begin} in: "${s.substring(begin, end)}"`);
  if (begin >= end) throw new JavaNumberFormatException('');
  let i = begin;
  let negative = false;
  const first = s.charAt(i);
  if (first < '0') {
    if (first === '-') negative = true;
    else if (first !== '+') throw err(i);
    i++;
    if (i === end) throw err(i);
  }
  let result = 0n;
  const limit = negative ? 9223372036854775808n : 9223372036854775807n;
  for (; i < end; i++) {
    const digit = parseInt(s.charAt(i), 16);
    if (Number.isNaN(digit)) throw err(i);
    result = result * 16n + BigInt(digit);
    if (result > limit) throw err(i);
  }
  return negative ? -result : result;
}

/**
 * java.util.UUID.fromString (JDK 21), returning the canonical lowercase form.
 * Throws the same exceptions/messages: NPE for null, IllegalArgumentException("Invalid UUID string: x"),
 * IllegalArgumentException("UUID string too large"), NumberFormatException(...).
 */
export function javaUuidFromString(name: string | null): string {
  if (name == null) {
    throw new JavaNullPointerException('Cannot invoke "String.length()" because "name" is null');
  }
  const hex36 = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
  if (name.length === 36 && hex36.test(name)) return name.toLowerCase();
  const len = name.length;
  if (len > 36) throw new JavaIllegalArgumentException('UUID string too large');
  const dash1 = name.indexOf('-', 0);
  const dash2 = name.indexOf('-', dash1 + 1);
  const dash3 = name.indexOf('-', dash2 + 1);
  const dash4 = name.indexOf('-', dash3 + 1);
  const dash5 = name.indexOf('-', dash4 + 1);
  if (dash4 < 0 || dash5 >= 0) throw new JavaIllegalArgumentException('Invalid UUID string: ' + name);
  const m64 = (x: bigint) => BigInt.asUintN(64, x);
  let msb = m64(parseHexLong(name, 0, dash1)) & 0xffffffffn;
  msb <<= 16n;
  msb |= m64(parseHexLong(name, dash1 + 1, dash2)) & 0xffffn;
  msb <<= 16n;
  msb |= m64(parseHexLong(name, dash2 + 1, dash3)) & 0xffffn;
  let lsb = m64(parseHexLong(name, dash3 + 1, dash4)) & 0xffffn;
  lsb <<= 48n;
  lsb |= m64(parseHexLong(name, dash4 + 1, len)) & 0xffffffffffffn;
  const h = msb.toString(16).padStart(16, '0') + lsb.toString(16).padStart(16, '0');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// ---------------------------------------------------------------------------------------------
// BCryptPasswordEncoder (spring-security-crypto 6.4.3: no 72-byte check, $2a$ hashes, strength 10)
// ---------------------------------------------------------------------------------------------
const BCRYPT_PATTERN = /^\$2(a|y|b)?\$(\d\d)\$[./0-9A-Za-z]{53}/;

export const BCRYPT_COST_DEFAULT = 12;
export const BCRYPT_COST_MIN = 10;
export const BCRYPT_COST_MAX = 14;

/** OWASP A04-6: BCRYPT_COST (default 12) clamped to 10..14; a non-integer value means the default. */
export function bcryptCost(raw: string | undefined = appConfig.bcryptCost): number {
  const v = (raw ?? '').trim();
  if (!/^\d+$/.test(v)) return BCRYPT_COST_DEFAULT;
  return Math.min(BCRYPT_COST_MAX, Math.max(BCRYPT_COST_MIN, Number(v)));
}

/**
 * passwordEncoder.encode(raw).
 * OWASP A04-6 (deviates from Java's strength 10): cost = BCRYPT_COST (default 12). Spring's BCryptPasswordEncoder
 * verifies any cost, so these hashes still work with the Java backend.
 */
export function bcryptEncode(raw: string | null, cost: number = bcryptCost()): string {
  if (raw == null) throw new JavaIllegalArgumentException('rawPassword cannot be null');
  // JAVA-PARITY: Spring's BCryptPasswordEncoder writes "$2a$NN$..." hashes; bcryptjs defaults to "$2b$".
  const salt = bcrypt.genSaltSync(cost).replace(/^\$2b\$/, '$2a$');
  return bcrypt.hashSync(raw, salt);
}

/** OWASP A04-6: true when a valid bcrypt hash uses a lower cost than the configured one (re-hash on login). */
export function bcryptNeedsRehash(encoded: string | null, cost: number = bcryptCost()): boolean {
  const m = encoded == null ? null : BCRYPT_PATTERN.exec(encoded);
  return m != null && Number(m[2]) < cost;
}

/** passwordEncoder.matches(raw, encoded) */
export function bcryptMatches(raw: string | null, encoded: string | null): boolean {
  if (raw == null) throw new JavaIllegalArgumentException('rawPassword cannot be null');
  if (encoded == null || encoded.length === 0) return false; // "Empty encoded password" (logged)
  if (!BCRYPT_PATTERN.test(encoded)) return false; // "Encoded password does not look like BCrypt"
  try {
    return bcrypt.compareSync(raw, encoded);
  } catch {
    return false;
  }
}

/** SimpleJpaRepository.findById(null) -> InvalidDataAccessApiUsageException("The given id must not be null") */
export function requireId<T>(id: T | null | undefined): T {
  // InvalidDataAccessApiUsageException: a DataAccessException, NOT an IllegalArgumentException
  if (id == null) throw new Error('The given id must not be null');
  return id;
}
