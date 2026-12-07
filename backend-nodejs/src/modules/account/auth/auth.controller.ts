import { Controller, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { InjectRepository } from '@nestjs/typeorm';
import * as jwt from 'jsonwebtoken';
import { Repository } from 'typeorm';
import { JwtUtil } from '../../../auth/jwt.util';
import { CurrentUser } from '../../../auth/current-user.decorator';
import {
  clearRefreshCookie,
  hashToken,
  isAllowedOrigin,
  readRefreshCookie,
  sameHash,
  setRefreshCookie,
} from '../../../auth/refresh-token';
import { AuthException, isDatabaseError, messageOf } from '../../../common/errors';
import { ResponseEntity } from '../../../common/response-entity';
import { securityLog } from '../../../common/security-log';
import { validateBody, ValidationError } from '../../../common/validation';
import { User } from '../../../entities/user.entity';
import { jBooleanPrimitive, JsonBody } from '../common/jackson';
import { AuthService } from './auth.service';
import { LOGIN_SCHEMA, LoginDto, SIGNUP_SCHEMA, SignUpDto } from './dto/signup.dto';
import { UserDetailsServiceImpl } from './user-details.service';

/** dto/auth/UserResponse (public fields) */
function authUserResponse(user: User, withFullName: boolean) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    phoneNumber: user.phoneNumber,
    fullName: withFullName ? user.fullName : null,
  };
}

/**
 * dto/auth/LogInResponse (public fields, nulls printed). OWASP A04-1 (deviates from Java): refreshToken is always
 * null, the token is only sent as the HttpOnly cookie (see auth/refresh-token.ts).
 */
function logInResponse(p: Partial<Record<'message' | 'accessToken' | 'refreshToken' | 'role' | 'data', unknown>>) {
  return { message: null, accessToken: null, refreshToken: null, role: null, data: null, ...p };
}

/** Message of the RuntimeException JJWT 0.11.5 throws for a token jsonwebtoken rejected (expiry handled separately). */
function jjwtMessage(e: unknown, token: string): string | null {
  if (e instanceof jwt.JsonWebTokenError) {
    if (e.message === 'invalid signature') {
      return 'JWT signature does not match locally computed signature. JWT validity cannot be asserted and should not be trusted.';
    }
    const periods = token.split('.').length - 1;
    if (periods !== 2) return `JWT strings must contain exactly 2 period characters. Found: ${periods}`;
    if (e.message === 'jwt signature is required') return 'Unsigned Claims JWTs are not supported.';
  }
  return messageOf(e);
}

