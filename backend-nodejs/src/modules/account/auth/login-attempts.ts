/*
 * OWASP A07-1: temporary lockout after repeated failures, kept in process memory
 * (no schema change; counters reset on restart and are PER INSTANCE: with several instances behind a load balancer
 * the counters must move to a shared store such as Redis, which is an infrastructure task).
 *
 * Usernames that do not exist are tracked exactly like real ones, so the lockout answer
 * cannot be used to tell whether an account exists (A07-2).
 */
/** Hard lock of one (username, client IP) pair after this many failures: 1, 2, 4 ... 60 minutes. */
export const LOGIN_MAX_FAILURES = 5;
/** Soft lock of a username from ALL clients after this many failures: short 429 (1, 2, 4, 5 minutes). */
export const ACCOUNT_SOFT_MAX_FAILURES = 20;
export const ACCOUNT_SOFT_MAX_LOCK_MS = 5 * 60_000;
const BASE_LOCK_MS = 60_000; // 1, 2, 4, ... minutes
const MAX_LOCK_MS = 60 * 60_000;
/** A record with no failure for this long is forgotten. */
const FORGET_AFTER_MS = 24 * 60 * 60_000;
const MAX_ENTRIES = 10_000;

export interface LockPolicy {
  maxLockMs?: number;
  forgetAfterMs?: number;
}

interface Entry {
  failures: number;
  lockedUntil: number;
  lastFailure: number;
}

export class LoginAttempts {
  private readonly entries = new Map<string, Entry>();

  constructor(
    private readonly maxFailures = LOGIN_MAX_FAILURES,
    private readonly now: () => number = Date.now,
    private readonly policy: LockPolicy = {},
  ) {}

  private key(username: string) {
    return username.toLowerCase();
  }

  /** Milliseconds the account is still locked for (0 = not locked). */
  lockedFor(username: string): number {
    const entry = this.entries.get(this.key(username));
    return entry ? Math.max(0, entry.lockedUntil - this.now()) : 0;
  }

  recordFailure(username: string): void {
    const now = this.now();
    if (this.entries.size >= MAX_ENTRIES) this.sweep(now);
    const key = this.key(username);
    let entry = this.entries.get(key);
    if (!entry || now - entry.lastFailure > (this.policy.forgetAfterMs ?? FORGET_AFTER_MS)) {
      entry = { failures: 0, lockedUntil: 0, lastFailure: now };
      this.entries.set(key, entry);
    }
    entry.failures++;
    entry.lastFailure = now;
    if (entry.failures >= this.maxFailures) {
      const lockMs = Math.min(BASE_LOCK_MS * 2 ** (entry.failures - this.maxFailures), this.policy.maxLockMs ?? MAX_LOCK_MS);
      entry.lockedUntil = now + lockMs;
    }
  }

  recordSuccess(username: string): void {
    this.entries.delete(this.key(username));
  }

  private sweep(now: number) {
    for (const [key, entry] of this.entries) {
      if (entry.lockedUntil <= now && now - entry.lastFailure > BASE_LOCK_MS) this.entries.delete(key);
    }
    // Still full (flood of distinct usernames): drop the oldest records.
    for (const key of this.entries.keys()) {
      if (this.entries.size < MAX_ENTRIES) break;
      this.entries.delete(key);
    }
  }
}

export type LockScope = 'client' | 'account';

/**
 * OWASP A07-1 login throttling. A per-USERNAME hard lock let anyone lock the victim's (or the admin's) account for
 * up to an hour by sending wrong passwords. Now:
 * - the hard lock (5 failures -> 1, 2, 4 ... 60 min) is per (username, client IP) pair: an attacker only locks
 *   himself out, the owner logging in from another address is not affected;
 * - per username (all addresses together) a much higher threshold (20) only SLOWS guessing down: a short 429
 *   (1, 2, 4, then 5 minutes at most) and an AUTH_ACCOUNT_THROTTLED event for the alerting.
 * clientIp is req.ip (honours TRUST_PROXY); the same generic 429 message is used for both scopes.
 */
export class LoginThrottle {
  readonly perClient: LoginAttempts;
  readonly perAccount: LoginAttempts;

  constructor(now: () => number = Date.now) {
    this.perClient = new LoginAttempts(LOGIN_MAX_FAILURES, now);
    this.perAccount = new LoginAttempts(ACCOUNT_SOFT_MAX_FAILURES, now, {
      maxLockMs: ACCOUNT_SOFT_MAX_LOCK_MS,
      forgetAfterMs: 60 * 60_000,
    });
  }

  private pair(username: string, clientIp: string) {
    return `${username}\u0000${clientIp || 'unknown'}`;
  }

  /** Remaining lock (ms) and which counter holds it; 0/null when the attempt may go on. */
  lockedFor(username: string, clientIp: string): { ms: number; scope: LockScope | null } {
    const client = this.perClient.lockedFor(this.pair(username, clientIp));
    if (client > 0) return { ms: client, scope: 'client' };
    const account = this.perAccount.lockedFor(username);
    return account > 0 ? { ms: account, scope: 'account' } : { ms: 0, scope: null };
  }

  recordFailure(username: string, clientIp: string): void {
    this.perClient.recordFailure(this.pair(username, clientIp));
    this.perAccount.recordFailure(username);
  }

  recordSuccess(username: string, clientIp: string): void {
    this.perClient.recordSuccess(this.pair(username, clientIp));
    this.perAccount.recordSuccess(username);
  }
}
