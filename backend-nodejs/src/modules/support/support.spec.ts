import { EventEmitter } from 'events';
import type { Response } from 'express';
import type { DataSource } from 'typeorm';
import type { StorageService } from '../../common/storage.service';
import type { User } from '../../entities/user.entity';
import { lastMessageIdOf, sendImage } from './support.controller';
import { HEARTBEAT_MS, MAX_STREAM_MS, MAX_STREAMS_PER_USER, SupportEvents } from './support-events';
import { normalizeContent, SUPPORT_MESSAGE_MAX, SupportService } from './support.service';

const ALICE = { id: 'u1', username: 'alice', role: 'ROLE_USER' } as unknown as User;
const ADMIN = { id: 'a1', username: 'admin', role: 'ROLE_ADMIN' } as unknown as User;

class FakeResponse extends EventEmitter {
  headers: Record<string, string> = {};
  written = '';
  ended = false;
  status() {
    return this;
  }
  setHeader(k: string, v: string) {
    this.headers[k] = v;
  }
  write(chunk: string) {
    this.written += chunk;
    return true;
  }
  end() {
    this.ended = true;
  }
  /** the data of the events received, without the comment lines */
  get events() {
    return this.written
      .split('\n\n')
      .filter((b) => b.startsWith('event:'))
      .map((b) => ({ type: /^event: (.*)$/m.exec(b)![1], data: JSON.parse(/^data: (.*)$/m.exec(b)![1]) }));
  }
}

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16)]);
const GIF = Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(16)]);

const open = (events: SupportEvents, who: 'customer' | 'admin', id: string) => {
  const res = new FakeResponse();
  if (who === 'customer') events.openCustomerStream(id, res as unknown as Response);
  else events.openAdminStream(id, res as unknown as Response);
  return res;
};

/** Stand-in for the SQL of a send: the conversation `c1` belongs to u1; `committed` tells when the transaction ended. */
function makeService(events: SupportEvents) {
  const state = { committed: false, read: 0, failInsert: false };
  let nextId = 1;
  const query = jest.fn(async (sql: string, p: any[] = []): Promise<any> => {
    if (sql.startsWith('INSERT INTO support_conversations')) return [{ id: 'c1' }];
    if (sql.startsWith('INSERT INTO support_messages')) {
      if (state.failInsert) throw new Error('database down');
      return [{ id: nextId++, sender_role: p[1], content: p[3], image_key: p[4], created_at: '2026-12-14 10:00:00' }];
    }
    if (sql.startsWith('UPDATE support_conversations SET last_message_at')) {
      return p[0] === 'c1' ? [[{ user_id: 'u1' }], 1] : [[], 0];
    }
    if (sql.startsWith('UPDATE support_conversations SET admin_last_read_id')) {
      const changed = state.read < p[1];
      if (changed) state.read = p[1];
      return [[], changed ? 1 : 0];
    }
    if (sql.startsWith('SELECT c.id FROM support_conversations c WHERE c.id')) return p[0] === 'c1' ? [{ id: 'c1' }] : [];
    // message 7 of conversation c1 (customer u1) has a picture
    if (sql.includes('JOIN support_conversations c')) return p[0] === 7 && p[1] === 'u1' ? [{ image_key: 'k7' }] : [];
    if (sql.startsWith('SELECT m.image_key')) return p[0] === 7 ? [{ image_key: 'k7' }] : [{ image_key: null }];
    throw new Error('unexpected SQL: ' + sql);
  });
  const dataSource = {
    query,
    transaction: async (fn: (m: unknown) => Promise<unknown>) => {
      const result = await fn({ query });
      state.committed = true;
      return result;
    },
  } as unknown as DataSource;
  const storage = {
    uploadPrivate: jest.fn(async () => 'supportImages/new.png'),
    removePrivate: jest.fn(async () => undefined),
    readPrivate: jest.fn(async (key: string) => (key === 'k7' ? { bytes: PNG, contentType: 'image/png' } : null)),
  };
  return { service: new SupportService(dataSource, events, storage as unknown as StorageService), query, state, storage };
}

