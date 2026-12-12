import { Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { CurrentUser } from '../../../auth/current-user.decorator';
import { StringPipe, UuidPipe } from '../../../common/pipes';
import { ResponseEntity } from '../../../common/response-entity';
import { ValidationError, validateBody } from '../../../common/validation';
import type { User } from '../../../entities/user.entity';
import { JsonBody } from '../common/jackson';
import { checkinErrorResponse } from './checkin.controller';
import { CheckinError, CheckinService } from './checkin.service';

const CREATE_SESSION_SCHEMA = { orderCode: { required: true, max: 50 } };

/**
 * NOT IN JAVA: the counter's side of the check-in. ROLE_ADMIN is enforced by SecurityMiddleware (/api/admin/**);
 * the writes are recorded by AuditInterceptor.
 *   POST   /api/admin/checkin/sessions {orderCode}       -> 201 {session: {sessionId, token, shortCode, expiresAt, ttlSeconds}}
 *   GET    /api/admin/checkin/sessions/{id}              -> 200 {session: {status, wrongUserAttempts, checkin, ...}} (polled)
 *   DELETE /api/admin/checkin/sessions/{id}              -> 200 (closes a live session)
 *   POST   /api/admin/checkin/orders/{orderCode}/manual  -> 200 {checkin}
 *   POST   /api/admin/checkin/orders/{orderCode}/print   -> 200 {printCount, printedAt}
 * Errors: {message, code} with code CHECKIN_* (see CheckinErrorCode).
 */
@Controller('api/admin/checkin')
export class AdminCheckinController {
  constructor(private readonly checkinService: CheckinService) {}

  @Post('sessions')
  async createSession(@JsonBody() body: Record<string, unknown>, @CurrentUser() admin: User) {
    try {
      const { orderCode } = validateBody<{ orderCode: string }>(body, CREATE_SESSION_SCHEMA);
      const session = await this.checkinService.createSession(orderCode, admin);
      return ResponseEntity.status(201, { message: 'Check-in session created', session });
    } catch (e) {
      if (e instanceof ValidationError) return ResponseEntity.badRequest({ message: e.message });
      if (e instanceof CheckinError) return checkinErrorResponse(e);
      throw e;
    }
  }

  @Get('sessions/:id')
  async getSession(@Param('id', new UuidPipe()) id: string) {
    try {
      const session = await this.checkinService.getSession(id);
      return ResponseEntity.ok({ message: 'Check-in session fetched', session });
    } catch (e) {
      if (e instanceof CheckinError) return checkinErrorResponse(e);
      throw e;
    }
  }

  @Delete('sessions/:id')
  async cancelSession(@Param('id', new UuidPipe()) id: string) {
    try {
      await this.checkinService.cancelSession(id);
      return ResponseEntity.ok({ message: 'Check-in session closed' });
    } catch (e) {
      if (e instanceof CheckinError) return checkinErrorResponse(e);
      throw e;
    }
  }

  @Post('orders/:orderCode/manual')
  async manualCheckin(@Param('orderCode', new StringPipe(true)) orderCode: string, @CurrentUser() admin: User) {
    try {
      const checkin = await this.checkinService.manualCheckin(orderCode, admin);
      return ResponseEntity.ok({ message: 'Checked in successfully', checkin });
    } catch (e) {
      if (e instanceof CheckinError) return checkinErrorResponse(e);
      throw e;
    }
  }

  @Post('orders/:orderCode/print')
  async recordPrint(@Param('orderCode', new StringPipe(true)) orderCode: string) {
    try {
      const result = await this.checkinService.recordPrint(orderCode);
      return ResponseEntity.ok({ message: 'Print recorded', ...result });
    } catch (e) {
      if (e instanceof CheckinError) return checkinErrorResponse(e);
      throw e;
    }
  }
}
