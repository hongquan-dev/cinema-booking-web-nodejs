import { ValidationError } from '../../../../common/validation';
import { PaymentMethod } from '../../../../entities/enums';

/** OWASP A06-3: upper bound of seats in one order (limits mass seat holding). */
export const MAX_SEATS_PER_ORDER = 8;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/payment/create-url body (OWASP A06-1, A01-8). Only the booking intent is accepted:
 * the buyer comes from the JWT and every amount is computed by the server, so `userId` and
 * `totalPrice` (sent by the Java-era client) are ignored.
 */
export interface CreatePaymentDto {
  showtimeId: string;
  seatIds: string[];
  /** VNPAY when the client sends none */
  paymentMethod: PaymentMethod;
}

export function validateCreatePayment(body: Record<string, unknown>): CreatePaymentDto {
  const { showtimeId, seatIds, paymentMethod = 'VNPAY' } = body;
  if (typeof showtimeId !== 'string' || !UUID_RE.test(showtimeId)) {
    throw new ValidationError('showtimeId must be a valid UUID');
  }
  if (!Array.isArray(seatIds) || seatIds.length === 0) {
    throw new ValidationError('seatIds must be a non-empty array');
  }
  if (seatIds.length > MAX_SEATS_PER_ORDER) {
    throw new ValidationError(`You can book at most ${MAX_SEATS_PER_ORDER} seats per order`);
  }
  if (!seatIds.every((s) => typeof s === 'string' && UUID_RE.test(s))) {
    throw new ValidationError('seatIds must contain valid UUIDs');
  }
  const ids = (seatIds as string[]).map((s) => s.toLowerCase());
  if (new Set(ids).size !== ids.length) throw new ValidationError('seatIds must not contain duplicates');
  if (!PaymentMethod.includes(paymentMethod as PaymentMethod)) {
    throw new ValidationError(`paymentMethod must be one of ${PaymentMethod.join(', ')}`);
  }
  return { showtimeId: showtimeId.toLowerCase(), seatIds: ids, paymentMethod: paymentMethod as PaymentMethod };
}
