import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { User } from '../entities/user.entity';

/**
 * The authenticated User entity (SecurityContextHolder principal / @AuthenticationPrincipal),
 * or null on public routes without a token.
 * `authentication.getName()` == user.username
 */
export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): User | null => {
  const req = ctx.switchToHttp().getRequest();
  return req.user ?? null;
});
