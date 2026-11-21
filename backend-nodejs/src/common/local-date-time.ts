/**
 * Helpers that mimic java.time.LocalDateTime / LocalDate / LocalTime.
 *
 * Values are kept as naive wall-clock STRINGS in the server's local time zone,
 * exactly like the Java backend (LocalDateTime.now() uses the JVM default zone):
 *   LocalDateTime -> "2026-11-21T08:29:12.955123" (Jackson ISO_LOCAL_DATE_TIME)
 *   LocalDate     -> "2026-11-21"
 *   LocalTime     -> "08:29:12" / "08:29:12.5"
 *
 * For arithmetic we convert to "naive epoch" milliseconds: the wall-clock fields
 * interpreted as if they were UTC. This avoids any DST / time-zone shifting.
 */

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/** Strip trailing zeros of a fraction ("950000" -> "95"); "" when all zeros. */
function trimFraction(frac: string | undefined): string {
  if (!frac) return '';
  const t = frac.replace(/0+$/, '');
  return t;
}

/** Normalize a time part to Jackson ISO_LOCAL_TIME output (seconds always printed). */
export function formatLocalTime(value: string | null | undefined): string | null {
  if (value == null) return null;
  const m = /^(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?$/.exec(value.trim());
  if (!m) return value;
  const frac = trimFraction(m[4]);
  return `${m[1]}:${m[2]}:${m[3] ?? '00'}${frac ? '.' + frac : ''}`;
}

/** Normalize a DB / input timestamp string to Jackson LocalDateTime format. */
export function formatLocalDateTime(value: string | null | undefined): string | null {
  if (value == null) return null;
  const m = /^(\d{4}-\d{2}-\d{2})[T ](.+)$/.exec(String(value).trim());
  if (!m) return String(value);
  return `${m[1]}T${formatLocalTime(m[2])}`;
}

/** Naive epoch millis (wall clock read as UTC). Fractions below 1 ms are dropped. */
export function toNaiveEpoch(ldt: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?)?$/.exec(ldt.trim());
  if (!m) throw new Error(`Text '${ldt}' could not be parsed`);
  const ms = m[7] ? Number((m[7] + '00').slice(0, 3)) : 0;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0), ms);
}

export function fromNaiveEpoch(ms: number): string {
  const d = new Date(ms);
  const base = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
  const frac = trimFraction(pad(d.getUTCMilliseconds(), 3));
  return frac ? `${base}.${frac}` : base;
}

/** LocalDateTime.now() in the server's local zone. */
export function nowLocalDateTime(): string {
  const now = new Date();
  return fromNaiveEpoch(now.getTime() - now.getTimezoneOffset() * 60_000);
}

/** LocalDate.now() */
export function nowLocalDate(): string {
  return nowLocalDateTime().slice(0, 10);
}

/** LocalTime.now() */
export function nowLocalTime(): string {
  return nowLocalDateTime().slice(11);
}

export function plusMinutes(ldt: string, minutes: number): string {
  return fromNaiveEpoch(toNaiveEpoch(ldt) + minutes * 60_000);
}

export function plusDays(ldtOrDate: string, days: number): string {
  const r = fromNaiveEpoch(toNaiveEpoch(ldtOrDate) + days * 86_400_000);
  return ldtOrDate.length === 10 ? r.slice(0, 10) : r;
}

/** Negative if a < b, 0 if equal, positive if a > b (works for LocalDate and LocalDateTime). */
export function compareLocal(a: string, b: string): number {
  return toNaiveEpoch(a) - toNaiveEpoch(b);
}

export const isBefore = (a: string, b: string) => compareLocal(a, b) < 0;
export const isAfter = (a: string, b: string) => compareLocal(a, b) > 0;

/** LocalDateTime.toLocalDate() */
export const toLocalDate = (ldt: string) => ldt.slice(0, 10);

/** LocalDateTime.toLocalTime() in Jackson format. */
export const toLocalTime = (ldt: string) => formatLocalTime(formatLocalDateTime(ldt)!.slice(11))!;

/** java.time.DayOfWeek value: MONDAY=1 ... SUNDAY=7 */
export function dayOfWeek(dateOrLdt: string): number {
  const d = new Date(toNaiveEpoch(dateOrLdt.slice(0, 10)));
  const js = d.getUTCDay(); // 0 = Sunday
  return js === 0 ? 7 : js;
}

/** Seconds of day for a LocalTime string, used to compare LocalTime values. */
export function secondsOfDay(time: string): number {
  const m = /^(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?$/.exec(time.trim());
  if (!m) throw new Error(`Text '${time}' could not be parsed`);
  return +m[1] * 3600 + +m[2] * 60 + +(m[3] ?? 0) + (m[4] ? Number('0.' + m[4]) : 0);
}

/** Strict ISO parse like Jackson's LocalDateTime deserializer ("yyyy-MM-ddTHH:mm[:ss[.f]]"). */
export function parseLocalDateTimeStrict(value: unknown): string {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?$/.test(value) ||
    !isValidDate(value.slice(0, 10)) ||
    !isValidTime(value.slice(11))
  ) {
    throw new Error(`Cannot deserialize value of type \`java.time.LocalDateTime\` from String "${value}"`);
  }
  return formatLocalDateTime(value)!;
}

/** Strict ISO parse like LocalDate.parse ("yyyy-MM-dd"). */
export function parseLocalDateStrict(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !isValidDate(value)) {
    throw new Error(`Text '${value}' could not be parsed at index 0`);
  }
  return value;
}

/** Calendar check for "yyyy-MM-dd" (month 1-12, day within month, leap years). */
export function isValidDate(date: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return false;
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  if (mo < 1 || mo > 12 || d < 1) return false;
  return d <= new Date(Date.UTC(y, mo, 0)).getUTCDate();
}

/** Range check for "HH:mm[:ss[.f]]". */
export function isValidTime(time: string): boolean {
  const m = /^(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/.exec(time);
  return !!m && +m[1] < 24 && +m[2] < 60 && +(m[3] ?? 0) < 60;
}