describe('support chat', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('pushes a customer message to that customer and to the admins only, after the commit', async () => {
    const events = new SupportEvents();
    const { service, state } = makeService(events);
    const alice = open(events, 'customer', 'u1');
    const bob = open(events, 'customer', 'u2');
    const admin = open(events, 'admin', 'a1');
    let committedWhenSent = false;
    jest.spyOn(events, 'toAdmins').mockImplementationOnce((event) => {
      committedWhenSent = state.committed;
      (events as any).bus.emit('admins', event);
    });

    const message = await service.sendAsCustomer(ALICE, '  Xin chào\nrạp ơi ');

    expect(message).toMatchObject({ id: 1, senderRole: 'USER', content: 'Xin chào\nrạp ơi' });
    const expected = [{ type: 'message', data: { conversationId: 'c1', message } }];
    expect(admin.events).toEqual(expected);
    expect(alice.events).toEqual(expected);
    expect(bob.events).toEqual([]);
    expect(committedWhenSent).toBe(true);
    events.onModuleDestroy();
  });

  it('delivers an admin answer to the owner of the conversation', async () => {
    const events = new SupportEvents();
    const { service } = makeService(events);
    const alice = open(events, 'customer', 'u1');
    const bob = open(events, 'customer', 'u2');
    await service.sendAsAdmin(ADMIN, 'c1', 'Chào bạn');
    expect(alice.events[0].data.message).toMatchObject({ senderRole: 'ADMIN', content: 'Chào bạn' });
    expect(alice.written).not.toContain('a1'); // the admin account is not exposed
    expect(bob.events).toEqual([]);
    events.onModuleDestroy();
  });

  it('refuses an unknown conversation, an admin writing as a customer, and bad content', async () => {
    const { service, query } = makeService(new SupportEvents());
    await expect(service.sendAsAdmin(ADMIN, 'c9', 'x')).rejects.toMatchObject({ status: 404 });
    query.mockClear();
    await expect(service.sendAsCustomer(ADMIN, 'x')).rejects.toMatchObject({ status: 403, code: 'SUPPORT_ADMIN_NOT_ALLOWED' });
    await expect(service.sendAsCustomer(ALICE, ' \n\0 ')).rejects.toMatchObject({ status: 400, code: 'SUPPORT_EMPTY_MESSAGE' });
    await expect(service.sendAsCustomer(ALICE, { a: 1 })).rejects.toMatchObject({ code: 'SUPPORT_EMPTY_MESSAGE' });
    expect(query).not.toHaveBeenCalled();
    expect(normalizeContent('a'.repeat(SUPPORT_MESSAGE_MAX))).toHaveLength(SUPPORT_MESSAGE_MAX);
    expect(() => normalizeContent('a'.repeat(SUPPORT_MESSAGE_MAX + 1))).toThrow('longer than');
  });

  it('tells the admin screens once that a conversation was read', async () => {
    const events = new SupportEvents();
    const { service } = makeService(events);
    const admin = open(events, 'admin', 'a1');
    const alice = open(events, 'customer', 'u1');
    await service.markReadByAdmin('c1', 5);
    await service.markReadByAdmin('c1', 5);
    expect(admin.events).toEqual([{ type: 'read', data: { conversationId: 'c1' } }]);
    expect(alice.events).toEqual([]);
    events.onModuleDestroy();
  });

  it('accepts only a positive integer as lastMessageId', () => {
    expect(lastMessageIdOf({ lastMessageId: 3 })).toBe(3);
    for (const lastMessageId of [undefined, null, '3', 0, -1, 1.5, NaN, 2 ** 60]) {
      expect(() => lastMessageIdOf({ lastMessageId })).toThrow();
    }
  });

  describe('pictures', () => {
    it('are stored privately and announced without their key; the text is optional', async () => {
      const events = new SupportEvents();
      const { service, query, storage } = makeService(events);
      const admin = open(events, 'admin', 'a1');
      const message = await service.sendAsCustomer(ALICE, undefined, PNG);
      expect(storage.uploadPrivate).toHaveBeenCalledWith(PNG, 'supportImages');
      expect(query.mock.calls.at(-1)![1]).toContain('supportImages/new.png');
      expect(message).toMatchObject({ content: '', hasImage: true });
      expect(admin.written).not.toContain('supportImages');
      events.onModuleDestroy();
    });

    it('refuse other formats, and unknown conversations before uploading', async () => {
      const { service, storage } = makeService(new SupportEvents());
      await expect(service.sendAsCustomer(ALICE, 'x', GIF)).rejects.toMatchObject({ status: 400, code: 'SUPPORT_INVALID_IMAGE' });
      await expect(service.sendAsCustomer(ALICE, 'x', Buffer.from('<svg/>'))).rejects.toMatchObject({ code: 'SUPPORT_INVALID_IMAGE' });
      await expect(service.sendAsAdmin(ADMIN, 'c9', 'x', PNG)).rejects.toMatchObject({ status: 404 });
      expect(storage.uploadPrivate).not.toHaveBeenCalled();
    });

    it('are deleted again when the message cannot be saved', async () => {
      const { service, state, storage } = makeService(new SupportEvents());
      state.failInsert = true;
      await expect(service.sendAsCustomer(ALICE, '', PNG)).rejects.toThrow('database down');
      expect(storage.removePrivate).toHaveBeenCalledWith('supportImages/new.png');
    });

    it('are only readable by the customer of the conversation and the admins', async () => {
      const { service, storage } = makeService(new SupportEvents());
      const BOB = { id: 'u2', role: 'ROLE_USER' } as unknown as User;
      await expect(service.customerImage(BOB, 7)).rejects.toMatchObject({ status: 404, code: 'SUPPORT_IMAGE_NOT_FOUND' });
      await expect(service.adminImage(8)).rejects.toMatchObject({ status: 404 });
      expect(storage.readPrivate).not.toHaveBeenCalled();
      expect((await service.customerImage(ALICE, 7)).bytes).toBe(PNG);
      expect((await service.adminImage(7)).contentType).toBe('image/png');
    });

    it('are never cached for another account', async () => {
      const res = { setHeader: jest.fn(), vary: jest.fn(), send: jest.fn() };
      await sendImage(res as unknown as Response, async () => ({ bytes: PNG, contentType: 'image/png' }));
      expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', expect.stringContaining('private'));
      expect(res.vary).toHaveBeenCalledWith('Authorization');
    });
  });

  describe('streams', () => {
    it('keep alive, then end after the maximum lifetime', () => {
      const events = new SupportEvents();
      const res = open(events, 'customer', 'u1');
      expect(res.headers['Content-Type']).toContain('text/event-stream');
      expect(res.headers['X-Accel-Buffering']).toBe('no');
      jest.advanceTimersByTime(HEARTBEAT_MS);
      expect(res.written).toContain(': ping');
      expect(res.ended).toBe(false);
      jest.advanceTimersByTime(MAX_STREAM_MS);
      expect(res.ended).toBe(true);
      expect(jest.getTimerCount()).toBe(0);
    });

    it('release everything when the browser goes away', () => {
      const events = new SupportEvents();
      const res = open(events, 'admin', 'a1');
      res.emit('close');
      const before = res.written;
      events.toAdmins({ type: 'read', data: { conversationId: 'c1' } });
      expect(res.written).toBe(before);
      expect(jest.getTimerCount()).toBe(0);
      expect((events as any).streams.size).toBe(0);
    });

    it('close the oldest one of an account beyond the limit, and all of them at shutdown', () => {
      const events = new SupportEvents();
      const all = Array.from({ length: MAX_STREAMS_PER_USER + 1 }, () => open(events, 'customer', 'u1'));
      expect(all.map((r) => r.ended)).toEqual([true, ...Array(MAX_STREAMS_PER_USER).fill(false)]);
      events.onModuleDestroy();
      expect(all.every((r) => r.ended)).toBe(true);
      expect(jest.getTimerCount()).toBe(0);
    });
  });
});
