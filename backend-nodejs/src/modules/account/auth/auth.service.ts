import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomBytes } from 'crypto';
import { AuthException } from '../../../common/errors';
import { securityLog } from '../../../common/security-log';
import { checkPasswordPolicy } from '../../../common/validation';
import { User } from '../../../entities/user.entity';
import { bcryptEncode, bcryptMatches, bcryptNeedsRehash } from '../common/java-compat';
import { eqOrNull } from '../common/spring-data';
import type { SignUpDto } from './dto/signup.dto';
import { checkUserTotp, MfaUnavailableError } from '../../../auth/mfa';
import { consumeTotpStep } from '../user/mfa.service';
import { LoginThrottle } from './login-attempts';

/** OWASP A07-2: one answer for "unknown username" and "wrong password". */
export const LOGIN_FAILED_MESSAGE = 'Invalid username or password';
/** OWASP A07-9: right password, account has MFA, no `otp` in the body (no token issued). */
export const MFA_REQUIRED_MESSAGE = 'MFA code required';
export const MFA_REQUIRED_CODE = 'MFA_REQUIRED';
export const LOGIN_LOCKED_MESSAGE = 'Too many failed login attempts. Please try again later';
/** OWASP A07-2: sign-up does not say which of username / email / phone number is taken. */
export const SIGNUP_FAILED_MESSAGE = 'Unable to register with the provided information';

let dummyHash: string | null = null;
/** bcrypt hash compared against when the username does not exist, so both failures cost the same time. */
function getDummyHash() {
  return (dummyHash ??= bcryptEncode(randomBytes(16).toString('hex')));
}

/** Port of services/user/AuthService.java */
@Injectable()
export class AuthService {
  /** OWASP A07-1: hard lock per (username, client IP), soft short lock per username (in memory, per instance) */
  readonly loginAttempts = new LoginThrottle();

  constructor(@InjectRepository(User) private readonly userRepository: Repository<User>) {}

  private exists(where: Partial<Record<'username' | 'email' | 'phoneNumber', string | null>>) {
    const [[k, v]] = Object.entries(where);
    return this.userRepository.exists({ where: { [k]: eqOrNull(v) } });
  }

  async signUp(dto: SignUpDto): Promise<User> {
    checkPasswordPolicy(dto.password, dto); // OWASP A07-3
    // Hash first so that "already taken" and "created" take about the same time (A07-2)
    const passwordHash = bcryptEncode(dto.password);
    if (
      (await this.exists({ username: dto.username })) ||
      (await this.exists({ email: dto.email })) ||
      (dto.phoneNumber != null && dto.phoneNumber !== '' && (await this.exists({ phoneNumber: dto.phoneNumber }))) // A10-7: never IS NULL
    ) {
      throw new Error(SIGNUP_FAILED_MESSAGE);
    }

    // OWASP A01-2/A01-3: always a NEW row (no id from the client, so save() inserts and never merges);
    // role, verification and refresh token are decided by the server.
    const user = new User();
    Object.assign(user, {
      username: dto.username,
      password: passwordHash,
      email: dto.email,
      phoneNumber: dto.phoneNumber,
      fullName: dto.fullName,
      address: dto.address,
      avatar: null,
      refreshTokenHash: null,
      role: 'ROLE_USER',
      isVerified: false,
    });
    try {
      const saved = await this.userRepository.save(user);
      securityLog('USER_SIGNUP', { outcome: 'success', userId: saved.id, username: saved.username });
      return saved;
    } catch (e) {
      // unique_violation (concurrent sign-up): same answer, no constraint/key details (A07-2)
      if ((e as { driverError?: { code?: string } }).driverError?.code === '23505') {
        throw new Error(SIGNUP_FAILED_MESSAGE);
      }
      throw e; // OWASP A10-11: raw DB error -> 500 + generic message (SpringErrorFilter), never shown to the client
    }
  }

