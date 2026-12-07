import { Page, PageRequest } from '../../../common/page';

/**
 * Spring Data's PageableExecutionUtils.getPage + PageImpl total adjustment: the count query only runs
 * when the content alone cannot tell the total.
 */
export async function springPage<T>(content: T[], pr: PageRequest, count: () => Promise<number>): Promise<Page<T>> {
  let total: number;
  if (pr.offset === 0) {
    total = pr.size > content.length ? content.length : await count();
  } else if (content.length !== 0 && pr.size > content.length) {
    total = pr.offset + content.length;
  } else {
    total = await count();
  }
  if (content.length > 0 && pr.offset + pr.size > total) total = pr.offset + content.length;
  return new Page(content, pr, total);
}

/** java.lang.String.hashCode() (UTF-16 code units, int overflow). */
export function javaStringHash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return h;
}

/**
 * Iteration order of the java.util.HashMap<String, V> built by Collectors.groupingBy (HashMap.computeIfAbsent),
 * given the keys in first-seen order:
 *  - buckets ascending by (hash ^ hash >>> 16) & (capacity - 1);
 *  - computeIfAbsent links a new node at the HEAD of its bin (resize splits keep relative order),
 *    so a bin lists its keys in reverse insertion order;
 *  - computeIfAbsent resizes BEFORE inserting, only when size > threshold (0.75 * capacity).
 * (Tree bins - 8+ colliding keys in one bin - are not modelled.)
 */
export function javaGroupingByValues<V>(insertion: Map<string, V>): V[] {
  let capacity = 16;
  for (let size = 0; size < insertion.size; size++) {
    if (size > capacity * 0.75) capacity *= 2;
  }
  const entries = [...insertion.entries()].map(([k, v], i) => {
    const h = javaStringHash(k);
    return { bucket: (h ^ (h >>> 16)) & (capacity - 1), i, v };
  });
  entries.sort((a, b) => a.bucket - b.bucket || b.i - a.i);
  return entries.map((e) => e.v);
}

/** java.lang.String.equalsIgnoreCase (per UTF-16 code unit). */
export function javaEqualsIgnoreCase(a: string, b: string | null): boolean {
  if (b == null || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const c1 = a[i];
    const c2 = b[i];
    if (c1 === c2) continue;
    const u1 = c1.toUpperCase();
    const u2 = c2.toUpperCase();
    if (u1 === u2) continue;
    if (u1.toLowerCase() === u2.toLowerCase()) continue;
    return false;
  }
  return true;
}

/** Java String.compareTo (UTF-16 code unit order). */
export const javaCompare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

interface PgDriverError {
  code?: string;
  message?: string;
  detail?: string;
  hint?: string;
  position?: string;
  where?: string;
}

function extractBetween(message: string, start: string, end: string): string | null {
  const i = message.indexOf(start);
  if (i < 0) return null;
  const from = i + start.length;
  const j = message.indexOf(end, from);
  return j < 0 ? null : message.slice(from, j);
}

/** Hibernate 6 PostgreSQLDialect ViolatedConstraintNameExtractor. */
function constraintName(code: string, message: string): string | null {
  switch (code) {
    case '23514':
      return extractBetween(message, 'violates check constraint "', '"');
    case '23505':
      return extractBetween(message, 'violates unique constraint "', '"');
    case '23503':
      return extractBetween(message, 'violates foreign key constraint "', '"');
    case '23502':
      return extractBetween(message, 'null value in column "', '" violates not-null constraint');
    case '23P01':
      return extractBetween(message, 'violates exclusion constraint "', '"');
    default:
      return null;
  }
}

/**
 * Message of the DataIntegrityViolationException Spring raises when a Hibernate statement fails
 * (flush at commit), e.g.
 *   could not execute statement [ERROR: ...\n  Detail: ...] [insert into ...]; SQL [insert into ...]; constraint [...]
 * `hibernateSql` is the statement text Hibernate would have logged. Non-DB errors are returned unchanged.
 */
export function hibernateStatementError(e: unknown, hibernateSql: string): unknown {
  const d = ((e as { driverError?: PgDriverError })?.driverError ?? null) as PgDriverError | null;
  if (!d || typeof d.code !== 'string') return e;
  let psql = `ERROR: ${d.message}`;
  if (d.detail) psql += `\n  Detail: ${d.detail}`;
  if (d.hint) psql += `\n  Hint: ${d.hint}`;
  if (d.position) psql += `\n  Position: ${d.position}`;
  if (d.where) psql += `\n  Where: ${d.where}`;
  let msg = `could not execute statement [${psql}] [${hibernateSql}]; SQL [${hibernateSql}]`;
  if (d.code.startsWith('23')) msg += `; constraint [${constraintName(d.code, psql)}]`;
  return new Error(msg, { cause: e }); // cause: lets clientMessage() mask it (OWASP A10-11)
}

/** Helpful NullPointerException messages (JDK 21) for the null cases reachable in this group. */
export const npe = (message: string) => new Error(message);

/** java.lang.IllegalArgumentException (controllers catch it separately). */
export class IllegalArgumentError extends Error {}

/** java.util.NoSuchElementException */
export class NoSuchElementError extends Error {}
