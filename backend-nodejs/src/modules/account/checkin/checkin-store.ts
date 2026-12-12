import type { EntityManager } from 'typeorm';
import { formatLocalDateTime } from '../../../common/local-date-time';
import { securityLog } from '../../../common/security-log';
import type { CheckinMethod } from '../../../entities/order-checkin.entity';
import { isUndefinedTable } from '../payment/payment-ledger';

/** Check-in of one order, as shown in the order lists and the order detail. */
export interface CheckinInfo {
  checkedInAt: string;
  method: CheckinMethod;
  printedAt: string | null;
  printCount: number;
}

let unavailableLogged = false;

/** Logs once per process that migrations/006-checkin.sql has not been applied. */
export function logCheckinUnavailable(): void {
  if (unavailableLogged) return;
  unavailableLogged = true;
  securityLog('CHECKIN_UNAVAILABLE', { outcome: 'error', level: 'ALERT', table: 'order_checkins' });
}

/**
 * Check-ins of the given orders. Read-only callers (order lists, order detail) must keep working while
 * migration 006 is not applied: a missing table (42P01) yields "no check-in" and an ALERT is logged once.
 * Run outside a transaction (a failed statement would abort it).
 */
export async function loadCheckins(m: Pick<EntityManager, 'query'>, orderCodes: string[]): Promise<Map<string, CheckinInfo>> {
  const result = new Map<string, CheckinInfo>();
  const codes = [...new Set(orderCodes)];
  if (codes.length === 0) return result;
  try {
    const rows: { order_code: string; checked_in_at: string; method: CheckinMethod; printed_at: string | null; print_count: number }[] =
      await m.query(
        'SELECT c.order_code, c.checked_in_at, c.method, c.printed_at, c.print_count FROM order_checkins c ' +
          'WHERE c.order_code = ANY($1::varchar[])',
        [codes],
      );
    for (const r of rows) {
      result.set(r.order_code, {
        checkedInAt: formatLocalDateTime(r.checked_in_at) as string,
        method: r.method,
        printedAt: formatLocalDateTime(r.printed_at),
        printCount: Number(r.print_count ?? 0),
      });
    }
  } catch (e) {
    if (!isUndefinedTable(e)) throw e;
    logCheckinUnavailable();
  }
  return result;
}
