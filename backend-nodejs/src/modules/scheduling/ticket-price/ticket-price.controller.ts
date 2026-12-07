import { Body, Controller, Delete, Get, Param, Post, Put, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { clientMessage } from '../../../common/errors';
import { EnumPipe, IntPipe, StringPipe, UuidPipe } from '../../../common/pipes';
import { ResponseEntity } from '../../../common/response-entity';
import { CustomerType, DayType, MovieFormat, SeatType } from '../../../entities';
import { requireJsonObject } from '../common/jackson';
import { javaLocalTimeParse } from '../common/java-time';
import { TicketPriceService, bindTicketPrice } from './ticket-price.service';

/** Port of controllers/admin/TicketPriceController.java */
@Controller('api/admin/ticket-prices')
export class TicketPriceController {
  constructor(private readonly ticketPriceService: TicketPriceService) {}

  @Post()
  async createTicketPrice(@Req() req: Request, @Body() body: unknown) {
    const ticketPrice = bindTicketPrice(requireJsonObject(req, body));
    const response: Record<string, unknown> = {};
    try {
      if (ticketPrice.ticketPrice == null) {
        response.message = 'Price value is required';
        return ResponseEntity.badRequest(response);
      }
      const saved = await this.ticketPriceService.createTicketPrice(ticketPrice);
      response.message = 'Ticket price configuration added';
      response.data = saved;
      return ResponseEntity.status(201, response);
    } catch (e) {
      response.message = 'Error: ' + clientMessage(e);
      return ResponseEntity.internalServerError(response);
    }
  }

  @Get()
  async getTicketPrices(@Query('page', new IntPipe(1)) page: number, @Query('size', new IntPipe(10)) size: number) {
    const response: Record<string, unknown> = {};
    try {
      const pricePage = await this.ticketPriceService.getAllTicketPricesPaged(page, size);
      response.message = 'Fetched prices successfully';
      response.data = pricePage.getContent();
      response.totalItems = pricePage.getTotalElements();
      response.totalPages = pricePage.getTotalPages();
      response.currentPage = pricePage.getNumber() + 1;
      response.pageSize = pricePage.getSize();
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Error: ' + clientMessage(e);
      return ResponseEntity.internalServerError(response);
    }
  }

  // Declared before ':id' routes only for readability; GET /calculate does not clash with PUT/DELETE /:id.
  @Get('calculate')
  async getPrice(
    @Query('movieFormat', new EnumPipe(MovieFormat)) movieFormat: MovieFormat,
    @Query('seatType', new EnumPipe(SeatType)) seatType: SeatType,
    @Query('dayType', new EnumPipe(DayType)) dayType: DayType,
    @Query('customerType', new EnumPipe(CustomerType)) customerType: CustomerType,
    @Query('startTime', new StringPipe(true)) startTime: string,
  ) {
    const response: Record<string, unknown> = {};
    try {
      const time = javaLocalTimeParse(startTime);
      const priceConfig = await this.ticketPriceService.calculatePrice(movieFormat, seatType, dayType, customerType, time);
      response.message = 'Price calculated successfully';
      response.ticketPrice = priceConfig.ticketPrice;
      response.data = priceConfig;
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Error calculating price: ' + clientMessage(e);
      return ResponseEntity.status(404, response);
    }
  }

  @Put(':id')
  async updateTicketPrice(@Param('id', new UuidPipe()) id: string, @Req() req: Request, @Body() body: unknown) {
    const details = bindTicketPrice(requireJsonObject(req, body));
    const response: Record<string, unknown> = {};
    try {
      const updated = await this.ticketPriceService.updateTicketPrice(id, details);
      response.message = 'Updated successfully';
      response.data = updated;
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Update failed: ' + clientMessage(e);
      return ResponseEntity.status(404, response);
    }
  }

  @Delete(':id')
  async deleteTicketPrice(@Param('id', new UuidPipe()) id: string) {
    const response: Record<string, unknown> = {};
    try {
      await this.ticketPriceService.deleteTicketPrice(id);
      response.message = 'Deleted successfully';
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Delete failed: ' + clientMessage(e);
      return ResponseEntity.status(404, response);
    }
  }
}
