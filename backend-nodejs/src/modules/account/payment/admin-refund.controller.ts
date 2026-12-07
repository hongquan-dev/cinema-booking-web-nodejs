import { Controller, Get, Param, Put, Query } from '@nestjs/common';
import { CurrentUser } from '../../../auth/current-user.decorator';
import { clientMessage } from '../../../common/errors';
import { EnumPipe, IntPipe, UuidPipe } from '../../../common/pipes';
import { ResponseEntity } from '../../../common/response-entity';
import { ValidationError, validateBody } from '../../../common/validation';
import { RefundStatus } from '../../../entities/refund-request.entity';
import type { User } from '../../../entities/user.entity';
import { JsonBody } from '../common/jackson';
import { isIllegalArgument, javaMessageOf } from '../common/java-compat';
import { RefundNotFoundError, RefundService } from './refund.service';

const PROCESS_REFUND_SCHEMA = {
  status: { required: true, max: 20, values: ['REFUNDED', 'REJECTED'] as const },
};

/**
 * OWASP A06-7/A08-B2 (NOT IN JAVA): refund queue for admins. ROLE_ADMIN is enforced by SecurityMiddleware
 * (/api/admin/**) and the PUT is written to the audit trail by AuditInterceptor.
 *   GET /api/admin/refunds?status=PENDING|REFUNDED|REJECTED&page=1&size=20 -> 200 {data: page, message}
 *   PUT /api/admin/refunds/{id}  {status: REFUNDED|REJECTED}               -> 200 {data, message} / 400 / 404
 */
@Controller('api/admin/refunds')
export class AdminRefundController {
  constructor(private readonly refundService: RefundService) {}

  @Get()
  async list(
    @Query('status', new EnumPipe(RefundStatus, false)) status: RefundStatus | null,
    @Query('page', new IntPipe(1)) page: number,
    @Query('size', new IntPipe(20)) size: number,
  ) {
    try {
      const data = await this.refundService.list(status, page, size);
      return ResponseEntity.ok({ data, message: 'Fetch refund requests successfully' });
    } catch (e) {
      if (isIllegalArgument(e)) return ResponseEntity.badRequest({ message: clientMessage(e, javaMessageOf) });
      throw e; // e.g. migration 004 not applied -> 500 generic message, details in the log
    }
  }

  @Put(':id')
  async process(
    @Param('id', new UuidPipe()) id: string,
    @JsonBody() body: Record<string, unknown>,
    @CurrentUser() admin: User,
  ) {
    try {
      const { status } = validateBody<{ status: 'REFUNDED' | 'REJECTED' }>(body, PROCESS_REFUND_SCHEMA);
      const data = await this.refundService.process(id, status, admin);
      return ResponseEntity.ok({ data, message: 'Refund request updated successfully' });
    } catch (e) {
      if (e instanceof ValidationError) return ResponseEntity.badRequest({ message: e.message });
      if (e instanceof RefundNotFoundError) return ResponseEntity.notFound({ message: e.message });
      if (isIllegalArgument(e)) return ResponseEntity.badRequest({ message: clientMessage(e, javaMessageOf) });
      throw e;
    }
  }
}
