import type { DataSource, Repository } from 'typeorm';
import type { Showtime } from '../../../entities/showtime.entity';
import type { User } from '../../../entities/user.entity';
import { BookingService } from './booking.service';

describe('BookingService.getAllTicketsFiltered LIKE escaping (OWASP A05-3)', () => {
  it('escapes % and _ in the movie title and order code filters', async () => {
    const query = jest.fn(async (sql: string) => (sql.startsWith('SELECT count') ? [{ count: 0 }] : []));
    const dataSource = { query, manager: { find: jest.fn(async () => []) } };
    const service = new BookingService(dataSource as unknown as DataSource, {} as Repository<Showtime>, {} as Repository<User>);
    await service.getAllTicketsFiltered(null, 'a%b', 'ORD_1', 1, 10);
    const [sql, params] = query.mock.calls[0] as unknown as [string, unknown[]];
    expect(sql).toContain("LIKE LOWER(CAST($2 AS text)) ESCAPE '\\'");
    expect(sql).toContain("LIKE LOWER(CAST($3 AS text)) ESCAPE '\\'");
    expect(params.slice(0, 3)).toEqual([null, '%a\\%b%', '%ORD\\_1%']);
  });
});
