import { Injectable, PipeTransform } from '@nestjs/common';
import { SpringHttpError } from '../../../common/errors';
import { javaLocalDateParse } from './java-time';

/**
 * @RequestParam @DateTimeFormat(iso = DATE) LocalDate.
 * Unlike common/pipes LocalDatePipe (regex only), this also rejects impossible dates such as
 * "2026-13-01" or "2026-02-30" the way java.time does (-> 400 -> 401 empty body).
 */
@Injectable()
export class StrictLocalDatePipe implements PipeTransform {
  constructor(private readonly required = true) {}
  transform(value: unknown): string | null {
    if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
      if (this.required) throw new SpringHttpError(400);
      return null;
    }
    try {
      return javaLocalDateParse(String(value).trim());
    } catch {
      throw new SpringHttpError(400);
    }
  }
}
