import { Controller, Get, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser } from '../../../auth/current-user.decorator';
import { ResponseEntity } from '../../../common/response-entity';
import { ValidationError } from '../../../common/validation';
import type { User } from '../../../entities/user.entity';
import { JsonBody } from '../common/jackson';
import { isIllegalArgument, javaMessageOf } from '../common/java-compat';
import { validateCreatePayment } from './dto/create-payment.dto';
import { PaymentService } from './payment.service';

/** Port of controllers/user/PaymentController.java */
@Controller('api/payment')
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  /**
   * OWASP A06-1/A01-8 (deviates from Java): body is { showtimeId, seatIds } only - the buyer is the JWT user and
   * the amount is computed server-side; `userId` / `totalPrice` are ignored. Errors: 400 + plain message.
   */
  @Post('create-url')
  async createPaymentUrl(
    @JsonBody() payload: Record<string, unknown>,
    @CurrentUser() user: User | null,
    @Req() request: Request,
  ) {
    try {
      if (user == null) return ResponseEntity.status(401); // unreachable: route requires a JWT
      const dto = validateCreatePayment(payload);
      const paymentUrl = await this.paymentService.createPaymentUrl(dto, user, request);
      return ResponseEntity.ok({ paymentUrl });
    } catch (e) {
      if (e instanceof ValidationError) return ResponseEntity.badRequest(e.message);
      if (isIllegalArgument(e)) return ResponseEntity.badRequest(javaMessageOf(e));
      throw e; // OWASP A02-7/A10-11: unexpected -> 500 + generic message, details only in the log (SpringErrorFilter)
    }
  }

  /**
   * Return URL check, called by the frontend with the FULL vnp_* query string (requires a JWT).
   * NOT IN JAVA: verifies vnp_SecureHash and order ownership and only reads the status (no DB writes);
   * the order is confirmed by the IPN below. Body shape unchanged: { status, message } / 400 + message.
   */
  @Get('vnpay-callback')
  async handleVNPAYCallback(@Query() query: Record<string, unknown>, @CurrentUser() user: User | null) {
    const result = await this.paymentService.processReturn(query, user);

    if (result.status === 'NOT_FOUND' || result.status === 'INVALID_SIGNATURE') {
      return ResponseEntity.badRequest(result.message);
    }
    return ResponseEntity.ok(result);
  }

  /** NOT IN JAVA: VNPay IPN (server-to-server, public route, protected by vnp_SecureHash). Always 200 + RspCode. */
  @Get('vnpay-ipn')
  async handleVNPAYIpn(@Query() query: Record<string, unknown>) {
    return ResponseEntity.ok(await this.paymentService.processIpn(query));
  }
}
