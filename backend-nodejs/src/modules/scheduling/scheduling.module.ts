import { Module } from '@nestjs/common';
import { DashboardController } from './dashboard/dashboard.controller';
import { DashboardService } from './dashboard/dashboard.service';
import { AdminShowtimeController } from './showtime/admin-showtime.controller';
import { ShowtimeService } from './showtime/showtime.service';
import { UserShowtimeController } from './showtime/user-showtime.controller';
import { TicketCleanupService } from './ticket-cleanup/ticket-cleanup.service';
import { TicketPriceController } from './ticket-price/ticket-price.controller';
import { TicketPriceService } from './ticket-price/ticket-price.service';

/** Scheduling group: showtimes (admin + user), ticket prices, dashboard, ticket cleanup job. */
@Module({
  controllers: [AdminShowtimeController, UserShowtimeController, TicketPriceController, DashboardController],
  providers: [ShowtimeService, TicketPriceService, DashboardService, TicketCleanupService],
  exports: [ShowtimeService, TicketPriceService],
})
export class SchedulingModule {}
