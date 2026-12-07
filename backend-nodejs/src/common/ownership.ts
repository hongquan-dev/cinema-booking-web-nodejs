import type { User } from '../entities/user.entity';

/**
 * OWASP A01-6/A01-9: object-level access check. Personal data (tickets, orders, chat) is visible only to its
 * owner; ROLE_ADMIN is the explicit exception. Callers answer "not found" on false so the response does not
 * confirm that someone else's object exists.
 */
export function isOwnerOrAdmin(ownerId: string | null | undefined, me: User | null | undefined): boolean {
  if (me == null) return false;
  if (me.role === 'ROLE_ADMIN') return true;
  return ownerId != null && ownerId.toLowerCase() === me.id.toLowerCase();
}

export function isAdmin(me: User | null | undefined): boolean {
  return me?.role === 'ROLE_ADMIN';
}
