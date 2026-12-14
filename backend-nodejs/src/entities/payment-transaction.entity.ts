import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { DecimalColumn, LocalDateTimeColumn } from '../common/db-columns';
import type { PaymentMethod } from './enums';

/** CONFIRMED: applied to a PENDING order; NEEDS_REFUND: paid for an EXPIRED/CANCELLED order; IGNORED: anything else. */
export const PaymentTransactionStatus = ['CONFIRMED', 'IGNORED', 'NEEDS_REFUND'] as const;
export type PaymentTransactionStatus = (typeof PaymentTransactionStatus)[number];

/**
 * OWASP A08-B2/A06-7 (NOT IN JAVA): one row per signature-valid VNPay IPN, created by
 * migrations/004-payment-transactions.sql (synchronize=false, the decorators only document the schema).
 * Since migrations/008 also one row per SePay bank transfer of an order (provider SEPAY, replay guard sepay_id).
 * The UNIQUE vnp_transaction_no is the replay guard of PaymentService.processIpn (INSERT ... ON CONFLICT DO NOTHING).
 */
@Entity({ name: 'payment_transactions' })
@Index('ix_payment_transactions_order_code', ['orderCode'])
export class PaymentTransaction {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'varchar', name: 'order_code', length: 50 })
  orderCode: string;

  /** NULL when VNPay sent no transaction number (or "0"): such rows are never treated as replays. */
  @Column({ type: 'varchar', name: 'vnp_transaction_no', length: 50, nullable: true, unique: true })
  vnpTransactionNo: string | null;

  @Column({ type: 'varchar', name: 'provider', length: 10, default: 'VNPAY' })
  provider: PaymentMethod;

  /** SePay transaction id; NULL for VNPay */
  @Column({ type: 'bigint', name: 'sepay_id', nullable: true, unique: true })
  sepayId: string | null;

  /** Bank reference of a SePay transfer (FT...) */
  @Column({ type: 'varchar', name: 'reference_code', length: 100, nullable: true })
  referenceCode: string | null;

  /** VND (vnp_Amount / 100). */
  @DecimalColumn('amount', { nullable: false })
  amount: number;

  @Column({ type: 'varchar', name: 'response_code', length: 10, nullable: true })
  responseCode: string | null;

  @Column({ type: 'varchar', name: 'transaction_status', length: 10, nullable: true })
  transactionStatus: string | null;

  @Column({ type: 'varchar', name: 'bank_code', length: 20, nullable: true })
  bankCode: string | null;

  /** vnp_PayDate (yyyyMMddHHmmss, GMT+7) as a LocalDateTime. */
  @LocalDateTimeColumn('pay_date')
  payDate: string | null;

  @Column({ type: 'varchar', name: 'status', length: 20 })
  status: PaymentTransactionStatus;

  @LocalDateTimeColumn('created_at', { update: false })
  createdAt: string | null;
}
