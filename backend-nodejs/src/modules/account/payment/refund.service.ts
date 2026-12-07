import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { nowLocalDateTime } from '../../../common/local-date-time';
import { securityLog } from '../../../common/security-log';
import { RefundRequest, type RefundStatus } from '../../../entities/refund-request.entity';
import type { User } from '../../../entities/user.entity';
import { JavaIllegalArgumentException } from '../common/java-compat';

export const REFUND_PAGE_MAX_SIZE = 100;

export class RefundNotFoundError extends Error {
  constructor() {
    super('Refund request not found');
  }
}

export interface RefundPage {
  content: RefundRequest[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/**
 * OWASP A06-7/A08-B2 (NOT IN JAVA): admin side of the refund queue (refund_requests, migrations/004).
 * Marking a request REFUNDED only records that the money was given back (VNPay merchant portal or the
 * vnp_Command=refund API, outside this app); REJECTED closes it without a refund.
 */
@Injectable()
export class RefundService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /** Newest first; page is 1-based. */
  async list(status: RefundStatus | null, page: number, size: number): Promise<RefundPage> {
    if (page < 1) throw new JavaIllegalArgumentException('page must be at least 1');
    if (size < 1 || size > REFUND_PAGE_MAX_SIZE) {
      throw new JavaIllegalArgumentException(`size must be between 1 and ${REFUND_PAGE_MAX_SIZE}`);
    }
    const [content, totalElements] = await this.dataSource.manager.findAndCount(RefundRequest, {
      where: status ? { status } : {},
      order: { createdAt: 'DESC', id: 'ASC' },
      skip: (page - 1) * size,
      take: size,
    });
    return { content, page, size, totalElements, totalPages: Math.ceil(totalElements / size) };
  }

  /** PENDING -> REFUNDED | REJECTED, once; processed_by is the admin of the JWT. */
  async process(id: string, status: Exclude<RefundStatus, 'PENDING'>, admin: User): Promise<RefundRequest> {
    return this.dataSource.transaction(async (m) => {
      // row lock: two admins cannot process the same request concurrently
      const rows: unknown[] = await m.query('SELECT r.id FROM refund_requests r WHERE r.id = $1 FOR UPDATE', [id]);
      const refund = rows.length ? await m.findOne(RefundRequest, { where: { id } }) : null;
      if (refund == null) throw new RefundNotFoundError();
      if (refund.status !== 'PENDING') {
        throw new JavaIllegalArgumentException(`Refund request has already been processed (${refund.status}).`);
      }
      refund.status = status;
      refund.processedAt = nowLocalDateTime();
      refund.processedBy = admin.id;
      const saved = await m.save(refund);
      securityLog('REFUND_PROCESSED', {
        level: 'INFO',
        outcome: 'success',
        refundId: id,
        orderCode: refund.orderCode,
        amount: refund.amount,
        status,
      });
      return saved;
    });
  }
}
