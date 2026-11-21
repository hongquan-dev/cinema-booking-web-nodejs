/**
 * java.time parsing ports used by the scheduling group, reproducing the exact
 * DateTimeParseException messages of the JDK 21 formatters (they reach the client
 * through `"Error: " + e.getMessage()`).
 *
 *   LocalTime.parse(text)   -> DateTimeFormatter.ISO_LOCAL_TIME (ResolverStyle.STRICT)
 *   YearMonth.parse(text)   -> "uuuu-MM" formatter (appendValue(YEAR, 4, 10, EXCEEDS_PAD))
 *   Jackson LocalDateTime / LocalTime body values -> ISO_LOCAL_DATE_TIME / ISO_LOCAL_TIME
 */

const pad = (n: number, w = 2) => String(Math.abs(n)).padStart(w, '0');

const isDigit = (c: string | undefined) => c !== undefined && c >= '0' && c <= '9';

/** DateTimeFormatter abbreviates the text in its messages after 64 chars. */
function abbreviate(text: string): string {
  return text.length > 64 ? text.slice(0, 64) + '...' : text;
}

export class DateTimeParseError extends Error {}

const atIndex = (text: string, index: number) =>
  new DateTimeParseError(`Text '${abbreviate(text)}' could not be parsed at index ${index}`);
const unparsed = (text: string, index: number) =>
  new DateTimeParseError(`Text '${abbreviate(text)}' could not be parsed, unparsed text found at index ${index}`);
const resolveError = (text: string, msg: string) =>
  new DateTimeParseError(`Text '${abbreviate(text)}' could not be parsed: ${msg}`);

/** Fixed-width (2) unsigned value, as appendValue(field, 2). Returns [value, newPos] or error position. */
function parseFixed2(text: string, pos: number): [number, number] | number {
  if (pos + 2 > text.length) return pos;
  if (!isDigit(text[pos]) || !isDigit(text[pos + 1])) return pos;
  return [Number(text.slice(pos, pos + 2)), pos + 2];
}

interface TimeFields {
  hour: number;
  minute: number;
  second: number;
  nano: number;
  end: number;
}

/** ISO_LOCAL_TIME: HH ':' mm [':' ss ['.' fraction(0..9)]]. Returns fields or the error index. */
function parseIsoTimeFields(text: string, start: number): TimeFields | number {
  const h = parseFixed2(text, start);
  if (typeof h === 'number') return h;
  let pos = h[1];
  if (text[pos] !== ':') return pos;
  pos++;
  const m = parseFixed2(text, pos);
  if (typeof m === 'number') return m;
  pos = m[1];
  let second = 0;
  let nano = 0;
  // optionalStart(): ':' ss  (reverted entirely when it does not match)
  if (text[pos] === ':') {
    const s = parseFixed2(text, pos + 1);
    if (typeof s !== 'number') {
      second = s[0];
      pos = s[1];
      // nested optional: appendFraction(NANO_OF_SECOND, 0, 9, true) - "." with 0 digits is accepted
      if (text[pos] === '.') {
        pos++;
        let digits = '';
        while (digits.length < 9 && isDigit(text[pos])) digits += text[pos++];
        nano = digits ? Number(digits.padEnd(9, '0')) : 0;
      }
    }
  }
  return { hour: h[0], minute: m[0], second, nano, end: pos };
}

/** Parsed.resolveTime in STRICT mode: MinuteOfHour, NanoOfSecond, HourOfDay, SecondOfMinute. */
function resolveTimeError(f: TimeFields): string | null {
  if (f.minute > 59) return `Invalid value for MinuteOfHour (valid values 0 - 59): ${f.minute}`;
  if (f.hour > 23) return `Invalid value for HourOfDay (valid values 0 - 23): ${f.hour}`;
  if (f.second > 59) return `Invalid value for SecondOfMinute (valid values 0 - 59): ${f.second}`;
  return null;
}

/** LocalTime in Jackson / ISO_LOCAL_TIME output format ("08:00:00", "08:00:00.5"). */
function formatTime(f: { hour: number; minute: number; second: number; nano: number }): string {
  const base = `${pad(f.hour)}:${pad(f.minute)}:${pad(f.second)}`;
  if (!f.nano) return base;
  return `${base}.${String(f.nano).padStart(9, '0').replace(/0+$/, '')}`;
}

