import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { SpringHttpError } from '../../../common/errors';

/**
 * Jackson-like binding of @RequestBody values (Spring Boot 3.4 defaults:
 * FAIL_ON_UNKNOWN_PROPERTIES=false, scalar coercion allowed, no single-value-as-array).
 * Any binding failure is an HttpMessageNotReadableException -> 401 empty body (see SpringErrorFilter).
 */

const notReadable = () => new SpringHttpError(400);

/**
 * `@RequestBody` (required) bound to a JSON object.
 * Missing body, non-JSON content type (415), `null`, arrays or scalars -> error (401 in the end).
 */
export const JsonBody = createParamDecorator((_data: unknown, ctx: ExecutionContext): Record<string, unknown> => {
  const req = ctx.switchToHttp().getRequest<Request>();
  if (!req.is('application/json')) throw new SpringHttpError(415);
  const body = req.body;
  if (body == null || typeof body !== 'object' || Array.isArray(body)) throw notReadable();
  return body as Record<string, unknown>;
});

/** String property: numbers/booleans are coerced to text, objects/arrays rejected. */
export function jString(v: unknown): string | null {
  if (v === undefined || v === null) return null;
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  throw notReadable();
}

/** primitive boolean property ("true"/"True"/"TRUE"/"false"/... strings, ints, "" -> false). */
export function jBooleanPrimitive(v: unknown): boolean {
  if (v === undefined || v === null) return false;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') {
    if (!Number.isInteger(v)) throw notReadable();
    return v !== 0;
  }
  if (typeof v === 'string') {
    if (v === 'true' || v === 'True' || v === 'TRUE') return true;
    if (v === 'false' || v === 'False' || v === 'FALSE' || v === '') return false;
  }
  throw notReadable();
}

const UUID_RE = /^[0-9a-fA-F]{1,8}-[0-9a-fA-F]{1,4}-[0-9a-fA-F]{1,4}-[0-9a-fA-F]{1,4}-[0-9a-fA-F]{1,12}$/;

/** java.util.UUID property ("" -> null). */
export function jUuid(v: unknown): string | null {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'string') throw notReadable();
  if (v === '') return null;
  if (!UUID_RE.test(v)) throw notReadable();
  const [a, b, c, d, e] = v.split('-');
  return [a.padStart(8, '0'), b.padStart(4, '0'), c.padStart(4, '0'), d.padStart(4, '0'), e.padStart(12, '0')]
    .join('-')
    .toLowerCase();
}

/** List<UUID> property. */
export function jUuidList(v: unknown): (string | null)[] | null {
  if (v === undefined || v === null) return null;
  if (!Array.isArray(v)) throw notReadable();
  return v.map(jUuid);
}

/** BigDecimal property (numbers or numeric strings; "" -> null). */
export function jBigDecimal(v: unknown): number | null {
  if (v === undefined || v === null) return null;
  if (typeof v === 'number') return v;
  if (typeof v === 'string') {
    const t = v.trim();
    if (t === '') return null;
    if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(t)) throw notReadable();
    return Number(t);
  }
  throw notReadable();
}

/** Enum property: exact constant name, or ordinal index. */
export function jEnum<T extends string>(values: readonly T[], v: unknown): T | null {
  if (v === undefined || v === null) return null;
  if (typeof v === 'string') {
    if ((values as readonly string[]).includes(v)) return v as T;
    // Jackson also accepts a "stringified" ordinal ("1" -> second constant)
    if (/^\d+$/.test(v) && Number(v) < values.length) return values[Number(v)];
    throw notReadable();
  }
  if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < values.length) return values[v];
  throw notReadable();
}

/** LocalDateTime property (ISO string, "" -> null). The value itself is never used by the ported code. */
export function jLocalDateTime(v: unknown): string | null {
  if (v === undefined || v === null) return null;
  if (typeof v === 'string') {
    if (v === '') return null;
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?$/.test(v)) return v;
    throw notReadable();
  }
  if (Array.isArray(v) && v.length >= 5 && v.every((x) => Number.isInteger(x))) return String(v);
  throw notReadable();
}

/** Map<String, String> body: every value coerced like a String property. */
export function jStringMap(body: Record<string, unknown>): Map<string, string | null> {
  const m = new Map<string, string | null>();
  for (const [k, v] of Object.entries(body)) m.set(k, jString(v));
  return m;
}
