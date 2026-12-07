import { Controller, Get, Post, Res } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Response } from 'express';
import { Repository } from 'typeorm';
import { CurrentUser } from '../../../auth/current-user.decorator';
import { JwtUtil } from '../../../auth/jwt.util';
import { startNewSession } from '../../../auth/session';
import { MfaUnavailableError } from '../../../auth/mfa';
import { AuthException } from '../../../common/errors';
import { ResponseEntity } from '../../../common/response-entity';
import { StringRule, validateBody, ValidationError } from '../../../common/validation';
import { User } from '../../../entities/user.entity';
import { JsonBody } from '../common/jackson';
import { MfaService } from './mfa.service';

const CODE_RULE: StringRule = { required: true, max: 10 };
const PASSWORD_RULE: StringRule = { required: true, max: 128 };
const SETUP_SCHEMA = { currentPassword: PASSWORD_RULE };
const ENABLE_SCHEMA = { code: CODE_RULE };
const DISABLE_SCHEMA = { currentPassword: PASSWORD_RULE, code: CODE_RULE };

/**
 * OWASP A07-9: TOTP two-factor authentication of the authenticated user (user always from the token, never the URL).
 * Errors: 400 {message}, 429 {message} after too many wrong codes, 503 {message, code: "MFA_UNAVAILABLE"} when the
 * server has no MFA_ENCRYPTION_KEY.
 * setup needs {currentPassword}. enable/disable revoke EVERY session of the user (atomic token_version + 1) and start
 * a new one for the caller: the body carries `accessToken` and the refresh cookie is replaced (rememberMe = false).
 */
@Controller('api/users/me/mfa')
export class MfaController {
  constructor(
    private readonly mfaService: MfaService,
    private readonly jwtUtil: JwtUtil,
    @InjectRepository(User) private readonly userRepository: Repository<User>,
  ) {}

  private async run<T>(fn: () => Promise<T>) {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof ValidationError) return ResponseEntity.badRequest({ message: e.message });
      if (e instanceof AuthException) {
        return ResponseEntity.status(e.status, e.code ? { message: e.message, code: e.code } : { message: e.message });
      }
      if (e instanceof MfaUnavailableError) return ResponseEntity.status(503, { message: e.message, code: 'MFA_UNAVAILABLE' });
      throw e;
    }
  }

  @Get()
  status(@CurrentUser() me: User) {
    return this.run(async () => ResponseEntity.ok({ data: await this.mfaService.status(me.id) }));
  }

  @Post('setup')
  setup(@CurrentUser() me: User, @JsonBody() body: Record<string, unknown>) {
    return this.run(async () => {
      const { currentPassword } = validateBody<{ currentPassword: string }>(body, SETUP_SCHEMA);
      const data = await this.mfaService.setup(me.id, currentPassword);
      return ResponseEntity.ok({ data, message: 'Enter the code from your authenticator app to finish' });
    });
  }

  @Post('enable')
  enable(@CurrentUser() me: User, @JsonBody() body: Record<string, unknown>, @Res({ passthrough: true }) res: Response) {
    return this.run(async () => {
      const { code } = validateBody<{ code: string }>(body, ENABLE_SCHEMA);
      const user = await this.mfaService.enable(me.id, code);
      const accessToken = await startNewSession(this.userRepository, this.jwtUtil, res, user, false);
      return ResponseEntity.ok({ data: { enabled: true }, accessToken, message: 'Two-factor authentication enabled' });
    });
  }

  @Post('disable')
  disable(@CurrentUser() me: User, @JsonBody() body: Record<string, unknown>, @Res({ passthrough: true }) res: Response) {
    return this.run(async () => {
      const { currentPassword, code } = validateBody<{ currentPassword: string; code: string }>(body, DISABLE_SCHEMA);
      const user = await this.mfaService.disable(me.id, currentPassword, code);
      const accessToken = await startNewSession(this.userRepository, this.jwtUtil, res, user, false);
      return ResponseEntity.ok({ data: { enabled: false }, accessToken, message: 'Two-factor authentication disabled' });
    });
  }
}
