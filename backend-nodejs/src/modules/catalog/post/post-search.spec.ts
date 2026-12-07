import type { Repository } from 'typeorm';
import type { CloudinaryService } from '../../../common/cloudinary.service';
import type { Post } from '../../../entities/post.entity';
import { PostService } from './post.service';

describe('PostService.getAllPostsPaged LIKE escaping (OWASP A05-3)', () => {
  function run(search: string | null) {
    const calls: { sql: string; params: Record<string, unknown> }[] = [];
    const qb: Record<string, jest.Mock> = {};
    for (const k of ['where', 'andWhere', 'orderBy', 'addOrderBy', 'offset', 'limit']) {
      qb[k] = jest.fn((sql: string, params: Record<string, unknown>) => {
        if (k === 'where') calls.push({ sql, params });
        return qb;
      });
    }
    qb.getManyAndCount = jest.fn(async () => [[], 0]);
    const repo = { createQueryBuilder: jest.fn(() => qb) };
    const service = new PostService(repo as unknown as Repository<Post>, {} as CloudinaryService);
    return service.getAllPostsPaged(1, 10, search, null, null).then(() => calls[0]);
  }

  it('escapes % and _ in the title search and adds an ESCAPE clause', async () => {
    const { sql, params } = await run(' 50%_off ');
    expect(sql).toContain("LIKE LOWER(CAST(:title AS varchar)) ESCAPE '\\'");
    expect(params.title).toBe('%50\\%\\_off%');
  });

  it('keeps null when there is no search', async () => {
    expect((await run('   ')).params.title).toBeNull();
  });
});