/** Port of controllers/user/AuthController.java */
@Controller('api/auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly jwtUtil: JwtUtil,
    private readonly userDetailsService: UserDetailsServiceImpl,
    @InjectRepository(User) private readonly userRepository: Repository<User>,
  ) {}

  @Post('signup')
  async signUp(@JsonBody() body: Record<string, unknown>) {
    try {
      // OWASP A01-2/A08-7: whitelist DTO, invalid data -> 400 {message, data: null}
      const dto = validateBody<SignUpDto>(body, SIGNUP_SCHEMA);
      const savedUser = await this.authService.signUp(dto);
      return ResponseEntity.status(201, {
        message: 'User registered successfully',
        data: authUserResponse(savedUser, false),
      });
    } catch (e) {
      securityLog('USER_SIGNUP', { outcome: 'failure', reason: messageOf(e) });
      if (isDatabaseError(e)) throw e; // OWASP A10-11: 500 + generic message, SQL details only in the log
      return ResponseEntity.badRequest({ message: messageOf(e), data: null });
    }
  }

  @Post('login')
  async signIn(@JsonBody() body: Record<string, unknown>, @Res({ passthrough: true }) res: Response) {
    // OWASP A05-4: whitelist (type + length) instead of the InputValidator character blacklist
    let credentials: LoginDto;
    try {
      credentials = validateBody<LoginDto>(body, LOGIN_SCHEMA);
    } catch (e) {
      if (e instanceof ValidationError) return ResponseEntity.badRequest(logInResponse({ message: e.message }));
      throw e;
    }
    const rememberMe = jBooleanPrimitive(body.rememberMe);

    try {
      const user = await this.authService.logIn(credentials.username, credentials.password);

      // OWASP A07-7: one session per user (as in Java), but a new login now also revokes the previous session's
      // access token (new token_version), so an older refresh token is "superseded", never mistaken for a reuse.
      user.tokenVersion = (user.tokenVersion ?? 0) + 1;
      const accessToken = this.jwtUtil.generateAccessToken(user.username, user.tokenVersion);
      const refreshToken = this.jwtUtil.generateRefreshToken(user.username, rememberMe, user.tokenVersion);

      user.refreshTokenHash = hashToken(refreshToken); // OWASP A04-2: the DB never holds the token itself
      await this.userRepository.save(user);
      setRefreshCookie(res, refreshToken, this.remainingMs(refreshToken));

      return ResponseEntity.ok(
        logInResponse({
          message: 'Login successful',
          accessToken,
          role: user.role,
          data: authUserResponse(user, true),
        }),
      );
    } catch (e) {
      if (e instanceof AuthException) {
        return ResponseEntity.status(e.getStatus(), logInResponse({ message: e.message }));
      }
      securityLog('AUTH_LOGIN_FAILED', { outcome: 'error', username: credentials.username, error: messageOf(e) });
      return ResponseEntity.status(500, logInResponse({ message: 'Server error' }));
    }
  }

  /**
   * OWASP A04-1/A04-2/A07-7 (deviates from Java, which read {refreshToken} from the body and never rotated it):
   * the token comes from the HttpOnly cookie, is compared by SHA-256 and is ROTATED on every success (new cookie,
   * old token dead). An old token of the current session presented again means it was stolen: every session of
   * the user is revoked (token_version + 1) and AUTH_REFRESH_REUSE is logged.
   */
  @Post('refresh')
  async refreshToken(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const response = await this.refresh(req, res);
    if (response.statusCode !== 200) {
      if (response.statusCode === 401) clearRefreshCookie(res);
      // A09-1: reason is the error message only, never the token
      securityLog('AUTH_REFRESH_FAILED', { outcome: 'failure', reason: response.body });
    }
    return response;
  }

  private async refresh(req: Request, res: Response): Promise<ResponseEntity> {
    if (!isAllowedOrigin(req)) return ResponseEntity.status(403, 'Origin not allowed');
    const refreshToken = readRefreshCookie(req);

    if (refreshToken == null || refreshToken.trim().length === 0) {
      return ResponseEntity.status(401, 'Refresh Token is missing');
    }

    let claims: jwt.JwtPayload;
    try {
      claims = this.jwtUtil.extractClaims(refreshToken);
    } catch (e) {
      if (e instanceof jwt.TokenExpiredError) {
        return ResponseEntity.status(401, 'Refresh Token has expired. Please log in again');
      }
      return ResponseEntity.status(401, jjwtMessage(e, refreshToken));
    }

    try {
      const user = claims.sub ? await this.userRepository.findOne({ where: { username: claims.sub } }) : null;
      // superseded (newer login), logged out, password changed or already revoked: token_version moved on
      if (!user || JwtUtil.versionOf(claims) !== (user.tokenVersion ?? 0) || user.refreshTokenHash == null) {
        return ResponseEntity.status(401, 'Token not found in database');
      }

      const oldHash = hashToken(refreshToken);
      if (sameHash(oldHash, user.refreshTokenHash)) {
        const remainingSeconds = Math.ceil(this.remainingMs(refreshToken) / 1000); // same exp as the old token
        const newRefreshToken = this.jwtUtil.generateRefreshToken(
          user.username,
          claims.rm === true,
          user.tokenVersion,
          remainingSeconds,
        );
        // compare-and-set: of two concurrent refreshes with the same token only one can win
        const result = await this.userRepository.update(
          { id: user.id, refreshTokenHash: oldHash },
          { refreshTokenHash: hashToken(newRefreshToken) },
        );
        if (result.affected === 1) {
          setRefreshCookie(res, newRefreshToken, remainingSeconds * 1000);
          return ResponseEntity.ok({ accessToken: this.jwtUtil.generateAccessToken(user.username, user.tokenVersion) });
        }
      }

      // a rotated-out token of the CURRENT session: replay of a stolen token -> revoke everything
      await this.userRepository.update(
        { id: user.id },
        { refreshTokenHash: null, tokenVersion: (user.tokenVersion ?? 0) + 1 },
      );
      securityLog('AUTH_REFRESH_REUSE', { outcome: 'failure', userId: user.id, action: 'all_sessions_revoked' });
      return ResponseEntity.status(401, 'Refresh Token reuse detected. Please log in again');
    } catch (e) {
      // OWASP A10-1/A10-11: a DB failure is not an invalid token (a 401 would log the user out): 500 generic
      if (isDatabaseError(e)) throw e;
      return ResponseEntity.status(401, messageOf(e));
    }
  }

  /** Milliseconds until the (already verified) token expires. */
  private remainingMs(token: string): number {
    const exp = (jwt.decode(token) as jwt.JwtPayload | null)?.exp ?? 0;
    return exp * 1000 - Date.now();
  }

  @Post('logout')
  async logout(
    @CurrentUser() principal: User | null,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!isAllowedOrigin(req)) return ResponseEntity.status(403, { message: 'Origin not allowed' });
    try {
      const username = principal!.username;
      const user = await this.userRepository.findOne({ where: { username } });
      if (!user) throw new Error('User not found');

      // OWASP A07-5/A07-7: the refresh token AND the access tokens still valid for up to 3 minutes are revoked
      user.refreshTokenHash = null;
      user.tokenVersion = (user.tokenVersion ?? 0) + 1;
      await this.userRepository.save(user);
      clearRefreshCookie(res);
      securityLog('AUTH_LOGOUT', { outcome: 'success', userId: user.id });

      return ResponseEntity.ok({ message: 'Logged out successfully' });
    } catch (e) {
      if (isDatabaseError(e)) throw e; // OWASP A10-11: 500 generic, not 401 + SQL message
      return ResponseEntity.status(401, { message: 'Logout failed: ' + messageOf(e) });
    }
  }
}
