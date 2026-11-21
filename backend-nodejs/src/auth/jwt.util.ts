import { Injectable } from '@nestjs/common';
import * as jwt from 'jsonwebtoken';
import { appConfig } from '../config';

/** Port of utils/JwtUtil.java (HS256, secret bytes = jwt.secret UTF-8). Tokens are interchangeable with the Java backend. */
@Injectable()
export class JwtUtil {
  private get key() {
    return Buffer.from(appConfig.jwtSecret, 'utf8');
  }

  /** 3 minutes */
  generateAccessToken(username: string): string {
    return this.buildToken(username, 60 * 3);
  }

  /** 7 days with rememberMe, otherwise 1 day */
  generateRefreshToken(username: string, rememberMe: boolean): string {
    return this.buildToken(username, rememberMe ? 60 * 60 * 24 * 7 : 60 * 60 * 24);
  }

  private buildToken(subject: string, expirationSeconds: number): string {
    return jwt.sign({}, this.key, { subject, expiresIn: expirationSeconds, algorithm: 'HS256' });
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
