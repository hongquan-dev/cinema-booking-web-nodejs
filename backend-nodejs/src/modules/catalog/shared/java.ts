/** String.trim(): strips code points <= U+0020 only (JS trim() also strips Unicode spaces). */
export function javaTrim(s: string): string {
  let a = 0;
  let b = s.length;
  while (a < b && s.charCodeAt(a) <= 0x20) a++;
  while (b > a && s.charCodeAt(b - 1) <= 0x20) b--;
  return s.slice(a, b);
}

/** `s == null || s.trim().isEmpty()` */
export function isNullOrBlank(s: string | null | undefined): boolean {
  return s == null || javaTrim(s) === '';
}

/** Message of Hibernate's StaleObjectStateException when merging a detached entity whose id does not exist. */
export function staleStateMessage(entityClass: string, id: string): string {
  return `Row was updated or deleted by another transaction (or unsaved-value mapping was incorrect): [com.example.cinema_booking_backend.entity.${entityClass}#${id}]`;
}

/** Bean property from Jackson output: present -> value, absent -> Java field initializer. */
export function prop<T>(bean: Record<string, any>, name: string, javaDefault: T): T {
  return Object.prototype.hasOwnProperty.call(bean, name) ? bean[name] : javaDefault;
}

/** java.lang.IllegalArgumentException (controllers catch it separately from other exceptions). */
export class IllegalArgumentException extends Error {}

/** Message of the NullPointerException raised when calling a method on a null local variable. */
export function npeMessage(method: string, variable: string): string {
  return `Cannot invoke "${method}" because "${variable}" is null`;
}

/** Shared `extractPublicIdFromUrl` of MovieService / PostService. */
export function extractPublicIdFromUrl(url: string | null, folder: string): string | null {
  if (url == null || !url.includes(folder)) return null;
  const partAfterFolder = url.substring(url.indexOf(folder));
  const dot = partAfterFolder.lastIndexOf('.');
  if (dot < 0) return null; // StringIndexOutOfBoundsException caught -> null
  return partAfterFolder.substring(0, dot);
}
