/**
 * OWASP A07-7: grace window for refresh-token rotation. Reuse detection revokes every session when a rotated-out
 * token comes back, but two legitimate refreshes sent in parallel with the same cookie (a browser without
 * navigator.locks, two tabs) also present it twice. The hash of the token just rotated out is remembered per user
 * for REFRESH_GRACE_MS: presented again inside the window it only gets a new access token (no new cookie, nothing
 * revoked); after the window it is a replay again (all sessions revoked).
 * In process memory, per instance (several instances need a shared store: infrastructure task).
 */
export const REFRESH_GRACE_MS = 10_000;
const MAX_ENTRIES = 10_000;

interface Entry {
  hash: string;
  at: number;
}

export class RefreshGraceWindow {
  private readonly entries = new Map<string, Entry>();

  constructor(
    public now: () => number = Date.now,
    private readonly windowMs = REFRESH_GRACE_MS,
  ) {}

  /** `hash` (the token being rotated out) stays accepted for windowMs. */
  remember(userId: string, hash: string): void {
    const now = this.now();
    if (this.entries.size >= MAX_ENTRIES) this.sweep(now);
    this.entries.delete(userId); // re-insert: Map order = age order for the sweep
    this.entries.set(userId, { hash, at: now });
  }

  /** True when `hash` is the token of this user rotated out less than windowMs ago. */
  accepts(userId: string, hash: string, same: (a: string, b: string) => boolean): boolean {
    const entry = this.entries.get(userId);
    if (!entry) return false;
    if (this.now() - entry.at > this.windowMs) {
      this.entries.delete(userId);
      return false;
    }
    return same(entry.hash, hash);
  }

  forget(userId: string): void {
    this.entries.delete(userId);
  }

  private sweep(now: number) {
    for (const [key, entry] of this.entries) {
      if (now - entry.at > this.windowMs || this.entries.size >= MAX_ENTRIES) this.entries.delete(key);
      else break;
    }
  }
}
