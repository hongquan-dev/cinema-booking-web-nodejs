/**
 * Minimal streaming re-implementation of Jackson 2.18 (ReaderBasedJsonParser + BeanDeserializer)
 * for the handful of entity types the catalog endpoints bind from JSON.
 *
 * Why: AdminMovieController / PostController call `new ObjectMapper().readValue(json, X.class)`
 * and put the exception message into the HTTP response, so the exact Jackson behaviour matters:
 *   - FAIL_ON_UNKNOWN_PROPERTIES is ON for a bare ObjectMapper (Spring's mapper turns it off),
 *   - scalar coercions (number -> String keeps the raw text, "12" -> Integer, 1.7 -> 1, "" -> null, ...),
 *   - JavaTimeModule parsing of LocalDate / LocalDateTime (lenient: trailing 'Z', epoch days, arrays),
 *   - error messages incl. "\n at [Source: REDACTED ...; line: L, column: C]" and
 *     "(through reference chain: ...)".
 * Errors are evaluated in the same streaming order as Jackson (first error wins).
 *
 * The same binder is used in lenient mode (Spring Boot's ObjectMapper) for @RequestBody entities;
 * there only "accepted or not" matters, because every binding failure ends as 401 (see SpringErrorFilter).
 */

// ---------------------------------------------------------------- errors

export interface JsonLocation {
  line: number;
  column: number;
}

export function formatLocation(loc: JsonLocation): string {
  return `[Source: REDACTED (\`StreamReadFeature.INCLUDE_SOURCE_IN_LOCATION\` disabled); line: ${loc.line}, column: ${loc.column}]`;
}

/** JsonProcessingException: getMessage() = original message + location + reference chain. */
export class JacksonError extends Error {
  readonly path: string[] = [];
  constructor(
    readonly originalMessage: string,
    readonly location: JsonLocation | null,
  ) {
    super(originalMessage);
    this.refresh();
  }
  prependPath(ref: string) {
    this.path.unshift(ref);
    this.refresh();
    return this;
  }
  private refresh() {
    let msg = this.originalMessage;
    if (this.location) msg += `\n at ${formatLocation(this.location)}`;
    if (this.path.length) msg += ` (through reference chain: ${this.path.join('->')})`;
    this.message = msg;
  }
}

// ---------------------------------------------------------------- tokenizer

export type TokenType =
  | 'START_OBJECT'
  | 'END_OBJECT'
  | 'START_ARRAY'
  | 'END_ARRAY'
  | 'FIELD_NAME'
  | 'VALUE_STRING'
  | 'VALUE_NUMBER_INT'
  | 'VALUE_NUMBER_FLOAT'
  | 'VALUE_TRUE'
  | 'VALUE_FALSE'
  | 'VALUE_NULL';

interface Ctx {
  type: 'root' | 'object' | 'array';
  start: number; // offset of '{' / '['
  entries: number;
}

interface ValueTok {
  type: TokenType;
  start: number;
  end: number; // exclusive end of the consumed part (strings: just after opening quote)
  text: string | null;
}

const VALID_VALUES = "(JSON String, Number, Array, Object or token 'null', 'true' or 'false')";

function isIdentStart(c: string) {
  return /[\p{L}\p{Nl}$_\p{Sc}\p{Pc}]/u.test(c);
}
function isIdentPart(c: string) {
  return /[\p{L}\p{Nl}\p{Nd}\p{Mn}\p{Mc}$_\p{Sc}\p{Pc}]/u.test(c);
}

export function charDesc(ch: string): string {
  const code = ch.codePointAt(0)!;
  if (code < 32 || (code >= 0x7f && code <= 0x9f)) return `(CTRL-CHAR, code ${code})`;
  if (code > 255) return `'${ch}' (code ${code} / 0x${code.toString(16)})`;
  return `'${ch}' (code ${code})`;
}

export class JsonParser {
  private pos = 0;
  private stack: Ctx[] = [{ type: 'root', start: 0, entries: 0 }];
  /** value token already parsed together with the preceding FIELD_NAME (Jackson's _nextToken) */
  private pending: ValueTok | null = null;
  /** string value whose content has not been read yet (Jackson's _tokenIncomplete) */
  private incomplete = false;

  cur: ValueTok | null = null;
  fieldName: string | null = null;

  constructor(private readonly src: string) {}

  // ---- locations

  locAt(ptr: number): JsonLocation {
    let line = 1;
    let rowStart = 0;
    for (let i = 0; i < ptr && i < this.src.length; i++) {
      const c = this.src[i];
      if (c === '\n') {
        line++;
        rowStart = i + 1;
      } else if (c === '\r') {
        if (this.src[i + 1] === '\n') i++;
        line++;
        rowStart = i + 1;
      }
    }
    return { line, column: ptr - rowStart + 1 };
  }
  /** getTokenLocation() */
  tokenLocation(): JsonLocation {
    return this.locAt(this.cur ? this.cur.start : this.pos);
  }
  /** currentLocation() */
  currentLocation(): JsonLocation {
    return this.locAt(this.pos);
  }

  private err(msg: string, ptr: number): JacksonError {
    return new JacksonError(msg, this.locAt(ptr));
  }
  private unexpectedChar(idx: number, comment: string): JacksonError {
    // _reportUnexpectedChar uses _currentLocationMinusOne() (= the offending char)
    return this.err(`Unexpected character (${charDesc(this.src[idx])}): ${comment}`, idx);
  }

