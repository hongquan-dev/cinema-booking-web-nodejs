import { Injectable, PipeTransform } from '@nestjs/common';
import { SpringHttpError } from '../../../common/errors';

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const monthLength = (m: number, y: number) => (m === 2 ? (isLeap(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31);

/**
 * `@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date` (required).
 * Spring parses with DateTimeFormatter.ISO_DATE (STRICT): yyyy-MM-dd plus an optional offset
 * ("Z", "+07:00"); impossible dates such as 2026-02-30 are rejected. Any failure -> 400 -> 401.
 * The shared LocalDatePipe only checks the shape, so 2026-02-30 would reach the database.
 */
@Injectable()
export class IsoDateParamPipe implements PipeTransform {
  transform(value: unknown): string {
    const raw = Array.isArray(value) ? value[0] : value; // String[] -> first element
    if (raw === undefined || raw === null || raw === '') throw new SpringHttpError(400);
    const m = /^(\d{4})-(\d{2})-(\d{2})(Z|[+-]\d{2}:\d{2}(:\d{2})?)?$/.exec(String(raw));
    if (!m) throw new SpringHttpError(400);
    const y = +m[1];
    const mo = +m[2];
    const d = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > monthLength(mo, y)) throw new SpringHttpError(400);
    return `${m[1]}-${m[2]}-${m[3]}`;
  }
}
