import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomBytes } from 'crypto';
import { AuthException } from '../../../common/errors';
import { securityLog } from '../../../common/security-log';
import { checkPasswordPolicy } from '../../../common/validation';
import { User } from '../../../entities/user.entity';
import { bcryptEncode, bcryptMatches } from '../common/java-compat';
import { eqOrNull } from '../common/spring-data';
import type { SignUpDto } from './dto/signup.dto';
import { LoginAttempts } from './login-attempts';

/** OWASP A07-2: one answer for "unknown username" and "wrong password". */
export const LOGIN_FAILED_MESSAGE = 'Invalid username or password';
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
  /** OWASP A07-1: per-username lockout (in memory) */
  readonly loginAttempts = new LoginAttempts();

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

  async logIn(username: string, password: string): Promise<User> {
    // OWASP A07-1: a locked account is refused before the password is even checked
    if (this.loginAttempts.lockedFor(username) > 0) {
      securityLog('AUTH_LOGIN_LOCKED', { outcome: 'failure', username });
      throw new AuthException(LOGIN_LOCKED_MESSAGE, 429);
    }

    const user = await this.userRepository.findOne({ where: { username } });
    // OWASP A07-2: always one bcrypt comparison, same 401 + message for unknown user and wrong password
    const ok = bcryptMatches(password, user ? user.password : getDummyHash());
    if (!user || !ok) {
      this.loginAttempts.recordFailure(username);
      // A09-1: same event for unknown user and wrong password (userId only when the account exists)
      securityLog('AUTH_LOGIN_FAILED', { outcome: 'failure', userId: user?.id ?? null, username, reason: 'bad_credentials' });
      const lockedMs = this.loginAttempts.lockedFor(username);
      if (lockedMs > 0) {
        securityLog('AUTH_ACCOUNT_LOCKED', { outcome: 'failure', userId: user?.id ?? null, username, lockedSec: Math.ceil(lockedMs / 1000) });
      }
      throw new AuthException(LOGIN_FAILED_MESSAGE, 401);
    }
    this.loginAttempts.recordSuccess(username);
    securityLog('AUTH_LOGIN_SUCCESS', { outcome: 'success', userId: user.id, username });
    return user;
  }
}
