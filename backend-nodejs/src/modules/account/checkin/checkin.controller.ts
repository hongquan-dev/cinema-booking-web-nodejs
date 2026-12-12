import { Controller, Post } from '@nestjs/common';
import { CurrentUser } from '../../../auth/current-user.decorator';
import { ResponseEntity } from '../../../common/response-entity';
import { ValidationError, validateBody } from '../../../common/validation';
import type { User } from '../../../entities/user.entity';
import { JsonBody } from '../common/jackson';
import { CheckinError, CheckinService, SHORT_CODE_PATTERN, TOKEN_PATTERN } from './checkin.service';

const SCAN_SCHEMA = {
  token: { max: 64, pattern: TOKEN_PATTERN, message: 'Invalid check-in code' },
  code: { max: 6, pattern: SHORT_CODE_PATTERN, message: 'The code must be 6 digits' },
};

/** Body of a CheckinError response: {message, code, ...details}. */
export function checkinErrorResponse(e: CheckinError) {
  return ResponseEntity.status(e.status, { message: e.message, code: e.code, ...e.details });
}

/**
 * NOT IN JAVA: the customer's side of the counter check-in (any logged-in account; rate limited per IP).
 *   POST /api/checkin {token} | {code}  -> 200 {message, checkin} / 400 / 403 CHECKIN_WRONG_USER / 409 / 503
 */
@Controller('api/checkin')
export class CheckinController {
  constructor(private readonly checkinService: CheckinService) {}

  @Post()
  async scan(@JsonBody() body: Record<string, unknown>, @CurrentUser() me: User) {
    try {
      const input = validateBody<{ token: string | null; code: string | null }>(body, SCAN_SCHEMA);
      if ((input.token == null) === (input.code == null)) {
        return ResponseEntity.badRequest({ message: 'Send either the QR token or the 6-digit code', code: 'CHECKIN_INVALID_CODE' });
      }
      const checkin = await this.checkinService.scan(me, input);
      return ResponseEntity.ok({ message: 'Checked in successfully', checkin });
    } catch (e) {
      if (e instanceof ValidationError) return ResponseEntity.badRequest({ message: e.message, code: 'CHECKIN_INVALID_CODE' });
      if (e instanceof CheckinError) return checkinErrorResponse(e);
      throw e;
    }
  }
}
