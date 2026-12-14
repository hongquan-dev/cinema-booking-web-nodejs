import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { DataSource, EntityManager } from 'typeorm';
import { messageOf } from '../../common/errors';
import { type ImageType, isImageContent } from '../../common/image-content';
import { formatLocalDateTime, nowLocalDateTime } from '../../common/local-date-time';
import { StorageService } from '../../common/storage.service';
import type { SupportSenderRole } from '../../entities/support-message.entity';
import type { User } from '../../entities/user.entity';
import { SupportEvents } from './support-events';

/*
 * NOT IN JAVA: customer care chat (migrations/009, 010). Messages (text, picture) between a customer and the admins;
 * a customer has one conversation, created by their first message, and every admin sees and answers all of them.
 * New messages are pushed to the open screens by SupportEvents, always after the transaction has committed.
 * Pictures are in the private bucket and only leave it through customerImage / adminImage.
 */

export const SUPPORT_MESSAGE_MAX = 2000;
export const MESSAGES_PAGE_SIZE = 30;
export const CONVERSATIONS_MAX_LIMIT = 500;
export const SUPPORT_IMAGE_TYPES: readonly ImageType[] = ['jpeg', 'png', 'webp'];
const IMAGE_FOLDER = 'supportImages';

export type SupportErrorCode =
  | 'SUPPORT_EMPTY_MESSAGE'
  | 'SUPPORT_MESSAGE_TOO_LONG'
  | 'SUPPORT_INVALID_IMAGE'
  | 'SUPPORT_IMAGE_NOT_FOUND'
  | 'SUPPORT_ADMIN_NOT_ALLOWED'
  | 'SUPPORT_CONVERSATION_NOT_FOUND';

const ERRORS: Record<SupportErrorCode, { status: number; message: string }> = {
  SUPPORT_EMPTY_MESSAGE: { status: 400, message: 'The message is empty' },
  SUPPORT_MESSAGE_TOO_LONG: { status: 400, message: `The message is longer than ${SUPPORT_MESSAGE_MAX} characters` },
  SUPPORT_INVALID_IMAGE: { status: 400, message: 'Only JPEG, PNG or WebP images are allowed' },
  SUPPORT_IMAGE_NOT_FOUND: { status: 404, message: 'Image not found' },
  SUPPORT_ADMIN_NOT_ALLOWED: { status: 403, message: 'Admins answer customers from the admin pages' },
  SUPPORT_CONVERSATION_NOT_FOUND: { status: 404, message: 'Conversation not found' },
};

export class SupportError extends Error {
  readonly status: number;
  constructor(readonly code: SupportErrorCode) {
    super(ERRORS[code].message);
    this.name = 'SupportError';
    this.status = ERRORS[code].status;
  }
}

/** A message as both sides see it (the admin account behind an ADMIN message is not exposed). */
export interface SupportMessageView {
  id: number;
  senderRole: SupportSenderRole;
  /** '' for a picture alone */
  content: string;
  /** the picture is read with GET .../images/{message id} */
  hasImage: boolean;
  createdAt: string;
}

export interface MessagePage {
  /** oldest first */
  messages: SupportMessageView[];
  /** older messages exist: ask again with before = messages[0].id */
  hasMore: boolean;
}

export interface ConversationView {
  id: string;
  customer: { id: string; username: string; fullName: string | null };
  lastMessage: SupportMessageView | null;
  unreadCount: number;
}

interface MessageRow {
  id: number;
  sender_role: SupportSenderRole;
  content: string;
  image_key: string | null;
  created_at: string;
}

interface ConversationRow extends MessageRow {
  conversation_id: string;
  user_id: string;
  username: string;
  full_name: string | null;
  unread: number;
}

const toMessage = (r: MessageRow): SupportMessageView => ({
  id: Number(r.id),
  senderRole: r.sender_role,
  content: r.content,
  hasImage: r.image_key != null,
  createdAt: formatLocalDateTime(r.created_at) as string,
});

/** Message text to store: trimmed, without NUL characters (PostgreSQL refuses them in text). Optional with a picture. */
export function normalizeContent(value: unknown, hasImage = false): string {
  const content = typeof value === 'string' ? value.split('\0').join('').trim() : '';
  if (content === '' && !hasImage) throw new SupportError('SUPPORT_EMPTY_MESSAGE');
  if (content.length > SUPPORT_MESSAGE_MAX) throw new SupportError('SUPPORT_MESSAGE_TOO_LONG');
  return content;
}

