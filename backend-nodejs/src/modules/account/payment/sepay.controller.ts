import { Controller, Get, Param, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser } from '../../../auth/current-user.decorator';
import { StringPipe } from '../../../common/pipes';
import { ResponseEntity } from '../../../common/response-entity';
import { securityLog } from '../../../common/security-log';
import { appConfig } from '../../../config';
import type { User } from '../../../entities/user.entity';
import { SepayService } from './sepay.service';
import { verifySepaySignature } from './sepay-verify';

/** Payment by bank transfer (VietQR + SePay webhook). Orders are created by POST /api/payment/create-url. */
@Controller('api/payment')
export class SepayController {
  constructor(private readonly sepayService: SepayService) {}

  /**
   * SePay webhook: server-to-server, public route protected by the HMAC-SHA256 signature. SePay counts only
   * 200/201 + {"success": true} as delivered; 401 = bad signature, 500 = our error (SePay may send it again).
   */
  @Post('sepay-webhook')
  async webhook(@Req() request: Request & { rawBody?: Buffer }) {
    const valid = verifySepaySignature(
      {
        signature: request.headers['x-sepay-signature'],
        timestamp: request.headers['x-sepay-timestamp'],
        rawBody: request.rawBody,
      },
      appConfig.sepay.webhookSecret,
    );
    if (!valid) {
      securityLog('PAYMENT_SIGNATURE_INVALID', { outcome: 'failure', source: 'sepay' });
      return ResponseEntity.status(401, { success: false });
    }
    const body: unknown = request.body;
    if (body == null || typeof body !== 'object' || Array.isArray(body)) {
      return ResponseEntity.badRequest({ success: false });
    }
    try {
      const success = await this.sepayService.processWebhook(body as Record<string, unknown>);
      return success ? ResponseEntity.ok({ success }) : ResponseEntity.badRequest({ success });
    } catch (e) {
      securityLog('PAYMENT_IPN_ERROR', {
        outcome: 'error',
        source: 'sepay',
        error: e instanceof Error ? e.message : String(e),
      });
      return ResponseEntity.status(500, { success: false });
    }
  }

  /** The authenticated user's order with its QR code: 200 { data: SepayOrder } / 404 + message. */
  @Get('sepay/:orderCode')
  async getOrder(@Param('orderCode', new StringPipe(true)) orderCode: string, @CurrentUser() user: User | null) {
    if (user == null) return ResponseEntity.status(401); // unreachable: route requires a JWT
    const data = await this.sepayService.getOrder(orderCode, user);
    return data ? ResponseEntity.ok({ data }) : ResponseEntity.notFound({ message: 'Order not found.' });
  }
}
