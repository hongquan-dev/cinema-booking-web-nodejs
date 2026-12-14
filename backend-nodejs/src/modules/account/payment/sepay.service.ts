import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { nowLocalDateTime } from '../../../common/local-date-time';
import { securityLog } from '../../../common/security-log';
import { appConfig } from '../../../config';
import type { PaymentMethod, TicketStatus } from '../../../entities/enums';
import type { PaymentTransactionStatus } from '../../../entities/payment-transaction.entity';
import type { RefundReason } from '../../../entities/refund-request.entity';
import { Ticket } from '../../../entities/ticket.entity';
import type { User } from '../../../entities/user.entity';
import { LOCK_ORDER_TICKETS_SQL } from '../booking/booking.service';
import { HIBERNATE_SQL, translateSqlError } from '../common/spring-data';
import { createRefundRequest, recordSepayTransaction, sepayDate } from './payment-ledger';
import { type PendingOrder, PaymentService } from './payment.service';
import { buildVietQr } from './vietqr';

/** What the QR page shows; polled until `status` leaves PENDING. */
export interface SepayOrder extends PendingOrder {
  status: TicketStatus;
  paymentMethod: PaymentMethod;
  /** null when the order cannot be paid by transfer any more (paid, cancelled, expired, or a VNPay order) */
  transfer: {
    qrContent: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
    content: string;
    amount: number;
  } | null;
}

/** The fields of the SePay webhook body this service uses (https://docs.sepay.vn/tich-hop-webhooks.html). */
interface SepayTransfer {
  sepayId: number;
  orderCode: string;
  amount: number;
  gateway: string;
  payDate: string | null;
  referenceCode: string;
}

/** Order code as written by BookingService.newOrderCode: yyMMdd + 12 Crockford base32 symbols. */
const ORDER_CODE_PATTERN = '(\\d{6}[0-9A-HJKMNP-TV-Z]{12})';

const text = (v: unknown) => (typeof v === 'string' ? v : '');

