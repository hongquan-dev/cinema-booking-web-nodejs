import type { IncomingMessage, ServerResponse } from 'http';
import helmet from 'helmet';
import {
  avatarUploadOptions,
  buildCorsOptions,
  buildHelmetOptions,
  DEFAULT_BODY_LIMIT,
  parseBodyLimit,
  parseCorsOrigins,
  VERIFY_PAGE_CSP,
} from './http-security';

describe('parseCorsOrigins (OWASP A02-4)', () => {
  it('defaults to the Vite dev server when CORS_ORIGINS is unset or blank', () => {
    expect(parseCorsOrigins(undefined)).toEqual(['http://localhost:5173']);
    expect(parseCorsOrigins('')).toEqual(['http://localhost:5173']);
    expect(parseCorsOrigins(' , ')).toEqual(['http://localhost:5173']);
  });

  it('splits, trims, normalises and de-duplicates exact origins', () => {
    expect(parseCorsOrigins(' https://cinema.example , https://Admin.Cinema.example/,https://cinema.example:443,http://localhost:4173')).toEqual([
      'https://cinema.example',
      'https://admin.cinema.example',
      'http://localhost:4173',
    ]);
  });

  it.each(['*', 'null', 'https://*.cinema.example', 'cinema.example', 'ftp://cinema.example', 'https://cinema.example/app', 'https://cinema.example?x=1', 'https://user:pw@cinema.example'])(
    'refuses %s',
    (value) => {
      expect(() => parseCorsOrigins(`https://ok.example,${value}`)).toThrow(/CORS_ORIGINS/);
    },
  );
});

describe('buildCorsOptions', () => {
  it('allows only the given origins, with credentials for the refresh cookie (OWASP A04-1)', () => {
    const options = buildCorsOptions(['https://cinema.example']);
    expect(options.origin).toEqual(['https://cinema.example']);
    expect(options.credentials).toBe(true);
    expect(options.allowedHeaders).toEqual(['Authorization', 'Content-Type']);
    expect(options.methods).toEqual(['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS']);
  });

  it('never combines credentials with a wildcard origin', () => {
    expect(() => buildCorsOptions(parseCorsOrigins('*'))).toThrow(/CORS_ORIGINS/);
    const options = buildCorsOptions(parseCorsOrigins('http://localhost:5173, https://cinema.example'));
    expect(options.origin).toEqual(['http://localhost:5173', 'https://cinema.example']);
    expect(options.origin).not.toContain('*');
  });
});

describe('buildHelmetOptions (OWASP A02-1)', () => {
  function headersOf(): Record<string, string> {
    const headers: Record<string, string> = {};
    const res = {
      setHeader: (k: string, v: string) => (headers[k.toLowerCase()] = String(v)),
      removeHeader: (k: string) => delete headers[k.toLowerCase()],
      getHeader: (k: string) => headers[k.toLowerCase()],
    };
    const next = jest.fn();
    helmet(buildHelmetOptions())({} as IncomingMessage, res as unknown as ServerResponse, next);
    expect(next).toHaveBeenCalledWith();
    return headers;
  }

  it('sets a deny-all CSP and the other security headers', () => {
    const h = headersOf();
    expect(h['content-security-policy']).toBe("default-src 'none';frame-ancestors 'none';base-uri 'none';form-action 'none'");
    expect(h['strict-transport-security']).toBe('max-age=31536000; includeSubDomains');
    expect(h['x-frame-options']).toBe('DENY');
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['referrer-policy']).toBe('no-referrer');
    expect(h['cross-origin-resource-policy']).toBe('same-site');
  });

  it('keeps scripts blocked on the verification page', () => {
    expect(VERIFY_PAGE_CSP).toContain("default-src 'none'");
    expect(VERIFY_PAGE_CSP).toContain("style-src 'unsafe-inline'");
    expect(VERIFY_PAGE_CSP).not.toContain('script-src');
  });
});

describe('parseBodyLimit (OWASP A02-5)', () => {
  it('defaults to 100kb', () => {
    expect(DEFAULT_BODY_LIMIT).toBe('100kb');
    expect(parseBodyLimit(undefined)).toBe('100kb');
    expect(parseBodyLimit('  ')).toBe('100kb');
  });

  it('accepts body-parser sizes', () => {
    expect(parseBodyLimit('1MB')).toBe('1mb');
    expect(parseBodyLimit('2048')).toBe('2048');
    expect(parseBodyLimit('0.5mb')).toBe('0.5mb');
  });

  it.each(['abc', '-1kb', '10gb', '1 0kb'])('refuses %s', (value) => {
    expect(() => parseBodyLimit(value)).toThrow(/BODY_LIMIT/);
  });
});

describe('avatarUploadOptions (OWASP A02-6)', () => {
  it('limits the avatar upload to one file of the configured size', () => {
    expect(avatarUploadOptions(5 * 1024 * 1024)).toEqual({ limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 5 } });
  });
});