@Injectable()
export class SupportService {
  private readonly logger = new Logger('SupportService');

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly events: SupportEvents,
    private readonly storage: StorageService,
  ) {}

  // ---------------------------------------------------------------- customer

  /** What the closed chat button needs: is there a conversation, and how many answers are unread. */
  async customerSummary(user: User): Promise<{ hasConversation: boolean; unreadCount: number }> {
    const rows: { unread: number }[] = await this.dataSource.query(
      'SELECT (SELECT count(*) FROM support_messages m WHERE m.conversation_id = c.id ' +
        "AND m.sender_role = 'ADMIN' AND m.id > c.user_last_read_id) AS unread " +
        'FROM support_conversations c WHERE c.user_id = $1',
      [user.id],
    );
    return { hasConversation: rows.length > 0, unreadCount: Number(rows[0]?.unread ?? 0) };
  }

  async customerMessages(user: User, before: number | null): Promise<MessagePage> {
    const rows: { id: string }[] = await this.dataSource.query('SELECT c.id FROM support_conversations c WHERE c.user_id = $1', [
      user.id,
    ]);
    return rows.length === 0 ? { messages: [], hasMore: false } : this.messages(rows[0].id, before);
  }

  async sendAsCustomer(user: User, content: unknown, image: Buffer | null = null): Promise<SupportMessageView> {
    if (user.role === 'ROLE_ADMIN') throw new SupportError('SUPPORT_ADMIN_NOT_ALLOWED');
    const text = normalizeContent(content, image != null);
    const now = nowLocalDateTime();
    const { conversationId, message } = await this.saveWithImage(image, async (m, imageKey) => {
      // creates the conversation, or locks it (see insertMessage)
      const [row]: { id: string }[] = await m.query(
        'INSERT INTO support_conversations (id, user_id, created_at, last_message_at) VALUES ($1, $2, $3, $3) ' +
          'ON CONFLICT (user_id) DO UPDATE SET last_message_at = EXCLUDED.last_message_at RETURNING id',
        [randomUUID(), user.id, now],
      );
      return { conversationId: row.id, message: await this.insertMessage(m, row.id, 'USER', user.id, text, imageKey, now) };
    });
    this.publishMessage(user.id, conversationId, message);
    return message;
  }

  /** A picture of the customer's own conversation (sent by either side). */
  async customerImage(user: User, messageId: number) {
    const rows: { image_key: string | null }[] = await this.dataSource.query(
      'SELECT m.image_key FROM support_messages m JOIN support_conversations c ON c.id = m.conversation_id ' +
        'WHERE m.id = $1 AND c.user_id = $2',
      [messageId, user.id],
    );
    return this.readImage(rows[0]?.image_key);
  }

  async markReadByCustomer(user: User, lastMessageId: number): Promise<void> {
    const [rows]: [{ id: string }[], number] = await this.dataSource.query(
      'UPDATE support_conversations SET user_last_read_id = $2 WHERE user_id = $1 AND user_last_read_id < $2 RETURNING id',
      [user.id, lastMessageId],
    );
    if (rows.length > 0) this.events.toCustomer(user.id, { type: 'read', data: { conversationId: rows[0].id } });
  }

  // ---------------------------------------------------------------- admin

  /** Most recent conversations first. */
  async conversations(limit: number): Promise<{ conversations: ConversationView[]; hasMore: boolean }> {
    const size = Math.min(Math.max(limit, 1), CONVERSATIONS_MAX_LIMIT);
    const rows: ConversationRow[] = await this.dataSource.query(
      'SELECT c.id AS conversation_id, u.id AS user_id, u.username, u.full_name, ' +
        'm.id, m.sender_role, m.content, m.image_key, m.created_at, ' +
        '(SELECT count(*) FROM support_messages x WHERE x.conversation_id = c.id ' +
        "AND x.sender_role = 'USER' AND x.id > c.admin_last_read_id) AS unread " +
        'FROM support_conversations c JOIN users u ON u.id = c.user_id ' +
        'LEFT JOIN LATERAL (SELECT * FROM support_messages l WHERE l.conversation_id = c.id ORDER BY l.id DESC LIMIT 1) m ON true ' +
        'ORDER BY c.last_message_at DESC, c.id LIMIT $1',
      [size + 1],
    );
    return {
      hasMore: rows.length > size && size < CONVERSATIONS_MAX_LIMIT,
      conversations: rows.slice(0, size).map((r) => ({
        id: r.conversation_id,
        customer: { id: r.user_id, username: r.username, fullName: r.full_name },
        lastMessage: r.id == null ? null : toMessage(r),
        unreadCount: Number(r.unread),
      })),
    };
  }

  /** Number of conversations with a customer message no admin has read (badge of the admin menu). */
  async unreadConversations(): Promise<number> {
    const [row]: { count: number }[] = await this.dataSource.query(
      'SELECT count(*) AS count FROM support_conversations c WHERE EXISTS (SELECT 1 FROM support_messages m ' +
        "WHERE m.conversation_id = c.id AND m.sender_role = 'USER' AND m.id > c.admin_last_read_id)",
    );
    return Number(row.count);
  }

  async adminMessages(conversationId: string, before: number | null): Promise<MessagePage> {
    await this.assertConversation(conversationId);
    return this.messages(conversationId, before);
  }

  async adminImage(messageId: number) {
    const rows: { image_key: string | null }[] = await this.dataSource.query(
      'SELECT m.image_key FROM support_messages m WHERE m.id = $1',
      [messageId],
    );
    return this.readImage(rows[0]?.image_key);
  }

  async sendAsAdmin(admin: User, conversationId: string, content: unknown, image: Buffer | null = null): Promise<SupportMessageView> {
    const text = normalizeContent(content, image != null);
    if (image) await this.assertConversation(conversationId); // before uploading anything
    const now = nowLocalDateTime();
    const { customerId, message } = await this.saveWithImage(image, async (m, imageKey) => {
      // TypeORM answers [rows, affected] for an UPDATE
      const [rows]: [{ user_id: string }[], number] = await m.query(
        'UPDATE support_conversations SET last_message_at = $2 WHERE id = $1 RETURNING user_id',
        [conversationId, now],
      );
      if (rows.length === 0) throw new SupportError('SUPPORT_CONVERSATION_NOT_FOUND');
      return { customerId: rows[0].user_id, message: await this.insertMessage(m, conversationId, 'ADMIN', admin.id, text, imageKey, now) };
    });
    this.publishMessage(customerId, conversationId, message);
    return message;
  }

  async markReadByAdmin(conversationId: string, lastMessageId: number): Promise<void> {
    const [, updated]: [unknown, number] = await this.dataSource.query(
      'UPDATE support_conversations SET admin_last_read_id = $2 WHERE id = $1 AND admin_last_read_id < $2',
      [conversationId, lastMessageId],
    );
    if (updated > 0) this.events.toAdmins({ type: 'read', data: { conversationId } });
  }

  // ---------------------------------------------------------------- shared

  private async assertConversation(conversationId: string): Promise<void> {
    const rows: unknown[] = await this.dataSource.query('SELECT c.id FROM support_conversations c WHERE c.id = $1', [conversationId]);
    if (rows.length === 0) throw new SupportError('SUPPORT_CONVERSATION_NOT_FOUND');
  }

  /**
   * Uploads the picture (if any), then runs `save` in a transaction with its key. The upload comes first so that a
   * message never points to a missing picture; when the transaction fails the picture is deleted again.
   */
  private async saveWithImage<T>(image: Buffer | null, save: (m: EntityManager, imageKey: string | null) => Promise<T>): Promise<T> {
    if (image && !isImageContent(image, SUPPORT_IMAGE_TYPES)) throw new SupportError('SUPPORT_INVALID_IMAGE');
    const imageKey = image ? await this.storage.uploadPrivate(image, IMAGE_FOLDER) : null;
    try {
      return await this.dataSource.transaction((m) => save(m, imageKey));
    } catch (e) {
      if (imageKey) {
        await this.storage.removePrivate(imageKey).catch((err) => this.logger.warn(`Unused image ${imageKey} not deleted: ${messageOf(err)}`));
      }
      throw e;
    }
  }

  private async readImage(imageKey: string | null | undefined) {
    const image = imageKey ? await this.storage.readPrivate(imageKey) : null;
    if (!image) throw new SupportError('SUPPORT_IMAGE_NOT_FOUND');
    return image;
  }

  private publishMessage(customerId: string, conversationId: string, message: SupportMessageView) {
    const event = { type: 'message', data: { conversationId, message } } as const;
    this.events.toCustomer(customerId, event);
    this.events.toAdmins(event);
  }

  private async messages(conversationId: string, before: number | null): Promise<MessagePage> {
    const rows: MessageRow[] = await this.dataSource.query(
      'SELECT m.id, m.sender_role, m.content, m.image_key, m.created_at FROM support_messages m ' +
        'WHERE m.conversation_id = $1 AND (CAST($2 AS bigint) IS NULL OR m.id < CAST($2 AS bigint)) ORDER BY m.id DESC LIMIT $3',
      [conversationId, before, MESSAGES_PAGE_SIZE + 1],
    );
    return { messages: rows.slice(0, MESSAGES_PAGE_SIZE).reverse().map(toMessage), hasMore: rows.length > MESSAGES_PAGE_SIZE };
  }

  /**
   * The caller holds the row lock of the conversation, so inside a conversation ids are committed in increasing
   * order: "everything up to id N is read" can never cover a message that becomes visible later.
   */
  private async insertMessage(
    m: EntityManager,
    conversationId: string,
    senderRole: SupportSenderRole,
    senderId: string,
    content: string,
    imageKey: string | null,
    now: string,
  ): Promise<SupportMessageView> {
    const [row]: MessageRow[] = await m.query(
      'INSERT INTO support_messages (conversation_id, sender_role, sender_id, content, image_key, created_at) ' +
        'VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, sender_role, content, image_key, created_at',
      [conversationId, senderRole, senderId, content, imageKey, now],
    );
    return toMessage(row);
  }
}
