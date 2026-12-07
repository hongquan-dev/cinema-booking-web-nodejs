import type { User } from '../../../entities/user.entity';
import { ChatBotController } from './chatbot.controller';
import type { ChatBotService } from './chatbot.service';

const ME = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', role: 'ROLE_USER' } as unknown as User;
const OTHER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

function makeController() {
  const svc = {
    processChat: jest.fn(async () => 'hi'),
    getChatHistory: jest.fn(async () => ({ history: [] })),
  };
  return { ctl: new ChatBotController(svc as unknown as ChatBotService), svc };
}

describe('ChatBotController (OWASP A01-9)', () => {
  it('ask uses the JWT user and ignores a userId in the body', async () => {
    const { ctl, svc } = makeController();
    const res = await ctl.askChatbot({ userId: OTHER, message: 'hello' }, ME);
    expect(res.statusCode).toBe(200);
    expect(svc.processChat).toHaveBeenCalledWith({ userId: ME.id, message: 'hello' });
  });

  it('history reads only the own history', async () => {
    const { ctl, svc } = makeController();
    expect((await ctl.getOwnHistory(ME, 20)).statusCode).toBe(200);
    expect(svc.getChatHistory).toHaveBeenCalledWith(ME.id, 20);
    expect((await ctl.getHistory(ME.id.toUpperCase(), 5, ME)).statusCode).toBe(200);

    svc.getChatHistory.mockClear();
    const res = await ctl.getHistory(OTHER, 20, ME);
    expect(res.statusCode).toBe(403);
    expect(svc.getChatHistory).not.toHaveBeenCalled();
  });
});
