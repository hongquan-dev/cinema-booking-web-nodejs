import { Module } from '@nestjs/common';
import { ClientErrorsController } from './client-errors.controller';

/** OWASP A09-8: POST /api/client-errors (browser error reports, log only). */
@Module({ controllers: [ClientErrorsController] })
export class ClientErrorsModule {}
