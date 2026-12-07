import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { Response } from 'express';
import { map } from 'rxjs/operators';
import { GENERIC_ERROR_MESSAGE, INVALID_REQUEST_MESSAGE } from './errors';
import { securityLog } from './security-log';

/**
 * Equivalent of Spring's ResponseEntity. Controllers return one of these and
 * ResponseEntityInterceptor applies the status code / content type.
 *
 *   ResponseEntity.ok(body)                       -> 200
 *   ResponseEntity.status(HttpStatus.CREATED, b)  -> 201
 *   ResponseEntity.badRequest(body)               -> 400
 *
 * A string body is sent as text/plain (like Spring's StringHttpMessageConverter);
 * a null/undefined body is sent empty (ResponseEntity.ok().build()).
 */
export class ResponseEntity<T = unknown> {
  constructor(
    public readonly statusCode: number,
    public readonly body?: T,
  ) {}

  static ok<T>(body?: T) {
    return new ResponseEntity<T>(200, body);
  }
  static status<T>(statusCode: number, body?: T) {
    return new ResponseEntity<T>(statusCode, body);
  }
  static badRequest<T>(body?: T) {
    return new ResponseEntity<T>(400, body);
  }
  static notFound<T>(body?: T) {
    return new ResponseEntity<T>(404, body);
  }
  static internalServerError<T>(body?: T) {
    return new ResponseEntity<T>(500, body);
  }
}

/**
 * OWASP A02-7/A10-11: controllers answer 5xx with e.getMessage() (SQL, Hibernate, driver details). The client only
 * gets GENERIC_ERROR_MESSAGE in the same shape (string, or the `message` field of the object); the original
 * message is logged as HTTP_SERVER_ERROR by AuditInterceptor, which runs inside this interceptor.
 */
export function safeServerErrorBody(body: unknown): unknown {
  if (typeof body === 'string') return GENERIC_ERROR_MESSAGE;
  if (body != null && typeof body === 'object' && !Array.isArray(body) && 'message' in body) {
    return { ...body, message: GENERIC_ERROR_MESSAGE };
  }
  return body;
}

/** Unmistakable database/driver details (narrower than DB_MESSAGE_PATTERN: applied to every 4xx body). */
const DB_DETAIL_IN_BODY =
  /could not execute statement|SQL \[|duplicate key value|violates (?:unique|foreign key|not-null|check|exclusion) constraint|relation "|SQLSTATE|QueryFailedError|ECONNREFUSED/;

/**
 * OWASP A10-11 safety net for 4xx bodies: controllers already build them with clientMessage(e); a message that
 * still carries database details (code path that used e.message directly) is replaced by INVALID_REQUEST_MESSAGE.
 */
export function safeClientErrorBody(body: unknown): unknown {
  const leak = (m: unknown) => typeof m === 'string' && DB_DETAIL_IN_BODY.test(m);
  let masked: unknown = body;
  if (leak(body)) masked = INVALID_REQUEST_MESSAGE;
  else if (body != null && typeof body === 'object' && !Array.isArray(body) && leak((body as { message?: unknown }).message)) {
    masked = { ...body, message: INVALID_REQUEST_MESSAGE };
  }
  if (masked !== body) {
    const original = typeof body === 'string' ? body : (body as { message?: unknown }).message;
    securityLog('DB_ERROR_MASKED', { outcome: 'error', error: original });
  }
  return masked;
}

/**
 * Spring returns 200 for every handler that does not set a status (Nest defaults POST to 201),
 * so non-ResponseEntity results are forced to 200 as well.
 */
@Injectable()
export class ResponseEntityInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    const res = context.switchToHttp().getResponse<Response>();
    return next.handle().pipe(
      map((value) => {
        if (value instanceof ResponseEntity) {
          res.status(value.statusCode);
          const body =
            value.statusCode >= 500
              ? safeServerErrorBody(value.body)
              : value.statusCode >= 400
                ? safeClientErrorBody(value.body)
                : value.body;
          return sendable(res, body);
        }
        res.status(200);
        return sendable(res, value);
      }),
    );
  }
}

function sendable(res: Response, body: unknown) {
  if (typeof body === 'string') {
    res.type('text/plain; charset=UTF-8');
  } else if (body != null && (typeof body === 'object' || typeof body === 'number' || typeof body === 'boolean')) {
    // serialize ourselves so `undefined` never silently drops keys that Jackson would print as null
    res.type('application/json');
    return JSON.stringify(body, (_k, v) => (v === undefined ? null : v));
  }
  return body;
}
