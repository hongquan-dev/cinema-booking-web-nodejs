import { Injectable, NestMiddleware } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { NextFunction, Request, Response } from 'express';
import { Repository } from 'typeorm';
import { sendErrorResponse, SpringHttpError } from '../common/errors';
import { securityLog } from '../common/security-log';
import { appConfig } from '../config';
import { User } from '../entities/user.entity';
import { SEPAY_WEBHOOK_PATH } from '../modules/account/payment/sepay-verify';
import { JwtUtil, TOKEN_TYPE_ACCESS } from './jwt.util';

/**
 * Port of SecurityConfig + JwtAuthenticationFilter.
 *
 * - A Bearer token that is malformed/expired, or whose user no longer exists, makes the
 *   Java filter throw; Spring then answers 401 with an empty body EVEN on public routes.
 * - Requests to non-public routes without a valid token get 401 (HttpStatusEntryPoint), also for unknown paths.
 * - On success the User entity is stored in req.user (SecurityContextHolder principal).
 * - OWASP A07-5/A07-7 (deviates from Java): a token whose `ver` is not the user's token_version gets 401.
 * - OWASP A01-1 (deviates from Java): non-public /api/admin/** routes require ROLE_ADMIN;
 *   an authenticated non-admin gets 403 {"message":"Forbidden"}.
 * - OWASP A07-9: with ADMIN_MFA_REQUIRED=true an admin without MFA gets 403 {code:"MFA_SETUP_REQUIRED"} on those routes.
 */
const PUBLIC_ANY_METHOD = [
  '/api/auth/signup',
  '/api/auth/login',
  '/api/auth/refresh',
  '/api/client-errors', // OWASP A09-8: browser error reports (POST only route, rate limited, 8kb, log only)
  '/api/movies/coming-soon',
  '/api/bookings/seat-layout/**',
  '/api/showtimes/detail/**',
  '/api/showtimes/grouped',
  '/api/showtimes/grouped/**',
  '/api/showtimes/cinema/**',
];
/**
 * OWASP A02-8 (deviates from Java's permitAll on every method): ticket-prices/calculate, users/verify (e-mail link)
 * and cinemas/oldest-id are public for GET only, the one method their controllers and the frontend use; any other
 * method under /api/admin still needs ROLE_ADMIN.
 */
const PUBLIC_GET = [
  '/api/payment/vnpay-ipn',
  '/api/admin/posts',
  '/api/admin/posts/**',
  '/api/admin/movie-show-dates',
  '/api/admin/ticket-prices/calculate',
  '/api/admin/users/verify',
  '/api/admin/cinemas/oldest-id',
];
/** Server-to-server webhook, authenticated by its own signature (sepay-verify.ts). */
const PUBLIC_POST = [SEPAY_WEBHOOK_PATH];
const ADMIN_PREFIX = '/api/admin/';

function matches(pattern: string, path: string): boolean {
  if (pattern.endsWith('/**')) {
    const base = pattern.slice(0, -3);
    return path === base || path.startsWith(base + '/');
  }
  return path === pattern;
}

export function isPublicRoute(method: string, path: string): boolean {
  if (PUBLIC_ANY_METHOD.some((p) => matches(p, path))) return true;
  if (method === 'POST' && PUBLIC_POST.includes(path)) return true;
  return method === 'GET' && PUBLIC_GET.some((p) => matches(p, path));
}

@Injectable()
export class SecurityMiddleware implements NestMiddleware {
  constructor(
    private readonly jwtUtil: JwtUtil,
    @InjectRepository(User) private readonly userRepository: Repository<User>,
  ) {}

  async use(req: Request, res: Response, next: NextFunction) {
    // Spring 6 has no trailing-slash matching: "/api/x/" is an unknown route there (401 in Java).
    // Express would match it, so reject it here; OWASP A10-1: as 404 (not 401, which means "token invalid").
    if (req.path.length > 1 && req.path.endsWith('/')) {
      return sendErrorResponse(new SpringHttpError(404), req, res);
    }
    const authHeader = req.headers['authorization'];
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      try {
        const claims = this.jwtUtil.extractClaims(token);
        // a refresh token (or a token without `typ`) is never a Bearer token
        if (JwtUtil.typeOf(claims) !== TOKEN_TYPE_ACCESS) {
          securityLog('AUTH_TOKEN_INVALID', { outcome: 'failure', reason: 'wrong_token_type' });
          return res.status(401).end();
        }
        const username = claims.sub;
        if (username != null) {
          const user = await this.userRepository.findOne({ where: { username } });
          if (!user) {
            securityLog('AUTH_TOKEN_INVALID', { outcome: 'failure', reason: 'user_not_found' });
            return res.status(401).end(); // UsernameNotFoundException
          }
          // OWASP A07-5/A07-7: password change / logout / refresh-token reuse bumped token_version -> token revoked
          if (JwtUtil.versionOf(claims) !== (user.tokenVersion ?? 0)) {
            securityLog('AUTH_TOKEN_INVALID', { outcome: 'failure', reason: 'revoked', userId: user.id });
            return res.status(401).end();
          }
          if (this.jwtUtil.validateToken(token, user.username)) {
            (req as any).user = user;
          }
        }
      } catch (e) {
        const reason = (e as Error)?.name === 'TokenExpiredError' ? 'expired' : 'invalid';
        securityLog('AUTH_TOKEN_INVALID', { outcome: 'failure', reason });
        return res.status(401).end(); // ExpiredJwtException / SignatureException / MalformedJwtException
      }
    }

    // path without trailing-slash normalization, like Spring Security 6 MVC matchers
    const path = req.path;
    const user = (req as any).user as User | undefined;
    const isPublic = isPublicRoute(req.method, path);
    if (!user && !isPublic) {
      securityLog('AUTH_UNAUTHENTICATED', { outcome: 'failure' });
      return res.status(401).end();
    }
    if (path.startsWith(ADMIN_PREFIX) && !isPublic && user?.role !== 'ROLE_ADMIN') {
      securityLog('ACCESS_DENIED', { outcome: 'failure', userId: user?.id ?? null, role: user?.role ?? null });
      return res.status(403).json({ message: 'Forbidden' });
    }
    // OWASP A07-9: the user row is already loaded for the `ver` check, so mfa_enabled is read from it (no claim:
    // a token issued before MFA was enabled cannot carry a stale value). /api/users/me/** stays usable for setup.
    if (path.startsWith(ADMIN_PREFIX) && !isPublic && appConfig.adminMfaRequired && user?.mfaEnabled !== true) {
      securityLog('ACCESS_DENIED', { outcome: 'failure', userId: user?.id ?? null, role: user?.role ?? null, reason: 'mfa_setup_required' });
      return res.status(403).json({ message: 'Two-factor authentication must be enabled for admin accounts', code: 'MFA_SETUP_REQUIRED' });
    }
    next();
  }
}
