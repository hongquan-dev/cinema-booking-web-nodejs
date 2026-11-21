/**
 * Jackson writes every getter, including null ones. TypeORM entities may lack
 * own properties that were never assigned, so each entity lists its JSON keys.
 */
export function jsonOf(obj: any, keys: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of keys) out[k] = obj[k] === undefined ? null : obj[k];
  return out;
}
