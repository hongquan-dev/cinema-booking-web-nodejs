import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';
import type { HelmetOptions } from 'helmet';

/*
 * OWASP A02-1/A02-4/A02-5/A02-6: HTTP hardening applied in main.ts (security headers, CORS, body size)
 * and by the upload endpoints (multipart limits). Values come from env through appConfig; every builder
 * falls back to a safe default when the variable is missing or empty.
 */

/** Used when CORS_ORIGINS is unset: the Vite dev server only. */
export const DEFAULT_CORS_ORIGINS = 'http://localhost:5173';

/** Used when BODY_LIMIT is unset: JSON / urlencoded bodies of this API are a few KB at most. */
export const DEFAULT_BODY_LIMIT = '100kb';

/** The API only answers JSON: nothing may be loaded, framed or submitted from its responses. */
export const API_CSP_DIRECTIVES = {
  defaultSrc: ["'none'"],
  frameAncestors: ["'none'"],
  baseUri: ["'none'"],
  formAction: ["'none'"],
};

/** GET /api/admin/users/verify answers an HTML page with an inline <style> (and no script). */
export const VERIFY_PAGE_CSP =
  "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

/**
 * CORS_ORIGINS: comma-separated list of exact origins (scheme://host[:port]). '*', 'null', wildcards and
 * values with a path are refused at startup instead of silently opening the API.
 */
export function parseCorsOrigins(raw: string | undefined): string[] {
  const items = (raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  if (items.length === 0) return parseCorsOrigins(DEFAULT_CORS_ORIGINS);
  const origins = items.map((item) => {
    let url: URL | null = null;
    try {
      url = new URL(item);
    } catch {
      url = null;
    }
    const valid =
      url != null &&
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      url.username === '' &&
      url.password === '' &&
      url.pathname === '/' &&
      url.search === '' &&
      url.hash === '' &&
      !url.hostname.includes('*');
    if (!valid) throw new Error(`Invalid CORS_ORIGINS entry "${item}": expected an exact origin such as https://cinema.example`);
    return url!.origin;
  });
  return [...new Set(origins)];
}

/**
 * Deviates from Java (any http://localhost:* / 127.0.0.1:* with credentials): exact origins from env only.
 * OWASP A04-1: credentials are allowed (the refresh token is an HttpOnly cookie on /api/auth), which is safe
 * because parseCorsOrigins never lets '*' or a wildcard through.
 */
export function buildCorsOptions(origins: string[]): CorsOptions {
  return {
    origin: origins,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type'],
    credentials: true,
    maxAge: 600,
    optionsSuccessStatus: 200,
  };
}

export function buildHelmetOptions(): HelmetOptions {
  return {
    contentSecurityPolicy: { useDefaults: false, directives: API_CSP_DIRECTIVES },
    // only honoured by browsers over HTTPS (behind the TLS reverse proxy), ignored on plain HTTP
    strictTransportSecurity: { maxAge: 31536000, includeSubDomains: true },
    referrerPolicy: { policy: 'no-referrer' },
    crossOriginResourcePolicy: { policy: 'same-site' },
    xFrameOptions: { action: 'deny' },
  };
}

/** BODY_LIMIT for the JSON and urlencoded parsers, in body-parser syntax: 100kb, 1mb, 2048 (bytes). */
export function parseBodyLimit(raw: string | undefined): string {
  const v = (raw ?? '').trim().toLowerCase();
  if (v === '') return DEFAULT_BODY_LIMIT;
  if (!/^\d+(\.\d+)?(b|kb|mb)?$/.test(v)) throw new Error(`Invalid BODY_LIMIT "${raw}": expected a size such as 100kb or 1mb`);
  return v;
}

/** Multer options of the avatar uploads: exactly one image part named "file" and almost no text fields. */
export function avatarUploadOptions(maxFileSizeBytes: number) {
  return { limits: { fileSize: maxFileSizeBytes, files: 1, fields: 5 } };
}
