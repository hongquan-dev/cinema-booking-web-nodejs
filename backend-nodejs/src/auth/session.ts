import type { Response } from 'express';
import * as jwt from 'jsonwebtoken';
import type { Repository } from 'typeorm';
import { User } from '../entities/user.entity';
import { JwtUtil } from './jwt.util';
import { hashToken, setRefreshCookie } from './refresh-token';

/**
 * OWASP A07-5/A07-7: revokes every token of the user in ONE statement
 * (`UPDATE users SET token_version = token_version + 1, refresh_token_hash = NULL [, password = ...] WHERE id = $1
 *  RETURNING token_version`),
 * so two concurrent bumps can never both write the same version, and only the columns named are written
 * (no full-entity save() that could overwrite a concurrent change of another column).
 * Returns the new version (null when the user row no longer exists).
 */
export async function bumpTokenVersion(
  repo: Repository<User>,
  userId: string,
  extra: Partial<Pick<User, 'password'>> = {},
): Promise<number | null> {
  const result = await repo
    .createQueryBuilder()
    .update(User)
    .set({ ...extra, refreshTokenHash: null, tokenVersion: () => 'token_version + 1' })
    .where('id = :id', { id: userId })
    .returning('token_version')
    .execute();
  const row = (result.raw as Array<{ token_version?: number | string }> | undefined)?.[0];
  return row?.token_version == null ? null : Number(row.token_version);
}

/** Milliseconds until the (already verified) token expires. */
export function remainingMs(token: string): number {
  const exp = (jwt.decode(token) as jwt.JwtPayload | null)?.exp ?? 0;
  return exp * 1000 - Date.now();
}

/**
 * New session for `user` (login, MFA enabled/disabled): every previous token is revoked (token_version + 1), then a
 * new access token and a new refresh token (HttpOnly cookie, only its hash stored) are issued with the new version.
 * The hash is stored with a compare-and-set on that version: if a concurrent login/logout bumped it again meanwhile,
 * that newer change wins and the tokens issued here are already dead (they are never "revived").
 * Returns the access token; user.tokenVersion / user.refreshTokenHash are updated in place.
 */
export async function startNewSession(
  repo: Repository<User>,
  jwtUtil: JwtUtil,
  res: Response,
  user: User,
  rememberMe: boolean,
): Promise<string> {
  const version = await bumpTokenVersion(repo, user.id);
  if (version === null) throw new Error('User not found');
  const accessToken = jwtUtil.generateAccessToken(user.username, version);
  const refreshToken = jwtUtil.generateRefreshToken(user.username, rememberMe, version);
  const refreshTokenHash = hashToken(refreshToken); // OWASP A04-2: the DB never holds the token itself
  await repo.update({ id: user.id, tokenVersion: version }, { refreshTokenHash });
  user.tokenVersion = version;
  user.refreshTokenHash = refreshTokenHash;
  setRefreshCookie(res, refreshToken, remainingMs(refreshToken));
  return accessToken;
}