  // ---- whitespace

  private skipWs(): number {
    while (this.pos < this.src.length) {
      const c = this.src[this.pos];
      if (c === ' ' || c === '\t' || c === '\n' || c === '\r') {
        this.pos++;
        continue;
      }
      if (c.charCodeAt(0) < 32) {
        throw this.err(
          `Illegal character (${charDesc(c)}): only regular white space (\\r, \\n, \\t) is allowed between tokens`,
          this.pos,
        );
      }
      return this.pos;
    }
    return -1;
  }

  private top() {
    return this.stack[this.stack.length - 1];
  }

  private eofInContext(): JacksonError {
    const ctx = this.top();
    const desc = ctx.type === 'object' ? 'Object' : 'Array';
    return this.err(
      `Unexpected end-of-input: expected close marker for ${desc} (start marker at ${formatLocation(this.locAt(ctx.start))})`,
      this.src.length,
    );
  }

  // ---- strings

  /** Reads string content starting just after the opening quote; returns [text, endPtr after closing quote]. */
  private readString(from: number, isName: boolean): [string, number] {
    let out = '';
    let i = from;
    const s = this.src;
    for (;;) {
      if (i >= s.length) {
        this.pos = s.length;
        throw this.err(
          isName
            ? 'Unexpected end-of-input in field name'
            : 'Unexpected end-of-input: was expecting closing quote for a string value',
          s.length,
        );
      }
      const c = s[i];
      if (c === '"') return [out, i + 1];
      if (c === '\\') {
        const e = s[i + 1];
        if (e === undefined) {
          this.pos = s.length;
          throw this.err('Unexpected end-of-input in character escape sequence', s.length);
        }
        i += 2;
        switch (e) {
          case '"':
          case '\\':
          case '/':
            out += e;
            break;
          case 'b':
            out += '\b';
            break;
          case 'f':
            out += '\f';
            break;
          case 'n':
            out += '\n';
            break;
          case 'r':
            out += '\r';
            break;
          case 't':
            out += '\t';
            break;
          case 'u': {
            let v = 0;
            for (let k = 0; k < 4; k++) {
              const h = s[i];
              if (h === undefined) {
                this.pos = s.length;
                throw this.err('Unexpected end-of-input in character escape sequence', s.length);
              }
              const d = parseInt(h, 16);
              if (Number.isNaN(d) || !/[0-9a-fA-F]/.test(h)) {
                throw this.unexpectedChar(i, 'expected a hex-digit for character escape sequence');
              }
              v = (v << 4) | d;
              i++;
            }
            out += String.fromCharCode(v);
            break;
          }
          default:
            throw this.err(`Unrecognized character escape ${charDesc(e)}`, i - 1);
        }
        continue;
      }
      if (c.charCodeAt(0) < 32) {
        throw this.err(
          `Illegal unquoted character (${charDesc(c)}): has to be escaped using backslash to be included in ${isName ? 'name' : 'string value'}`,
          i,
        );
      }
      out += c;
      i++;
    }
  }

  /** Finishes the current (lazily parsed) string token and returns its text (JsonParser.getText()). */
  getText(): string | null {
    const t = this.cur;
    if (!t) return null;
    if (t.type === 'VALUE_STRING' && this.incomplete) {
      const [text, end] = this.readString(t.end, false);
      this.pos = end;
      t.text = text;
      this.incomplete = false;
    }
    return t.text;
  }

  // ---- values

  private invalidToken(start: number): JacksonError {
    let i = start;
    let tok = '';
    while (i < this.src.length && (i === start || isIdentPart(this.src[i]))) {
      tok += this.src[i];
      i++;
      if (tok.length >= 256) {
        tok += '...';
        break;
      }
    }
    this.pos = i;
    return this.err(`Unrecognized token '${tok}': was expecting ${VALID_VALUES}`, i);
  }

  private parseNumber(start: number): ValueTok {
    const s = this.src;
    let i = start;
    let isFloat = false;
    if (s[i] === '-') {
      i++;
      if (i >= s.length) {
        this.pos = s.length;
        throw this.err('Unexpected end-of-input in a Number value', s.length);
      }
      if (!/[0-9]/.test(s[i])) {
        throw this.err(
          `Unexpected character (${charDesc(s[i])}) in numeric value: expected digit (0-9) to follow minus sign, for valid numeric value`,
          i,
        );
      }
    }
    if (s[i] === '0' && /[0-9]/.test(s[i + 1] ?? '')) {
      this.pos = i + 2;
      throw this.err('Invalid numeric value: Leading zeroes not allowed', i + 1);
    }
    while (i < s.length && /[0-9]/.test(s[i])) i++;
    if (s[i] === '.') {
      isFloat = true;
      i++;
      if (!/[0-9]/.test(s[i] ?? '')) {
        if (i >= s.length) {
          this.pos = s.length;
          throw this.err('Unexpected end-of-input in a Number value', s.length);
        }
        throw this.err(`Unexpected character (${charDesc(s[i])}) in numeric value: Decimal point not followed by a digit`, i - 1);
      }
      while (i < s.length && /[0-9]/.test(s[i])) i++;
    }
    if (s[i] === 'e' || s[i] === 'E') {
      isFloat = true;
      i++;
      if (s[i] === '+' || s[i] === '-') i++;
      if (!/[0-9]/.test(s[i] ?? '')) {
        if (i >= s.length) {
          this.pos = s.length;
          throw this.err('Unexpected end-of-input in a Number value', s.length);
        }
        throw this.err(`Unexpected character (${charDesc(s[i])}) in numeric value: Exponent indicator not followed by a digit`, i - 1);
      }
      while (i < s.length && /[0-9]/.test(s[i])) i++;
    }
    this.pos = i;
    if (this.top().type === 'root' && i < s.length && !/[ \t\r\n]/.test(s[i])) {
      throw this.unexpectedChar(i, 'Expected space separating root-level values');
    }
    return { type: isFloat ? 'VALUE_NUMBER_FLOAT' : 'VALUE_NUMBER_INT', start, end: i, text: s.slice(start, i) };
  }

