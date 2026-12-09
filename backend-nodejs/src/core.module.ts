import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtUtil } from './auth/jwt.util';
import { AuditLogService } from './common/audit-log.service';
import { StorageService } from './common/storage.service';
import { MailService } from './common/mail.service';
import { ALL_ENTITIES } from './entities';

/**
 * Global module: repositories for every entity (@InjectRepository(Entity) works everywhere),
 * JwtUtil, StorageService (MinIO image storage, replaces the Cloudinary bean), MailService (JavaMailSender), AuditLogService (OWASP A09-3).
 */
@Global()
@Module({
  imports: [TypeOrmModule.forFeature(ALL_ENTITIES)],
  providers: [JwtUtil, StorageService, MailService, AuditLogService],
  exports: [TypeOrmModule, JwtUtil, StorageService, MailService, AuditLogService],
})
export class CoreModule {}
