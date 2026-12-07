import { Controller, Delete, Get, Param, Post, Put, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { clientMessage } from '../../../common/errors';
import { IntPipe, OptionalPipe, UuidPipe } from '../../../common/pipes';
import { ResponseEntity } from '../../../common/response-entity';
import { ROOM_BEAN, SEAT_BEAN } from '../shared/java-types';
import { requestBody } from '../shared/spring-binding';
import { RoomService } from './room.service';

/** Port of controllers/admin/RoomController.java */
@Controller('api/admin/rooms')
export class RoomController {
  constructor(private readonly roomService: RoomService) {}

  @Post('cinemas/:cinemaId')
  async createRoom(@Param('cinemaId', new UuidPipe()) cinemaId: string, @Req() req: Request) {
    const room = requestBody(req, { kind: 'bean', bean: ROOM_BEAN });
    const response: Record<string, unknown> = {};
    try {
      const savedRoom = await this.roomService.createRoom(cinemaId, room);
      response.message = 'Room created successfully';
      response.data = savedRoom;
      return ResponseEntity.status(201, response);
    } catch (e) {
      response.message = 'Error: ' + clientMessage(e);
      return ResponseEntity.status(400, response);
    }
  }

  @Get('cinemas/:cinemaId')
  async getRooms(
    @Param('cinemaId', new UuidPipe()) cinemaId: string,
    @Query('page', new IntPipe(1)) page: number,
    @Query('size', new IntPipe(10)) size: number,
    @Query('search', new OptionalPipe()) search: string | null,
  ) {
    const response: Record<string, unknown> = {};
    try {
      const roomPage = await this.roomService.getRoomsByCinema(cinemaId, page, size, search);
      response.message = roomPage.isEmpty() ? 'No rooms found' : 'Fetched rooms successfully';
      response.rooms = roomPage.getContent();
      response.currentPage = roomPage.getNumber() + 1;
      response.totalItems = roomPage.getTotalElements();
      response.totalPages = roomPage.getTotalPages();
      response.pageSize = roomPage.getSize();
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Error: ' + clientMessage(e);
      return ResponseEntity.status(500, response);
    }
  }

  // declared before ':id' routes (Spring prefers the literal path segment)
  @Put('seats/bulk-update')
  async updateSeats(@Req() req: Request) {
    const seats = requestBody(req, { kind: 'list', of: { kind: 'bean', bean: SEAT_BEAN } });
    const response: Record<string, unknown> = {};
    try {
      await this.roomService.updateSeats(seats);
      response.message = 'Update seat layout successfully';
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Error: ' + clientMessage(e);
      return ResponseEntity.status(400, response);
    }
  }

  @Get(':id')
  async getRoomById(@Param('id', new UuidPipe()) id: string) {
    const response: Record<string, unknown> = {};
    try {
      const room = await this.roomService.getRoomById(id);
      response.message = 'Fetched room details successfully';
      response.data = room;
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Error: ' + clientMessage(e);
      return ResponseEntity.status(404, response);
    }
  }

  @Put(':id')
  async updateRoom(@Param('id', new UuidPipe()) id: string, @Req() req: Request) {
    const roomDetails = requestBody(req, { kind: 'bean', bean: ROOM_BEAN });
    const response: Record<string, unknown> = {};
    try {
      const updatedRoom = await this.roomService.updateRoom(id, roomDetails);
      response.message = 'Room updated successfully';
      response.data = updatedRoom;
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Error: ' + clientMessage(e);
      return ResponseEntity.status(400, response);
    }
  }

  @Delete(':id')
  async deleteRoom(@Param('id', new UuidPipe()) id: string) {
    const response: Record<string, unknown> = {};
    try {
      await this.roomService.deleteRoom(id);
      response.message = 'Room deleted successfully';
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Error: ' + clientMessage(e);
      return ResponseEntity.status(404, response);
    }
  }

  @Post(':id/generate-seats')
  async generateSeats(@Param('id', new UuidPipe()) id: string) {
    const response: Record<string, unknown> = {};
    try {
      await this.roomService.generateSeatsForRoom(id);
      response.message = 'Seats generated successfully for this room';
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Error: ' + clientMessage(e);
      return ResponseEntity.status(500, response);
    }
  }

  @Get(':id/seats')
  async getRoomSeats(@Param('id', new UuidPipe()) id: string) {
    const response: Record<string, unknown> = {};
    try {
      const seats = await this.roomService.getSeatsByRoomId(id);
      response.message = 'Fetched room seats successfully';
      response.data = seats;
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Error: ' + clientMessage(e);
      return ResponseEntity.status(404, response);
    }
  }
}
