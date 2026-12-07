import { Controller, Get, Query } from '@nestjs/common';
import { clientMessage } from '../../../common/errors';
import { compareLocal, nowLocalDate } from '../../../common/local-date-time';
import { IntPipe, StringPipe } from '../../../common/pipes';
import { ResponseEntity } from '../../../common/response-entity';
import { IllegalArgumentError } from '../common/java-support';
import { StrictLocalDatePipe } from '../common/pipes';
import { DashboardService } from './dashboard.service';

const END_BEFORE_START = 'The end date must not be earlier than the start date';

/** Port of controllers/admin/DashboardController.java */
@Controller('api/admin/dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('revenue')
  async getDailyRevenue(@Query('date', new StrictLocalDatePipe(false)) date: string | null) {
    const targetDate = date != null ? date : nowLocalDate();
    try {
      const revenue = await this.dashboardService.getRevenueByDate(targetDate);
      return ResponseEntity.ok({ date: targetDate, totalRevenue: revenue });
    } catch (e) {
      return ResponseEntity.status(500, { message: 'Error: ' + clientMessage(e) });
    }
  }

  @Get('new-users-count')
  async getNewUsersCount(
    @Query('startDate', new StrictLocalDatePipe()) startDate: string,
    @Query('endDate', new StrictLocalDatePipe()) endDate: string,
  ) {
    if (compareLocal(endDate, startDate) < 0) {
      return ResponseEntity.badRequest({ message: END_BEFORE_START });
    }
    try {
      const count = await this.dashboardService.getNewUsersCountByDateRange(startDate, endDate);
      return ResponseEntity.ok({ startDate, endDate, newUsersCount: count });
    } catch (e) {
      return ResponseEntity.status(500, { message: 'Error: ' + clientMessage(e) });
    }
  }

  @Get('tickets-count')
  async getTicketsCount(
    @Query('startDate', new StrictLocalDatePipe()) startDate: string,
    @Query('endDate', new StrictLocalDatePipe()) endDate: string,
  ) {
    if (compareLocal(endDate, startDate) < 0) {
      return ResponseEntity.badRequest({ message: END_BEFORE_START });
    }
    try {
      const count = await this.dashboardService.getTotalTicketsByDateRange(startDate, endDate);
      return ResponseEntity.ok({ startDate, endDate, totalTickets: count });
    } catch (e) {
      return ResponseEntity.status(500, { message: 'Error: ' + clientMessage(e) });
    }
  }

  @Get('revenue-range')
  async getTotalRevenue(
    @Query('startDate', new StrictLocalDatePipe()) startDate: string,
    @Query('endDate', new StrictLocalDatePipe()) endDate: string,
  ) {
    if (compareLocal(endDate, startDate) < 0) {
      return ResponseEntity.badRequest({ message: END_BEFORE_START });
    }
    try {
      const totalRevenue = await this.dashboardService.getTotalRevenueByDateRange(startDate, endDate);
      return ResponseEntity.ok({ startDate, endDate, totalRevenue });
    } catch (e) {
      if (e instanceof IllegalArgumentError) return ResponseEntity.badRequest({ message: clientMessage(e) });
      return ResponseEntity.status(500, { message: 'Error calculating total revenue: ' + clientMessage(e) });
    }
  }

  @Get('movies-revenue')
  async getMovieRevenueReport(@Query('page', new IntPipe(1)) page: number, @Query('size', new IntPipe(10)) size: number) {
    const response: Record<string, unknown> = {};
    try {
      const reportPage = await this.dashboardService.getMovieRevenueReport(page, size);
      response.message = reportPage.isEmpty() ? 'No revenue data found' : 'Fetched revenue report successfully';
      response.data = reportPage.getContent();
      response.currentPage = reportPage.getNumber() + 1;
      response.totalItems = reportPage.getTotalElements();
      response.totalPages = reportPage.getTotalPages();
      response.pageSize = reportPage.getSize();
      return ResponseEntity.ok(response);
    } catch (e) {
      if (e instanceof IllegalArgumentError) {
        response.message = 'Invalid parameters: ' + clientMessage(e);
        return ResponseEntity.status(400, response);
      }
      response.message = 'Error fetching movie revenue: ' + clientMessage(e);
      return ResponseEntity.status(500, response);
    }
  }

  @Get('cinemas-revenue')
  async getAllCinemaRevenueReport(
    @Query('page', new IntPipe(1)) page: number,
    @Query('size', new IntPipe(10)) size: number,
  ) {
    const response: Record<string, unknown> = {};
    try {
      const reportPage = await this.dashboardService.getAllCinemaRevenueReport(page, size);
      response.data = reportPage.getContent();
      response.currentPage = reportPage.getNumber() + 1;
      response.totalItems = reportPage.getTotalElements();
      response.totalPages = reportPage.getTotalPages();
      response.pageSize = reportPage.getSize();
      response.message = 'Fetched all cinema revenue report successfully';
      return ResponseEntity.ok(response);
    } catch (e) {
      if (e instanceof IllegalArgumentError) {
        response.message = 'Invalid parameters: ' + clientMessage(e);
        return ResponseEntity.status(400, response);
      }
      response.message = 'Error fetching cinema revenue: ' + clientMessage(e);
      return ResponseEntity.status(500, response);
    }
  }

  @Get('revenue-range-list')
  async getCinemaRevenueByRange(
    @Query('startMonth', new StringPipe(true)) startMonth: string,
    @Query('endMonth', new StringPipe(true)) endMonth: string,
  ) {
    try {
      const report = await this.dashboardService.getCinemaRevenueByMonthRange(startMonth, endMonth);
      return ResponseEntity.ok({ data: report });
    } catch (e) {
      if (e instanceof IllegalArgumentError) {
        return ResponseEntity.status(400, { message: 'Invalid parameters: ' + clientMessage(e) });
      }
      return ResponseEntity.status(500, { message: 'Error: ' + clientMessage(e) });
    }
  }
}
