import { Controller, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { InjectRepository } from '@nestjs/typeorm';
import * as jwt from 'jsonwebtoken';
import { Repository } from 'typeorm';
import { JwtUtil, TOKEN_TYPE_REFRESH } from '../../../auth/jwt.util';
import { CurrentUser } from '../../../auth/current-user.decorator';
import {
  clearRefreshCookie,
  hashToken,
  isAllowedOrigin,
  readRefreshCookie,
  sameHash,
  setRefreshCookie,
} from '../../../auth/refresh-token';
import { MfaUnavailableError } from '../../../auth/mfa';
import { RefreshGraceWindow } from '../../../auth/refresh-grace';
import { bumpTokenVersion, remainingMs, startNewSession } from '../../../auth/session';
import { AuthException, clientMessage, isDatabaseError, messageOf } from '../../../common/errors';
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
function logInResponse(p: Partial<Record<'message' | 'accessToken' | 'refreshToken' | 'role' | 'data' | 'code', unknown>>) {
  return { message: null, accessToken: null, refreshToken: null, role: null, data: null, ...p };
}

/**
 * OWASP A07-7 (deviates from Java, which answered "Token not found in database", the JJWT message, "has expired"...):
 * every refused refresh token gets this one 401 body; the precise reason only goes to AUTH_REFRESH_FAILED.
 */
export const REFRESH_INVALID_MESSAGE = 'Invalid refresh token';

/** 401 of the refresh endpoint: generic body for the client, `reason` for the security log only. */
class RefreshRefused {
  constructor(readonly reason: string) {}
}

/** Port of controllers/user/AuthController.java */
@Controller('api/auth')
export class AuthController {
  /** OWASP A07-7: rotated-out refresh token accepted again for 10 s (parallel refreshes), see refresh-grace.ts */
  readonly refreshGrace = new RefreshGraceWindow();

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
      return ResponseEntity.badRequest({ message: clientMessage(e), data: null });
    }
  }

  @Post('login')
  async signIn(
    @JsonBody() body: Record<string, unknown>,
    @Res({ passthrough: true }) res: Response,
    @Req() req?: Request,
  ) {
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
      // OWASP A07-1: lockout per (username, client IP); req.ip honours TRUST_PROXY
      const clientIp = req?.ip ?? 'unknown';
      const user = await this.authService.logIn(credentials.username, credentials.password, credentials.otp ?? null, clientIp);

      // OWASP A07-7: one session per user (as in Java), but a new login now also revokes the previous session's
      // access token (new token_version), so an older refresh token is "superseded", never mistaken for a reuse.
      // Atomic token_version + 1 and only token_version / refresh_token_hash written (no full-entity save()).
      const accessToken = await startNewSession(this.userRepository, this.jwtUtil, res, user, rememberMe);
      this.refreshGrace.forget(user.id);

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
        return ResponseEntity.status(e.getStatus(), logInResponse(e.code ? { message: e.message, code: e.code } : { message: e.message }));
      }
      if (e instanceof MfaUnavailableError) {
        return ResponseEntity.status(503, logInResponse({ message: 'Two-factor authentication is temporarily unavailable', code: 'MFA_UNAVAILABLE' }));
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
    if (response instanceof RefreshRefused) {
      clearRefreshCookie(res);
      // A09-1: reason only, never the token. A request without any cookie is the normal page-load probe of a guest
      // (the SPA bootstraps its session with one refresh), not token abuse: it is not logged, so it cannot feed the
      // TOKEN_ABUSE_IP alert.
      if (readRefreshCookie(req)) {
        securityLog('AUTH_REFRESH_FAILED', { outcome: 'failure', reason: response.reason });
      }
      return ResponseEntity.status(401, REFRESH_INVALID_MESSAGE);
    }
    return response;
  }

  private async refresh(req: Request, res: Response): Promise<ResponseEntity | RefreshRefused> {
    if (!isAllowedOrigin(req)) return ResponseEntity.status(403, 'Origin not allowed');
    const refreshToken = readRefreshCookie(req);

    if (refreshToken == null || refreshToken.trim().length === 0) {
      return new RefreshRefused('missing');
    }

    let claims: jwt.JwtPayload;
    try {
      claims = this.jwtUtil.extractClaims(refreshToken);
    } catch (e) {
      if (e instanceof jwt.TokenExpiredError) return new RefreshRefused('expired');
      return new RefreshRefused(`invalid: ${clientMessage(e)}`);
    }
    // an access token (or a token without `typ`) in the refresh cookie is not a refresh token
    if (JwtUtil.typeOf(claims) !== TOKEN_TYPE_REFRESH) return new RefreshRefused('wrong_token_type');

    try {
      const user = claims.sub ? await this.userRepository.findOne({ where: { username: claims.sub } }) : null;
      if (!user) return new RefreshRefused('user_not_found');
      // superseded (newer login), logged out, password changed or already revoked: token_version moved on
      if (JwtUtil.versionOf(claims) !== (user.tokenVersion ?? 0) || user.refreshTokenHash == null) {
        return new RefreshRefused('revoked_or_superseded');
      }

      const oldHash = hashToken(refreshToken);
      if (sameHash(oldHash, user.refreshTokenHash)) {
        const remainingSeconds = Math.ceil(remainingMs(refreshToken) / 1000); // same exp as the old token
        const newRefreshToken = this.jwtUtil.generateRefreshToken(
          user.username,
          claims.rm === true,
          user.tokenVersion,
          remainingSeconds,
        );
        // remembered BEFORE the compare-and-set, so the loser of a concurrent refresh already finds it
        this.refreshGrace.remember(user.id, oldHash);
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

      // the token rotated out just now by a parallel refresh of the same client: new access token only
      // (no new cookie: the winner's response carries it; nothing revoked)
      if (this.refreshGrace.accepts(user.id, oldHash, sameHash)) {
        return ResponseEntity.ok({ accessToken: this.jwtUtil.generateAccessToken(user.username, user.tokenVersion) });
      }

      // a rotated-out token of the CURRENT session: replay of a stolen token -> revoke everything
      await bumpTokenVersion(this.userRepository, user.id);
      this.refreshGrace.forget(user.id);
      securityLog('AUTH_REFRESH_REUSE', { outcome: 'failure', userId: user.id, action: 'all_sessions_revoked' });
      return new RefreshRefused('reuse_detected');
    } catch (e) {
      // OWASP A10-1/A10-11: a DB failure is not an invalid token (a 401 would log the user out): 500 generic
      if (isDatabaseError(e)) throw e;
      return new RefreshRefused(`error: ${clientMessage(e)}`);
    }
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
      // (atomic token_version + 1, only token_version / refresh_token_hash written)
      await bumpTokenVersion(this.userRepository, user.id);
      this.refreshGrace.forget(user.id);
      clearRefreshCookie(res);
      securityLog('AUTH_LOGOUT', { outcome: 'success', userId: user.id });

      return ResponseEntity.ok({ message: 'Logged out successfully' });
    } catch (e) {
      if (isDatabaseError(e)) throw e; // OWASP A10-11: 500 generic, not 401 + SQL message
      return ResponseEntity.status(401, { message: 'Logout failed: ' + clientMessage(e) });
    }
  }
}
