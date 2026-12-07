import { QueryFailedError } from 'typeorm';

/**
 * Reproduces the messages of the exceptions Spring/Hibernate throw when a statement fails while the
 * persistence context is flushed (normally at commit, i.e. AFTER the service method returned, so the
 * services' own try/catch blocks never see them):
 *
 *   could not execute statement [ERROR: <pg message>\n  Detail: <detail>] [<sql>]; SQL [<sql>]; constraint [<name>]
 *
 * (verified against the running Java backend). The SQL text is the one Hibernate 6 generates:
 * columns sorted by attribute name, id last for inserts.
 */

const COLUMNS: Record<string, string[]> = {
  cinemas: ['address', 'created_at', 'name', 'phone_number', 'updated_at'],
  rooms: ['cinema_id', 'cols_count', 'created_at', 'name', 'room_type', 'rows_count', 'total_seats', 'updated_at'],
  seats: [
    'col_index',
    'color_code',
    'created_at',
    'extra_price',
    'is_active',
    'room_id',
    'row_index',
    'seat_number',
    'seat_type',
    'updated_at',
  ],
  movies: [
    'age_rating',
    'created_at',
    'description',
    'duration',
    'movie_name',
    'poster_url',
    'release_date',
    'selected_actors',
    'selected_countries',
    'selected_directors',
    'selected_formats',
    'selected_genres',
    'selected_languages',
    'updated_at',
  ],
  posts: ['category', 'content', 'created_at', 'description', 'status', 'thumbnail_url', 'title', 'updated_at'],
  movie_show_dates: ['show_date'],
};

export type DbOp = 'insert' | 'update' | 'delete';

export function hibernateSql(op: DbOp, table: string): string {
  const cols = COLUMNS[table];
  switch (op) {
    case 'insert':
      return `insert into ${table} (${[...cols, 'id'].join(',')}) values (${[...cols, 'id'].map(() => '?').join(',')})`;
    case 'update':
      return `update ${table} set ${cols.map((c) => `${c}=?`).join(',')} where id=?`;
    case 'delete':
      return `delete from ${table} where id=?`;
  }
}

/** PSQLException.getMessage() (ServerErrorMessage.toString() with logServerErrorDetail=true) */
function psqlMessage(e: any): string {
  let msg = '';
  if (e.severity) msg += `${e.severity}: `;
  msg += e.message ?? '';
  if (e.detail) msg += `\n  Detail: ${e.detail}`;
  if (e.hint) msg += `\n  Hint: ${e.hint}`;
  if (e.position) msg += `\n  Position: ${e.position}`;
  if (e.where) msg += `\n  Where: ${e.where}`;
  return msg;
}

/** Hibernate's TemplatedViolatedConstraintNameExtractor for PostgreSQL (quirks included). */
function extractUsingTemplate(start: string, end: string, message: string): string | null {
  const i = message.indexOf(start);
  if (i < 0) return null;
  const from = i + start.length;
  const j = message.indexOf(end, from);
  if (j < 0) return null;
  return message.substring(from, j);
}

function constraintName(code: string, message: string): string | null {
  switch (code) {
    case '23514':
      return extractUsingTemplate('violates check constraint "', '"', message);
    case '23505':
      return extractUsingTemplate('violates unique constraint "', '"', message);
    case '23503':
      return extractUsingTemplate('violates foreign key constraint "', '"', message);
    case '23502':
      // JAVA-PARITY: Hibernate's template ends at '" violates not-null constraint', so with PostgreSQL >= 13
      // messages the "constraint" becomes `name" of relation "rooms` (verified on the Java backend).
      return extractUsingTemplate('null value in column "', '" violates not-null constraint', message);
    default:
      return null;
  }
}

/**
 * Converts a failed statement into the message of the Spring DataAccessException that
 * Java would raise for it. Returns null when `err` is not a database error.
 */
export function springDbErrorMessage(err: unknown, sql: string): string | null {
  if (!(err instanceof QueryFailedError)) return null;
  const pg: any = (err as any).driverError ?? err;
  const sqlMessage = psqlMessage(pg);
  const base = `could not execute statement [${sqlMessage}] [${sql}]; SQL [${sql}]`;
  const code: string = pg.code ?? '';
  if (code.startsWith('23')) {
    // ConstraintViolationException -> DataIntegrityViolationException
    return `${base}; constraint [${constraintName(code, sqlMessage)}]`;
  }
  // DataException (22xxx) -> DataIntegrityViolationException without constraint; other errors keep the same prefix
  return base;
}

/** Runs a flush statement and rethrows database failures with the Spring/Hibernate message. */
export async function flush<T>(op: DbOp, table: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    const msg = springDbErrorMessage(e, hibernateSql(op, table));
    if (msg !== null) throw new Error(msg, { cause: e }); // cause: lets clientMessage() mask it (OWASP A10-11)
    throw e;
  }
}
