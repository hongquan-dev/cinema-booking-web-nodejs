import { Controller, Get, Param, Post, Query, ServiceUnavailableException } from '@nestjs/common';
import { CurrentUser } from '../../../auth/current-user.decorator';
import { IntPipe, UuidPipe } from '../../../common/pipes';
import { ResponseEntity } from '../../../common/response-entity';
import type { User } from '../../../entities/user.entity';
import { JsonBody, jString } from '../common/jackson';
import { CHATBOT_UNAVAILABLE, ChatBotService } from './chatbot.service';

/** Port of controllers/user/ChatBotController.java */
@Controller('api/chatbot')
export class ChatBotController {
  constructor(private readonly chatBotService: ChatBotService) {}

  /** OWASP A01-9 (deviates from Java): the user is the JWT user; a `userId` in the body is ignored. */
  @Post('ask')
  async askChatbot(@JsonBody() body: Record<string, unknown>, @CurrentUser() me: User) {
    // ChatRequest (Lombok @Data): UUID userId, String message
    const request = { userId: me.id as string | null, message: null as string | null };
    for (const [k, v] of Object.entries(body)) {
      if (k === 'message') request.message = jString(v);
    }
    const response = await this.chatBotService.processChat(request);
    // Java: Map.of("reply", null) threw NPE -> 401 empty body. OWASP A10-2: 503 with a fixed message instead.
    if (response == null) throw new ServiceUnavailableException(CHATBOT_UNAVAILABLE);
    return ResponseEntity.ok({ reply: response });
  }

  /** NOT IN JAVA (OWASP A01-9): chat history of the authenticated user. */
  @Get('history')
  async getOwnHistory(@CurrentUser() me: User, @Query('limit', new IntPipe(20)) limit: number) {
    return this.getHistory(me.id, limit, me);
  }

  /**
   * Service errors (AI service down or timed out) -> 503 {message} through SpringErrorFilter (401 in Java).
   * OWASP A01-9 (deviates from Java): only the user's own history; another userId gets 403 {"message":"Forbidden"}.
   */
  @Get('history/:userId')
  async getHistory(
    @Param('userId', new UuidPipe()) userId: string,
    @Query('limit', new IntPipe(20)) limit: number,
    @CurrentUser() me: User,
  ) {
    if (userId.toLowerCase() !== me.id.toLowerCase()) return ResponseEntity.status(403, { message: 'Forbidden' });
    const history = await this.chatBotService.getChatHistory(userId, limit);
    return ResponseEntity.ok(history);
  }
}
