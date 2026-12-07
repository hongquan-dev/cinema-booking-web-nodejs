import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CloudinaryService } from '../../../common/cloudinary.service';
import { isRuntimeException, wrapError } from '../../../common/errors';
import { Page, PageRequest } from '../../../common/page';
import type { PostCategory, PostStatus } from '../../../entities/enums';
import { Post } from '../../../entities/post.entity';
import { cloudinaryCall } from '../shared/cloudinary-errors';
import { flush } from '../shared/hibernate';
import {
  extractPublicIdFromUrl,
  IllegalArgumentException,
  javaTrim,
  npeMessage,
  prop,
  staleStateMessage,
} from '../shared/java';
import { likeContaining } from '../../../common/sql-like';

const FOLDER = 'postThumbnails';

/** Port of services/admin/PostService.java */
@Injectable()
export class PostService {
  constructor(
    @InjectRepository(Post) private readonly postRepository: Repository<Post>,
    private readonly cloudinary: CloudinaryService,
  ) {}

  /** @Transactional savePostWithThumbnail(Post post, MultipartFile file) — only IOException is caught */
  async savePostWithThumbnail(post: Record<string, any> | null, file: Express.Multer.File | null): Promise<Post> {
    let thumbnailUrl: string | null = post ? prop(post, 'thumbnailUrl', null) : null;
    if (file != null && file.size > 0) {
      let uploadResult;
      try {
        uploadResult = await cloudinaryCall(() => this.cloudinary.upload(file.buffer, { folder: FOLDER }));
      } catch (e) {
        if (!isRuntimeException(e)) throw wrapError('Thumbnail upload failed: ', e);
        throw e;
      }
      if (post == null) {
        throw new Error(npeMessage('com.example.cinema_booking_backend.entity.Post.setThumbnailUrl(String)', 'post'));
      }
      thumbnailUrl = (uploadResult.secure_url as string) ?? null;
    }
    if (post == null) throw new Error('Entity must not be null');

    // postRepository.save(post)
    let entity = this.postRepository.create();
    let isNew = true;
    const id: string | null = prop(post, 'id', null);
    if (id != null) {
      // JAVA-PARITY: save() of an entity carrying an id is em.merge() (see CinemaService)
      const existing = await this.postRepository.findOne({ where: { id } });
      if (!existing) throw new Error(staleStateMessage('Post', id));
      entity = existing;
      isNew = false;
      entity.createdAt = prop(post, 'createdAt', null);
      entity.updatedAt = prop(post, 'updatedAt', null);
    }
    entity.title = prop(post, 'title', null) as any;
    entity.description = prop(post, 'description', null);
    entity.content = prop(post, 'content', null) as any;
    entity.status = prop(post, 'status', null);
    entity.category = prop(post, 'category', null);
    entity.thumbnailUrl = thumbnailUrl;
    return flush(isNew ? 'insert' : 'update', 'posts', () => this.postRepository.save(entity));
  }

  async getAllPostsPaged(
    page: number,
    size: number,
    search: string | null,
    status: PostStatus | null,
    category: PostCategory | null,
  ): Promise<Page<Post>> {
    if (page < 1) throw new IllegalArgumentException('Page number must be at least 1');
    if (size <= 0) throw new IllegalArgumentException('Page size must be greater than 0');

    const pageable = PageRequest.of(page - 1, size);
    const titleSearch = search != null && javaTrim(search) !== '' ? javaTrim(search) : null;

    // OWASP A05-3 (deviates from Java, whose JPQL had no LIKE escaping): '%', '_' and '\' are matched literally
    const qb = this.postRepository
      .createQueryBuilder('p')
      .where("(CAST(:title AS varchar) IS NULL OR LOWER(p.title) LIKE LOWER(CAST(:title AS varchar)) ESCAPE '\\')", {
        title: titleSearch == null ? null : likeContaining(titleSearch),
      })
      .andWhere('(CAST(:status AS varchar) IS NULL OR p.status = :status)', { status })
      .andWhere('(CAST(:category AS varchar) IS NULL OR p.category = :category)', { category })
      .orderBy(
        "CASE WHEN p.status = 'PUBLISHED' THEN 1 WHEN p.status = 'DRAFT' THEN 2 WHEN p.status = 'HIDDEN' THEN 3 ELSE 4 END",
        'ASC',
      )
      .addOrderBy('p.created_at', 'DESC')
      .offset(pageable.offset)
      .limit(pageable.size);
    const [rows, total] = await qb.getManyAndCount();
    return new Page(rows, pageable, total);
  }

  async getPostById(id: string): Promise<Post> {
    const post = await this.postRepository.findOne({ where: { id } });
    if (!post) throw new Error('Post not found with id: ' + id);
    return post;
  }

  /** @Transactional updatePost(UUID id, Post postDetails, MultipartFile file) */
  async updatePost(id: string, postDetails: Record<string, any> | null, file: Express.Multer.File | null): Promise<Post> {
    const existingPost = await this.getPostById(id);

    if (postDetails == null) {
      throw new Error(npeMessage('com.example.cinema_booking_backend.entity.Post.getTitle()', 'postDetails'));
    }
    existingPost.title = prop(postDetails, 'title', null) as any;
    existingPost.description = prop(postDetails, 'description', null);
    existingPost.content = prop(postDetails, 'content', null) as any;
    existingPost.status = prop(postDetails, 'status', null);
    existingPost.category = prop(postDetails, 'category', null);

    if (file != null && file.size > 0) {
      try {
        const oldUrl = existingPost.thumbnailUrl;
        const publicId = extractPublicIdFromUrl(oldUrl, FOLDER + '/');
        if (publicId != null) {
          await cloudinaryCall(() => this.cloudinary.destroy(publicId));
        }

        const uploadResult = await cloudinaryCall(() => this.cloudinary.upload(file.buffer, { folder: FOLDER }));
        existingPost.thumbnailUrl = (uploadResult.secure_url as string) ?? null;
      } catch (e) {
        if (!isRuntimeException(e)) throw wrapError('Thumbnail update failed: ', e);
        throw e;
      }
    }
    return flush('update', 'posts', () => this.postRepository.save(existingPost));
  }

  /** @Transactional deletePost(UUID id) */
  async deletePost(id: string): Promise<void> {
    const post = await this.getPostById(id);
    try {
      const publicId = extractPublicIdFromUrl(post.thumbnailUrl, FOLDER + '/');
      if (publicId != null) {
        await cloudinaryCall(() => this.cloudinary.destroy(publicId));
      }
    } catch (e) {
      if (!isRuntimeException(e)) throw wrapError('Failed to delete image from Cloudinary: ', e);
      throw e;
    }
    await flush('delete', 'posts', () => this.postRepository.delete({ id }));
  }
}
