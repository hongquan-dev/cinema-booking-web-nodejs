import type { CallHandler, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { lastValueFrom, of } from 'rxjs';
import type { Repository } from 'typeorm';
import type { AuditLog } from '../entities/audit-log.entity';
import { AuditInterceptor } from './audit.interceptor';
import { AuditLogService, toAuditRow } from './audit-log.service';
import { ResponseEntity } from './response-entity';
import { runWithRequest, setSecurityLogSink, type SecurityRecord } from './security-log';

const ADMIN_ID = '5f0c1a52-8f5e-4c4b-9d0c-2b1e4a6f7c11';

function ctx(req: Partial<Request>): ExecutionContext {
  return {
    getType: () => 'http',
    switchToHttp: () => ({ getRequest: () => req, getResponse: () => ({}) }),
  } as unknown as ExecutionContext;
}

function makeRepo(insert: jest.Mock) {
  return { insert } as unknown as Repository<AuditLog>;
}

describe('AuditLogService + AuditInterceptor: durable audit_logs rows (OWASP A09-3)', () => {
  let lines: string[];
  let prev: ReturnType<typeof setSecurityLogSink>;
  beforeEach(() => {
    lines = [];
    prev = setSecurityLogSink((l) => lines.push(l));
  });
  afterEach(() => setSecurityLogSink(prev));
  const logged = () => lines.map((l) => JSON.parse(l));

  const run = (interceptor: AuditInterceptor, req: Partial<Request>, result: CallHandler['handle']) => {
    const full = { ip: '10.0.0.9', params: {}, body: undefined, user: { id: ADMIN_ID }, ...req } as unknown as Request;
    return runWithRequest(full, () => lastValueFrom(interceptor.intercept(ctx(full), { handle: result })), 'req-42');
  };
  const putPrice = {
    method: 'PUT',
    path: '/api/admin/ticket-prices/7b0c',
    route: { path: '/api/admin/ticket-prices/:id' },
    params: { id: '7b0c' },
    body: { ticketPrice: 95000, password: 'secret', email: 'x@y.z' },
  } as any;

  it('inserts one row per admin write with the 002 columns, redacted details, and still writes stdout', async () => {
    const insert = jest.fn(async () => ({ identifiers: [{ id: '1' }] }));
    const service = new AuditLogService(makeRepo(insert));
    await run(new AuditInterceptor(service), putPrice, () => of(ResponseEntity.ok({ message: 'ok' })));
    await service.flush();

    expect(logged()).toEqual([expect.objectContaining({ event: 'ADMIN_ACTION', outcome: 'success' })]);
    expect(insert).toHaveBeenCalledTimes(1);
    const row = (insert.mock.calls[0] as unknown[])[0] as Partial<AuditLog>;
    expect(row).toMatchObject({
      event: 'ADMIN_ACTION',
      outcome: 'success',
      actorId: ADMIN_ID,
      ip: '10.0.0.9',
      requestId: 'req-42',
      action: 'PUT /api/admin/ticket-prices/:id',
      targetType: 'ticket-prices',
      targetId: '7b0c',
      status: 200,
    });
    expect(row.at).toBeInstanceOf(Date);
    expect(row.details).toMatchObject({ changes: { ticketPrice: 95000, password: '[REDACTED]', email: '[PII]' }, method: 'PUT' });
    expect(JSON.stringify(row)).not.toContain('secret');
    expect(JSON.stringify(row)).not.toContain('x@y.z');
  });

  it('does not insert for reads or non-admin routes', async () => {
    const insert = jest.fn(async () => ({}));
    const service = new AuditLogService(makeRepo(insert));
    const interceptor = new AuditInterceptor(service);
    await run(interceptor, { method: 'GET', path: '/api/admin/movies' }, () => of(ResponseEntity.ok([])));
    await run(interceptor, { method: 'POST', path: '/api/bookings/cancel/X' }, () => of(ResponseEntity.ok()));
    expect(insert).not.toHaveBeenCalled();
  });

  it('does not wait for the INSERT: the response is emitted while the write is still pending', async () => {
    let release!: () => void;
    const insert = jest.fn(() => new Promise<void>((r) => (release = r)));
    const service = new AuditLogService(makeRepo(insert));
    const value = await run(new AuditInterceptor(service), putPrice, () => of(ResponseEntity.ok('done')));
    expect(value).toEqual(ResponseEntity.ok('done'));
    expect(insert).toHaveBeenCalledTimes(1);
    release();
    await service.flush();
  });

  it('missing table (42P01): request unaffected, one ERROR log, then no more attempts', async () => {
    const insert = jest.fn(async () => {
      throw Object.assign(new Error('relation "audit_logs" does not exist'), { code: '42P01' });
    });
    const service = new AuditLogService(makeRepo(insert));
    const interceptor = new AuditInterceptor(service);
    for (let i = 0; i < 3; i++) {
      const value = await run(interceptor, putPrice, () => of(ResponseEntity.ok('ok')));
      expect(value).toEqual(ResponseEntity.ok('ok'));
      await service.flush();
    }
    expect(insert).toHaveBeenCalledTimes(1);
    const failures = logged().filter((r) => r.event === 'AUDIT_LOG_WRITE_FAILED');
    expect(failures).toEqual([expect.objectContaining({ level: 'ERROR', outcome: 'error', code: '42P01', writesDisabled: true })]);
    expect(logged().filter((r) => r.event === 'ADMIN_ACTION')).toHaveLength(3);
  });

  it('other DB errors: logged once, writes keep being attempted; a synchronous throw never escapes', async () => {
    const insert = jest
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error('timeout'), { code: '57014' }))
      .mockImplementationOnce(() => {
        throw new Error('sync boom');
      })
      .mockResolvedValue({});
    const service = new AuditLogService(makeRepo(insert));
    const interceptor = new AuditInterceptor(service);
    for (let i = 0; i < 3; i++) {
      await expect(run(interceptor, putPrice, () => of(ResponseEntity.ok()))).resolves.toBeInstanceOf(ResponseEntity);
      await service.flush();
    }
    expect(insert).toHaveBeenCalledTimes(3);
    expect(logged().filter((r) => r.event === 'AUDIT_LOG_WRITE_FAILED')).toEqual([
      expect.objectContaining({ code: '57014', writesDisabled: false }),
    ]);
  });

  it('works without a repository (unit tests / DI fallback)', async () => {
    const interceptor = new AuditInterceptor(new AuditLogService());
    await expect(run(interceptor, putPrice, () => of(ResponseEntity.ok()))).resolves.toBeInstanceOf(ResponseEntity);
  });

  it('toAuditRow: non-UUID actor -> null, strings cut to the column sizes', () => {
    const record: SecurityRecord = {
      at: 'not a date',
      level: 'INFO',
      event: 'ADMIN_ACTION',
      userId: 'admin-1',
      ip: null,
      requestId: 'r'.repeat(100),
      action: 'a'.repeat(300),
      resource: 'x'.repeat(80),
      targetId: 't'.repeat(150),
      status: 99999,
    };
    const row = toAuditRow(record);
    expect(row.actorId).toBeNull();
    expect(row.requestId).toHaveLength(64);
    expect(row.action).toHaveLength(200);
    expect(row.targetType).toHaveLength(50);
    expect(row.targetId).toHaveLength(100);
    expect(row.status).toBeNull();
    expect(row.at).toBeInstanceOf(Date);
    expect(row.details).toEqual({ level: 'INFO' });
  });
});
