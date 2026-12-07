/**
 * OWASP A05-3: Spring Data's escaping for derived `...Containing` LIKE parameters (escape character '\').
 * '%', '_' and '\' typed by the user are matched literally; use with `LIKE :param ESCAPE '\'` (LIKE_ESCAPE).
 */
export function likeContaining(value: string): string {
  return '%' + value.replace(/[\\%_]/g, (c) => '\\' + c) + '%';
}

/** Same as likeContaining but keeps null (for `CAST(:p AS text) IS NULL OR ... LIKE :p` filters). */
export function likeContainingOrNull(value: string | null | undefined): string | null {
  return value == null ? null : likeContaining(value);
}

/** SQL clause to append after `LIKE <pattern>` (backslash, as with standard_conforming_strings=on). */
export const LIKE_ESCAPE = "ESCAPE '\\'";