  /**
   * OWASP A07-9: with MFA enabled, a missing `otp` -> 401 {code: MFA_REQUIRED} (not counted as a failure);
   * a wrong/replayed `otp` -> the generic 401 and counted like a wrong password (same lockout).
   */
  async logIn(username: string, password: string, otp: string | null = null, clientIp = 'unknown'): Promise<User> {
    // OWASP A07-1: a locked (username, IP) pair or a throttled username is refused before the password is checked
    const lock = this.loginAttempts.lockedFor(username, clientIp);
    if (lock.ms > 0) {
      securityLog('AUTH_LOGIN_LOCKED', { outcome: 'failure', username, scope: lock.scope });
      throw new AuthException(LOGIN_LOCKED_MESSAGE, 429);
    }

    const user = await this.userRepository.findOne({ where: { username } });
    // OWASP A07-2: always one bcrypt comparison, same 401 + message for unknown user and wrong password
    const ok = bcryptMatches(password, user ? user.password : getDummyHash());
    if (!user || !ok) {
      // A09-1: same event for unknown user and wrong password (userId only when the account exists)
      this.recordLoginFailure(user?.id ?? null, username, clientIp, 'bad_credentials');
      throw new AuthException(LOGIN_FAILED_MESSAGE, 401);
    }
    if (user.mfaEnabled) await this.checkSecondFactor(user, username, otp, clientIp);
    this.loginAttempts.recordSuccess(username, clientIp);
    securityLog('AUTH_LOGIN_SUCCESS', { outcome: 'success', userId: user.id, username });
    await this.rehashIfWeak(user, password);
    return user;
  }

  /** Counts the failure; AUTH_ACCOUNT_LOCKED (pair hard lock) / AUTH_ACCOUNT_THROTTLED (username soft lock). */
  private recordLoginFailure(userId: string | null, username: string, clientIp: string, reason: string) {
    this.loginAttempts.recordFailure(username, clientIp);
    securityLog('AUTH_LOGIN_FAILED', { outcome: 'failure', userId, username, reason });
    const lock = this.loginAttempts.lockedFor(username, clientIp);
    if (lock.ms > 0) {
      securityLog(lock.scope === 'client' ? 'AUTH_ACCOUNT_LOCKED' : 'AUTH_ACCOUNT_THROTTLED', {
        outcome: 'failure',
        userId,
        username,
        scope: lock.scope,
        lockedSec: Math.ceil(lock.ms / 1000),
      });
    }
  }

  private async checkSecondFactor(user: User, username: string, otp: string | null, clientIp: string): Promise<void> {
    if (otp === null || otp === '') {
      securityLog('AUTH_MFA_REQUIRED', { outcome: 'failure', userId: user.id, username });
      throw new AuthException(MFA_REQUIRED_MESSAGE, 401, MFA_REQUIRED_CODE);
    }
    let step: number | null;
    try {
      step = checkUserTotp(user, otp);
    } catch (e) {
      if (e instanceof MfaUnavailableError) securityLog('MFA_UNAVAILABLE', { outcome: 'error', userId: user.id, action: 'login' });
      throw e;
    }
    if (step === null || !(await consumeTotpStep(this.userRepository, user, step))) {
      this.recordLoginFailure(user.id, username, clientIp, 'bad_otp');
      throw new AuthException(LOGIN_FAILED_MESSAGE, 401);
    }
  }

  /**
   * OWASP A04-6: a hash with a lower cost than BCRYPT_COST (e.g. $2a$10$ from the Java backend) is upgraded while
   * the plaintext is known. Only the password column is written; a failure is logged and never blocks the login.
   */
  private async rehashIfWeak(user: User, password: string): Promise<void> {
    if (!bcryptNeedsRehash(user.password)) return;
    try {
      const upgraded = bcryptEncode(password);
      await this.userRepository.update({ id: user.id }, { password: upgraded });
      user.password = upgraded;
    } catch (e) {
      new Logger(AuthService.name).warn(`Password re-hash failed for user ${user.id}: ${(e as Error)?.message ?? String(e)}`);
    }
  }
}
