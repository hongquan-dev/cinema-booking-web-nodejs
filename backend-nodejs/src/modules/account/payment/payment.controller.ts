import { Controller, Get, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { messageOf } from '../../../common/errors';
import { StringPipe } from '../../../common/pipes';
import { ResponseEntity } from '../../../common/response-entity';
import { JsonBody } from '../common/jackson';
import { isIllegalArgument, javaMessageOf } from '../common/java-compat';
import { PaymentService } from './payment.service';

/** Port of controllers/user/PaymentController.java */
@Controller('api/payment')
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  @Post('create-url')
  async createPaymentUrl(@JsonBody() payload: Record<string, unknown>, @Req() request: Request) {
    try {
      const paymentUrl = await this.paymentService.createPaymentUrl(payload, request);
      return ResponseEntity.ok({ paymentUrl });
    } catch (e) {
      if (isIllegalArgument(e)) return ResponseEntity.badRequest(javaMessageOf(e));
      return ResponseEntity.badRequest('System error: ' + messageOf(e));
    }
  }

  /** JAVA-PARITY: requires a JWT (not in the permitAll list) and does not verify vnp_SecureHash. */
  @Get('vnpay-callback')
  async handleVNPAYCallback(
    @Query('vnp_TxnRef', new StringPipe(true)) orderCode: string,
    @Query('vnp_ResponseCode', new StringPipe(true)) responseCode: string,
  ) {
    const result = await this.paymentService.processCallback(orderCode, responseCode);

    if (result.status === 'NOT_FOUND') {
      return ResponseEntity.badRequest(result.message);
    }
    return ResponseEntity.ok(result);
  }
}
