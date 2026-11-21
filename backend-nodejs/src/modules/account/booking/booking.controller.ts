import { Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { messageOf } from '../../../common/errors';
import { IntPipe, OptionalPipe, StringPipe, UuidPipe } from '../../../common/pipes';
import { ResponseEntity } from '../../../common/response-entity';
import { JsonBody } from '../common/jackson';
import { javaMessageOf } from '../common/java-compat';
import { BookingService } from './booking.service';
import { bindBookingRequest } from './dto/booking.dto';

/** Port of controllers/user/BookingController.java */
@Controller('api/bookings')
export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  /** Public route. */
  @Get('seat-layout/:showtimeId')
  async getRoomLayout(@Param('showtimeId', new UuidPipe()) showtimeId: string) {
    const response: Record<string, unknown> = {};
    try {
      const seats = await this.bookingService.getSeatsLayoutByShowtime(showtimeId);
      response.message = 'Fetched seat layout successfully';
      response.seats = seats;
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Error: ' + messageOf(e);
      return ResponseEntity.status(404, response);
    }
  }

  @Get('my-tickets/:userId')
  async getMyTickets(
    @Param('userId', new UuidPipe()) userId: string,
    @Query('page', new IntPipe(1)) page: number,
    @Query('size', new IntPipe(10)) size: number,
  ) {
    const response: Record<string, unknown> = {};
    try {
      const result = await this.bookingService.getTicketsByUserId(userId, page, size);
      response.message = 'Fetched user ticket history successfully';
      response.tickets = result.getContent();
      response.currentPage = result.getNumber() + 1;
      response.totalItems = result.getTotalElements();
      response.totalPages = result.getTotalPages();
      response.pageSize = result.getSize();
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Error: ' + javaMessageOf(e);
      return ResponseEntity.status(500, response);
    }
  }

  /** JAVA-PARITY: any authenticated user can cancel any order (no ownership check). */
  @Put('cancel/:orderCode')
  async cancelOrder(@Param('orderCode', new StringPipe(true)) orderCode: string) {
    const response: Record<string, unknown> = {};
    try {
      await this.bookingService.cancelBooking(orderCode);
      response.message = 'Order cancelled successfully';
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Cancel failed: ' + messageOf(e);
      return ResponseEntity.status(400, response);
    }
  }

  @Get('order')
  async getTicketsSearch(
    @Query('page', new IntPipe(1)) page: number,
    @Query('size', new IntPipe(10)) size: number,
    @Query('date', new OptionalPipe()) date: string | null,
    @Query('movieTitle', new OptionalPipe()) movieTitle: string | null,
    @Query('orderCode', new OptionalPipe()) orderCode: string | null,
  ) {
    const response: Record<string, unknown> = {};
    try {
      const result = await this.bookingService.getAllTicketsFiltered(date, movieTitle, orderCode, page, size);
      response.message = 'Search results fetched successfully';
      response.tickets = result.getContent();
      response.currentPage = result.getNumber() + 1;
      response.totalItems = result.getTotalElements();
      response.totalPages = result.getTotalPages();
      response.pageSize = result.getSize();
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Error: ' + javaMessageOf(e);
      return ResponseEntity.status(400, response);
    }
  }

  @Get('order/:orderCode')
  async getOrderDetail(@Param('orderCode', new StringPipe(true)) orderCode: string) {
    const response: Record<string, unknown> = {};
    try {
      const orderDetail = await this.bookingService.getOrderDetailByCode(orderCode);
      response.message = 'Order details fetched successfully';
      response.order = orderDetail;
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Error: ' + messageOf(e);
      return ResponseEntity.status(404, response);
    }
  }

  /** Public route (SecurityConfig permitAll) - JAVA-PARITY: books for any userId without authentication. */
  @Post('book')
  async bookTickets(@JsonBody() body: Record<string, unknown>) {
    const request = bindBookingRequest(body);
    const response: Record<string, unknown> = {};
    try {
      const tickets = await this.bookingService.createBooking(request);
      response.message = 'Booking successful!';
      response.tickets = tickets;
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Booking failed: ' + messageOf(e);
      return ResponseEntity.status(400, response);
    }
  }
}
