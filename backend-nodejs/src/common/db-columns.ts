import { types } from 'pg';
import { Column, ColumnOptions, ValueTransformer } from 'typeorm';
import { formatLocalDateTime, formatLocalTime } from './local-date-time';

/**
 * pg returns these types as raw strings so that values stay identical to what
 * Hibernate/Jackson produce in the Java backend (no JS Date / time-zone shifts).
 */
let registered = false;
export function registerPgTypeParsers() {
  if (registered) return;
  registered = true;
  types.setTypeParser(1114, (v: string) => v); // timestamp without time zone -> LocalDateTime
  types.setTypeParser(1082, (v: string) => v); // date -> LocalDate
  types.setTypeParser(1083, (v: string) => v); // time -> LocalTime
  types.setTypeParser(1700, (v: string) => (v == null ? v : Number(v))); // numeric -> BigDecimal (as number)
  types.setTypeParser(20, (v: string) => (v == null ? v : Number(v))); // int8 (count/sum) -> Long
}

const localDateTimeTransformer: ValueTransformer = {
  from: (v: string | null) => formatLocalDateTime(v),
  to: (v: string | null | undefined) => v,
};

const localTimeTransformer: ValueTransformer = {
  from: (v: string | null) => formatLocalTime(v),
  to: (v: string | null | undefined) => v,
};

const decimalTransformer: ValueTransformer = {
  from: (v: string | number | null) => (v == null ? null : Number(v)),
  to: (v: number | string | null | undefined) => v,
};

/**
 * `timestamp without time zone` column exposed as a LocalDateTime string.
 * Declared as varchar for TypeORM so it does not convert values to JS Date;
 * the real DB type stays `timestamp` (schema is owned by the Java backend, synchronize=false).
 */
export function LocalDateTimeColumn(name: string, options: ColumnOptions = {}) {
  return Column({ type: 'varchar', name, nullable: true, transformer: localDateTimeTransformer, ...options });
}

/** `date` column exposed as "yyyy-MM-dd" string (LocalDate). */
export function LocalDateColumn(name: string, options: ColumnOptions = {}) {
  return Column({ type: 'varchar', name, nullable: true, ...options });
}

/** `time` column exposed as "HH:mm:ss" string (LocalTime). */
export function LocalTimeColumn(name: string, options: ColumnOptions = {}) {
  return Column({ type: 'varchar', name, nullable: true, transformer: localTimeTransformer, ...options });
}

/** `numeric(10,2)` column exposed as a JS number (BigDecimal). */
export function DecimalColumn(name: string, options: ColumnOptions = {}) {
  return Column({ type: 'numeric', name, nullable: true, transformer: decimalTransformer, ...options });
}
