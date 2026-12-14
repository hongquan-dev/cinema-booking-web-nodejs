import { Module } from '@nestjs/common';
import { AdminSupportController } from './admin-support.controller';
import { SupportEvents } from './support-events';
import { SupportController } from './support.controller';
import { SupportService } from './support.service';

/** Customer care chat between the customers and the admins (SSE push). */
@Module({
  controllers: [SupportController, AdminSupportController],
  providers: [SupportService, SupportEvents],
})
export class SupportModule {}