/** Payment by bank transfer: VietQR code of an order, and the SePay webhook that confirms it. */
@Injectable()
export class SepayService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /** Transfer content of an order: prefix + order code, the "payment code" SePay recognizes. */
  static transferContent(orderCode: string): string {
    return appConfig.sepay.codePrefix + orderCode;
  }

  /** Order code found in a transfer: SePay's `code`, else the raw content (banks add text around it, or spaces). */
  static orderCodeOf(body: Record<string, unknown>): string | null {
    const re = new RegExp(appConfig.sepay.codePrefix + ORDER_CODE_PATTERN, 'i');
    for (const value of [text(body.code), text(body.content), text(body.content).replace(/\s+/g, '')]) {
      const found = re.exec(value);
      if (found) return found[1].toUpperCase();
    }
    return null;
  }

  /** Order total in whole VND (a bank transfer has no decimals). */
  static amountOf(tickets: Ticket[]): number {
    return Math.round(PaymentService.orderAmount(tickets) / 100);
  }

  /** The user's own order with its QR code, or null (unknown order, or someone else's). */
  async getOrder(orderCode: string, user: User): Promise<SepayOrder | null> {
    const tickets = await this.dataSource.manager.find(Ticket, { where: { orderCode } });
    if (tickets.length === 0 || tickets.some((t) => t.user?.id !== user.id)) return null;
    const order = PaymentService.toPendingOrder(tickets, nowLocalDateTime());
    const status = tickets.some((t) => t.status === 'PENDING') ? 'PENDING' : (tickets[0].status as TicketStatus);
    const paymentMethod = tickets[0].paymentMethod ?? 'VNPAY';
    const payable = order.payable && status === 'PENDING';
    let transfer: SepayOrder['transfer'] = null;
    if (payable && paymentMethod === 'SEPAY' && appConfig.sepay.configured) {
      const { bankBin, bankName, accountNumber, accountName } = appConfig.sepay;
      const content = SepayService.transferContent(orderCode);
      const amount = SepayService.amountOf(tickets);
      const qrContent = buildVietQr({ bankBin, accountNumber, amount, content });
      transfer = { qrContent, bankName, accountNumber, accountName, content, amount };
    }
    return { ...order, payable, status, paymentMethod, transfer };
  }

  /**
   * One signature-valid webhook. True = handled (SePay gets {"success": true}); false = refused, SePay shows it as
   * failed. Throws on a database error: the controller answers 500 and SePay may send the webhook again.
   *
   * The account is a normal bank account, so transfers that have nothing to do with an order are expected: they are
   * acknowledged, and neither stored nor logged beyond their SePay id.
   */
  async processWebhook(body: Record<string, unknown>): Promise<boolean> {
    const sepayId = Number(body.id);
    const amount = Number(body.transferAmount);
    if (!Number.isSafeInteger(sepayId) || !Number.isSafeInteger(amount) || amount <= 0) return false;
    const orderCode = body.transferType === 'in' ? SepayService.orderCodeOf(body) : null;
    if (orderCode === null) {
      securityLog('PAYMENT_TRANSFER_IGNORED', { level: 'INFO', sepayId });
      return true;
    }
    // accountNumber = the bank account; subAccount = its virtual account (VA), when the QR code uses one
    const account = appConfig.sepay.accountNumber;
    if (text(body.accountNumber) !== account && text(body.subAccount) !== account) {
      securityLog('PAYMENT_MERCHANT_INVALID', { outcome: 'failure', source: 'sepay', orderCode, sepayId });
      return false;
    }
    await this.applyTransfer({
      sepayId,
      orderCode,
      amount,
      gateway: text(body.gateway),
      payDate: sepayDate(body.transactionDate),
      referenceCode: text(body.referenceCode),
    });
    return true;
  }

  /**
   * Applies a transfer to its order in one transaction, under the same ticket locks as the VNPay IPN and
   * cancelBooking. The full amount on a PENDING order books it. Money that cannot be used (too little, too much, order
   * already paid / expired / cancelled) is queued for refund: an order that released its seats is never revived.
   */
  private async applyTransfer(transfer: SepayTransfer): Promise<void> {
    const { sepayId, orderCode, amount } = transfer;
    const log = { source: 'sepay', orderCode, sepayId, amount };
    await this.dataSource.transaction(async (m) => {
      const rows: { id: string }[] = await m.query(LOCK_ORDER_TICKETS_SQL, [orderCode]);
      const tickets = rows.length ? await m.find(Ticket, { where: rows.map((r) => ({ id: r.id })) }) : [];
      if (tickets.length === 0) {
        securityLog('PAYMENT_ORDER_NOT_FOUND', { outcome: 'failure', ...log });
        return;
      }
      const userId = tickets[0].user?.id ?? null;
      const expected = SepayService.amountOf(tickets);
      const pending = tickets.every((t) => t.status === 'PENDING');
      const confirmed = pending && amount >= expected;

      let refund: { amount: number; reason: RefundReason } | null = null;
      if (confirmed) {
        if (amount > expected) refund = { amount: amount - expected, reason: 'OVERPAID' };
      } else if (pending) {
        refund = { amount, reason: 'UNDERPAID' };
      } else if (tickets.some((t) => t.status === 'BOOKED')) {
        refund = { amount, reason: 'DUPLICATE_PAYMENT' };
      } else {
        const expired = tickets.some((t) => t.status === 'EXPIRED');
        refund = { amount, reason: expired ? 'PAID_AFTER_EXPIRY' : 'PAID_AFTER_CANCELLATION' };
      }

      const status: PaymentTransactionStatus = confirmed ? 'CONFIRMED' : 'NEEDS_REFUND';
      if ((await recordSepayTransaction(m, { ...transfer, status })) === 'REPLAY') {
        securityLog('PAYMENT_IPN_REPLAY', { level: 'INFO', userId, ...log, status: tickets[0].status });
        return;
      }

      const previousStatus = tickets[0].status;
      if (confirmed) {
        for (const ticket of tickets) ticket.status = 'BOOKED';
        try {
          await m.save(tickets);
        } catch (e) {
          throw translateSqlError(e, HIBERNATE_SQL.updateTicket);
        }
        securityLog('PAYMENT_CONFIRMED', { outcome: 'success', userId, ...log });
      }
      if (refund) {
        securityLog('PAYMENT_NEEDS_REFUND', {
          outcome: 'failure',
          userId,
          ...log,
          expected,
          status: previousStatus,
          reason: refund.reason,
        });
        await createRefundRequest(m, { orderCode, userId, ...refund, transactionRef: `SEPAY-${sepayId}` });
      }
    });
  }
}
