import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { nowLocalDateTime, plusMinutes } from '../../../common/local-date-time';
import { PENDING_EXPIRY_MINUTES } from '../../account/payment/payment-window';

/**
 * Port of services/admin/TicketCleanupService.java: @Scheduled(fixedRate = 60000) + @Transactional.
 * fixedRate has no initial delay, so the job also runs once right after startup.
 */
@Injectable()
export class TicketCleanupService implements OnApplicationBootstrap {
  private readonly logger = new Logger('TicketCleanupService');
  private running = false;

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  onApplicationBootstrap() {
    void this.runSafely();
  }

  @Interval(60000)
  async releaseExpiredTickets() {
    await this.runSafely();
  }

  private async runSafely() {
    // Spring's scheduler never runs the same @Scheduled method concurrently
    if (this.running) return;
    this.running = true;
    try {
      await this.expire();
    } catch (e) {
      // Spring's TaskUtils.LOG_AND_SUPPRESS_ERROR_HANDLER: log and keep the schedule alive
      this.logger.error('Unexpected error occurred in scheduled task', (e as Error)?.stack ?? String(e));
    } finally {
      this.running = false;
    }
  }

  private async expire() {
    // OWASP A04 (deviates from Java's now - 5 minutes): vnp_ExpireDate + grace, so a late IPN for a paid order
    // still finds it PENDING instead of EXPIRED (see payment-window.ts).
    const expirationThreshold = plusMinutes(nowLocalDateTime(), -PENDING_EXPIRY_MINUTES);

    // JPQL bulk UPDATE: no @PreUpdate, so updated_at is left untouched.
    const [, updatedCount] = (await this.dataSource.query(
      'UPDATE tickets SET status = $1 WHERE status = $2 AND created_at < $3',
      ['EXPIRED', 'PENDING', expirationThreshold],
    )) as [unknown, number];

    if (updatedCount > 0) {
      this.logger.log(`Successfully expired ${updatedCount} unpaid pending tickets.`);
    }
  }
}
