/**
 * Pure checks run by bootstrap() (main.ts) before the server listens.
 */
import { parseMfaKey } from '../auth/mfa';

/** OWASP A04-3: minimum JWT_SECRET size (HS256 key = 256 bits). */
export const JWT_SECRET_MIN_BYTES = 32;

/** Fragments that only appear in sample / placeholder secrets (compared case-insensitively). */
const PLACEHOLDER_FRAGMENTS = [
  'changeme',
  'change-me',
  'change_me',
  'your-',
  'your_',
  'secret-key',
  'secret_key',
  'secretkey',
  'placeholder',
  'example',
  'replace-me',
  'replace_me',
  'generate-with',
  'dummy',
];

const HOW_TO_GENERATE = 'Generate one with: openssl rand -base64 48';

/**
 * OWASP A04-3: refuses to start with a missing, short or sample JWT_SECRET (anyone who knows the sample value
 * could forge an admin token). Throws an Error whose message never contains the secret itself.
 */
export function assertJwtSecret(secret: string | undefined): void {
  if (secret === undefined || secret.trim() === '') {
    throw new Error(`JWT_SECRET is not set. ${HOW_TO_GENERATE}`);
  }
  const bytes = Buffer.byteLength(secret, 'utf8');
  if (bytes < JWT_SECRET_MIN_BYTES) {
    throw new Error(`JWT_SECRET is too short (${bytes} bytes, at least ${JWT_SECRET_MIN_BYTES} required). ${HOW_TO_GENERATE}`);
  }
  const lower = secret.toLowerCase();
  if (PLACEHOLDER_FRAGMENTS.some((f) => lower.includes(f))) {
    throw new Error(`JWT_SECRET looks like a sample/placeholder value (e.g. from .env.example). ${HOW_TO_GENERATE}`);
  }
  if (new Set(secret).size < 8) {
    throw new Error(`JWT_SECRET has too few distinct characters to be random. ${HOW_TO_GENERATE}`);
  }
}

/** OWASP A10-B2: Node HTTP server timeouts (ms). */
export interface HttpServerTimeouts {
  /** whole request (headers + body) must arrive within this time, otherwise 408 */
  requestTimeout: number;
  /** headers must arrive within this time (slowloris); <= requestTimeout */
  headersTimeout: number;
  /** idle keep-alive socket lifetime; < headersTimeout */
  keepAliveTimeout: number;
}

export const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;
const MIN_REQUEST_TIMEOUT_MS = 10_000;
const MAX_REQUEST_TIMEOUT_MS = 600_000;
const HEADERS_TIMEOUT_MS = 20_000;
const KEEP_ALIVE_TIMEOUT_MS = 5_000;

/** HTTP_REQUEST_TIMEOUT_MS -> timeouts; unset = 30000; invalid / out of 10000..600000 fails at startup. */
export function buildHttpServerTimeouts(rawRequestTimeoutMs: string | undefined): HttpServerTimeouts {
  const v = (rawRequestTimeoutMs ?? '').trim();
  let requestTimeout = DEFAULT_REQUEST_TIMEOUT_MS;
  if (v !== '') {
    requestTimeout = /^\d+$/.test(v) ? Number(v) : NaN;
    if (!(requestTimeout >= MIN_REQUEST_TIMEOUT_MS && requestTimeout <= MAX_REQUEST_TIMEOUT_MS)) {
      throw new Error(
        `Invalid HTTP_REQUEST_TIMEOUT_MS "${rawRequestTimeoutMs}": expected an integer between ${MIN_REQUEST_TIMEOUT_MS} and ${MAX_REQUEST_TIMEOUT_MS}`,
      );
    }
  }
  const headersTimeout = Math.min(HEADERS_TIMEOUT_MS, requestTimeout);
  return { requestTimeout, headersTimeout, keepAliveTimeout: KEEP_ALIVE_TIMEOUT_MS };
}

/** Copies the timeouts onto a node:http(s) Server (read at check time by Node, so setting them before listen works). */
export function applyHttpServerTimeouts(server: Partial<HttpServerTimeouts>, t: HttpServerTimeouts): void {
  server.requestTimeout = t.requestTimeout;
  server.headersTimeout = t.headersTimeout;
  server.keepAliveTimeout = t.keepAliveTimeout;
}

/**
 * OWASP A09-7: ALERT_WEBHOOK_URL (optional, empty = disabled) must be an absolute http(s) URL, and https when
 * NODE_ENV=production (the webhook URL is itself a secret and alerts must not travel in clear text).
 * The error message never contains the URL.
 */
export function assertAlertWebhookUrl(raw: string | undefined, nodeEnv: string | undefined = process.env.NODE_ENV): void {
  const v = (raw ?? '').trim();
  if (v === '') return;
  let url: URL;
  try {
    url = new URL(v);
  } catch {
    throw new Error('Invalid ALERT_WEBHOOK_URL: expected an absolute https:// URL (or leave it empty to disable)');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('Invalid ALERT_WEBHOOK_URL: only https:// (or http:// outside production) is allowed');
  }
  if (nodeEnv === 'production' && url.protocol !== 'https:') {
    throw new Error('ALERT_WEBHOOK_URL must use https:// when NODE_ENV=production');
  }
}

/**
 * OWASP A07-9: MFA_ENCRYPTION_KEY is optional (unset = MFA unavailable, 503 when used), but a value that is not
 * exactly 32 bytes of base64 refuses to start; with ADMIN_MFA_REQUIRED=true the key is mandatory.
 */
export function assertMfaEncryptionKey(raw: string | undefined, adminMfaRequired = false): void {
  const key = parseMfaKey(raw);
  if (!key && adminMfaRequired) {
    throw new Error('ADMIN_MFA_REQUIRED=true needs MFA_ENCRYPTION_KEY. Generate one with: openssl rand -base64 32');
  }
}

/** OWASP A02-9: role names that must not be the application's DB login in production (superuser / owner). */
const PRIVILEGED_DB_USERS = ['postgres'];

/**
 * OWASP A02-9: in production the API must connect with the least-privilege role created by
 * scripts/db/create-app-role.sql (cinema_app: DML only, no DDL, no superuser), not with `postgres`.
 * DB_ALLOW_SUPERUSER=true is an explicit, logged-by-review escape hatch (e.g. a throwaway staging DB).
 * Outside NODE_ENV=production nothing is checked (local dev usually runs as postgres).
 */
export function assertDbUsername(
  username: string | undefined,
  nodeEnv: string | undefined = process.env.NODE_ENV,
  allowSuperuser: string | undefined = process.env.DB_ALLOW_SUPERUSER,
): void {
  if (nodeEnv !== 'production') return;
  if ((allowSuperuser ?? '').trim().toLowerCase() === 'true') return;
  const user = (username ?? '').trim().toLowerCase();
  if (user === '' || PRIVILEGED_DB_USERS.includes(user)) {
    throw new Error(
      'DB_USERNAME must be the least-privilege application role (e.g. cinema_app, see scripts/db/create-app-role.sql), ' +
        'not the postgres superuser, when NODE_ENV=production (set DB_ALLOW_SUPERUSER=true only to override on purpose)',
    );
  }
}
