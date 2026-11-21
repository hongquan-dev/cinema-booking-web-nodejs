import type { Request } from 'express';
import { SpringHttpError } from '../../../common/errors';
import { enumValueOf } from '../../../entities/enums';
import {
  jacksonLocalDateTime,
  jacksonLocalDateTimeFromArray,
  jacksonLocalTime,
  jacksonLocalTimeFromArray,
} from './java-time';

/**
 * Jackson-like binding of @RequestBody fields. Any failure is an HttpMessageNotReadableException in Java,
 * which ends as 401 with an empty body (thrown as SpringHttpError(400) -> SpringErrorFilter -> 401).
 */
const unreadable = () => new SpringHttpError(400, 'JSON parse error');

/** @RequestBody (required): the body must be a JSON object; missing / `null` / array bodies are unreadable. */
export function requireJsonObject(req: Request, body: unknown): Record<string, unknown> {
  if (req.headers['content-length'] === '0') throw unreadable();
  if (body == null || typeof body !== 'object' || Array.isArray(body)) throw unreadable();
  return body as Record<string, unknown>;
}

const UUID_CANONICAL = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

/** UUIDDeserializer: canonical 36-char form only, "" -> null. */
export function readUuid(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v !== 'string') throw unreadable();
  const s = v.trim();
  if (s === '') return null;
  if (!UUID_CANONICAL.test(s)) throw unreadable();
  return s.toLowerCase();
}

const DECIMAL = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

/** BigDecimal (NumberDeserializers.BigDecimalDeserializer): number or numeric string, "" -> null. */
export function readBigDecimal(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v === 'number') return v;
  if (typeof v !== 'string') throw unreadable();
  const s = v.trim();
  if (s === '') return null;
  if (!DECIMAL.test(s)) throw unreadable();
  return Number(s);
}

/** LocalDateTime: ISO string (or int array), "" -> null. Returned in Jackson output format. */
export function readLocalDateTime(v: unknown): string | null {
  if (v == null) return null;
  try {
    if (typeof v === 'string') return jacksonLocalDateTime(v);
    if (Array.isArray(v)) return v.length === 0 ? null : jacksonLocalDateTimeFromArray(v);
  } catch {
    throw unreadable();
  }
  throw unreadable();
}

/** LocalTime: ISO string (or int array), "" -> null. Returned in Jackson output format. */
export function readLocalTime(v: unknown): string | null {
  if (v == null) return null;
  try {
    if (typeof v === 'string') return jacksonLocalTime(v);
    if (Array.isArray(v)) return v.length === 0 ? null : jacksonLocalTimeFromArray(v);
  } catch {
    throw unreadable();
  }
  throw unreadable();
}

/** Enum by exact constant name (or ordinal index, Jackson default). "" is NOT accepted (verified: 401). */
export function readEnum<T extends string>(v: unknown, values: readonly T[]): T | null {
  if (v == null) return null;
  if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < values.length) return values[v];
  try {
    return enumValueOf(values, v, '');
  } catch {
    throw unreadable();
  }
}

/** String: scalars are coerced to text, objects / arrays are unreadable. */
export function readString(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  throw unreadable();
}
