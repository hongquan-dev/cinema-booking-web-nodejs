import { QueryFailedError, EntityNotFoundError } from 'typeorm';
import {
  clientMessage,
  DATA_CONFLICT_MESSAGE,
  INVALID_REQUEST_MESSAGE,
  isDatabaseError,
  wrapError,
} from './errors';
import { safeClientErrorBody } from './response-entity';
import { setSecurityLogSink } from './security-log';

function pgError(code: string, message: string) {
  return Object.assign(new Error(message), { code, severity: 'ERROR', routine: 'x' });
}

describe('clientMessage (OWASP A10-11)', () => {
  let lines: string[];
  let prev: ReturnType<typeof setSecurityLogSink>;
  beforeEach(() => {
    lines = [];
    prev = setSecurityLogSink((l) => lines.push(l));
  });
  afterEach(() => setSecurityLogSink(prev));

  it('keeps business messages', () => {
    expect(clientMessage(new Error('Email already exists in the system'))).toBe('Email already exists in the system');
    expect(clientMessage(new Error(''))).toBeNull();
    expect(clientMessage(new Error('Cloudinary upload timed out after 10000 ms'))).toBe('Cloudinary upload timed out after 10000 ms');
    expect(lines).toEqual([]);
  });

  it('masks a QueryFailedError and logs the details', () => {
    const db = new QueryFailedError('select * from users where x', [], pgError('42703', 'column "x" does not exist'));
    expect(isDatabaseError(db)).toBe(true);
    expect(clientMessage(db)).toBe(INVALID_REQUEST_MESSAGE);
    const rec = JSON.parse(lines[0]);
    expect(rec).toEqual(expect.objectContaining({ event: 'DB_ERROR_MASKED', sqlState: '42703' }));
    expect(rec.error).toContain('column "x"');
  });

  it('answers "Data conflict" for a unique violation (23505)', () => {
    const dup = new QueryFailedError('insert', [], pgError('23505', 'duplicate key value violates unique constraint "uk"'));
    expect(clientMessage(dup)).toBe(DATA_CONFLICT_MESSAGE);
  });

  it('masks errors whose cause chain holds a database error', () => {
    const db = new EntityNotFoundError('User', { id: 1 });
    const wrapped = new Error('System error while saving cinema: boom', { cause: new Error('mid', { cause: db }) });
    expect(clientMessage(wrapped)).toBe(INVALID_REQUEST_MESSAGE);
    expect(clientMessage(new Error('x', { cause: pgError('08006', 'connection failure') }))).toBe(INVALID_REQUEST_MESSAGE);
  });

  it('masks messages that look like SQL/driver details even without cause', () => {
    for (const m of [
      'could not execute statement [ERROR: ...] [insert into rooms ...]; SQL [insert into rooms ...]',
      'relation "users" does not exist',
      'syntax error at or near "FROM"',
      'connect ECONNREFUSED 127.0.0.1:5432',
    ]) {
      expect(clientMessage(new Error('Error: ' + m))).toBe(INVALID_REQUEST_MESSAGE);
    }
  });

  it('uses the given extractor for non-database errors', () => {
    expect(clientMessage(new Error('x'), () => 'from extractor')).toBe('from extractor');
  });

  it('wrapError keeps the cause and drops database details from the message', () => {
    const db = new QueryFailedError('select', [], pgError('42P01', 'relation "rooms" does not exist'));
    const w = wrapError('Database error while retrieving rooms: ', db);
    expect(w.message).toBe('Database error while retrieving rooms: database error');
    expect(w.cause).toBe(db);
    expect(clientMessage(w)).toBe(INVALID_REQUEST_MESSAGE);
    expect(wrapError('Image upload failed: ', new Error('bad file')).message).toBe('Image upload failed: bad file');
  });

  it('safeClientErrorBody masks a 4xx body that still carries SQL details', () => {
    expect(safeClientErrorBody({ message: 'Error: duplicate key value violates unique constraint "x"', data: null })).toEqual({
      message: INVALID_REQUEST_MESSAGE,
      data: null,
    });
    expect(safeClientErrorBody('could not execute statement [..]')).toBe(INVALID_REQUEST_MESSAGE);
    expect(safeClientErrorBody({ message: 'Room name is required' })).toEqual({ message: 'Room name is required' });
  });
});
