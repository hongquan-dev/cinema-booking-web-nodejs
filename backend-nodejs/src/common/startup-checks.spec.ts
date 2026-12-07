import { randomBytes } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  applyHttpServerTimeouts,
  assertDbUsername,
  assertJwtSecret,
  buildHttpServerTimeouts,
  DEFAULT_REQUEST_TIMEOUT_MS,
  JWT_SECRET_MIN_BYTES,
} from './startup-checks';

describe('assertJwtSecret: fail fast on a weak JWT_SECRET (OWASP A04-3)', () => {
  it('accepts a random secret such as `openssl rand -base64 48`', () => {
    expect(() => assertJwtSecret(randomBytes(48).toString('base64'))).not.toThrow();
    expect(() => assertJwtSecret(randomBytes(JWT_SECRET_MIN_BYTES).toString('hex'))).not.toThrow();
  });

  it.each([undefined, '', '   '])('rejects a missing secret (%j)', (secret) => {
    expect(() => assertJwtSecret(secret)).toThrow(/JWT_SECRET is not set.*openssl rand -base64 48/);
  });

  it('rejects a secret shorter than 32 bytes', () => {
    const short = randomBytes(31).toString('hex').slice(0, 31);
    expect(() => assertJwtSecret(short)).toThrow(/too short \(31 bytes.*openssl rand -base64 48/);
  });

  it('counts UTF-8 bytes, not characters', () => {
    expect(() => assertJwtSecret('ặ'.repeat(10) + 'abcdefgh')).not.toThrow(/too short/);
  });

  it.each([
    'your-very-secure-secret-key-that-is-at-least-32-characters-long-2026',
    'CHANGEME-generate-with-openssl-rand-base64-48',
    'please-change-me-0123456789abcdefghijklmnop',
    'my_super_secret_key_0123456789abcdefghijklm',
    'Placeholder0123456789abcdefghijklmnopqrstuv',
  ])('rejects the sample/placeholder value %j', (secret) => {
    expect(() => assertJwtSecret(secret)).toThrow(/placeholder.*openssl rand -base64 48/);
  });

  it('rejects a long but low-entropy secret', () => {
    expect(() => assertJwtSecret('a'.repeat(64))).toThrow(/distinct characters/);
  });

  it('never echoes the secret in the error message', () => {
    const secret = 'your-own-secret-value-0123456789abcdefghijkl';
    expect(() => assertJwtSecret(secret)).toThrow();
    try {
      assertJwtSecret(secret);
    } catch (e) {
      expect((e as Error).message).not.toContain(secret);
    }
  });

  it('the JWT_SECRET shipped in .env.example is refused as is', () => {
    const example = readFileSync(join(__dirname, '..', '..', '.env.example'), 'utf8');
    const value = /^JWT_SECRET=(.*)$/m.exec(example)?.[1];
    expect(value).toBeDefined();
    expect(() => assertJwtSecret(value)).toThrow(/placeholder/);
  });
});

describe('buildHttpServerTimeouts (OWASP A10-B2)', () => {
  it('defaults to 30000 / 20000 / 5000 with headersTimeout > keepAliveTimeout', () => {
    for (const raw of [undefined, '', '  ']) {
      expect(buildHttpServerTimeouts(raw)).toEqual({ requestTimeout: DEFAULT_REQUEST_TIMEOUT_MS, headersTimeout: 20000, keepAliveTimeout: 5000 });
    }
  });

  it('reads HTTP_REQUEST_TIMEOUT_MS and keeps headersTimeout <= requestTimeout and > keepAliveTimeout', () => {
    expect(buildHttpServerTimeouts('60000')).toEqual({ requestTimeout: 60000, headersTimeout: 20000, keepAliveTimeout: 5000 });
    const t = buildHttpServerTimeouts('10000');
    expect(t).toEqual({ requestTimeout: 10000, headersTimeout: 10000, keepAliveTimeout: 5000 });
    expect(t.headersTimeout).toBeGreaterThan(t.keepAliveTimeout);
  });

  it.each(['abc', '-1', '0', '9999', '600001', '1e5', '30000ms'])('rejects HTTP_REQUEST_TIMEOUT_MS=%j', (raw) => {
    expect(() => buildHttpServerTimeouts(raw)).toThrow(/Invalid HTTP_REQUEST_TIMEOUT_MS/);
  });

  it('applyHttpServerTimeouts sets the three properties on the server', () => {
    const server: Record<string, number> = { requestTimeout: 300000, headersTimeout: 60000, keepAliveTimeout: 5000 };
    applyHttpServerTimeouts(server, buildHttpServerTimeouts('45000'));
    expect(server).toEqual({ requestTimeout: 45000, headersTimeout: 20000, keepAliveTimeout: 5000 });
  });
});

describe('assertDbUsername: no postgres superuser in production (OWASP A02-9)', () => {
  it('refuses postgres (any case / spaces) and an empty user when NODE_ENV=production', () => {
    for (const u of ['postgres', ' Postgres ', '', undefined]) {
      expect(() => assertDbUsername(u, 'production', undefined)).toThrow(/least-privilege/);
    }
  });

  it('accepts the application role in production', () => {
    expect(() => assertDbUsername('cinema_app', 'production', undefined)).not.toThrow();
  });

  it('DB_ALLOW_SUPERUSER=true is the only override; other values do not disable the check', () => {
    expect(() => assertDbUsername('postgres', 'production', 'true')).not.toThrow();
    expect(() => assertDbUsername('postgres', 'production', ' TRUE ')).not.toThrow();
    for (const v of ['false', '1', 'yes', '']) {
      expect(() => assertDbUsername('postgres', 'production', v)).toThrow();
    }
  });

  it('does not check outside production (local dev runs as postgres)', () => {
    expect(() => assertDbUsername('postgres', 'development', undefined)).not.toThrow();
    expect(() => assertDbUsername('postgres', undefined, undefined)).not.toThrow();
  });

  it('.env.example uses the least-privilege role', () => {
    const example = readFileSync(join(__dirname, '..', '..', '.env.example'), 'utf8');
    const user = /^DB_USERNAME=(.*)$/m.exec(example)?.[1];
    expect(user).toBe('cinema_app');
    expect(() => assertDbUsername(user, 'production', /^DB_ALLOW_SUPERUSER=(.*)$/m.exec(example)?.[1])).not.toThrow();
  });
});

describe('scripts/db/create-app-role.sql (OWASP A02-9)', () => {
  const sql = readFileSync(join(__dirname, '..', '..', 'scripts', 'db', 'create-app-role.sql'), 'utf8');
  const code = sql
    .split('\n')
    .map((l) => l.replace(/--.*$/, ''))
    .join('\n');
  const entityDir = join(__dirname, '..', 'entities');
  const tables = readdirSync(entityDir)
    .filter((f) => f.endsWith('.entity.ts'))
    .map((f) => /@Entity\(\{\s*name:\s*'([a-z_]+)'/.exec(readFileSync(join(entityDir, f), 'utf8'))?.[1])
    .filter((t): t is string => !!t);

  it('grants DML on every entity table except audit_logs, which is INSERT-only', () => {
    expect(tables.length).toBeGreaterThanOrEqual(14);
    const dml = /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE([^;]+)TO cinema_app;/.exec(code)?.[1] ?? '';
    const granted = dml.split(',').map((t) => t.trim());
    for (const t of tables.filter((t) => t !== 'audit_logs')) expect(granted).toContain(t);
    expect(granted).not.toContain('audit_logs');
    expect(code).toMatch(/GRANT INSERT ON TABLE audit_logs TO cinema_app;/);
    expect(code).toMatch(/GRANT SELECT \(id\) ON TABLE audit_logs TO cinema_app;/);
    expect(code).not.toMatch(/GRANT[^;]*(UPDATE|DELETE|TRUNCATE)[^;]*audit_logs/);
  });

  it('never gives DDL, ownership or administrative attributes', () => {
    expect(code).not.toMatch(/\bGRANT\s+ALL\b/i);
    expect(code).not.toMatch(/\bGRANT\s+CREATE\b/i);
    expect(code).not.toMatch(/GRANT[^;]*\b(TRUNCATE|REFERENCES|TRIGGER)\b/i);
    expect(code).not.toMatch(/OWNER TO cinema_app/i);
    expect(code).not.toMatch(/GRANT\s+(postgres|pg_\w+)\s+TO\s+cinema_app/i);
    expect(code).not.toMatch(/(^|\s)(SUPERUSER|CREATEDB|CREATEROLE|REPLICATION|BYPASSRLS)\b/);
    expect(code).toMatch(/NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS/);
  });

  it('takes the password from the psql variable, never from the file', () => {
    expect(code).toMatch(/PASSWORD :'app_password'/);
    expect(code).not.toMatch(/PASSWORD\s+'[^']*'/);
  });
});
