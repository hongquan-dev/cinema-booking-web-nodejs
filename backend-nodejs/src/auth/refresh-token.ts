import { createHash, timingSafeEqual } from 'node:crypto';
import type { CookieOptions, Request, Response } from 'express';
import { parseCorsOrigins } from '../common/http-security';
import { appConfig } from '../config';

/*
 * OWASP A04-1/A04-2/A07-7 (deviates from Java, which returned the refresh token in the JSON body and stored it
 * verbatim in users.refresh_token):
 * - the refresh token only travels in an HttpOnly cookie restricted to /api/auth (JS cannot read it, XSS cannot steal it);
 * - the DB only keeps its SHA-256 (the token is a random-enough signed JWT, a slow hash is not needed);
 * - CSRF: SameSite=Strict (or Lax) + Path=/api/auth + an Origin check on /api/auth/refresh and /api/auth/logout
 *   (a browser always sends Origin on a cross-origin POST; a request without Origin is not a browser CSRF).
 */
export const REFRESH_COOKIE_NAME = 'refresh_token';
export const REFRESH_COOKIE_PATH = '/api/auth';

export type RefreshCookieSameSite = 'strict' | 'lax';

/** SHA-256 hex of a refresh token: what users.refresh_token_hash stores. */
export const hashToken = (token: string): string => createHash('sha256').update(token, 'utf8').digest('hex');

/** Constant-time comparison of two hex hashes (null never matches). */
export function sameHash(a: string | null | undefined, b: string | null | undefined): boolean {
  if (a == null || b == null || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

/** REFRESH_COOKIE_SAMESITE: strict (default) or lax; none is refused (it would need a CSRF token). */
export function parseSameSite(raw: string | undefined): RefreshCookieSameSite {
  const v = (raw ?? '').trim().toLowerCase();
  if (v === '') return 'strict';
  if (v !== 'strict' && v !== 'lax') throw new Error(`Invalid REFRESH_COOKIE_SAMESITE "${raw}": expected strict or lax`);
  return v;
}

export function refreshCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: appConfig.refreshCookieSecure,
    sameSite: parseSameSite(appConfig.refreshCookieSameSite),
    path: REFRESH_COOKIE_PATH,
  };
}

/** maxAgeMs follows the token expiry so a non-rememberMe session cookie does not outlive its token. */
export function setRefreshCookie(res: Response, token: string, maxAgeMs: number): void {
  res.cookie(REFRESH_COOKIE_NAME, token, { ...refreshCookieOptions(), maxAge: Math.max(0, maxAgeMs) });
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, refreshCookieOptions());
}

/** Value of one cookie from the Cookie header (no cookie-parser dependency). */
export function readCookie(header: string | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0 || part.slice(0, i).trim() !== name) continue;
    const raw = part.slice(i + 1).trim().replace(/^"(.*)"$/, '$1');
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return null;
}

export function readRefreshCookie(req: Request): string | null {
  return readCookie(req.headers.cookie, REFRESH_COOKIE_NAME);
}

/** CSRF defence in depth: a present Origin header must be one of CORS_ORIGINS. */
export function isAllowedOrigin(req: Request): boolean {
  const origin = req.headers.origin;
  if (origin == null || origin === '') return true;
  return parseCorsOrigins(appConfig.corsOrigins).includes(origin);
}
