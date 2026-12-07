import { timingSafeEqual } from 'crypto';
import { javaUrlEncode, VNPAYConfig } from './vnpay.config';

/** Query string as parsed by Express: repeated keys / brackets may yield non-string values. */
export type VnpQuery = Record<string, unknown>;

/**
 * Hash data VNPay signs on the Return URL / IPN: every non-empty vnp_* param except vnp_SecureHash(Type),
 * sorted by name, value encoded exactly like PaymentService.buildPaymentUrl (java URLEncoder, US-ASCII).
 */
export function buildSignData(query: VnpQuery): string {
  return Object.keys(query)
    .filter((k) => k.startsWith('vnp_') && k !== 'vnp_SecureHash' && k !== 'vnp_SecureHashType')
    .filter((k) => typeof query[k] === 'string' && (query[k] as string).length > 0)
    .sort()
    .map((k) => k + '=' + javaUrlEncode(query[k] as string, 'US-ASCII'))
    .join('&');
}

/** True only if the params were signed by VNPay with our hash secret and not modified (A08-1). */
export function verifyVnpaySignature(query: VnpQuery, hashSecret: string): boolean {
  const received = query['vnp_SecureHash'];
  if (typeof received !== 'string' || !/^[0-9a-fA-F]{128}$/.test(received)) return false;
  // every vnp_* value must be a plain string, otherwise the signed data is ambiguous
  if (Object.keys(query).some((k) => k.startsWith('vnp_') && typeof query[k] !== 'string')) return false;

  const expected = Buffer.from(VNPAYConfig.hmacSHA512(hashSecret, buildSignData(query)), 'hex');
  const actual = Buffer.from(received, 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
