import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { LocalDateTimeColumn } from '../common/db-columns';

/**
 * NOT IN JAVA: customer care conversation, one per customer, created by migrations/009-support-chat.sql
 * (synchronize=false, the decorators only document the schema). Read and written with plain SQL by SupportService.
 */
@Entity({ name: 'support_conversations' })
@Index('ux_support_conversations_user', ['userId'], { unique: true })
export class SupportConversation {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  @LocalDateTimeColumn('created_at', { nullable: false, update: false })
  createdAt: string;

  @LocalDateTimeColumn('last_message_at', { nullable: false })
  lastMessageAt: string;

  /** id of the last message seen by the customer / by the admins; 0 = none */
  @Column({ type: 'bigint', name: 'user_last_read_id', default: 0 })
  userLastReadId: number;

  @Column({ type: 'bigint', name: 'admin_last_read_id', default: 0 })
  adminLastReadId: number;
}
