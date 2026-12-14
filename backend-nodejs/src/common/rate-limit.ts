import type { NextFunction, Request, Response } from 'express';
import { securityLog } from './security-log';

/*
 * OWASP A07-1: per-IP rate limit (fixed window, in process memory) for the endpoints that can be
 * brute-forced or that cost money / mail / AI calls. Registered as a plain Express middleware in
 * main.ts so that the 429 is written directly (an exception thrown inside Nest would become an
 * empty 401 through SpringErrorFilter).
 *
 * The client IP is req.ip: X-Forwarded-For is only honoured when TRUST_PROXY is configured.
 */

export interface RateLimitRule {
  name: string;
  method: string;
  path: RegExp;
  limit: number;
  windowMs: number;
}

const MINUTE = 60_000;

export const RATE_LIMIT_RULES: readonly RateLimitRule[] = [
  { name: 'login', method: 'POST', path: /^\/api\/auth\/login\/?$/, limit: 10, windowMs: MINUTE },
  { name: 'signup', method: 'POST', path: /^\/api\/auth\/signup\/?$/, limit: 5, windowMs: 15 * MINUTE },
  // the frontend may refresh several times in parallel (A07-11), keep this one loose
  { name: 'refresh', method: 'POST', path: /^\/api\/auth\/refresh\/?$/, limit: 30, windowMs: MINUTE },
  {
    name: 'change-password',
    method: 'POST',
    path: /^\/api\/(users\/me\/change-password|admin\/users\/change-password\/[^/]+)\/?$/,
    limit: 5,
    windowMs: 15 * MINUTE,
  },
  {
    name: 'send-verification',
    method: 'POST',
    path: /^\/api\/(users\/me|admin\/users\/[^/]+)\/send-verification\/?$/,
    limit: 3,
    windowMs: 15 * MINUTE,
  },
  // OWASP A07-9: TOTP setup / enable / disable (wrong codes are also counted per user, see mfa.service.ts)
  { name: 'mfa', method: 'POST', path: /^\/api\/users\/me\/mfa\/(setup|enable|disable)\/?$/, limit: 10, windowMs: 15 * MINUTE },
  { name: 'chatbot-ask', method: 'POST', path: /^\/api\/chatbot\/ask\/?$/, limit: 20, windowMs: MINUTE },
  // customer care chat: loose enough for a fast typist, stops a script from flooding the admins
  { name: 'support-send', method: 'POST', path: /^\/api\/support\/messages\/?$/, limit: 40, windowMs: MINUTE },
  { name: 'support-image', method: 'POST', path: /^\/api\/support\/images\/?$/, limit: 15, windowMs: MINUTE }, // stored on our disk
  // counter check-in: 6-digit codes are tried here (a wrong guess only finds someone else's order -> refused);
  // loose enough for many customers behind the cinema's Wi-Fi
  { name: 'checkin', method: 'POST', path: /^\/api\/checkin\/?$/, limit: 30, windowMs: MINUTE },
  { name: 'create-url', method: 'POST', path: /^\/api\/payment\/create-url\/?$/, limit: 10, windowMs: MINUTE },
  // OWASP A09-8: public browser error reports (log only), keep a flood out of the logs
  { name: 'client-errors', method: 'POST', path: /^\/api\/client-errors\/?$/, limit: 10, windowMs: MINUTE },
];

export const RATE_LIMIT_MESSAGE = 'Too many requests, please try again later';
const MAX_BUCKETS = 50_000;

/** TRUST_PROXY env -> Express "trust proxy" value; undefined = do not trust X-Forwarded-For. */
export function parseTrustProxy(raw: string | undefined): boolean | number | string | undefined {
  const v = raw?.trim();
  if (!v || v === 'false') return undefined;
  if (v === 'true') return true;
  if (/^\d+$/.test(v)) return Number(v);
  return v; // "loopback", "10.0.0.0/8, 172.16.0.0/12", ...
}

export function rateLimitMiddleware(rules: readonly RateLimitRule[] = RATE_LIMIT_RULES, now: () => number = Date.now) {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  let nextSweep = 0;

  return (req: Request, res: Response, next: NextFunction) => {
    const rule = rules.find((r) => r.method === req.method && r.path.test(req.path));
    if (!rule) return next();

    const t = now();
    if (t >= nextSweep || buckets.size >= MAX_BUCKETS) {
      for (const [k, b] of buckets) if (b.resetAt <= t) buckets.delete(k);
      nextSweep = t + MINUTE;
    }

    const key = `${rule.name}|${req.ip ?? req.socket?.remoteAddress ?? 'unknown'}`;
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= t) {
      bucket = { count: 0, resetAt: t + rule.windowMs };
      buckets.set(key, bucket);
    }
    bucket.count++;
    if (bucket.count > rule.limit) {
      if (bucket.count === rule.limit + 1) securityLog('RATE_LIMITED', { outcome: 'failure', rule: rule.name }); // once per window
      res.setHeader('Retry-After', String(Math.ceil((bucket.resetAt - t) / 1000)));
      res.status(429).json({ message: RATE_LIMIT_MESSAGE });
      return;
    }
    next();
  };
}
