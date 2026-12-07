import { Body, Controller, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { isAllowedOrigin } from '../../auth/refresh-token';
import { ResponseEntity } from '../../common/response-entity';
import { escapeControl, securityLog } from '../../common/security-log';

/** Route + body limit, also used by main.ts (dedicated 8kb parser) and rate-limit.ts (10/min per IP). */
export const CLIENT_ERROR_PATH = '/api/client-errors';
/** Options of the dedicated body parser (main.ts): 8kb max, text/plain accepted for navigator.sendBeacon. */
export const CLIENT_ERROR_PARSER_OPTIONS = { limit: '8kb', type: ['application/json', 'text/plain'] };

/** Accepted fields and their maximum length; anything else in the body is dropped. */
const MAX_LENGTH = {
  message: 500,
  stack: 4000,
  url: 500,
  component: 200,
  userAgent: 300,
} as const;
type ClientErrorField = keyof typeof MAX_LENGTH;
export type ClientErrorReport = Partial<Record<ClientErrorField, string>>;

function cut(s: string, max: number): string {
  return s.length > max ? s.slice(0, max) + '...' : s;
}

/** Path only: query string and fragment (tokens, e-mails, VNPay parameters...) are dropped. */
export function pathOnly(raw: string): string {
  const noQuery = raw.split(/[?#]/)[0];
  try {
    return new URL(noQuery, 'http://client.invalid').pathname;
  } catch {
    return noQuery;
  }
}

/**
 * Whitelist {message, stack, url, component, userAgent}: string values only, cut to their maximum length,
 * CR/LF/control characters escaped (no forged log lines), url reduced to its path.
 */
export function sanitizeClientError(body: unknown): ClientErrorReport {
  const out: ClientErrorReport = {};
  if (body == null || typeof body !== 'object' || Array.isArray(body)) return out;
  const src = body as Record<string, unknown>;
  for (const field of Object.keys(MAX_LENGTH) as ClientErrorField[]) {
    const v = src[field];
    if (typeof v !== 'string' || v.length === 0) continue;
    const value = field === 'url' ? pathOnly(v.slice(0, 2048)) : v;
    out[field] = cut(escapeControl(value), MAX_LENGTH[field]);
  }
  return out;
}

/**
 * OWASP A09-8 (NOT IN JAVA): public sink for errors caught by the frontend (window.onerror, React error boundary).
 * Logged as CLIENT_ERROR (security-log), never stored in the database; always 204 so it cannot be used to probe.
 * Rate limited per IP (rate-limit.ts), body <= 8kb (main.ts).
 * A present Origin header that is not one of CORS_ORIGINS (another site posting cross-origin, e.g. to flood the
 * logs) is ignored: still 204, nothing logged. No Origin (same-origin sendBeacon, curl) is accepted.
 */
@Controller('api/client-errors')
export class ClientErrorsController {
  @Post()
  report(@Body() body: unknown, @Req() req?: Request) {
    if (req != null && !isAllowedOrigin(req)) return ResponseEntity.status(204);
    const report = sanitizeClientError(body);
    if (Object.keys(report).length > 0) {
      securityLog('CLIENT_ERROR', { level: 'WARN', ...report }, { maxString: MAX_LENGTH.stack + 3 });
    }
    return ResponseEntity.status(204);
  }
}
