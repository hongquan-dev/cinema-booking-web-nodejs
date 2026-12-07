import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Equal, IsNull, Repository } from 'typeorm';
import { checkUserTotp, encryptMfaSecret, MfaUnavailableError, requireMfaKey } from '../../../auth/mfa';
import { generateTotpSecret, otpauthUrl } from '../../../auth/totp';
import { AuthException } from '../../../common/errors';
import { securityLog } from '../../../common/security-log';
import { User } from '../../../entities/user.entity';
import { LoginAttempts } from '../auth/login-attempts';
import { bcryptMatches } from '../common/java-compat';

export const MFA_INVALID_CODE_MESSAGE = 'Invalid authentication code';
export const MFA_LOCKED_MESSAGE = 'Too many invalid authentication codes. Please try again later';
export const MFA_ALREADY_ENABLED_MESSAGE = 'Two-factor authentication is already enabled';
export const MFA_NOT_ENABLED_MESSAGE = 'Two-factor authentication is not enabled';
export const MFA_SETUP_FIRST_MESSAGE = 'Start the two-factor setup first';
export const MFA_DISABLE_FAILED_MESSAGE = 'Current password or authentication code is incorrect';
export const MFA_SETUP_FAILED_MESSAGE = 'Current password is incorrect';

/**
 * Stores an accepted step only if mfa_last_step did not move since the user row was read (compare-and-set),
 * so two concurrent requests cannot both use the same code. Returns false when the code was used meanwhile.
 */
export async function consumeTotpStep(
  repo: Repository<User>,
  user: User,
  step: number,
  extra: Partial<Pick<User, 'mfaEnabled' | 'mfaSecretEnc'>> = {},
): Promise<boolean> {
  const last = user.mfaLastStep ?? null;
  const res = await repo.update({ id: user.id, mfaLastStep: last === null ? IsNull() : Equal(last) }, { mfaLastStep: step, ...extra });
  if (res?.affected === 0) return false;
  user.mfaLastStep = step;
  Object.assign(user, extra);
  return true;
}

/** OWASP A07-9: TOTP enrolment for the authenticated user (/api/users/me/mfa/*). */
@Injectable()
export class MfaService {
  /**
   * wrong passwords/codes per user id (setup/enable/disable): locked after 5, 429. Kept per user id (not per
   * (user, IP) like the login, OWASP A07-1): these routes need the user's own access token, so a third party cannot
   * lock anyone out through them, and a per-IP key would let a stolen session guess the password from many IPs.
   */
  readonly attempts = new LoginAttempts();

  constructor(@InjectRepository(User) private readonly userRepository: Repository<User>) {}

  private async load(userId: string): Promise<User> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) throw new AuthException('User not found', 404);
    return user;
  }

  private key(event: 'MFA_SETUP' | 'MFA_ENABLED' | 'MFA_DISABLED', userId: string): Buffer {
    try {
      return requireMfaKey();
    } catch (e) {
      securityLog('MFA_UNAVAILABLE', { outcome: 'error', userId, action: event });
      throw e;
    }
  }

  private assertNotLocked(user: User) {
    if (this.attempts.lockedFor(user.id) > 0) {
      securityLog('MFA_LOCKED', { outcome: 'failure', userId: user.id });
      throw new AuthException(MFA_LOCKED_MESSAGE, 429);
    }
  }

  /** wrong code: counted; the failure that locks answers 429, the others 400 */
  private fail(user: User, event: 'MFA_SETUP_FAILED' | 'MFA_ENABLE_FAILED' | 'MFA_DISABLE_FAILED', reason: string, message: string): never {
    this.attempts.recordFailure(user.id);
    securityLog(event, { outcome: 'failure', userId: user.id, reason });
    if (this.attempts.lockedFor(user.id) > 0) {
      securityLog('MFA_LOCKED', { outcome: 'failure', userId: user.id });
      throw new AuthException(MFA_LOCKED_MESSAGE, 429);
    }
    throw new AuthException(message, 400);
  }

  async status(userId: string): Promise<{ enabled: boolean }> {
    const user = await this.load(userId);
    return { enabled: user.mfaEnabled === true };
  }

  /**
   * New pending secret (MFA stays off until enable). Calling it again replaces the pending secret.
   * Needs the current password: a stolen access token alone cannot enrol the attacker's authenticator.
   */
  async setup(userId: string, currentPassword: string): Promise<{ secret: string; otpauthUrl: string }> {
    const user = await this.load(userId);
    this.assertNotLocked(user);
    if (user.mfaEnabled) throw new AuthException(MFA_ALREADY_ENABLED_MESSAGE, 400);
    const key = this.key('MFA_SETUP', user.id);
    if (!bcryptMatches(currentPassword, user.password)) {
      this.fail(user, 'MFA_SETUP_FAILED', 'bad_password', MFA_SETUP_FAILED_MESSAGE);
    }
    this.attempts.recordSuccess(user.id);
    const secret = generateTotpSecret();
    await this.userRepository.update(
      { id: user.id },
      { mfaSecretEnc: encryptMfaSecret(secret, key, user.id), mfaEnabled: false, mfaLastStep: null },
    );
    securityLog('MFA_SETUP', { outcome: 'success', userId: user.id });
    return { secret, otpauthUrl: otpauthUrl(secret, user.username) };
  }

  /** Returns the user; the caller revokes every other session (MfaController: new token_version + new tokens). */
  async enable(userId: string, code: string): Promise<User> {
    const user = await this.load(userId);
    this.assertNotLocked(user);
    if (user.mfaEnabled) throw new AuthException(MFA_ALREADY_ENABLED_MESSAGE, 400);
    if (!user.mfaSecretEnc) throw new AuthException(MFA_SETUP_FIRST_MESSAGE, 400);
    const step = checkUserTotp(user, code, this.key('MFA_ENABLED', user.id));
    if (step === null || !(await consumeTotpStep(this.userRepository, user, step, { mfaEnabled: true }))) {
      this.fail(user, 'MFA_ENABLE_FAILED', 'bad_code', MFA_INVALID_CODE_MESSAGE);
    }
    this.attempts.recordSuccess(user.id);
    securityLog('MFA_ENABLED', { outcome: 'success', userId: user.id });
    return user;
  }

  /** Needs both the current password and a valid code (a stolen session alone cannot turn MFA off). */
  async disable(userId: string, currentPassword: string, code: string): Promise<User> {
    const user = await this.load(userId);
    this.assertNotLocked(user);
    if (!user.mfaEnabled) throw new AuthException(MFA_NOT_ENABLED_MESSAGE, 400);
    const key = this.key('MFA_DISABLED', user.id);
    const passwordOk = bcryptMatches(currentPassword, user.password);
    const step = checkUserTotp(user, code, key);
    if (!passwordOk || step === null) {
      this.fail(user, 'MFA_DISABLE_FAILED', passwordOk ? 'bad_code' : 'bad_password', MFA_DISABLE_FAILED_MESSAGE);
    }
    if (!(await consumeTotpStep(this.userRepository, user, step, { mfaEnabled: false, mfaSecretEnc: null }))) {
      this.fail(user, 'MFA_DISABLE_FAILED', 'code_reused', MFA_DISABLE_FAILED_MESSAGE);
    }
    this.attempts.recordSuccess(user.id);
    securityLog('MFA_DISABLED', { outcome: 'success', userId: user.id });
    return user;
  }
}

export { MfaUnavailableError };
