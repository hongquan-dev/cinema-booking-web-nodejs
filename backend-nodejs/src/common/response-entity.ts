import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { Response } from 'express';
import { map } from 'rxjs/operators';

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
          return sendable(res, value.body);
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
