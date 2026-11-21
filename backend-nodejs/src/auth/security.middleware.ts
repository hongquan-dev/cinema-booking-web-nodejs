import { Injectable, NestMiddleware } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { NextFunction, Request, Response } from 'express';
import { Repository } from 'typeorm';
import { User } from '../entities/user.entity';
import { JwtUtil } from './jwt.util';

/**
 * Port of SecurityConfig + JwtAuthenticationFilter.
 *
 * - A Bearer token that is malformed/expired, or whose user no longer exists, makes the
 *   Java filter throw; Spring then answers 401 with an empty body EVEN on public routes.
 * - Requests to non-public routes without a valid token get 401 (HttpStatusEntryPoint), also for unknown paths.
 * - On success the User entity is stored in req.user (SecurityContextHolder principal).
 */
const PUBLIC_ANY_METHOD = [
  '/api/auth/signup',
  '/api/auth/login',
  '/api/auth/refresh',
  '/api/movies/coming-soon',
  '/api/bookings/seat-layout/**',
  '/api/bookings/book',
  '/api/showtimes/detail/**',
  '/api/showtimes/grouped',
  '/api/showtimes/grouped/**',
  '/api/showtimes/cinema/**',
  '/api/admin/ticket-prices/calculate',
  '/api/admin/users/verify',
  '/api/admin/cinemas/oldest-id',
];
const PUBLIC_GET = ['/api/admin/posts', '/api/admin/posts/**', '/api/admin/movie-show-dates'];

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
    // Spring 6 has no trailing-slash matching: "/api/x/" is an unknown route there, which ends as 401
    // (see SpringErrorFilter). Express would match it, so reject it here.
    if (req.path.length > 1 && req.path.endsWith('/')) {
      return res.status(401).end();
    }
    const authHeader = req.headers['authorization'];
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      try {
        const username = this.jwtUtil.extractUsername(token);
        if (username != null) {
          const user = await this.userRepository.findOne({ where: { username } });
          if (!user) return res.status(401).end(); // UsernameNotFoundException
          if (this.jwtUtil.validateToken(token, user.username)) {
            (req as any).user = user;
          }
        }
      } catch {
        return res.status(401).end(); // ExpiredJwtException / SignatureException / MalformedJwtException
      }
    }

    // path without trailing-slash normalization, like Spring Security 6 MVC matchers
    const path = req.path;
    if (!(req as any).user && !isPublicRoute(req.method, path)) {
      return res.status(401).end();
    }
    next();
  }
}
