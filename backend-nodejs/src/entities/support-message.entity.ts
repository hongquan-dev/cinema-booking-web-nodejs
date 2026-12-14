import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { LocalDateTimeColumn } from '../common/db-columns';

/** USER = the customer, ADMIN = the staff (any admin account). */
export const SupportSenderRole = ['USER', 'ADMIN'] as const;
export type SupportSenderRole = (typeof SupportSenderRole)[number];

/** NOT IN JAVA: one message (text and / or picture) of a customer care conversation (migrations/009, 010). */
@Entity({ name: 'support_messages' })
@Index('ix_support_messages_conversation', ['conversationId', 'id'])
export class SupportMessage {
  @PrimaryGeneratedColumn({ type: 'bigint', name: 'id' })
  id: number;

  @Column({ type: 'uuid', name: 'conversation_id' })
  conversationId: string;

  @Column({ type: 'varchar', name: 'sender_role', length: 10 })
  senderRole: SupportSenderRole;

  @Column({ type: 'uuid', name: 'sender_id', nullable: true })
  senderId: string | null;

  @Column({ type: 'varchar', name: 'content', length: 2000 })
  content: string;

  /** key in the private bucket (StorageService.readPrivate), null = text only */
  @Column({ type: 'varchar', name: 'image_key', length: 100, nullable: true })
  imageKey: string | null;

  @LocalDateTimeColumn('created_at', { nullable: false, update: false })
  createdAt: string;
}
