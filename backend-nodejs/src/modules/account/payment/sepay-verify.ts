import { createHmac, timingSafeEqual } from 'crypto';

/** SePay webhook (POST, public route). main.ts keeps the raw body of this path only: the signature covers those bytes. */
export const SEPAY_WEBHOOK_PATH = '/api/payment/sepay-webhook';

/** A signed webhook older (or newer) than this is refused, like SePay's reference code: limits replays. */
export const SEPAY_TIMESTAMP_TOLERANCE_SECONDS = 300;

export function sepaySignature(secret: string, timestamp: string, rawBody: Buffer): string {
  return 'sha256=' + createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest('hex');
}

/** X-SePay-Signature = "sha256=" + hex(HMAC-SHA256(secret, "<X-SePay-Timestamp>.<raw body>")). */
export function verifySepaySignature(
  input: { signature: unknown; timestamp: unknown; rawBody: Buffer | undefined },
  secret: string,
  nowMs: number = Date.now(),
): boolean {
  const { signature, timestamp, rawBody } = input;
  if (secret === '' || rawBody === undefined) return false;
  if (typeof signature !== 'string' || !/^sha256=[0-9a-f]{64}$/i.test(signature)) return false;
  if (typeof timestamp !== 'string' || !/^\d{1,12}$/.test(timestamp)) return false;
  if (Math.abs(nowMs / 1000 - Number(timestamp)) > SEPAY_TIMESTAMP_TOLERANCE_SECONDS) return false;
  return timingSafeEqual(Buffer.from(sepaySignature(secret, timestamp, rawBody)), Buffer.from(signature.toLowerCase()));
}