  private parseValue(i: number): ValueTok {
    const s = this.src;
    const c = s[i];
    if (c === '"') {
      this.pos = i + 1;
      this.incomplete = true;
      return { type: 'VALUE_STRING', start: i, end: i + 1, text: null };
    }
    if (c === '[' || c === '{') {
      this.pos = i + 1;
      this.stack.push({ type: c === '[' ? 'array' : 'object', start: i, entries: 0 });
      return { type: c === '[' ? 'START_ARRAY' : 'START_OBJECT', start: i, end: i + 1, text: c };
    }
    if (c === '-' || (c >= '0' && c <= '9')) return this.parseNumber(i);
    if (c === 't' || c === 'f' || c === 'n') {
      const lit = c === 't' ? 'true' : c === 'f' ? 'false' : 'null';
      let j = i;
      while (j < s.length && (j === i || isIdentPart(s[j]))) j++;
      if (s.slice(i, j) !== lit) throw this.invalidToken(i);
      this.pos = j;
      return {
        type: lit === 'true' ? 'VALUE_TRUE' : lit === 'false' ? 'VALUE_FALSE' : 'VALUE_NULL',
        start: i,
        end: j,
        text: lit,
      };
    }
    if (c === '}') throw this.unexpectedChar(i, 'expected a value');
    if (isIdentStart(c)) throw this.invalidToken(i);
    throw this.unexpectedChar(i, `expected a valid value ${VALID_VALUES}`);
  }

  private closeScope(i: number): ValueTok {
    const c = this.src[i];
    const ctx = this.top();
    const want = ctx.type === 'object' ? '}' : ctx.type === 'array' ? ']' : '';
    if (c !== want) {
      this.pos = i + 1;
      const desc = ctx.type === 'object' ? 'Object' : ctx.type === 'array' ? 'Array' : 'root';
      throw this.err(
        `Unexpected close marker '${c}': expected '${want}' (for ${desc} starting at ${formatLocation(this.locAt(ctx.start))})`,
        i,
      );
    }
    this.stack.pop();
    this.pos = i + 1;
    return { type: c === '}' ? 'END_OBJECT' : 'END_ARRAY', start: i, end: i + 1, text: c };
  }

  /** JsonParser.nextToken(); null at end of input (root level). */
  nextToken(): TokenType | null {
    if (this.pending) {
      this.cur = this.pending;
      this.pending = null;
      return this.cur.type;
    }
    if (this.incomplete) this.getText(); // _skipString()
    this.cur = null;

    const ctx = this.top();
    let i = this.skipWs();
    if (i < 0) {
      if (ctx.type === 'root') return null;
      throw this.eofInContext();
    }
    let c = this.src[i];
    if (c === ']' || c === '}') {
      this.cur = this.closeScope(i);
      return this.cur.type;
    }
    if (ctx.type !== 'root' && ctx.entries > 0) {
      if (c !== ',') {
        throw this.unexpectedChar(
          i,
          `was expecting comma to separate ${ctx.type === 'object' ? 'Object' : 'Array'} entries`,
        );
      }
      this.pos = i + 1;
      i = this.skipWs();
      if (i < 0) {
        throw this.err(
          `Unexpected end-of-input within/between ${ctx.type === 'object' ? 'Object' : 'Array'} entries`,
          this.src.length,
        );
      }
      c = this.src[i];
    }

    if (ctx.type === 'object') {
      if (c !== '"') throw this.unexpectedChar(i, 'was expecting double-quote to start field name');
      const nameStart = i;
      const [name, end] = this.readString(i + 1, true);
      this.pos = end;
      let j = this.skipWs();
      if (j < 0) throw this.err('Unexpected end-of-input within/between Object entries', this.src.length);
      if (this.src[j] !== ':') throw this.unexpectedChar(j, 'was expecting a colon to separate field name and value');
      this.pos = j + 1;
      j = this.skipWs();
      if (j < 0) throw this.err('Unexpected end-of-input within/between Object entries', this.src.length);
      ctx.entries++;
      this.fieldName = name;
      // Jackson parses the start of the value together with the name
      this.cur = { type: 'FIELD_NAME', start: nameStart, end, text: name };
      const fieldTok = this.cur;
      this.pending = this.parseValue(j);
      this.cur = fieldTok;
      return 'FIELD_NAME';
    }

    // array element or root value
    ctx.entries++;
    this.cur = this.parseValue(i);
    return this.cur.type;
  }

