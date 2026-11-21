import { Controller, Get, Param, Post, Query } from '@nestjs/common';
import { IntPipe, UuidPipe } from '../../../common/pipes';
import { ResponseEntity } from '../../../common/response-entity';
import { JsonBody, jString, jUuid } from '../common/jackson';
import { JavaNullPointerException } from '../common/java-compat';
import { ChatBotService } from './chatbot.service';

/** Port of controllers/user/ChatBotController.java */
@Controller('api/chatbot')
export class ChatBotController {
  constructor(private readonly chatBotService: ChatBotService) {}

  @Post('ask')
  async askChatbot(@JsonBody() body: Record<string, unknown>) {
    // ChatRequest (Lombok @Data): UUID userId, String message
    const request = { userId: null as string | null, message: null as string | null };
    for (const [k, v] of Object.entries(body)) {
      if (k === 'userId') request.userId = jUuid(v);
      else if (k === 'message') request.message = jString(v);
    }
    const response = await this.chatBotService.processChat(request);
    // JAVA-PARITY: Map.of("reply", null) throws NPE -> uncaught -> 401 empty body
    if (response == null) throw new JavaNullPointerException('Map.of null value');
    return ResponseEntity.ok({ reply: response });
  }

  /** JAVA-PARITY: service errors are not caught -> 401 empty body (always the case while the AI service is down). */
  @Get('history/:userId')
  async getHistory(@Param('userId', new UuidPipe()) userId: string, @Query('limit', new IntPipe(20)) limit: number) {
    const history = await this.chatBotService.getChatHistory(userId, limit);
    return ResponseEntity.ok(history);
  }
}
