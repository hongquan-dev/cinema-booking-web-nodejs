import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from '@nestjs/common';
import type { Request, Response } from 'express';
import { TypeORMError } from 'typeorm';
import { STATUS_CODES } from 'http';
import { securityLog } from './security-log';

/**
 * Error that Spring itself would raise before reaching the controller
 * (bad UUID path variable, missing @RequestParam, unreadable JSON body, ...).
 * Rendered by SpringErrorFilter with its own status (400, 415, ...).
 */
export class SpringHttpError extends Error {
  constructor(
    public readonly status: number,
    message = STATUS_CODES[status] ?? 'Error',
  ) {
    super(message);
  }
}

/** Sent by the security layer: 401 with an EMPTY body (HttpStatusEntryPoint). */
export class UnauthorizedError extends Error {
  constructor() {
    super('Unauthorized');
  }
}

/** Port of exceptions/AuthException.java (RuntimeException carrying an HttpStatus). */
export class AuthException extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
  getStatus() {
    return this.status;
  }
}

/**
 * Marker for Java *checked* exceptions (IOException, MessagingException, ...).
 * Everything else thrown in services is the equivalent of a RuntimeException.
 * Use isRuntimeException(e) to port `catch (RuntimeException e) {...} catch (Exception e) {...}`.
 */
export class CheckedException extends Error {}

export function isRuntimeException(e: unknown): boolean {
  return !(e instanceof CheckedException);
}

/** Java's e.getMessage() (null when the exception has no message). */
export function messageOf(e: unknown): string | null {
  if (e instanceof Error) return e.message === '' ? null : e.message;
  return e == null ? null : String(e);
}

/** Message sent to the client for unexpected errors (details only go to the server log). */
export const GENERIC_ERROR_MESSAGE = 'Đã có lỗi xảy ra, vui lòng thử lại sau.';

/** Errors carrying database/driver details (SQL text, constraint names...) that must never reach the client. */
export function isDatabaseError(e: unknown): boolean {
  return e instanceof TypeORMError || (e != null && typeof e === 'object' && 'driverError' in e);
}

export interface ErrorResponse {
  status: number;
  /** JSON body, or null for an empty body (401 of the security layer) */
  body: { status: number; error: string; message: string; requestId: string | null } | null;
}

/**
 * OWASP A10-1/A10-11/A02-7: maps an error to its HTTP status and a body that is safe to show.
 *   UnauthorizedError                      -> 401, empty body (only for a missing/invalid token)
 *   SpringHttpError / HttpException        -> its own status and message (thrown on purpose, safe to show)
 *   body-parser errors (malformed JSON...) -> 400 (or its 4xx such as 413 entity.too.large), generic message
 *   anything else                          -> 500 + GENERIC_ERROR_MESSAGE (no stack, SQL or internal message)
 */
export function toErrorResponse(exception: unknown, requestId: string | null = null): ErrorResponse {
  if (exception instanceof UnauthorizedError) return { status: 401, body: null };
  let status = 500;
  let message: string | null = null;
  if (exception instanceof SpringHttpError) {
    status = exception.status;
    message = exception.message;
  } else if (exception instanceof HttpException) {
    status = exception.getStatus();
    const r = exception.getResponse();
    const m = typeof r === 'string' ? r : (r as { message?: unknown })?.message;
    message = Array.isArray(m) ? m.join(', ') : typeof m === 'string' ? m : exception.message;
  } else {
    // http-errors thrown by body-parser / multer: { status, expose, type }
    const e = exception as { status?: unknown; statusCode?: unknown; expose?: unknown; type?: unknown } | null;
    const s = Number(e?.status ?? e?.statusCode);
    if (e?.type === 'entity.parse.failed') status = 400;
    else if (e?.expose === true && s >= 400 && s < 500) status = s;
  }
  const error = STATUS_CODES[status] ?? 'Error';
  if (status >= 500 && !(exception instanceof HttpException || exception instanceof SpringHttpError)) {
    message = GENERIC_ERROR_MESSAGE;
  }
  return { status, body: { status, error, message: message ?? error, requestId } };
}

/** Sends the error response; unexpected (5xx) errors are logged as HTTP_SERVER_ERROR with their stack. */
export function sendErrorResponse(exception: unknown, req: Request, res: Response): void {
  const requestId = (req as Request & { requestId?: string }).requestId ?? null;
  const { status, body } = toErrorResponse(exception, requestId);
  if (status >= 500) {
    // OWASP A09-4/A09-6: structured, path without query string (may carry tokens), stack kept for debugging
    securityLog('HTTP_SERVER_ERROR', {
      outcome: 'error',
      status,
      method: req.method,
      path: req.path,
      error: messageOf(exception),
      stack: (exception as Error)?.stack?.split('\n').slice(0, 8).join('\n') ?? null,
    });
  }
  if (res.headersSent) return;
  if (body == null) res.status(status).end();
  else res.status(status).json(body);
}

/**
 * Global filter for anything a controller did not handle itself (see toErrorResponse).
 *
 * OWASP A10-1 (deviates from Java): in the Java app every such error (bad UUID path variable, malformed JSON,
 * unknown route, uncaught exception, upload too large, ...) ended as 401 with an empty body, which the frontend
 * took for an expired session (refresh + resend). Now 401 only comes from the security layer.
 */
@Catch()
export class SpringErrorFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();
    if (res.headersSent) return;
    sendErrorResponse(exception, req, res);
  }
}
