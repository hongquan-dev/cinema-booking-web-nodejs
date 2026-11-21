import { randomUUID } from 'crypto';
import { BeforeInsert, BeforeUpdate, Column, Entity, PrimaryColumn } from 'typeorm';
import { LocalDateTimeColumn } from '../common/db-columns';
import { nowLocalDateTime } from '../common/local-date-time';
import type { PostCategory, PostStatus } from './enums';
import { jsonOf } from './json';

@Entity({ name: 'posts' })
export class Post {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'varchar', name: 'title' })
  title: string;

  @Column({ type: 'text', name: 'description', nullable: true })
  description: string | null;

  @Column({ type: 'text', name: 'content' })
  content: string;

  @Column({ type: 'text', name: 'thumbnail_url', nullable: true })
  thumbnailUrl: string | null;

  @Column({ type: 'varchar', name: 'status', length: 50 })
  status: PostStatus | null;

  @Column({ type: 'varchar', name: 'category', length: 50 })
  category: PostCategory | null;

  @LocalDateTimeColumn('created_at')
  createdAt: string | null;

  @LocalDateTimeColumn('updated_at')
  updatedAt: string | null;

  @BeforeInsert()
  protected onCreate() {
    if (!this.id) this.id = randomUUID();
    this.createdAt = nowLocalDateTime();
    this.updatedAt = nowLocalDateTime();
    if (this.status == null) this.status = 'DRAFT';
  }

  @BeforeUpdate()
  protected onUpdate() {
    this.updatedAt = nowLocalDateTime();
  }

  toJSON() {
    return jsonOf(this, ['id', 'title', 'description', 'content', 'thumbnailUrl', 'status', 'category', 'createdAt', 'updatedAt']);
  }
}
