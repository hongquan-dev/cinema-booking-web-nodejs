import type { Request } from 'express';
import { isAvatarImage } from '../modules/account/user/user.service';
import { AdminMovieController } from '../modules/catalog/movie/admin-movie.controller';
import type { MovieService } from '../modules/catalog/movie/movie.service';
import { PostController } from '../modules/catalog/post/post.controller';
import type { PostService } from '../modules/catalog/post/post.service';
import { IMAGE_ONLY_MESSAGE, rejectNonImage } from '../modules/catalog/shared/spring-binding';
import { detectImageType, isImageContent } from './image-content';

const pad = (head: number[] | string) => Buffer.concat([Buffer.from(head as never), Buffer.alloc(16)]);
const JPEG = pad([0xff, 0xd8, 0xff, 0xe0]);
const PNG = pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const WEBP = pad('RIFF\0\0\0\0WEBPVP8 ');
const GIF = pad('GIF89a');
const HTML = pad('<svg onload=alert(1)>');

const part = (fieldname: string, buffer: Buffer) => ({ fieldname, buffer, size: buffer.length }) as Express.Multer.File;
const multipartReq = (field: string, json: string) =>
  ({ headers: { 'content-type': 'multipart/form-data; boundary=x' }, body: { [field]: json } }) as unknown as Request;

describe('image upload content check (OWASP A10-5)', () => {
  it('detects JPEG, PNG, WebP and GIF by magic bytes; anything else is refused', () => {
    expect([JPEG, PNG, WEBP, GIF].map(detectImageType)).toEqual(['jpeg', 'png', 'webp', 'gif']);
    expect(detectImageType(HTML)).toBeNull();
    expect(detectImageType(Buffer.from([0xff, 0xd8]))).toBeNull();
    expect(isImageContent(GIF)).toBe(true);
    expect(isImageContent(HTML)).toBe(false);
  });

  it('the avatar keeps JPEG/PNG/WebP only through the same check', () => {
    expect(isAvatarImage(PNG)).toBe(true);
    expect(isAvatarImage(GIF)).toBe(false);
  });

  it('rejectNonImage: 400 for a non-image file, null for an image or no file', () => {
    expect(rejectNonImage(null)).toBeNull();
    expect(rejectNonImage(part('file', Buffer.alloc(0)))).toBeNull();
    expect(rejectNonImage(part('file', GIF))).toBeNull();
    const res = rejectNonImage(part('file', HTML));
    expect(res?.statusCode).toBe(400);
    expect(res?.body).toEqual({ message: IMAGE_ONLY_MESSAGE });
  });

  it('movie poster upload: a non-image is refused with 400 before the service is called', async () => {
    const movieService = { saveMovieWithPoster: jest.fn(), updateMovie: jest.fn() };
    const c = new AdminMovieController(movieService as unknown as MovieService);
    const files = [part('file', HTML)];
    expect((await c.createMovie(multipartReq('movie', '{}'), files)).statusCode).toBe(400);
    const id = '11111111-1111-4111-8111-111111111111';
    expect((await c.updateMovie(id, multipartReq('movie', '{}'), files)).statusCode).toBe(400);
    expect(movieService.saveMovieWithPoster).not.toHaveBeenCalled();
    expect(movieService.updateMovie).not.toHaveBeenCalled();
  });

  it('post thumbnail upload: a non-image is refused with 400 before the service is called', async () => {
    const postService = { savePostWithThumbnail: jest.fn(), updatePost: jest.fn() };
    const c = new PostController(postService as unknown as PostService);
    const files = [part('file', HTML)];
    expect((await c.createPost(multipartReq('post', '{}'), files)).statusCode).toBe(400);
    const id = '11111111-1111-4111-8111-111111111111';
    expect((await c.updatePost(id, multipartReq('post', '{}'), files)).statusCode).toBe(400);
    expect(postService.savePostWithThumbnail).not.toHaveBeenCalled();
  });
});