  /** skipChildren(): skip the current START_OBJECT/START_ARRAY up to its end marker. */
  skipChildren() {
    if (!this.cur || (this.cur.type !== 'START_OBJECT' && this.cur.type !== 'START_ARRAY')) return;
    let depth = 1;
    while (depth > 0) {
      const t = this.nextToken();
      if (t === null) return;
      if (t === 'START_OBJECT' || t === 'START_ARRAY') depth++;
      else if (t === 'END_OBJECT' || t === 'END_ARRAY') depth--;
    }
  }

  get token(): TokenType | null {
    return this.cur ? this.cur.type : null;
  }
  /** location used by UnrecognizedPropertyException (currentLocation while the value token is current) */
  currentLocationForValue(): JsonLocation {
    return this.locAt(this.cur ? this.cur.end : this.pos);
  }
  rawText(): string {
    return this.cur?.text ?? '';
  }
}

// ---------------------------------------------------------------- types

export type JType =
  | { kind: 'string' }
  | { kind: 'int' }
  | { kind: 'boolean' }
  | { kind: 'decimal' }
  | { kind: 'uuid' }
  | { kind: 'localDate'; pattern: boolean } // pattern=true: @JsonFormat(pattern = "yyyy-MM-dd")
  | { kind: 'localDateTime' }
  | { kind: 'stringList' }
  | { kind: 'enum'; cls: string; values: readonly string[]; keys: readonly string[] }
  | { kind: 'bean'; bean: BeanDef }
  | { kind: 'list'; of: JType };

export interface BeanDef {
  cls: string; // fully qualified Java class name
  props: Record<string, JType>;
  /** order of the "known properties" list in UnrecognizedPropertyException */
  knownOrder: readonly string[];
}

const INT_MIN = -2147483648;
const INT_MAX = 2147483647;

function shapeForToken(t: TokenType): string {
  switch (t) {
    case 'START_OBJECT':
    case 'END_OBJECT':
    case 'FIELD_NAME':
      return 'Object value';
    case 'START_ARRAY':
    case 'END_ARRAY':
      return 'Array value';
    case 'VALUE_TRUE':
    case 'VALUE_FALSE':
      return 'Boolean value';
    case 'VALUE_NUMBER_FLOAT':
      return 'Floating-point value';
    case 'VALUE_NUMBER_INT':
      return 'Integer value';
    case 'VALUE_STRING':
      return 'String value';
    case 'VALUE_NULL':
      return 'Null value';
  }
}

