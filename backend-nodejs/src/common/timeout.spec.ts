import { ServiceUnavailableException } from '@nestjs/common';
import { ChatBotService } from '../modules/account/chatbot/chatbot.service';
import { isAvatarImage, UserService } from '../modules/account/user/user.service';
import { setSecurityLogSink } from './security-log';
import { TimeoutError, withTimeout } from './timeout';

describe('withTimeout (OWASP A10-4)', () => {
  it('rejects with TimeoutError when the promise does not settle in time', async () => {
    const never = new Promise<string>(() => undefined);
    await expect(withTimeout(never, 20, 'Cloudinary upload')).rejects.toBeInstanceOf(TimeoutError);
    await expect(withTimeout(never, 20, 'Cloudinary upload')).rejects.toThrow('Cloudinary upload timed out after 20 ms');
  });

  it('passes through results and errors settled in time', async () => {
    await expect(withTimeout(Promise.resolve('ok'), 1000, 'x')).resolves.toBe('ok');
    await expect(withTimeout(Promise.reject(new Error('down')), 1000, 'x')).rejects.toThrow('down');
  });
});

describe('ChatBotService timeouts (OWASP A10-2/A10-4)', () => {
  const realFetch = global.fetch;
  let prevSink: ReturnType<typeof setSecurityLogSink>;
  let lines: string[];
  const repo = { findOne: jest.fn(async () => ({ id: 'u1' })) };
  const service = new ChatBotService(repo as never);

  beforeEach(() => {
    process.env.EXTERNAL_TIMEOUT_MS = '30';
    lines = [];
    prevSink = setSecurityLogSink((l) => lines.push(l));
    // AI service that never answers: only the abort signal ends the request
    global.fetch = jest.fn(
      (_url: unknown, init?: RequestInit) =>
        new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal!.reason))),
    ) as typeof fetch;
  });
  afterEach(() => {
    global.fetch = realFetch;
    delete process.env.EXTERNAL_TIMEOUT_MS;
    setSecurityLogSink(prevSink);
  });

  it('chat gives up after EXTERNAL_TIMEOUT_MS with the "busy" reply', async () => {
    const reply = await service.processChat({ userId: '11111111-1111-1111-1111-111111111111', message: 'hi' });
    expect(reply).toBe('Hệ thống đang bận một chút, bạn thử lại sau nhé');
    expect((global.fetch as jest.Mock).mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
    expect(lines.map((l) => JSON.parse(l))).toEqual([
      expect.objectContaining({ event: 'EXTERNAL_SERVICE_ERROR', service: 'chatbot', action: 'chat' }),
    ]);
  });

  it('history gives up after EXTERNAL_TIMEOUT_MS with 503 and a fixed message', async () => {
    const p = service.getChatHistory('u1', 20);
    await expect(p).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(p).rejects.toThrow('Trợ lý ảo tạm thời không khả dụng');
  });
});

describe('UserService.updateAvatar (OWASP A10-5)', () => {
  const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16)]);
  const OLD = 'https://res.cloudinary.com/demo/image/upload/v1/userAvatars/old.png';
  let calls: string[];
  let lines: string[];
  let prevSink: ReturnType<typeof setSecurityLogSink>;

  function setup(opts: { saveFails?: boolean; uploadFails?: boolean; destroyOldFails?: boolean } = {}) {
    calls = [];
    const user = { id: 'u1', avatar: OLD, role: 'ROLE_USER' };
    const repo = {
      findOne: jest.fn(async () => user),
      save: jest.fn(async (u: typeof user) => {
        calls.push('save');
        if (opts.saveFails) throw new Error('db down');
        return u;
      }),
    };
    const cloudinary = {
      upload: jest.fn(async () => {
        calls.push('upload');
        if (opts.uploadFails) throw new Error('Cloudinary upload timed out');
        return { secure_url: 'https://res.cloudinary.com/demo/userAvatars/new.png', public_id: 'userAvatars/new' };
      }),
      destroy: jest.fn(async (id: string) => {
        calls.push('destroy ' + id);
        if (opts.destroyOldFails && id === 'userAvatars/old') throw new Error('cloudinary 500');
        return { result: 'ok' };
      }),
    };
    const service = new UserService(repo as never, {} as never, {} as never, cloudinary as never, {} as never);
    return { service, user };
  }

  beforeEach(() => {
    lines = [];
    prevSink = setSecurityLogSink((l) => lines.push(l));
  });
  afterEach(() => setSecurityLogSink(prevSink));

  it('uploads and saves the new avatar before destroying the old one', async () => {
    const { service } = setup();
    const res = await service.updateAvatar('u1', { buffer: PNG, size: PNG.length });
    expect(res.avatar).toBe('https://res.cloudinary.com/demo/userAvatars/new.png');
    expect(calls).toEqual(['upload', 'save', 'destroy userAvatars/old']);
  });

  it('keeps the old avatar when the upload fails', async () => {
    const { service, user } = setup({ uploadFails: true });
    await expect(service.updateAvatar('u1', { buffer: PNG, size: PNG.length })).rejects.toThrow();
    expect(calls).toEqual(['upload']);
    expect(user.avatar).toBe(OLD);
  });

  it('removes the new upload (not the old one) when saving fails', async () => {
    const { service } = setup({ saveFails: true });
    await expect(service.updateAvatar('u1', { buffer: PNG, size: PNG.length })).rejects.toThrow('db down');
    expect(calls).toEqual(['upload', 'save', 'destroy userAvatars/new']);
  });

  it('succeeds and logs when the old image cannot be removed', async () => {
    const { service } = setup({ destroyOldFails: true });
    await expect(service.updateAvatar('u1', { buffer: PNG, size: PNG.length })).resolves.toBeDefined();
    expect(lines.map((l) => JSON.parse(l))).toEqual([
      expect.objectContaining({ event: 'EXTERNAL_SERVICE_ERROR', service: 'cloudinary', action: 'destroy' }),
    ]);
  });

  it('rejects files that are not JPEG/PNG/WebP before any upload', async () => {
    const { service } = setup();
    const html = Buffer.from('<html><script>alert(1)</script></html>');
    await expect(service.updateAvatar('u1', { buffer: html, size: html.length })).rejects.toThrow(
      'Only JPEG, PNG or WebP images are allowed',
    );
    expect(calls).toEqual([]);
    expect(isAvatarImage(Buffer.from('RIFF\0\0\0\0WEBPVP8 '))).toBe(true);
    expect(isAvatarImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe(true);
  });
});
