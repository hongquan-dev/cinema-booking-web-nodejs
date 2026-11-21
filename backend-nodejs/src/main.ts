import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter, type NestExpressApplication } from '@nestjs/platform-express';
import express, { json, NextFunction, Request, Response, urlencoded } from 'express';
import { AppModule } from './app.module';
import { registerPgTypeParsers } from './common/db-columns';
import { appConfig } from './config';

async function bootstrap() {
  registerPgTypeParsers();

  // Spring path matching is case-sensitive and has no trailing-slash match (the latter is handled in SecurityMiddleware).
  // Must be configured before Nest touches the Express router, hence a pre-built instance.
  const server = express();
  server.set('case sensitive routing', true);
  const app = await NestFactory.create<NestExpressApplication>(AppModule, new ExpressAdapter(server), { bodyParser: false });
  app.set('etag', false);
  app.disable('x-powered-by');

  // SecurityConfig CORS: http://localhost:* and http://127.0.0.1:*, credentials allowed
  app.enableCors({
    origin: [/^http:\/\/localhost(:\d+)?$/, /^http:\/\/127\.0\.0\.1(:\d+)?$/],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    credentials: true,
    optionsSuccessStatus: 200,
  });

  // Unreadable bodies end up on Spring's /error dispatch, which Spring Security answers with 401 (see SpringErrorFilter)
  const jsonParser = json({ limit: '20mb' });
  const formParser = urlencoded({ extended: true, limit: '20mb' });
  app.use((req: Request, res: Response, next: NextFunction) =>
    jsonParser(req, res, (err?: unknown) => (err ? res.status(401).end() : formParser(req, res, next))),
  );

  await app.listen(appConfig.port);
  console.log(`cinema-booking-backend (NestJS) started on port ${appConfig.port}`);
}
bootstrap();
