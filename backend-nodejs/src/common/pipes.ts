import { PipeTransform } from '@nestjs/common';
import { SpringHttpError } from './errors';
import { parseLocalDateStrict, parseLocalDateTimeStrict } from './local-date-time';

/*
 * Pipes reproducing Spring MVC argument binding. A conversion failure is a 400
 * with Spring's default error body (MethodArgumentTypeMismatchException /
 * MissingServletRequestParameterException), never reaching the controller.
 *
 * The pipes are deliberately NOT @Injectable(): without decorator metadata Nest
 * instantiates them with no arguments, so both `UuidPipe` and `new UuidPipe()` work.
 *
 * Usage:
 *   @Param('id', UuidPipe) id: string                         // @PathVariable UUID id
 *   @Query('page', new IntPipe(1)) page: number               // @RequestParam(defaultValue = "1") int page
 *   @Query('size', new IntPipe()) size: number                // @RequestParam int size (required)
 *   @Query('search', new OptionalPipe()) search: string|null  // @RequestParam(required = false) String search
 *   @Query('cinemaId', new UuidPipe(false)) id: string|null   // @RequestParam(required = false) UUID cinemaId
 *   @Query('date', new LocalDatePipe()) date: string          // @RequestParam LocalDate date
 */

const UUID_RE = /^[0-9a-fA-F]{1,8}-[0-9a-fA-F]{1,4}-[0-9a-fA-F]{1,4}-[0-9a-fA-F]{1,4}-[0-9a-fA-F]{1,12}$/;

const isMissing = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');

function normalizeUuid(v: string): string {
  // UUID.fromString accepts short groups; normalize to the canonical lowercase form
  const [a, b, c, d, e] = v.split('-');
  return [a.padStart(8, '0'), b.padStart(4, '0'), c.padStart(4, '0'), d.padStart(4, '0'), e.padStart(12, '0')]
    .join('-')
    .toLowerCase();
}

export class UuidPipe implements PipeTransform {
  constructor(private readonly required = true) {}
  transform(value: unknown): string | null {
    if (isMissing(value)) {
      if (this.required) throw new SpringHttpError(400);
      return null;
    }
    const s = String(value).trim();
    if (!UUID_RE.test(s)) throw new SpringHttpError(400);
    return normalizeUuid(s);
  }
}

export function isUuid(value: unknown): boolean {
  return typeof value === 'string' && UUID_RE.test(value.trim());
}

/** int / Integer request param. `defaultValue` undefined + required -> 400 when missing. */
export class IntPipe implements PipeTransform {
  constructor(
    private readonly defaultValue?: number,
    private readonly required = true,
  ) {}
  transform(value: unknown): number | null {
    if (isMissing(value)) {
      if (this.defaultValue !== undefined) return this.defaultValue;
      if (this.required) throw new SpringHttpError(400);
      return null;
    }
    const s = String(value).trim();
    if (!/^[+-]?\d+$/.test(s)) throw new SpringHttpError(400);
    const n = Number(s);
    if (n > 2147483647 || n < -2147483648) throw new SpringHttpError(400);
    return n;
  }
}

/** Long / Double style numeric param. */
export class NumberPipe implements PipeTransform {
  constructor(
    private readonly defaultValue?: number,
    private readonly required = true,
  ) {}
  transform(value: unknown): number | null {
    if (isMissing(value)) {
      if (this.defaultValue !== undefined) return this.defaultValue;
      if (this.required) throw new SpringHttpError(400);
      return null;
    }
    const n = Number(String(value).trim());
    if (Number.isNaN(n)) throw new SpringHttpError(400);
    return n;
  }
}

/** boolean request param ("true"/"false", case-insensitive; Spring also accepts on/off/yes/no/1/0). */
export class BoolPipe implements PipeTransform {
  constructor(
    private readonly defaultValue?: boolean,
    private readonly required = true,
  ) {}
  transform(value: unknown): boolean | null {
    if (isMissing(value)) {
      if (this.defaultValue !== undefined) return this.defaultValue;
      if (this.required) throw new SpringHttpError(400);
      return null;
    }
    const s = String(value).trim().toLowerCase();
    if (['true', 'on', 'yes', '1'].includes(s)) return true;
    if (['false', 'off', 'no', '0'].includes(s)) return false;
    throw new SpringHttpError(400);
  }
}

/** String request param. required=true -> 400 when absent (Spring allows empty string for String). */
export class StringPipe implements PipeTransform {
  constructor(
    private readonly required = false,
    private readonly defaultValue?: string,
  ) {}
  transform(value: unknown): string | null {
    if (value === undefined || value === null) {
      if (this.defaultValue !== undefined) return this.defaultValue;
      if (this.required) throw new SpringHttpError(400);
      return null;
    }
    if (Array.isArray(value)) return value.join(',');
    if (value === '' && this.defaultValue !== undefined) return this.defaultValue;
    return String(value);
  }
}

/** Alias kept for readability: @RequestParam(required = false) String x */
export class OptionalPipe extends StringPipe {
  constructor() {
    super(false);
  }
}

/** Enum request param (Spring converts by exact constant name). */
export class EnumPipe implements PipeTransform {
  constructor(
    private readonly values: readonly string[],
    private readonly required = true,
  ) {}
  transform(value: unknown): string | null {
    if (isMissing(value)) {
      if (this.required) throw new SpringHttpError(400);
      return null;
    }
    const s = String(value).trim();
    if (!this.values.includes(s)) throw new SpringHttpError(400);
    return s;
  }
}

/** @RequestParam LocalDate (ISO yyyy-MM-dd via @DateTimeFormat(iso = DATE)). */
export class LocalDatePipe implements PipeTransform {
  constructor(private readonly required = true) {}
  transform(value: unknown): string | null {
    if (isMissing(value)) {
      if (this.required) throw new SpringHttpError(400);
      return null;
    }
    try {
      return parseLocalDateStrict(String(value).trim());
    } catch {
      throw new SpringHttpError(400);
    }
  }
}

/** @RequestParam LocalDateTime (ISO). */
export class LocalDateTimePipe implements PipeTransform {
  constructor(private readonly required = true) {}
  transform(value: unknown): string | null {
    if (isMissing(value)) {
      if (this.required) throw new SpringHttpError(400);
      return null;
    }
    try {
      return parseLocalDateTimeStrict(String(value).trim());
    } catch {
      throw new SpringHttpError(400);
    }
  }
}
