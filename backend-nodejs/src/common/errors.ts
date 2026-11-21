import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { STATUS_CODES } from 'http';

/**
 * Error that Spring itself would raise before reaching the controller
 * (bad UUID path variable, missing @RequestParam, unreadable JSON body, ...).
 * Rendered with Spring Boot's default error body.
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

/**
 * Global filter for anything a controller did not handle itself.
 *
 * In the Java app every such error (bad UUID path variable, bad/missing @RequestParam,
 * malformed JSON, unknown route, uncaught exception, upload too large, ...) is forwarded by
 * Tomcat to /error, and that ERROR dispatch is rejected by Spring Security
 * (anyRequest().authenticated() + stateless context) -> the client ALWAYS receives
 * 401 with an empty body. Verified against the running Java backend.
 */
@Catch()
export class SpringErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('SpringErrorFilter');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();
    if (res.headersSent) return;

    const expected =
      exception instanceof UnauthorizedError ||
      exception instanceof SpringHttpError ||
      (exception instanceof HttpException && exception.getStatus() < 500);
    if (!expected) {
      this.logger.error(`${req.method} ${req.originalUrl}: ${(exception as Error)?.stack ?? exception}`);
    }
    res.status(401).end();
  }
}
