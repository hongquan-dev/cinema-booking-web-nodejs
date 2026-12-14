import { MiddlewareConsumer, Module, NestModule, RequestMethod } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SecurityMiddleware } from './auth/security.middleware';
import { AuditInterceptor } from './common/audit.interceptor';
import { SpringErrorFilter } from './common/errors';
import { ResponseEntityInterceptor } from './common/response-entity';
import { appConfig } from './config';
import { CoreModule } from './core.module';
import { ALL_ENTITIES } from './entities';
import { AccountModule } from './modules/account/account.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { ClientErrorsModule } from './modules/client-errors/client-errors.module';
import { SchedulingModule } from './modules/scheduling/scheduling.module';
import { SupportModule } from './modules/support/support.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        type: 'postgres',
        host: appConfig.db.host,
        port: appConfig.db.port,
        database: appConfig.db.name,
        username: appConfig.db.username,
        password: appConfig.db.password,
        entities: ALL_ENTITIES,
        // The schema is owned by the Java backend (spring.jpa.hibernate.ddl-auto=update): never alter it from here.
        synchronize: false,
        logging: appConfig.db.logging,
        // OWASP A10-3: safety net, no statement / lock wait / idle transaction can hold a request (and locks) forever
        extra: { statement_timeout: 10_000, lock_timeout: 5_000, idle_in_transaction_session_timeout: 15_000 },
      }),
    }),
    ScheduleModule.forRoot(), // @EnableScheduling
    CoreModule,
    CatalogModule, // cinemas, rooms/seats, movies, posts, movie-show-dates
    SchedulingModule, // showtimes, ticket prices, dashboard, ticket cleanup job
    AccountModule, // auth, users, bookings, payment (VNPay), chatbot
    SupportModule, // customer care chat between customers and admins
    ClientErrorsModule, // OWASP A09-8: POST /api/client-errors
  ],
  providers: [
    { provide: APP_FILTER, useClass: SpringErrorFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseEntityInterceptor },
    // OWASP A09-3/A09-4: must come after ResponseEntityInterceptor (inner, sees the ResponseEntity)
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(SecurityMiddleware).forRoutes({ path: '*path', method: RequestMethod.ALL });
  }
}