function typeDesc(t: JType): string {
  switch (t.kind) {
    case 'string':
      return '`java.lang.String`';
    case 'int':
      return '`java.lang.Integer`';
    case 'boolean':
      return '`java.lang.Boolean`';
    case 'decimal':
      return '`java.math.BigDecimal`';
    case 'uuid':
      return '`java.util.UUID`';
    case 'localDate':
      return '`java.time.LocalDate`';
    case 'localDateTime':
      return '`java.time.LocalDateTime`';
    case 'stringList':
      return '`java.util.ArrayList<java.lang.String>`';
    case 'enum':
      return '`' + t.cls + '`';
    case 'bean':
      return '`' + t.bean.cls + '`';
    case 'list':
      return '`java.util.ArrayList<' + typeDesc(t.of).replace(/`/g, '') + '>`';
  }
}

// ---------------------------------------------------------------- java.time parsing

class DateTimeParseError extends Error {}

const MONTH_NAMES = [
  'JANUARY',
  'FEBRUARY',
  'MARCH',
  'APRIL',
  'MAY',
  'JUNE',
  'JULY',
  'AUGUST',
  'SEPTEMBER',
  'OCTOBER',
  'NOVEMBER',
  'DECEMBER',
];
const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const monthLength = (m: number, y: number) => (m === 2 ? (isLeap(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31);
const pad = (n: number, w = 2) => String(Math.abs(n)).padStart(w, '0');

function fmtYear(y: number) {
  if (y > 9999) return '+' + y;
  if (y < 0) return '-' + pad(-y, 4);
  return pad(y, 4);
}

/** java.time.LocalDate.of(y, m, d) validation (STRICT) */
function checkDate(y: number, m: number, d: number) {
  if (m < 1 || m > 12) throw new DateTimeParseError(`Invalid value for MonthOfYear (valid values 1 - 12): ${m}`);
  if (d < 1 || d > 31) throw new DateTimeParseError(`Invalid value for DayOfMonth (valid values 1 - 28/31): ${d}`);
  if (d > monthLength(m, y)) {
    if (m === 2 && d === 29) throw new DateTimeParseError(`Invalid date 'February 29' as '${y}' is not a leap year`);
    throw new DateTimeParseError(`Invalid date '${MONTH_NAMES[m - 1]} ${d}'`);
  }
}

/**
 * Parses `text` like DateTimeFormatter (ISO_LOCAL_DATE[_TIME] STRICT, or ofPattern("yyyy-MM-dd") SMART).
 * Returns "yyyy-MM-dd" or "yyyy-MM-ddTHH:mm[:ss[.fff]]" in Jackson output format.
 */
function parseJavaTime(text: string, mode: 'isoDate' | 'isoDateTime' | 'patternDate'): string {
  const s = text;
  const fail = (idx: number): never => {
    throw new DateTimeParseError(`Text '${s}' could not be parsed at index ${idx}`);
  };
  let i = 0;
  const digits = (n: number) => {
    const start = i;
    for (let k = 0; k < n; k++) {
      if (!/[0-9]/.test(s[i + k] ?? '')) fail(start);
    }
    i += n;
    return Number(s.slice(start, start + n));
  };
  const literal = (ch: string, ci = false) => {
    const c = s[i];
    if (c === undefined || (ci ? c.toUpperCase() !== ch : c !== ch)) fail(i);
    i++;
  };

  // year: ISO -> appendValue(YEAR, 4, 10, EXCEEDS_PAD); pattern "yyyy" -> YEAR_OF_ERA(4, 19, EXCEEDS_PAD)
  let year: number;
  {
    const start = i;
    let sign = '';
    if (s[i] === '+' || s[i] === '-') {
      sign = s[i];
      i++;
    }
    let j = i;
    const max = mode === 'patternDate' ? 19 : 10;
    while (j < s.length && j - i < max && /[0-9]/.test(s[j])) j++;
    const n = j - i;
    if (n < 4) fail(start);
    if (!sign && n > 4) fail(start); // strict EXCEEDS_PAD requires a sign for more digits
    if (sign === '-' && mode === 'patternDate') fail(start);
    year = Number(s.slice(i, j)) * (sign === '-' ? -1 : 1);
    i = j;
  }
  literal('-');
  const month = digits(2);
  literal('-');
  let day = digits(2);
  let time = '';
  if (mode === 'isoDateTime') {
    literal('T', true);
    const hour = digits(2);
    literal(':');
    const minute = digits(2);
    let second: number | null = null;
    let frac = '';
    if (s[i] === ':' && /^[0-9]{2}$/.test(s.slice(i + 1, i + 3))) {
      i++;
      second = digits(2);
      if (s[i] === '.') {
        let j = i + 1;
        while (j < s.length && j - (i + 1) < 9 && /[0-9]/.test(s[j])) j++;
        frac = s.slice(i + 1, j);
        i = j;
      }
    }
    if (i < s.length) throw new DateTimeParseError(`Text '${s}' could not be parsed, unparsed text found at index ${i}`);
    // resolve (date first, then time)
    try {
      checkDate(year, month, day);
      if (hour > 23) throw new DateTimeParseError(`Invalid value for HourOfDay (valid values 0 - 23): ${hour}`);
      if (minute > 59) throw new DateTimeParseError(`Invalid value for MinuteOfHour (valid values 0 - 59): ${minute}`);
      if (second !== null && second > 59)
        throw new DateTimeParseError(`Invalid value for SecondOfMinute (valid values 0 - 59): ${second}`);
    } catch (e) {
      throw new DateTimeParseError(`Text '${s}' could not be parsed: ${(e as Error).message}`);
    }
    const f = frac.replace(/0+$/, '');
    const nanos = f ? '.' + (f.length <= 3 ? f.padEnd(3, '0') : f.length <= 6 ? f.padEnd(6, '0') : f.padEnd(9, '0')) : '';
    time = `T${pad(hour)}:${pad(minute)}${second !== null || nanos ? ':' + pad(second ?? 0) : ''}${nanos}`;
    return `${fmtYear(year)}-${pad(month)}-${pad(day)}${time}`;
  }
  if (i < s.length) throw new DateTimeParseError(`Text '${s}' could not be parsed, unparsed text found at index ${i}`);
  try {
    if (mode === 'patternDate') {
      if (year < 1) throw new DateTimeParseError(`Invalid value for YearOfEra (valid values 1 - 999999999/1000000000): ${year}`);
      if (month < 1 || month > 12) throw new DateTimeParseError(`Invalid value for MonthOfYear (valid values 1 - 12): ${month}`);
      if (day < 1 || day > 31) throw new DateTimeParseError(`Invalid value for DayOfMonth (valid values 1 - 28/31): ${day}`);
      // ResolverStyle.SMART: day-of-month beyond the month length becomes the last valid day
      day = Math.min(day, monthLength(month, year));
    } else {
      checkDate(year, month, day);
    }
  } catch (e) {
    throw new DateTimeParseError(`Text '${s}' could not be parsed: ${(e as Error).message}`);
  }
  return `${fmtYear(year)}-${pad(month)}-${pad(day)}`;
}

/** LocalDate.ofEpochDay */
function ofEpochDay(n: number): string {
  const d = new Date(n * 86_400_000);
  return `${fmtYear(d.getUTCFullYear())}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

// ---------------------------------------------------------------- binder

export const MISSING = Symbol('missing');

export class JacksonBinder {
  constructor(
    private readonly p: JsonParser,
    /** true = bare `new ObjectMapper()` (FAIL_ON_UNKNOWN_PROPERTIES), false = Spring Boot's mapper */
    private readonly failOnUnknown: boolean,
  ) {}

  private mismatch(msg: string, loc = this.p.tokenLocation()): JacksonError {
    return new JacksonError(msg, loc);
  }
  private unexpectedToken(type: JType): JacksonError {
    return this.mismatch(`Cannot deserialize value of type ${typeDesc(type)} from ${shapeForToken(this.p.token!)} (token \`JsonToken.${this.p.token}\`)`);
  }
  private weirdString(type: JType, value: string, msg: string): JacksonError {
    return this.mismatch(`Cannot deserialize value of type ${typeDesc(type)} from String "${value}": ${msg}`);
  }

  /** ObjectMapper.readValue(content, Bean.class) */
  readRoot(type: JType): any {
    const t = this.p.nextToken();
    if (t === null) throw new JacksonError('No content to map due to end-of-input', this.p.currentLocation());
    return this.value(type);
  }

  /** deserialize the value at the current token */
  value(type: JType): any {
    const p = this.p;
    const t = p.token!;
    if (t === 'VALUE_NULL') return null;
    switch (type.kind) {
      case 'bean':
        return this.bean(type.bean);
      case 'list':
        return this.list(type);
      case 'string':
        return this.string(type);
      case 'int':
        return this.int(type);
      case 'boolean':
        return this.boolean(type);
      case 'decimal':
        return this.decimal(type);
      case 'uuid':
        return this.uuid(type);
      case 'stringList':
        return this.stringList(type);
      case 'enum':
        return this.enumValue(type);
      case 'localDate':
        return this.localDate(type);
      case 'localDateTime':
        return this.localDateTime(type);
    }
  }

  private string(type: JType): string {
    const p = this.p;
    switch (p.token) {
      case 'VALUE_STRING':
        return p.getText()!;
      case 'VALUE_NUMBER_INT':
      case 'VALUE_NUMBER_FLOAT':
      case 'VALUE_TRUE':
      case 'VALUE_FALSE':
        return p.rawText();
      default:
        throw this.unexpectedToken(type);
    }
  }

  private int(type: JType): number | null {
    const p = this.p;
    switch (p.token) {
      case 'VALUE_NUMBER_INT': {
        const n = Number(p.rawText());
        if (n < INT_MIN || n > INT_MAX) {
          throw new JacksonError(
            `Numeric value (${p.rawText()}) out of range of int (${INT_MIN} - ${INT_MAX})`,
            p.currentLocation(),
          );
        }
        return n;
      }
      case 'VALUE_NUMBER_FLOAT': {
        // ACCEPT_FLOAT_AS_INT (enabled by default) -> truncation
        const d = Number(p.rawText());
        if (d < INT_MIN || d > INT_MAX) {
          throw new JacksonError(
            `Numeric value (${p.rawText()}) out of range of int (${INT_MIN} - ${INT_MAX})`,
            p.currentLocation(),
          );
        }
        return Math.trunc(d) || 0;
      }
      case 'VALUE_STRING': {
        const raw = p.getText()!;
        const text = raw.trim();
        if (text === '' || text === 'null') return null;
        if (!/^[+-]?\d+$/.test(text)) throw this.weirdString(type, text, 'not a valid `java.lang.Integer` value');
        const n = Number(text);
        if (n < INT_MIN || n > INT_MAX) {
          if (text.replace(/^[+-]/, '').length > 18 && !/^[+-]?\d{1,18}$/.test(text)) {
            throw this.weirdString(type, text, 'not a valid `java.lang.Integer` value');
          }
          throw this.weirdString(
            type,
            text,
            `Overflow: numeric value (${text}) out of range of \`java.lang.Integer\` (${INT_MIN} -${INT_MAX})`,
          );
        }
        return n;
      }
      default:
        throw this.unexpectedToken(type);
    }
  }

  private boolean(type: JType): boolean | null {
    const p = this.p;
    switch (p.token) {
      case 'VALUE_TRUE':
        return true;
      case 'VALUE_FALSE':
        return false;
      case 'VALUE_NUMBER_INT':
        return p.rawText().replace(/^-/, '') !== '0';
      case 'VALUE_STRING': {
        const text = p.getText()!.trim();
        if (text === '' || text === 'null') return null;
        if (['true', 'True', 'TRUE'].includes(text)) return true;
        if (['false', 'False', 'FALSE'].includes(text)) return false;
        throw this.weirdString(type, text, 'only "true" or "false" recognized');
      }
      default:
        throw this.unexpectedToken(type);
    }
  }

  private decimal(type: JType): number | null {
    const p = this.p;
    switch (p.token) {
      case 'VALUE_NUMBER_INT':
      case 'VALUE_NUMBER_FLOAT':
        return Number(p.rawText());
      case 'VALUE_STRING': {
        const text = p.getText()!.trim();
        if (text === '' || text === 'null') return null;
        if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(text)) {
          throw this.weirdString(type, text, 'not a valid representation');
        }
        return Number(text);
      }
      default:
        throw this.unexpectedToken(type);
    }
  }

  private uuid(type: JType): string | null {
    const p = this.p;
    let text: string;
    switch (p.token) {
      case 'VALUE_STRING':
        text = p.getText()!;
        break;
      case 'VALUE_NUMBER_INT':
      case 'VALUE_NUMBER_FLOAT':
      case 'VALUE_TRUE':
      case 'VALUE_FALSE':
        text = p.rawText();
        break;
      default:
        throw this.unexpectedToken(type);
    }
    text = text.trim();
    if (text === '') return null;
    if (text.length !== 36) {
      throw this.weirdString(type, text, 'UUID has to be represented by standard 36-char representation');
    }
    for (const idx of [8, 13, 18, 23]) {
      if (text[idx] !== '-') {
        throw this.weirdString(type, text, 'UUID has to be represented by standard 36-char representation');
      }
    }
    for (let k = 0; k < 36; k++) {
      if ([8, 13, 18, 23].includes(k)) continue;
      const c = text[k];
      if (!/[0-9a-fA-F]/.test(c)) {
        throw this.weirdString(
          type,
          text,
          `Non-hex character '${c}' (value 0x${c.charCodeAt(0).toString(16)}), not valid for UUID String`,
        );
      }
    }
    return text.toLowerCase();
  }

  private stringList(type: JType): (string | null)[] | null {
    const p = this.p;
    if (p.token === 'START_ARRAY') {
      const out: (string | null)[] = [];
      try {
        for (;;) {
          const t = p.nextToken();
          if (t === 'END_ARRAY') break;
          if (t === 'VALUE_NULL') out.push(null);
          else out.push(this.string({ kind: 'string' }));
        }
      } catch (e) {
        if (e instanceof JacksonError) throw e.prependPath(`java.util.ArrayList[${out.length}]`);
        throw e;
      }
      return out;
    }
    if (p.token === 'VALUE_STRING') {
      const v = p.getText()!;
      if (v.trim() === '') {
        throw this.mismatch(
          'Cannot coerce empty String ("") to element of `java.util.ArrayList` (but could if coercion was enabled using `CoercionConfig`)',
        );
      }
      throw this.mismatch(
        `Cannot construct instance of \`java.util.ArrayList\` (although at least one Creator exists): no String-argument constructor/factory method to deserialize from String value ('${v}')`,
      );
    }
    throw this.unexpectedToken(type);
  }

  private list(type: Extract<JType, { kind: 'list' }>): any[] {
    const p = this.p;
    if (p.token !== 'START_ARRAY') throw this.unexpectedToken(type);
    const out: any[] = [];
    try {
      for (;;) {
        const t = p.nextToken();
        if (t === 'END_ARRAY') break;
        out.push(this.value(type.of));
      }
    } catch (e) {
      if (e instanceof JacksonError) throw e.prependPath(`java.util.ArrayList[${out.length}]`);
      throw e;
    }
    return out;
  }

  private enumValue(type: Extract<JType, { kind: 'enum' }>): string | null {
    const p = this.p;
    switch (p.token) {
      case 'VALUE_STRING': {
        const raw = p.getText()!;
        if (type.values.includes(raw)) return raw;
        const name = raw.trim();
        if (name === '') {
          throw this.mismatch(
            `Cannot coerce ${raw === '' ? 'empty String ("")' : 'blank String (all whitespace)'} to ${typeDesc(type)} value (but could if coercion was enabled using \`CoercionConfig\`)`,
          );
        }
        if (type.values.includes(name)) return name;
        if (/^[0-9]/.test(name) && !(name[0] === '0' && name.length > 1) && /^\d+$/.test(name)) {
          const idx = Number(name);
          if (idx < type.values.length) return type.values[idx];
        }
        throw this.weirdString(type, name, `not one of the values accepted for Enum class: [${type.keys.join(', ')}]`);
      }
      case 'VALUE_NUMBER_INT': {
        const idx = Number(p.rawText());
        if (idx < INT_MIN || idx > INT_MAX) {
          throw new JacksonError(
            `Numeric value (${p.rawText()}) out of range of int (${INT_MIN} - ${INT_MAX})`,
            p.currentLocation(),
          );
        }
        if (idx >= 0 && idx < type.values.length) return type.values[idx];
        throw this.mismatch(
          `Cannot deserialize value of type ${typeDesc(type)} from number ${idx}: index value outside legal index range [0..${type.values.length - 1}]`,
        );
      }
      default:
        throw this.unexpectedToken(type);
    }
  }

  private dateArray(type: JType, withTime: boolean): string | null {
    const p = this.p;
    const nums: number[] = [];
    let t = p.nextToken();
    if (t === 'END_ARRAY') return null;
    if (t !== 'VALUE_NUMBER_INT') {
      throw this.mismatch(`Unexpected token (${t}) within Array, expected VALUE_NUMBER_INT`);
    }
    while (t === 'VALUE_NUMBER_INT') {
      nums.push(Number(p.rawText()));
      t = p.nextToken();
    }
    if (t !== 'END_ARRAY' || nums.length < 3 || (!withTime && nums.length !== 3) || (withTime && nums.length < 5)) {
      throw this.mismatch(`Unexpected token (${t}), expected END_ARRAY: Expected array to end`);
    }
    const [y, m, d, hh, mm, ss, ns] = nums;
    try {
      checkDate(y, m, d);
    } catch (e) {
      throw new JacksonError((e as Error).message, p.tokenLocation());
    }
    const date = `${fmtYear(y)}-${pad(m)}-${pad(d)}`;
    if (!withTime) return date;
    const nano = ns ? '.' + String(ns).padStart(9, '0').replace(/0+$/, '') : '';
    return `${date}T${pad(hh)}:${pad(mm)}${ss !== undefined || nano ? ':' + pad(ss ?? 0) : ''}${nano}`;
  }

  private localDate(type: Extract<JType, { kind: 'localDate' }>): string | null {
    const p = this.p;
    switch (p.token) {
      case 'VALUE_STRING': {
        const s = p.getText()!.trim();
        if (s === '') return null;
        try {
          if (!type.pattern && s.length > 10 && s[10] === 'T') {
            const v = s.endsWith('Z') ? s.slice(0, -1) : s;
            return parseJavaTime(v, 'isoDateTime').slice(0, 10);
          }
          return parseJavaTime(s, type.pattern ? 'patternDate' : 'isoDate');
        } catch (e) {
          if (!(e instanceof DateTimeParseError)) throw e;
          throw this.mismatch(
            `Cannot deserialize value of type \`java.time.LocalDate\` from String "${s}": Failed to deserialize java.time.LocalDate: (java.time.format.DateTimeParseException) ${e.message}`,
          );
        }
      }
      case 'VALUE_NUMBER_INT':
        return ofEpochDay(Number(p.rawText()));
      case 'START_ARRAY':
        return this.dateArray(type, false);
      case 'START_OBJECT':
        throw this.unexpectedToken(type);
      default:
        throw this.mismatch('Expected array or string.');
    }
  }

  private localDateTime(type: JType): string | null {
    const p = this.p;
    switch (p.token) {
      case 'VALUE_STRING': {
        const s = p.getText()!.trim();
        if (s === '') return null;
        const v = s.length > 10 && s[10] === 'T' && s.endsWith('Z') ? s.slice(0, -1) : s;
        try {
          return parseJavaTime(v, 'isoDateTime');
        } catch (e) {
          if (!(e instanceof DateTimeParseError)) throw e;
          throw this.mismatch(
            `Cannot deserialize value of type \`java.time.LocalDateTime\` from String "${s}": Failed to deserialize java.time.LocalDateTime: (java.time.format.DateTimeParseException) ${e.message}`,
          );
        }
      }
      case 'VALUE_NUMBER_INT':
        throw this.mismatch(
          `raw timestamp (${p.rawText()}) not allowed for \`java.time.LocalDateTime\`: need additional information such as an offset or time-zone (see class Javadocs)`,
        );
      case 'START_ARRAY':
        return this.dateArray(type, true);
      case 'START_OBJECT':
        throw this.unexpectedToken(type);
      default:
        throw this.mismatch('Expected array or string.');
    }
  }

  /** BeanDeserializer: returns only the properties present in the JSON (missing ones keep the Java field initializer). */
  private bean(def: BeanDef): Record<string, any> {
    const p = this.p;
    const type: JType = { kind: 'bean', bean: def };
    switch (p.token) {
      case 'START_OBJECT':
        break;
      case 'VALUE_STRING': {
        const v = p.getText()!;
        if (v === '') {
          throw this.mismatch(
            `Cannot coerce empty String ("") to ${typeDesc(type)} value (but could if coercion was enabled using \`CoercionConfig\`)`,
          );
        }
        throw this.mismatch(
          `Cannot construct instance of ${typeDesc(type)} (although at least one Creator exists): no String-argument constructor/factory method to deserialize from String value ('${v}')`,
        );
      }
      case 'VALUE_NUMBER_INT': {
        const n = Number(p.rawText());
        const kind = n >= INT_MIN && n <= INT_MAX ? 'int/Int' : 'long/Long';
        throw this.mismatch(
          `Cannot construct instance of ${typeDesc(type)} (although at least one Creator exists): no ${kind}-argument constructor/factory method to deserialize from Number value (${p.rawText()})`,
        );
      }
      case 'VALUE_NUMBER_FLOAT':
        throw this.mismatch(
          `Cannot construct instance of ${typeDesc(type)} (although at least one Creator exists): no double/Double-argument constructor/factory method to deserialize from Number value (${javaDouble(Number(p.rawText()))})`,
        );
      case 'VALUE_TRUE':
      case 'VALUE_FALSE':
        throw this.mismatch(
          `Cannot construct instance of ${typeDesc(type)} (although at least one Creator exists): no boolean/Boolean-argument constructor/factory method to deserialize from boolean value (${p.token === 'VALUE_TRUE'})`,
        );
      default:
        throw this.unexpectedToken(type);
    }
    const out: Record<string, any> = {};
    for (;;) {
      const t = p.nextToken();
      if (t === 'END_OBJECT') return out;
      const name = p.fieldName!;
      p.nextToken(); // value token (already parsed with the name)
      const propType = Object.prototype.hasOwnProperty.call(def.props, name) ? def.props[name] : undefined;
      if (!propType) {
        if (this.failOnUnknown) {
          const known = def.knownOrder.map((k) => `"${k}"`).join(', ');
          throw new JacksonError(
            `Unrecognized field "${name}" (class ${def.cls}), not marked as ignorable (${def.knownOrder.length} known properties: ${known}])`,
            p.currentLocationForValue(),
          ).prependPath(`${def.cls}["${name}"]`);
        }
        p.skipChildren();
        continue;
      }
      try {
        out[name] = this.value(propType);
      } catch (e) {
        if (e instanceof JacksonError) throw e.prependPath(`${def.cls}["${name}"]`);
        throw e;
      }
    }
  }
}

/** Double.toString for the values we can meet here */
function javaDouble(d: number): string {
  if (Number.isInteger(d) && Math.abs(d) < 1e7) return d.toFixed(1);
  const s = String(d);
  if (/e/.test(s)) {
    const [m, e] = s.split('e');
    return `${m.includes('.') ? m : m + '.0'}E${e.replace('+', '')}`;
  }
  return s;
}

/** `new ObjectMapper().registerModule(new JavaTimeModule()).readValue(json, type)` */
export function readValueStrict(json: string, type: JType): any {
  return new JacksonBinder(new JsonParser(json), true).readRoot(type);
}

/** Spring Boot's ObjectMapper (FAIL_ON_UNKNOWN_PROPERTIES disabled) reading a request body. */
export function readValueLenient(json: string, type: JType): any {
  return new JacksonBinder(new JsonParser(json), false).readRoot(type);
}
