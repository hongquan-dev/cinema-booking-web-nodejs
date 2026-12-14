import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { DecimalColumn, LocalDateTimeColumn } from '../common/db-columns';

export const RefundStatus = ['PENDING', 'REFUNDED', 'REJECTED'] as const;
export type RefundStatus = (typeof RefundStatus)[number];

/**
 * USER_CANCELLED / ADMIN_CANCELLED: a paid (BOOKED) order cancelled through PUT /api/bookings/cancel/{orderCode};
 * PAID_AFTER_EXPIRY / PAID_AFTER_CANCELLATION: VNPay confirmed a payment for an order that was already
 * EXPIRED / CANCELLED (the seats may have been resold, so the order is not revived).
 * Bank transfers only (SePay, migrations/008): UNDERPAID (order not confirmed, the whole transfer goes back), OVERPAID
 * (order confirmed, the excess goes back), DUPLICATE_PAYMENT (transfer for an order that is already paid).
 */
export const RefundReason = [
  'USER_CANCELLED',
  'ADMIN_CANCELLED',
  'PAID_AFTER_EXPIRY',
  'PAID_AFTER_CANCELLATION',
  'UNDERPAID',
  'OVERPAID',
  'DUPLICATE_PAYMENT',
] as const;
export type RefundReason = (typeof RefundReason)[number];

/**
 * OWASP A06-7/A08-B2 (NOT IN JAVA): money to give back, processed by an admin through /api/admin/refunds.
 * Created by migrations/004-payment-transactions.sql (synchronize=false). user_id / processed_by have no FK so the
 * record survives the deletion of the user. The actual VNPay refund (vnp_Command=refund) is done outside the app.
 */
@Entity({ name: 'refund_requests' })
@Index('ix_refund_requests_status_created', ['status', 'createdAt'])
@Index('ix_refund_requests_order_code', ['orderCode'])
export class RefundRequest {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'varchar', name: 'order_code', length: 50 })
  orderCode: string;

  @Column({ type: 'uuid', name: 'user_id', nullable: true })
  userId: string | null;

  /** VND */
  @DecimalColumn('amount', { nullable: false })
  amount: number;

  @Column({ type: 'varchar', name: 'reason', length: 30 })
  reason: RefundReason;

  /** The bank transfer to give back, "SEPAY-<id>" (NULL for VNPay and cancellations) */
  @Column({ type: 'varchar', name: 'transaction_ref', length: 50, nullable: true })
  transactionRef: string | null;

  @Column({ type: 'varchar', name: 'status', length: 20 })
  status: RefundStatus;

  @LocalDateTimeColumn('created_at', { update: false })
  createdAt: string | null;

  @LocalDateTimeColumn('processed_at')
  processedAt: string | null;

  @Column({ type: 'uuid', name: 'processed_by', nullable: true })
  processedBy: string | null;
}
