import { Body, Controller, Delete, Get, Param, Post, Put, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { clientMessage } from '../../../common/errors';
import { IntPipe, OptionalPipe, UuidPipe } from '../../../common/pipes';
import { ResponseEntity } from '../../../common/response-entity';
import { IllegalArgumentError, NoSuchElementError } from '../common/java-support';
import { requireJsonObject } from '../common/jackson';
import { bindShowtimeRequest } from './dto/showtime.dto';
import { ShowtimeService } from './showtime.service';

/** Port of controllers/admin/AdminShowtimeController.java */
@Controller('api/admin/showtimes')
export class AdminShowtimeController {
  constructor(private readonly showtimeService: ShowtimeService) {}

  @Post()
  async createShowtime(@Req() req: Request, @Body() body: unknown) {
    const request = bindShowtimeRequest(requireJsonObject(req, body));
    const response: Record<string, unknown> = {};
    try {
      const savedShowtime = await this.showtimeService.createShowtime(request);
      response.message = 'Showtime created successfully';
      response.data = savedShowtime;
      return ResponseEntity.status(201, response);
    } catch (e) {
      if (e instanceof IllegalArgumentError) {
        response.message = clientMessage(e);
        return ResponseEntity.status(400, response);
      }
      if (e instanceof NoSuchElementError) {
        response.message = clientMessage(e);
        return ResponseEntity.status(404, response);
      }
      response.message = 'Error system: ' + clientMessage(e);
      return ResponseEntity.status(500, response);
    }
  }

  @Get('rooms/:roomId')
  async getByRoom(
    @Param('roomId', new UuidPipe()) roomId: string,
    @Query('page', new IntPipe(1)) page: number,
    @Query('size', new IntPipe(5)) size: number,
  ) {
    const response: Record<string, unknown> = {};
    try {
      const showtimePage = await this.showtimeService.getShowtimesByRoom(roomId, page, size);
      response.message = showtimePage.isEmpty() ? 'No showtime found' : 'Fetched showtime successfully';
      response.showtime = showtimePage.getContent();
      response.currentPage = showtimePage.getNumber() + 1;
      response.totalItems = showtimePage.getTotalElements();
      response.totalPages = showtimePage.getTotalPages();
      response.pageSize = showtimePage.getSize();
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Error: ' + clientMessage(e);
      return ResponseEntity.status(500, response);
    }
  }

  @Delete(':id')
  async delete(@Param('id', new UuidPipe()) id: string) {
    const response: Record<string, unknown> = {};
    try {
      await this.showtimeService.deleteShowtime(id);
      response.message = 'Showtime deleted successfully';
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Error: ' + clientMessage(e);
      return ResponseEntity.status(404, response);
    }
  }

  @Put(':id')
  async updateShowtime(@Param('id', new UuidPipe()) id: string, @Req() req: Request, @Body() body: unknown) {
    const request = bindShowtimeRequest(requireJsonObject(req, body));
    const response: Record<string, unknown> = {};
    try {
      const updatedShowtime = await this.showtimeService.updateShowtime(id, request);
      response.message = 'Showtime updated successfully';
      response.data = updatedShowtime;
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Update error: ' + clientMessage(e);
      return ResponseEntity.status(400, response);
    }
  }

  @Get()
  async getAll(
    @Query('page', new IntPipe(1)) page: number,
    @Query('size', new IntPipe(10)) size: number,
    @Query('movieName', new OptionalPipe()) movieName: string | null,
    @Query('roomName', new OptionalPipe()) roomName: string | null,
    @Query('cinemaName', new OptionalPipe()) cinemaName: string | null,
  ) {
    const response: Record<string, unknown> = {};
    try {
      const showtimePage = await this.showtimeService.getAllShowtimes(page, size, movieName, roomName, cinemaName);
      response.message = 'Fetched showtimes successfully';
      response.showtimes = showtimePage.getContent();
      response.currentPage = showtimePage.getNumber() + 1;
      response.totalItems = showtimePage.getTotalElements();
      response.totalPages = showtimePage.getTotalPages();
      response.pageSize = showtimePage.getSize();
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Error: ' + clientMessage(e);
      return ResponseEntity.status(500, response);
    }
  }
}