/** java.time.LocalTime.parse(text). Throws DateTimeParseError with the JDK message. */
export function javaLocalTimeParse(text: string): string {
  const f = parseIsoTimeFields(text, 0);
  if (typeof f === 'number') throw atIndex(text, f);
  if (f.end !== text.length) throw unparsed(text, f.end);
  const err = resolveTimeError(f);
  if (err) throw resolveError(text, err);
  return formatTime(f);
}

/** appendValue(YEAR, 4, 10, SignStyle.EXCEEDS_PAD) in strict mode. Returns [year, pos] or error index. */
function parseYear(text: string, start: number): [number, number] | number {
  let position = start;
  if (position === text.length) return position;
  let negative = false;
  let positive = false;
  if (text[position] === '+') {
    positive = true;
    position++;
  } else if (text[position] === '-') {
    negative = true;
    position++;
  }
  const minEndPos = position + 4;
  if (minEndPos > text.length) return position;
  let pos = position;
  const maxEndPos = Math.min(pos + 10, text.length);
  while (pos < maxEndPos && isDigit(text[pos])) pos++;
  if (pos < minEndPos) return position;
  const total = Number(text.slice(position, pos));
  if (negative) {
    if (total === 0) return position - 1; // minus zero not allowed
  } else {
    const parseLen = pos - position;
    if (positive) {
      if (parseLen <= 4) return position - 1; // '+' only parsed if minWidth exceeded
    } else if (parseLen > 4) {
      return position; // '+' must be parsed if minWidth exceeded
    }
  }
  return [negative ? -total : total, pos];
}

interface DateFields {
  year: number;
  month: number;
  day: number;
  end: number;
}

/** ISO_LOCAL_DATE: yyyy '-' MM '-' dd. Returns fields or error index. */
function parseIsoDateFields(text: string, start: number): DateFields | number {
  const y = parseYear(text, start);
  if (typeof y === 'number') return y;
  let pos = y[1];
  if (text[pos] !== '-') return pos;
  const m = parseFixed2(text, pos + 1);
  if (typeof m === 'number') return m;
  pos = m[1];
  if (text[pos] !== '-') return pos;
  const d = parseFixed2(text, pos + 1);
  if (typeof d === 'number') return d;
  return { year: y[0], month: m[0], day: d[0], end: d[1] };
}

export function isLeapYear(year: number): boolean {
  return (year & 3) === 0 && (year % 100 !== 0 || year % 400 === 0);
}

export function lengthOfMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function formatYear(year: number): string {
  if (Math.abs(year) < 1000) return (year < 0 ? '-' : '') + pad(year, 4);
  return year > 9999 ? `+${year}` : String(year);
}

/**
 * Jackson LocalDateTimeDeserializer for a String value (ISO_LOCAL_DATE_TIME, STRICT).
 * Returns null for "" (empty -> null), throws on anything unparseable.
 * A trailing "Z" is accepted (lenient) and simply dropped: UTC instant -> UTC wall clock.
 */
export function jacksonLocalDateTime(raw: string): string | null {
  let s = raw.trim();
  if (s === '') return null;
  if (s.length > 10 && s[10] === 'T' && s.endsWith('Z')) s = s.slice(0, -1);
  const d = parseIsoDateFields(s, 0);
  if (typeof d === 'number') throw atIndex(s, d);
  if (s[d.end] !== 'T' && s[d.end] !== 't') throw atIndex(s, d.end);
  const t = parseIsoTimeFields(s, d.end + 1);
  if (typeof t === 'number') throw atIndex(s, t);
  if (t.end !== s.length) throw unparsed(s, t.end);
  validateDate(s, d.year, d.month, d.day);
  const err = resolveTimeError(t);
  if (err) throw resolveError(s, err);
  return `${formatYear(d.year)}-${pad(d.month)}-${pad(d.day)}T${formatTime(t)}`;
}

