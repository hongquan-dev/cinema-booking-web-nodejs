import {
  Controller,
  Delete,
  Get,
  Injectable,
  Param,
  PipeTransform,
  Post,
  Put,
  Query,
  Req,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { AnyFilesInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { CurrentUser } from '../../../auth/current-user.decorator';
import { clientMessage, SpringHttpError } from '../../../common/errors';
import { IntPipe, OptionalPipe, UuidPipe } from '../../../common/pipes';
import { ResponseEntity } from '../../../common/response-entity';
import { appConfig } from '../../../config';
import { PostCategory, PostStatus } from '../../../entities/enums';
import type { User } from '../../../entities/user.entity';
import { readValueStrict } from '../shared/jackson';
import { IllegalArgumentException } from '../shared/java';
import { POST_BEAN } from '../shared/java-types';
import { MULTIPART_LIMITS, optionalFilePart, rejectNonImage, requiredStringPart, requireMultipart } from '../shared/spring-binding';
import { PostService } from './post.service';

/**
 * @RequestParam(required = false) SomeEnum x — Spring's StringToEnumConverterFactory:
 * "" -> null, otherwise Enum.valueOf(source.trim()) (case-sensitive), failure -> 400 -> 401.
 */
@Injectable()
class EnumParamPipe implements PipeTransform {
  constructor(private readonly values: readonly string[]) {}
  transform(value: unknown): string | null {
    if (value === undefined || value === null) return null;
    const s = Array.isArray(value) ? value.join(',') : String(value);
    if (s === '') return null;
    const name = s.trim();
    if (!this.values.includes(name)) throw new SpringHttpError(400);
    return name;
  }
}

/** Port of controllers/admin/PostController.java */
/**
 * OWASP A01 (deviates from Java): GET /api/admin/posts[/**] is public (news/promotion pages), so only an admin
 * (with MFA when ADMIN_MFA_REQUIRED, like the rest of /api/admin) sees DRAFT / HIDDEN posts; anyone else gets
 * PUBLISHED posts only (list filtered, a non-published id answers the same 404 as an unknown one).
 */
export function canSeeUnpublishedPosts(user: User | null | undefined): boolean {
  return user?.role === 'ROLE_ADMIN' && (!appConfig.adminMfaRequired || user.mfaEnabled === true);
}

@Controller('api/admin/posts')
export class PostController {
  constructor(private readonly postService: PostService) {}

  @Post()
  @UseInterceptors(AnyFilesInterceptor(MULTIPART_LIMITS))
  async createPost(@Req() req: Request, @UploadedFiles() files: Express.Multer.File[] | undefined) {
    requireMultipart(req);
    const postJson = requiredStringPart(req, files, 'post');
    const file = optionalFilePart(files, 'file');
    const notImage = rejectNonImage(file);
    if (notImage) return notImage;
    const response: Record<string, unknown> = {};
    try {
      // JAVA-PARITY: bare `new ObjectMapper()` + JavaTimeModule (unknown properties fail, enum names are
      // case-sensitive, "" for an enum fails) and the Jackson message is returned to the client.
      const post = readValueStrict(postJson, { kind: 'bean', bean: POST_BEAN });

      const savedPost = await this.postService.savePostWithThumbnail(post, file);

      response.message = 'Post created successfully';
      response.data = savedPost;
      return ResponseEntity.status(201, response);
    } catch (e) {
      response.message = 'Error creating post: ' + clientMessage(e);
      return ResponseEntity.status(500, response);
    }
  }

  @Get()
  async getPosts(
    @Query('page', new IntPipe(1)) page: number,
    @Query('size', new IntPipe(10)) size: number,
    @Query('search', new OptionalPipe()) search: string | null,
    @Query('status', new EnumParamPipe(PostStatus)) status: PostStatus | null,
    @Query('category', new EnumParamPipe(PostCategory)) category: PostCategory | null,
    @CurrentUser() user?: User | null,
  ) {
    const response: Record<string, unknown> = {};
    try {
      const visibleStatus = canSeeUnpublishedPosts(user) ? status : 'PUBLISHED';
      const postPage = await this.postService.getAllPostsPaged(page, size, search, visibleStatus, category);

      response.message = 'Fetched posts successfully';
      response.posts = postPage.getContent();
      response.currentPage = postPage.getNumber() + 1;
      response.totalItems = postPage.getTotalElements();
      response.totalPages = postPage.getTotalPages();
      response.pageSize = postPage.getSize();

      return ResponseEntity.ok(response);
    } catch (e) {
      if (e instanceof IllegalArgumentException) {
        response.message = 'Invalid parameters: ' + clientMessage(e);
        return ResponseEntity.status(400, response);
      }
      response.message = 'Could not fetch posts: ' + clientMessage(e);
      return ResponseEntity.status(500, response);
    }
  }

  @Get(':id')
  async getPostById(@Param('id', new UuidPipe()) id: string, @CurrentUser() user?: User | null) {
    const response: Record<string, unknown> = {};
    try {
      const post = await this.postService.getPostById(id);
      if (post.status !== 'PUBLISHED' && !canSeeUnpublishedPosts(user)) throw new Error('Post not found with id: ' + id);
      response.message = 'Fetched post details successfully';
      response.data = post;
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Error: ' + clientMessage(e);
      return ResponseEntity.status(404, response);
    }
  }

  @Put(':id')
  @UseInterceptors(AnyFilesInterceptor(MULTIPART_LIMITS))
  async updatePost(
    @Param('id', new UuidPipe()) id: string,
    @Req() req: Request,
    @UploadedFiles() files: Express.Multer.File[] | undefined,
  ) {
    requireMultipart(req);
    const postJson = requiredStringPart(req, files, 'post');
    const file = optionalFilePart(files, 'file');
    const notImage = rejectNonImage(file);
    if (notImage) return notImage;
    const response: Record<string, unknown> = {};
    try {
      // JAVA-PARITY: bare ObjectMapper (see createPost)
      const postDetails = readValueStrict(postJson, { kind: 'bean', bean: POST_BEAN });

      const updatedPost = await this.postService.updatePost(id, postDetails, file);

      response.message = 'Post updated successfully';
      response.data = updatedPost;
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Update error: ' + clientMessage(e);
      return ResponseEntity.status(500, response);
    }
  }

  @Delete(':id')
  async deletePost(@Param('id', new UuidPipe()) id: string) {
    const response: Record<string, unknown> = {};
    try {
      await this.postService.deletePost(id);
      response.message = 'Post deleted successfully';
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'System error: ' + clientMessage(e);
      return ResponseEntity.status(500, response);
    }
  }
}
