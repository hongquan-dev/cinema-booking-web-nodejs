import { Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { clientMessage } from '../../../common/errors';
import type { Request } from 'express';
import { CurrentUser } from '../../../auth/current-user.decorator';
import { ResponseEntity } from '../../../common/response-entity';
import { ValidationError } from '../../../common/validation';
import type { User } from '../../../entities/user.entity';
import { JsonBody } from '../common/jackson';
import { isIllegalArgument, javaMessageOf } from '../common/java-compat';
import { validateCreatePayment } from './dto/create-payment.dto';
import { StringPipe } from '../../../common/pipes';
import { PaymentForbiddenError, PaymentService, PendingOrderExistsError } from './payment.service';

/** Port of controllers/user/PaymentController.java */
@Controller('api/payment')
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  /**
   * 200 PaymentStart { orderCode, paymentMethod, paymentUrl } (paymentUrl is null for SEPAY: show the QR page).
   * OWASP A06-1/A01-8 (deviates from Java): body is { showtimeId, seatIds, paymentMethod? } - the buyer is the JWT user and
   * the amount is computed server-side; `userId` / `totalPrice` are ignored. Errors: 400 + plain message;
   * 403 {message, code: ADMIN_CANNOT_BOOK} for an admin account (an unverified email may still book);
   * 409 {message, code: PENDING_ORDER_EXISTS, orderCode} when the user already holds an unpaid order.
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
      return ResponseEntity.ok(await this.paymentService.createPaymentUrl(dto, user, request));
    } catch (e) {
      // OWASP A06-10/A07-6 (NOT IN JAVA): admin account or unverified email -> 403 {message, code}
      if (e instanceof PaymentForbiddenError) return ResponseEntity.status(403, { message: e.message, code: e.code });
      if (e instanceof PendingOrderExistsError) {
        return ResponseEntity.status(409, { message: e.message, code: e.code, orderCode: e.orderCode });
      }
      if (e instanceof ValidationError) return ResponseEntity.badRequest(e.message);
      if (isIllegalArgument(e)) return ResponseEntity.badRequest(clientMessage(e, javaMessageOf));
      throw e; // OWASP A02-7/A10-11: unexpected -> 500 + generic message, details only in the log (SpringErrorFilter)
    }
  }

  /** The authenticated user's unpaid order: 200 { data: PendingOrder | null }. */
  @Get('pending')
  async getPendingOrder(@CurrentUser() user: User | null) {
    if (user == null) return ResponseEntity.status(401); // unreachable: route requires a JWT
    return ResponseEntity.ok({ data: await this.paymentService.getPendingOrder(user) });
  }

  /**
   * Resumes the user's own PENDING order (same order code and method, original deadline): 200 PaymentStart;
   * 400 + message (not found / not pending / expired); 403 {message, code} for an admin account.
   */
  @Post('resume/:orderCode')
  async resumePayment(
    @Param('orderCode', new StringPipe(true)) orderCode: string,
    @CurrentUser() user: User | null,
    @Req() request: Request,
  ) {
    try {
      if (user == null) return ResponseEntity.status(401); // unreachable: route requires a JWT
      return ResponseEntity.ok(await this.paymentService.resumePaymentUrl(orderCode, user, request));
    } catch (e) {
      if (e instanceof PaymentForbiddenError) return ResponseEntity.status(403, { message: e.message, code: e.code });
      if (isIllegalArgument(e)) return ResponseEntity.badRequest(clientMessage(e, javaMessageOf));
      throw e;
    }
  }

  /**
   * Return URL check, called by the frontend with the FULL vnp_* query string (requires a JWT).
   * NOT IN JAVA: verifies vnp_SecureHash and order ownership; a successful signed result of a PENDING order is
   * confirmed here too, with the IPN's checks (PaymentService.processReturn), so booking works without a public
   * IPN URL. Body shape unchanged: { status, message } / 400 + message.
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
