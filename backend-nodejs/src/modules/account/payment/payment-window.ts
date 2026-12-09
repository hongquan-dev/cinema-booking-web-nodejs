/*
 * OWASP A04 (NOT IN JAVA): one place for the VNPay payment window and the PENDING clean-up delay.
 *
 * VNPay may still deliver the IPN for a payment made just before vnp_ExpireDate a little after it (retries,
 * network delay). The clean-up job therefore expires an unpaid PENDING order only after the payment window
 * plus a grace period; otherwise a late IPN would find EXPIRED and the paid order would need a refund.
 */

import { plusMinutes } from '../../../common/local-date-time';

/** vnp_ExpireDate = vnp_CreateDate + this many minutes. */
export const PAYMENT_EXPIRE_MINUTES = 15;

/** Extra minutes after vnp_ExpireDate during which a late IPN can still confirm a PENDING order. */
export const PAYMENT_IPN_GRACE_MINUTES = 5;

/** A PENDING ticket older than this many minutes is expired by TicketCleanupService (20). */
export const PENDING_EXPIRY_MINUTES = PAYMENT_EXPIRE_MINUTES + PAYMENT_IPN_GRACE_MINUTES;

/** End of the VNPay window of an order created at `createdAt` (= its vnp_ExpireDate), server local time. */
export function paymentExpiresAt(createdAt: string | null): string | null {
  return createdAt == null ? null : plusMinutes(createdAt, PAYMENT_EXPIRE_MINUTES);
}
