import { Controller, Get, Param, Put, Query } from '@nestjs/common';
import { CurrentUser } from '../../../auth/current-user.decorator';
import { clientMessage } from '../../../common/errors';
import { isAdmin, isOwnerOrAdmin } from '../../../common/ownership';
import { IntPipe, OptionalPipe, StringPipe, UuidPipe } from '../../../common/pipes';
import { ResponseEntity } from '../../../common/response-entity';
import type { User } from '../../../entities/user.entity';
import { javaMessageOf } from '../common/java-compat';
import { BookingService } from './booking.service';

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
      response.message = 'Error: ' + clientMessage(e);
      return ResponseEntity.status(404, response);
    }
  }

  /** NOT IN JAVA (OWASP A01-6): tickets of the authenticated user; same response as my-tickets/{userId}. */
  @Get('my-tickets')
  async getOwnTickets(
    @CurrentUser() me: User,
    @Query('page', new IntPipe(1)) page: number,
    @Query('size', new IntPipe(10)) size: number,
  ) {
    return this.getMyTickets(me.id, page, size, me);
  }

  /** OWASP A01-6 (deviates from Java): only the user themself or an admin; others get 404 "User not found". */
  @Get('my-tickets/:userId')
  async getMyTickets(
    @Param('userId', new UuidPipe()) userId: string,
    @Query('page', new IntPipe(1)) page: number,
    @Query('size', new IntPipe(10)) size: number,
    @CurrentUser() me: User,
  ) {
    const response: Record<string, unknown> = {};
    if (!isOwnerOrAdmin(userId, me)) {
      response.message = 'Error: User not found';
      return ResponseEntity.notFound(response);
    }
    try {
      // NOT IN JAVA: one entry per order (seats booked together), see BookingService.getOrdersByUserId
      const result = await this.bookingService.getOrdersByUserId(userId, page, size);
      response.message = 'Fetched user ticket history successfully';
      response.orders = result.getContent();
      response.currentPage = result.getNumber() + 1;
      response.totalItems = result.getTotalElements();
      response.totalPages = result.getTotalPages();
      response.pageSize = result.getSize();
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Error: ' + clientMessage(e, javaMessageOf);
      return ResponseEntity.status(500, response);
    }
  }

  /** OWASP A01-6/A06-7 (deviates from Java): owner or admin only, with the cancellation policy of the service. */
  @Put('cancel/:orderCode')
  async cancelOrder(@Param('orderCode', new StringPipe(true)) orderCode: string, @CurrentUser() me: User) {
    const response: Record<string, unknown> = {};
    try {
      await this.bookingService.cancelBooking(orderCode, me);
      response.message = 'Order cancelled successfully';
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Cancel failed: ' + clientMessage(e);
      return ResponseEntity.status(400, response);
    }
  }

  /** OWASP A01-6 (deviates from Java): lists every order, so ROLE_ADMIN only (403 like /api/admin/**). */
  @Get('order')
  async getTicketsSearch(
    @Query('page', new IntPipe(1)) page: number,
    @Query('size', new IntPipe(10)) size: number,
    @Query('date', new OptionalPipe()) date: string | null,
    @Query('movieTitle', new OptionalPipe()) movieTitle: string | null,
    @Query('orderCode', new OptionalPipe()) orderCode: string | null,
    @CurrentUser() me: User,
  ) {
    if (!isAdmin(me)) return ResponseEntity.status(403, { message: 'Forbidden' });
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
      response.message = 'Error: ' + clientMessage(e, javaMessageOf);
      return ResponseEntity.status(400, response);
    }
  }

  /** OWASP A01-6 (deviates from Java): owner or admin only; others get the same 404 as an unknown code. */
  @Get('order/:orderCode')
  async getOrderDetail(@Param('orderCode', new StringPipe(true)) orderCode: string, @CurrentUser() me: User) {
    const response: Record<string, unknown> = {};
    try {
      const orderDetail = await this.bookingService.getOrderDetailByCode(orderCode, me);
      response.message = 'Order details fetched successfully';
      response.order = orderDetail;
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Error: ' + clientMessage(e);
      return ResponseEntity.status(404, response);
    }
  }

  // OWASP A06-2/A01-8 (deviates from Java): POST /api/bookings/book was removed - it was public, booked for any
  // userId with client-supplied prices and created BOOKED tickets without payment. Tickets are created only by
  // POST /api/payment/create-url (PENDING) and confirmed by the VNPay IPN.
}
