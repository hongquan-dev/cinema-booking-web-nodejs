import type { CallHandler, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { lastValueFrom, of, throwError } from 'rxjs';
import { AuditInterceptor } from './audit.interceptor';
import { ResponseEntity } from './response-entity';
import { runWithRequest, setSecurityLogSink } from './security-log';

function ctx(req: Partial<Request>): ExecutionContext {
  return {
    getType: () => 'http',
    switchToHttp: () => ({ getRequest: () => req, getResponse: () => ({}) }),
  } as unknown as ExecutionContext;
}

describe('AuditInterceptor (OWASP A09-3/A09-4)', () => {
  let lines: string[];
  let prev: ReturnType<typeof setSecurityLogSink>;
  const interceptor = new AuditInterceptor();
  beforeEach(() => {
    lines = [];
    prev = setSecurityLogSink((l) => lines.push(l));
  });
  afterEach(() => setSecurityLogSink(prev));

  const run = (req: Partial<Request>, result: CallHandler['handle']) => {
    const full = { ip: '10.0.0.9', params: {}, body: undefined, user: { id: 'admin-1' }, ...req } as unknown as Request;
    return runWithRequest(full, () => lastValueFrom(interceptor.intercept(ctx(full), { handle: result })));
  };
  const logged = () => lines.map((l) => JSON.parse(l));

  it('records who answered a customer care conversation, never the text, and skips "mark as read"', async () => {
    const path = '/api/admin/support/conversations/c1';
    const route = { path: '/api/admin/support/conversations/:id/messages' };
    const ok = () => of(ResponseEntity.status(201, {}));
    await run({ method: 'POST', path: path + '/messages', route, params: { id: 'c1' }, body: { content: 'private' } } as any, ok);
    await run({ method: 'PUT', path: path + '/read', params: { id: 'c1' }, body: { lastMessageId: 3 } } as any, ok);
    expect(logged()).toEqual([expect.objectContaining({ event: 'ADMIN_ACTION', resource: 'support', targetId: 'c1' })]);
    expect(lines.join()).not.toContain('private');
  });

  it('audits a successful admin write: who, action, resource, target id, redacted changes, status', async () => {
    await run(
      {
        method: 'PUT',
        path: '/api/admin/ticket-prices/7b0c',
        route: { path: '/api/admin/ticket-prices/:id' },
        params: { id: '7b0c' },
        body: { ticketPrice: 95000, password: 'secret', email: 'x@y.z' },
      } as any,
      () => of(ResponseEntity.ok({ message: 'ok' })),
    );
    expect(logged()).toEqual([
      expect.objectContaining({
        level: 'INFO',
        event: 'ADMIN_ACTION',
        outcome: 'success',
        userId: 'admin-1',
        ip: '10.0.0.9',
        action: 'PUT /api/admin/ticket-prices/:id',
        resource: 'ticket-prices',
        targetId: '7b0c',
        changes: { ticketPrice: 95000, password: '[REDACTED]', email: '[PII]' },
        status: 200,
      }),
    ]);
  });

  it('records failures returned as ResponseEntity 4xx', async () => {
    await run({ method: 'DELETE', path: '/api/admin/movies/1', params: { id: '1' } }, () =>
      of(ResponseEntity.badRequest({ message: 'No movie were found' })),
    );
    expect(logged()[0]).toMatchObject({ event: 'ADMIN_ACTION', outcome: 'failure', level: 'WARN', status: 400, action: 'DELETE /api/admin/movies/1' });
  });

  it('records thrown errors and rethrows them', async () => {
    await expect(
      run({ method: 'POST', path: '/api/admin/cinemas' }, () => throwError(() => new Error('boom'))),
    ).rejects.toThrow('boom');
    expect(logged()[0]).toMatchObject({ event: 'ADMIN_ACTION', outcome: 'error', level: 'ERROR', error: 'boom', resource: 'cinemas' });
  });

  it('ignores reads and non-admin routes', async () => {
    await run({ method: 'GET', path: '/api/admin/movies' }, () => of(ResponseEntity.ok([])));
    await run({ method: 'POST', path: '/api/bookings/cancel/X' }, () => of(ResponseEntity.ok()));
    expect(lines).toEqual([]);
  });

  it('logs 5xx answers of any route (errors caught by controllers)', async () => {
    await run({ method: 'POST', path: '/api/auth/login' }, () => of(ResponseEntity.status(500, { message: 'Server error' })));
    expect(logged()).toEqual([expect.objectContaining({ event: 'HTTP_SERVER_ERROR', level: 'ERROR', status: 500, message: 'Server error' })]);
  });
});
