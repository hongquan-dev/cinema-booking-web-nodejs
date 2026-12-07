import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import * as jwt from 'jsonwebtoken';
import { appConfig } from '../config';

/** Refresh token lifetimes (seconds): 7 days with rememberMe, otherwise 1 day */
export const REFRESH_TTL_REMEMBER = 60 * 60 * 24 * 7;
export const REFRESH_TTL_DEFAULT = 60 * 60 * 24;

/** `typ` claim values (see below). */
export const TOKEN_TYPE_ACCESS = 'access';
export const TOKEN_TYPE_REFRESH = 'refresh';

/**
 * Port of utils/JwtUtil.java (HS256, secret bytes = jwt.secret UTF-8). Java tokens are still accepted here.
 * OWASP A07-5/A07-7 (deviates from Java): tokens carry `ver` = users.token_version (a token without it counts as 0),
 * so bumping the version revokes every access and refresh token at once; refresh tokens also get a random `jti`
 * (two tokens issued in the same second must differ for the rotation) and `rm` (rememberMe, kept on rotation).
 * OWASP A04-8 (deviates from Java): access and refresh tokens carry `iss` = JWT_ISSUER and `aud` = JWT_AUDIENCE,
 * and every verification requires both, so a token signed with the same secret for another service/audience
 * (or issued by the Java backend, which sets neither) is rejected.
 * Token type (deviates from Java): access tokens carry `typ: "access"`, refresh tokens `typ: "refresh"`. Both share
 * key/iss/aud/ver, so without it a refresh token (1-7 days) would be accepted as a Bearer token: the Bearer filter
 * only accepts `typ === "access"` and /api/auth/refresh only `typ === "refresh"` (a token without `typ` is neither).
 */
@Injectable()
export class JwtUtil {
  private get key() {
    return Buffer.from(appConfig.jwtSecret, 'utf8');
  }

  /** 3 minutes */
  generateAccessToken(username: string, tokenVersion = 0): string {
    return this.buildToken(username, 60 * 3, { ver: tokenVersion, typ: TOKEN_TYPE_ACCESS });
  }

  /** 7 days with rememberMe, otherwise 1 day; a rotated token keeps the remaining lifetime (expiresInSeconds). */
  generateRefreshToken(username: string, rememberMe: boolean, tokenVersion = 0, expiresInSeconds?: number): string {
    const ttl = expiresInSeconds ?? (rememberMe ? REFRESH_TTL_REMEMBER : REFRESH_TTL_DEFAULT);
    return this.buildToken(username, ttl, { ver: tokenVersion, rm: rememberMe, jti: randomUUID(), typ: TOKEN_TYPE_REFRESH });
  }

  private buildToken(subject: string, expirationSeconds: number, claims: object = {}): string {
    return jwt.sign(claims, this.key, {
      subject,
      expiresIn: expirationSeconds,
      algorithm: 'HS256',
      issuer: appConfig.jwtIssuer,
      audience: appConfig.jwtAudience,
    });
  }

  /** Signature + exp + iss + aud; throws jsonwebtoken errors (JsonWebTokenError / TokenExpiredError). */
  private verify(token: string): jwt.JwtPayload {
    return jwt.verify(token, this.key, {
      algorithms: ['HS256'],
      issuer: appConfig.jwtIssuer,
      audience: appConfig.jwtAudience,
    }) as jwt.JwtPayload;
  }

  /** Verified claims; throws like extractUsername. */
  extractClaims(token: string): jwt.JwtPayload {
    return this.verify(token);
  }

  /** `ver` claim, 0 for tokens issued before token versions (or by the Java backend). */
  static versionOf(claims: jwt.JwtPayload): number {
    return typeof claims.ver === 'number' ? claims.ver : 0;
  }

  /** `typ` claim ("access" / "refresh"), null when missing. */
  static typeOf(claims: jwt.JwtPayload): string | null {
    return typeof claims.typ === 'string' ? claims.typ : null;
  }

  /** Throws (like JJWT parseClaimsJws) when the token is malformed, badly signed or expired. */
  extractUsername(token: string): string {
    const payload = this.verify(token);
    return payload.sub as string;
  }

  isTokenExpired(token: string): boolean {
    const payload = this.verify(token);
    return (payload.exp ?? 0) * 1000 < Date.now();
  }

  validateToken(token: string, username: string): boolean {
    const extracted = this.extractUsername(token);
    return extracted === username && !this.isTokenExpired(token);
  }
}
