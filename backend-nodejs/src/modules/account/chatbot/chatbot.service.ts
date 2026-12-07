import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { messageOf } from '../../../common/errors';
import { securityLog } from '../../../common/security-log';
import { appConfig } from '../../../config';
import { User } from '../../../entities/user.entity';
import { isNullOrBlank, requireId } from '../common/java-compat';

/** RestTemplate getForObject/postForObject(..., Map.class): JSON object body or null; anything else throws. */
async function restTemplateMap(res: Response): Promise<Record<string, unknown> | null> {
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`); // HttpClientErrorException / HttpServerErrorException
  const text = await res.text();
  if (text.length === 0) return null;
  const type = res.headers.get('content-type') ?? '';
  if (!/application\/(.+\+)?json/i.test(type)) {
    throw new Error(`Could not extract response: no suitable HttpMessageConverter found for response type [interface java.util.Map] and content type [${type}]`);
  }
  const parsed = JSON.parse(text);
  if (parsed !== null && (typeof parsed !== 'object' || Array.isArray(parsed))) {
    throw new Error('JSON parse error: Cannot deserialize value of type `java.util.LinkedHashMap<java.lang.Object,java.lang.Object>`');
  }
  return parsed;
}

export const CHATBOT_UNAVAILABLE = 'Trợ lý ảo tạm thời không khả dụng';

/** Port of services/user/ChatBotService.java (proxy to the Python AI service at app.pythonAI.url). */
@Injectable()
export class ChatBotService {
  constructor(@InjectRepository(User) private readonly userRepository: Repository<User>) {}

  /** Returns undefined when the AI replied {"reply": null} (Map.of then throws NPE in the controller). */
  async processChat(request: { userId: string | null; message: string | null }): Promise<string | null> {
    try {
      const user = await this.userRepository.findOne({ where: { id: requireId(request.userId) } });
      if (!user) throw new Error('User not found with ID: ' + request.userId);

      if (isNullOrBlank(request.message)) {
        throw new Error('Message cannot be empty or null');
      }

      const payload = { user_id: request.userId, message: request.message };
      const chatUrl = appConfig.pythonAiUrl + '/api/chat';
      const response = await restTemplateMap(
        await fetch(chatUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json, application/*+json' },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(appConfig.externalTimeoutMs), // OWASP A10-4
        }),
      );

      if (response != null && Object.prototype.hasOwnProperty.call(response, 'reply')) {
        const reply = response['reply'];
        if (reply != null && typeof reply !== 'string') throw new Error('ClassCastException'); // (String) cast
        return reply as string | null;
      }
    } catch (e) {
      securityLog('EXTERNAL_SERVICE_ERROR', { outcome: 'error', service: 'chatbot', action: 'chat', error: messageOf(e) });
      return 'Hệ thống đang bận một chút, bạn thử lại sau nhé';
    }
    return 'Xin lỗi, tôi không thể xử lý yêu cầu lúc này';
  }

  async getChatHistory(userId: string, limit: number): Promise<Record<string, unknown> | null> {
    try {
      const user = await this.userRepository.findOne({ where: { id: userId } });
      if (!user) throw new Error('User không tồn tại');

      const historyUrl = appConfig.pythonAiUrl + '/api/chat-history/' + userId + '?limit=' + limit;
      return await restTemplateMap(
        await fetch(historyUrl, {
          headers: { Accept: 'application/json, application/*+json' },
          signal: AbortSignal.timeout(appConfig.externalTimeoutMs), // OWASP A10-4
        }),
      );
    } catch (e) {
      // OWASP A10-2 (deviates from Java, where it ended as 401): 503 with a fixed message, details only in the log
      securityLog('EXTERNAL_SERVICE_ERROR', { outcome: 'error', service: 'chatbot', action: 'history', error: messageOf(e) });
      throw new ServiceUnavailableException(CHATBOT_UNAVAILABLE);
    }
  }
}
