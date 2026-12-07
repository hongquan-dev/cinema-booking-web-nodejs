import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import * as jwt from 'jsonwebtoken';
import { appConfig } from '../config';

/** Refresh token lifetimes (seconds): 7 days with rememberMe, otherwise 1 day */
export const REFRESH_TTL_REMEMBER = 60 * 60 * 24 * 7;
export const REFRESH_TTL_DEFAULT = 60 * 60 * 24;

/**
 * Port of utils/JwtUtil.java (HS256, secret bytes = jwt.secret UTF-8). Java tokens are still accepted here.
 * OWASP A07-5/A07-7 (deviates from Java): tokens carry `ver` = users.token_version (a token without it counts as 0),
 * so bumping the version revokes every access and refresh token at once; refresh tokens also get a random `jti`
 * (two tokens issued in the same second must differ for the rotation) and `rm` (rememberMe, kept on rotation).
 */
@Injectable()
export class JwtUtil {
  private get key() {
    return Buffer.from(appConfig.jwtSecret, 'utf8');
  }

  /** 3 minutes */
  generateAccessToken(username: string, tokenVersion = 0): string {
    return this.buildToken(username, 60 * 3, { ver: tokenVersion });
  }

  /** 7 days with rememberMe, otherwise 1 day; a rotated token keeps the remaining lifetime (expiresInSeconds). */
  generateRefreshToken(username: string, rememberMe: boolean, tokenVersion = 0, expiresInSeconds?: number): string {
    const ttl = expiresInSeconds ?? (rememberMe ? REFRESH_TTL_REMEMBER : REFRESH_TTL_DEFAULT);
    return this.buildToken(username, ttl, { ver: tokenVersion, rm: rememberMe, jti: randomUUID() });
  }

  private buildToken(subject: string, expirationSeconds: number, claims: object = {}): string {
    return jwt.sign(claims, this.key, { subject, expiresIn: expirationSeconds, algorithm: 'HS256' });
  }

  /** Verified claims; throws like extractUsername. */
  extractClaims(token: string): jwt.JwtPayload {
    return jwt.verify(token, this.key, { algorithms: ['HS256'] }) as jwt.JwtPayload;
  }

  /** `ver` claim, 0 for tokens issued before token versions (or by the Java backend). */
  static versionOf(claims: jwt.JwtPayload): number {
    return typeof claims.ver === 'number' ? claims.ver : 0;
  }

  /** Throws (like JJWT parseClaimsJws) when the token is malformed, badly signed or expired. */
  extractUsername(token: string): string {
    const payload = jwt.verify(token, this.key, { algorithms: ['HS256'] }) as jwt.JwtPayload;
    return payload.sub as string;
  }

  isTokenExpired(token: string): boolean {
    const payload = jwt.verify(token, this.key, { algorithms: ['HS256'] }) as jwt.JwtPayload;
    return (payload.exp ?? 0) * 1000 < Date.now();
  }

  validateToken(token: string, username: string): boolean {
    const extracted = this.extractUsername(token);
    return extracted === username && !this.isTokenExpired(token);
  }
}
