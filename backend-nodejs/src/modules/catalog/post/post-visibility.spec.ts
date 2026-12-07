import type { User } from '../../../entities/user.entity';
import { canSeeUnpublishedPosts, PostController } from './post.controller';
import type { PostService } from './post.service';

const ID = '11111111-1111-4111-8111-111111111111';
const ADMIN = { id: 'a1', role: 'ROLE_ADMIN', mfaEnabled: true } as unknown as User;
const USER = { id: 'u1', role: 'ROLE_USER' } as unknown as User;

function makeController(status: string) {
  const page = { getContent: () => [], getNumber: () => 0, getTotalElements: () => 0, getTotalPages: () => 0, getSize: () => 10 };
  const postService = {
    getAllPostsPaged: jest.fn(async () => page),
    getPostById: jest.fn(async () => ({ id: ID, title: 'Draft', status })),
  };
  return { c: new PostController(postService as unknown as PostService), postService };
}

describe('public GET /api/admin/posts never shows unpublished posts (OWASP A01)', () => {
  const prevMfa = process.env.ADMIN_MFA_REQUIRED;
  afterEach(() => {
    if (prevMfa === undefined) delete process.env.ADMIN_MFA_REQUIRED;
    else process.env.ADMIN_MFA_REQUIRED = prevMfa;
  });

  it('anonymous / plain user: the list is forced to PUBLISHED whatever ?status= says', async () => {
    const { c, postService } = makeController('PUBLISHED');
    await c.getPosts(1, 10, null, 'DRAFT', null, null);
    await c.getPosts(1, 10, null, null, 'NEWS', USER);
    expect(postService.getAllPostsPaged.mock.calls.map((call) => (call as unknown[])[3])).toEqual(['PUBLISHED', 'PUBLISHED']);
  });

  it('admin keeps the requested filter (all statuses when none)', async () => {
    const { c, postService } = makeController('PUBLISHED');
    await c.getPosts(1, 10, null, 'DRAFT', null, ADMIN);
    await c.getPosts(1, 10, null, null, null, ADMIN);
    expect(postService.getAllPostsPaged.mock.calls.map((call) => (call as unknown[])[3])).toEqual(['DRAFT', null]);
  });

  it('a DRAFT / HIDDEN post by id is 404 for non-admins, visible to an admin', async () => {
    for (const status of ['DRAFT', 'HIDDEN']) {
      const { c } = makeController(status);
      const anon = await c.getPostById(ID, null);
      expect(anon.statusCode).toBe(404);
      expect(anon.body).toEqual({ message: 'Error: Post not found with id: ' + ID });
      expect((await c.getPostById(ID, USER)).statusCode).toBe(404);
      expect((await c.getPostById(ID, ADMIN)).statusCode).toBe(200);
    }
    expect((await makeController('PUBLISHED').c.getPostById(ID, null)).statusCode).toBe(200);
  });

  it('with ADMIN_MFA_REQUIRED an admin without MFA is treated like the public', () => {
    process.env.ADMIN_MFA_REQUIRED = 'true';
    expect(canSeeUnpublishedPosts(ADMIN)).toBe(true);
    expect(canSeeUnpublishedPosts({ ...ADMIN, mfaEnabled: false } as User)).toBe(false);
    process.env.ADMIN_MFA_REQUIRED = 'false';
    expect(canSeeUnpublishedPosts({ ...ADMIN, mfaEnabled: false } as User)).toBe(true);
    expect(canSeeUnpublishedPosts(USER)).toBe(false);
  });
});
