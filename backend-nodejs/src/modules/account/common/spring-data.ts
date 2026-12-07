import { IsNull, QueryFailedError } from 'typeorm';
import { Page, PageRequest } from '../../../common/page';

/** Spring Data derived queries bind a null argument as `IS NULL` (TypeORM would drop the condition). */
export const eqOrNull = <T>(v: T | null | undefined) => (v == null ? IsNull() : v);

/** PageableUtils.getOffsetAsInteger: Spring Data refuses offsets above Integer.MAX_VALUE. */
export function offsetOf(pr: PageRequest): number {
  const offset = pr.offset;
  if (offset > 2147483647) throw new Error(`Page offset exceeds Integer.MAX_VALUE (2147483647)`);
  return offset;
}

/**
 * PageableExecutionUtils.getPage + PageImpl total adjustment (Spring Data 3.4):
 * the count query only runs when it cannot be inferred from the page content.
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
  // PageImpl constructor
  if (content.length > 0 && pr.offset + pr.size > total) total = pr.offset + content.length;
  return new Page(content, pr, total);
}

/** Hibernate SQL strings, used in translated DataIntegrityViolationException messages. */
export const HIBERNATE_SQL = {
  insertUser:
    'insert into users (address,avatar,created_at,email,full_name,is_verified,password,phone_number,refresh_token,role,updated_at,username,id) values (?,?,?,?,?,?,?,?,?,?,?,?,?)',
  updateUser:
    'update users set address=?,avatar=?,created_at=?,email=?,full_name=?,is_verified=?,password=?,phone_number=?,refresh_token=?,role=?,updated_at=?,username=? where id=?',
  insertTicket:
    'insert into tickets (created_at,final_price,order_code,seat_id,showtime_id,status,updated_at,user_id,id) values (?,?,?,?,?,?,?,?,?)',
  updateTicket:
    'update tickets set final_price=?,order_code=?,seat_id=?,showtime_id=?,status=?,updated_at=?,user_id=? where id=?',
  insertVerificationToken: 'insert into verification_tokens (expiry_date,token,user_id,id) values (?,?,?,?)',
};

function extractBetween(msg: string, start: string, end: string): string | null {
  const i = msg.indexOf(start);
  if (i < 0) return null;
  const from = i + start.length;
  const j = msg.indexOf(end, from);
  return j < 0 ? null : msg.substring(from, j);
}

/**
 * Turns a PostgreSQL error raised by a TypeORM write into the message Spring's
 * DataIntegrityViolationException has in the Java app, e.g.
 * `could not execute statement [ERROR: null value in column "username" of relation "users" violates
 * not-null constraint\n  Detail: Failing row contains (...).] [insert into users ...]; SQL [insert into users ...];
 * constraint [username" of relation "users]`.
 * Other errors are returned unchanged.
 */
export function translateSqlError(e: unknown, sql: string): unknown {
  if (!(e instanceof QueryFailedError)) return e;
  const d = (e as any).driverError ?? {};
  const code: string | undefined = d.code;
  if (!code || !(code.startsWith('23') || code.startsWith('22'))) return e;
  let pgMsg = `${d.severity ?? 'ERROR'}: ${d.message ?? e.message}`;
  if (d.detail) pgMsg += `\n  Detail: ${d.detail}`;
  if (d.hint) pgMsg += `\n  Hint: ${d.hint}`;
  if (d.position) pgMsg += `\n  Position: ${d.position}`;
  if (d.where) pgMsg += `\n  Where: ${d.where}`;
  const base = `could not execute statement [${pgMsg}] [${sql}]`;
  if (code.startsWith('22')) return new Error(`${base}; SQL [${sql}]`, { cause: e }); // DataException
  let constraint: string | null;
  if (code === '23502') constraint = extractBetween(pgMsg, 'column "', '" violates not-null');
  else constraint = extractBetween(pgMsg, 'constraint "', '"');
  return new Error(`${base}; SQL [${sql}]; constraint [${constraint}]`, { cause: e }); // cause: see clientMessage()
}