/** Jackson LocalDateTime from an int array [y, M, d, h, m(, s(, n))]. */
export function jacksonLocalDateTimeFromArray(arr: unknown[]): string {
  if (arr.length < 5 || arr.length > 7 || !arr.every((x) => Number.isInteger(x))) {
    throw new DateTimeParseError('Unexpected token');
  }
  const [y, M, d, h, m, sec = 0, n = 0] = arr as number[];
  validateDate('', y, M, d);
  const err = resolveTimeError({ hour: h, minute: m, second: sec, nano: n, end: 0 });
  if (err || h < 0 || m < 0 || sec < 0 || n < 0 || n > 999_999_999) throw new DateTimeParseError(err ?? 'invalid');
  return `${formatYear(y)}-${pad(M)}-${pad(d)}T${formatTime({ hour: h, minute: m, second: sec, nano: n })}`;
}

/** Jackson LocalTimeDeserializer for a String value. "" -> null. */
export function jacksonLocalTime(raw: string): string | null {
  const s = raw.trim();
  if (s === '') return null;
  if (s.length > 10 && s[10] === 'T') {
    const ldt = jacksonLocalDateTime(s);
    return ldt!.slice(ldt!.indexOf('T') + 1);
  }
  return javaLocalTimeParse(s);
}

/** Jackson LocalTime from an int array [h, m(, s(, n))]. */
export function jacksonLocalTimeFromArray(arr: unknown[]): string {
  if (arr.length < 2 || arr.length > 4 || !arr.every((x) => Number.isInteger(x))) {
    throw new DateTimeParseError('Unexpected token');
  }
  const [h, m, sec = 0, n = 0] = arr as number[];
  const err = resolveTimeError({ hour: h, minute: m, second: sec, nano: n, end: 0 });
  if (err || h < 0 || m < 0 || sec < 0 || n < 0 || n > 999_999_999) throw new DateTimeParseError(err ?? 'invalid');
  return formatTime({ hour: h, minute: m, second: sec, nano: n });
}

function validateDate(text: string, year: number, month: number, day: number) {
  if (month < 1 || month > 12) throw resolveError(text, `Invalid value for MonthOfYear (valid values 1 - 12): ${month}`);
  if (day < 1 || day > 31) throw resolveError(text, `Invalid value for DayOfMonth (valid values 1 - 28/31): ${day}`);
  if (day > lengthOfMonth(year, month)) throw resolveError(text, `Invalid date`);
}

export interface YearMonth {
  year: number;
  month: number;
}

/** java.time.YearMonth.parse(text). */
export function javaYearMonthParse(text: string): YearMonth {
  const y = parseYear(text, 0);
  if (typeof y === 'number') throw atIndex(text, y);
  let pos = y[1];
  if (text[pos] !== '-') throw atIndex(text, pos);
  const m = parseFixed2(text, pos + 1);
  if (typeof m === 'number') throw atIndex(text, m);
  pos = m[1];
  if (pos !== text.length) throw unparsed(text, pos);
  const [year] = y;
  const [month] = m;
  if (month < 1 || month > 12 || year < -999_999_999 || year > 999_999_999) {
    // JAVA-PARITY: YearMonth.from(Parsed) wraps the range error; Parsed.toString prints its field HashMap
    // (key order follows the JVM identity hash of the ChronoField constants - observed order reproduced here).
    throw resolveError(
      text,
      `Unable to obtain YearMonth from TemporalAccessor: {MonthOfYear=${month}, Year=${year}},ISO of type java.time.format.Parsed`,
    );
  }
  return { year, month };
}

export const yearMonthIsBefore = (a: YearMonth, b: YearMonth) => a.year < b.year || (a.year === b.year && a.month < b.month);

/**
 * LocalDateTime literal for a PostgreSQL `timestamp` parameter. Years outside 1..9999 cannot
 * hold any real row, so they are mapped to +/-infinity (keeps the comparison semantics).
 */
export function pgTimestamp(year: number, month: number, day: number, time: string): string {
  if (year < 1) return '-infinity';
  if (year > 9999) return 'infinity';
  return `${pad(year, 4)}-${pad(month)}-${pad(day)} ${time}`;
}

/** LocalDate.parse(text, ISO_LOCAL_DATE) with STRICT resolution (month / day ranges, Feb 29...). */
export function javaLocalDateParse(text: string): string {
  const d = parseIsoDateFields(text, 0);
  if (typeof d === 'number') throw atIndex(text, d);
  if (d.end !== text.length) throw unparsed(text, d.end);
  validateDate(text, d.year, d.month, d.day);
  return `${formatYear(d.year)}-${pad(d.month)}-${pad(d.day)}`;
}
