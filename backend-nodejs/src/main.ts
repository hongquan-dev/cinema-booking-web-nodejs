import 'reflect-metadata';
import { ConsoleLogger, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter, type NestExpressApplication } from '@nestjs/platform-express';
import express, { json, NextFunction, Request, Response, urlencoded } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { registerPgTypeParsers } from './common/db-columns';
import { parseTrustProxy, rateLimitMiddleware } from './common/rate-limit';
import { sendErrorResponse } from './common/errors';
import { buildCorsOptions, buildHelmetOptions, parseBodyLimit, parseCorsOrigins } from './common/http-security';
import { requestContextMiddleware, securityLog } from './common/security-log';
import { parseSameSite } from './auth/refresh-token';
import { SEPAY_WEBHOOK_PATH } from './modules/account/payment/sepay-verify';
import { CLIENT_ERROR_PARSER_OPTIONS, CLIENT_ERROR_PATH } from './modules/client-errors/client-errors.controller';
import {
  applyHttpServerTimeouts,
  assertAlertWebhookUrl,
  assertDbUsername,
  assertJwtSecret,
  assertMfaEncryptionKey,
  buildHttpServerTimeouts,
} from './common/startup-checks';
import { appConfig } from './config';

async function bootstrap() {
  registerPgTypeParsers();

  // Spring path matching is case-sensitive and has no trailing-slash match (the latter is handled in SecurityMiddleware).
  // Must be configured before Nest touches the Express router, hence a pre-built instance.
  const server = express();
  server.set('case sensitive routing', true);
  const app = await NestFactory.create<NestExpressApplication>(AppModule, new ExpressAdapter(server), {
    bodyParser: false,
    // OWASP A09-5: one JSON object per line (LOG_FORMAT=text for the human-readable Nest format)
    logger: new ConsoleLogger({ json: appConfig.logFormat !== 'text', colors: appConfig.logFormat === 'text' }),
  });
  app.set('etag', false);
  app.disable('x-powered-by');
  // OWASP A07-1: X-Forwarded-For is only trusted when TRUST_PROXY is set (after .env was loaded by ConfigModule)
  const trustProxy = parseTrustProxy(appConfig.trustProxy);
  if (trustProxy !== undefined) server.set('trust proxy', trustProxy);

  // OWASP A02-1: security headers (CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy...) on every response,
  // registered first so that 429 / 413 / error responses carry them too
  app.use(helmet(buildHelmetOptions()));

  // OWASP A02-4 (deviates from Java's http://localhost:*): exact origins from CORS_ORIGINS; credentials only for
  // the HttpOnly refresh cookie (OWASP A04-1). Invalid cookie settings fail at startup, not at the first login.
  app.enableCors(buildCorsOptions(parseCorsOrigins(appConfig.corsOrigins)));
  parseSameSite(appConfig.refreshCookieSameSite);

  // OWASP A09: request id + ip/user for every security log line of the request (before the rate limit, which logs 429s)
  app.use(requestContextMiddleware());

  // OWASP A07-1: rate limit sensitive endpoints, answered with 429 here (before Nest and SpringErrorFilter)
  app.use(rateLimitMiddleware());

  // OWASP A10-1 (deviates from Java, where it was 401): malformed JSON -> 400, too large -> 413 (see toErrorResponse)
  // OWASP A02-5: BODY_LIMIT (default 100kb) instead of 20mb; uploads go through multer with their own limits
  const bodyLimit = parseBodyLimit(appConfig.bodyLimit);
  const jsonParser = json({
    limit: bodyLimit,
    // the SePay signature covers the exact bytes received, not the re-serialized JSON
    verify: (req, _res, buf) => {
      const request = req as Request & { rawBody?: Buffer };
      if (request.path === SEPAY_WEBHOOK_PATH) request.rawBody = buf;
    },
  });
  const formParser = urlencoded({ extended: true, limit: bodyLimit });
  const bodyError = (req: Request, res: Response, next: NextFunction) => (err?: unknown) =>
    err ? sendErrorResponse(err, req, res) : next();
  // OWASP A09-8: the public browser error report gets its own, much smaller limit (8kb); text/plain is accepted for
  // navigator.sendBeacon. The generic parsers below then skip the already-read body.
  const clientErrorParser = json(CLIENT_ERROR_PARSER_OPTIONS);
  app.use(CLIENT_ERROR_PATH, (req: Request, res: Response, next: NextFunction) =>
    clientErrorParser(req, res, bodyError(req, res, next)),
  );
  app.use((req: Request, res: Response, next: NextFunction) =>
    jsonParser(req, res, bodyError(req, res, () => formParser(req, res, bodyError(req, res, next)))),
  );
  app.use(requestContextMiddleware()); // restore the log context lost in the body parser callbacks

  // OWASP A04-3: refuse to start with a missing / short / sample JWT_SECRET (.env is loaded by now)
  assertJwtSecret(process.env.JWT_SECRET);
  // OWASP A09-7: optional alert webhook, https required in production
  assertAlertWebhookUrl(appConfig.alertWebhookUrl);
  assertMfaEncryptionKey(appConfig.mfaEncryptionKey, appConfig.adminMfaRequired); // OWASP A07-9
  // OWASP A02-9: production must not run as the postgres superuser (DB_ALLOW_SUPERUSER=true to override)
  assertDbUsername(appConfig.db.username);
  // OWASP A10-B2: bound slow requests (slowloris) and idle keep-alive sockets
  applyHttpServerTimeouts(app.getHttpServer(), buildHttpServerTimeouts(appConfig.httpRequestTimeoutMs));

  app.enableShutdownHooks(); // close DB connections cleanly on SIGTERM
  await app.listen(appConfig.port);
  new Logger('Bootstrap').log(`cinema-booking-backend (NestJS) started on port ${appConfig.port}`);
}
// OWASP A10-10: process-level safety net
process.on('unhandledRejection', (reason) => {
  securityLog('UNHANDLED_REJECTION', { outcome: 'error', error: reason instanceof Error ? reason.message : String(reason) });
});
process.on('uncaughtException', (err) => {
  securityLog('UNCAUGHT_EXCEPTION', { outcome: 'error', error: err.message, stack: err.stack ?? null });
  process.exit(1); // state can no longer be trusted: let the process manager restart it
});

bootstrap().catch((err) => {
  new Logger('Bootstrap').error(`Server failed to start: ${(err as Error)?.stack ?? String(err)}`);
  process.exit(1);
});
