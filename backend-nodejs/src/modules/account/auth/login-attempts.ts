/*
 * OWASP A07-1: temporary account lockout after repeated failed logins, kept in process memory
 * (no schema change; counters reset on restart and are per instance).
 *
 * Usernames that do not exist are tracked exactly like real ones, so the lockout answer
 * cannot be used to tell whether an account exists (A07-2).
 */
export const LOGIN_MAX_FAILURES = 5;
const BASE_LOCK_MS = 60_000; // 1, 2, 4, ... minutes
const MAX_LOCK_MS = 60 * 60_000;
/** A record with no failure for this long is forgotten. */
const FORGET_AFTER_MS = 24 * 60 * 60_000;
const MAX_ENTRIES = 10_000;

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
    if (!entry || now - entry.lastFailure > FORGET_AFTER_MS) {
      entry = { failures: 0, lockedUntil: 0, lastFailure: now };
      this.entries.set(key, entry);
    }
    entry.failures++;
    entry.lastFailure = now;
    if (entry.failures >= this.maxFailures) {
      const lockMs = Math.min(BASE_LOCK_MS * 2 ** (entry.failures - this.maxFailures), MAX_LOCK_MS);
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
