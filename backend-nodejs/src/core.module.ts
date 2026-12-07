import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtUtil } from './auth/jwt.util';
import { AuditLogService } from './common/audit-log.service';
import { CloudinaryService } from './common/cloudinary.service';
import { MailService } from './common/mail.service';
import { ALL_ENTITIES } from './entities';

/**
 * Global module: repositories for every entity (@InjectRepository(Entity) works everywhere),
 * JwtUtil, CloudinaryService (Cloudinary bean), MailService (JavaMailSender), AuditLogService (OWASP A09-3).
 */
@Global()
@Module({
  imports: [TypeOrmModule.forFeature(ALL_ENTITIES)],
  providers: [JwtUtil, CloudinaryService, MailService, AuditLogService],
  exports: [TypeOrmModule, JwtUtil, CloudinaryService, MailService, AuditLogService],
})
export class CoreModule {}
