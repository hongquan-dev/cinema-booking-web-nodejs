import { Injectable, NestMiddleware } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { NextFunction, Request, Response } from 'express';
import { Repository } from 'typeorm';
import { sendErrorResponse, SpringHttpError } from '../common/errors';
import { securityLog } from '../common/security-log';
import { User } from '../entities/user.entity';
import { JwtUtil } from './jwt.util';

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
 */
const PUBLIC_ANY_METHOD = [
  '/api/auth/signup',
  '/api/auth/login',
  '/api/auth/refresh',
  '/api/movies/coming-soon',
  '/api/bookings/seat-layout/**',
  '/api/showtimes/detail/**',
  '/api/showtimes/grouped',
  '/api/showtimes/grouped/**',
  '/api/showtimes/cinema/**',
  '/api/admin/ticket-prices/calculate',
  '/api/admin/users/verify',
  '/api/admin/cinemas/oldest-id',
];
const PUBLIC_GET = ['/api/payment/vnpay-ipn', '/api/admin/posts', '/api/admin/posts/**', '/api/admin/movie-show-dates'];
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
    next();
  }
}
