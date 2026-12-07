import { ArgumentsHost, BadRequestException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import type { Request, Response } from 'express';
import { QueryFailedError } from 'typeorm';
import { GENERIC_ERROR_MESSAGE, SpringErrorFilter, SpringHttpError, toErrorResponse, UnauthorizedError } from './errors';
import { safeServerErrorBody } from './response-entity';
import { setSecurityLogSink } from './security-log';

function fakeRes() {
  const res = {
    headersSent: false,
    statusCode: 0,
    body: undefined as unknown,
    ended: false,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(b: unknown) {
      res.body = b;
      return res;
    },
    end() {
      res.ended = true;
      return res;
    },
  };
  return res;
}

function host(req: Partial<Request>, res: ReturnType<typeof fakeRes>): ArgumentsHost {
  return {
    switchToHttp: () => ({ getRequest: () => req, getResponse: () => res as unknown as Response }),
  } as unknown as ArgumentsHost;
}

describe('SpringErrorFilter (OWASP A10-1/A10-11)', () => {
  let lines: string[];
  let prev: ReturnType<typeof setSecurityLogSink>;
  beforeEach(() => {
    lines = [];
    prev = setSecurityLogSink((l) => lines.push(l));
  });
  afterEach(() => setSecurityLogSink(prev));

  const run = (exception: unknown) => {
    const res = fakeRes();
    const req = { method: 'POST', path: '/api/x', requestId: 'req-1' } as Partial<Request>;
    new SpringErrorFilter().catch(exception, host(req, res));
    return res;
  };
  const logged = () => lines.map((l) => JSON.parse(l));

  it('keeps the status and message of HttpException', () => {
    const res = run(new BadRequestException('Bad seat'));
    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ status: 400, error: 'Bad Request', message: 'Bad seat', requestId: 'req-1' });
    expect(run(new NotFoundException('Cannot GET /api/nope')).statusCode).toBe(404);
    expect(lines).toEqual([]);
  });

  it('keeps the status of SpringHttpError (pipes / binding)', () => {
    expect(run(new SpringHttpError(400)).statusCode).toBe(400);
    expect(run(new SpringHttpError(415)).statusCode).toBe(415);
  });

  it('answers malformed JSON with 400 and body-parser 4xx with their own status', () => {
    const parse = Object.assign(new SyntaxError('Unexpected token } in JSON at position 7'), {
      type: 'entity.parse.failed',
      status: 400,
      expose: true,
    });
    const res = run(parse);
    expect(res.statusCode).toBe(400);
    expect(JSON.stringify(res.body)).not.toContain('Unexpected token');
    expect(run(Object.assign(new Error('request entity too large'), { status: 413, expose: true })).statusCode).toBe(413);
  });

  it('answers unexpected errors with 500 + generic message and logs the details', () => {
    const db = new QueryFailedError('insert into users ...', [], new Error('duplicate key value violates "users_pkey"'));
    for (const e of [new Error('boom at /srv/app.js'), db, new TypeError('x is undefined'), 'string thrown']) {
      lines = [];
      const res = run(e);
      expect(res.statusCode).toBe(500);
      expect(res.body).toEqual({ status: 500, error: 'Internal Server Error', message: GENERIC_ERROR_MESSAGE, requestId: 'req-1' });
      expect(JSON.stringify(res.body)).not.toMatch(/boom|insert|users_pkey|undefined|stack/);
      expect(logged()).toEqual([expect.objectContaining({ event: 'HTTP_SERVER_ERROR', level: 'ERROR', status: 500 })]);
    }
  });

  it('logs 5xx HttpException but keeps its deliberate message (503 of the chatbot)', () => {
    const res = run(new ServiceUnavailableException('Trợ lý ảo tạm thời không khả dụng'));
    expect(res.statusCode).toBe(503);
    expect((res.body as { message: string }).message).toBe('Trợ lý ảo tạm thời không khả dụng');
    expect(logged()).toEqual([expect.objectContaining({ event: 'HTTP_SERVER_ERROR', status: 503 })]);
  });

  it('answers 401 only for UnauthorizedError, with an empty body', () => {
    const res = run(new UnauthorizedError());
    expect(res.statusCode).toBe(401);
    expect(res.ended).toBe(true);
    expect(res.body).toBeUndefined();
    for (const e of [new Error('x'), new SpringHttpError(400), new NotFoundException()]) {
      expect(toErrorResponse(e).status).not.toBe(401);
    }
  });

  it('does nothing when the response was already sent', () => {
    const res = fakeRes();
    res.headersSent = true;
    new SpringErrorFilter().catch(new Error('late'), host({ method: 'GET', path: '/' }, res));
    expect(res.statusCode).toBe(0);
  });
});

describe('safeServerErrorBody (OWASP A02-7)', () => {
  it('replaces the message of 5xx bodies, keeping their shape', () => {
    expect(safeServerErrorBody('System error: could not execute statement [...] SQL [...]')).toBe(GENERIC_ERROR_MESSAGE);
    expect(safeServerErrorBody({ message: 'Error: relation "users" does not exist', data: null })).toEqual({
      message: GENERIC_ERROR_MESSAGE,
      data: null,
    });
    expect(safeServerErrorBody(null)).toBeNull();
  });
});
