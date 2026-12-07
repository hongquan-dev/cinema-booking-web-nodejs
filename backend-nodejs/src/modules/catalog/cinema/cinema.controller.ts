import { Controller, Delete, Get, Param, Post, Put, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { clientMessage, isRuntimeException } from '../../../common/errors';
import { IntPipe, OptionalPipe, UuidPipe } from '../../../common/pipes';
import { ResponseEntity } from '../../../common/response-entity';
import { CINEMA_BEAN } from '../shared/java-types';
import { isNullOrBlank } from '../shared/java';
import { requestBody } from '../shared/spring-binding';
import { CinemaService } from './cinema.service';

/** Port of controllers/admin/CinemaController.java */
@Controller('api/admin/cinemas')
export class CinemaController {
  constructor(private readonly cinemaService: CinemaService) {}

  @Post()
  async createCinema(@Req() req: Request) {
    const cinema = requestBody(req, { kind: 'bean', bean: CINEMA_BEAN });
    const response: Record<string, unknown> = {};
    try {
      if (isNullOrBlank(cinema.name)) {
        response.message = 'Cinema name is required';
        return ResponseEntity.status(400, response);
      }
      if (isNullOrBlank(cinema.address)) {
        response.message = 'Address is required';
        return ResponseEntity.status(400, response);
      }

      const savedCinema = await this.cinemaService.createCinema(cinema);

      response.message = 'Cinema created successfully';
      response.data = savedCinema;
      return ResponseEntity.status(201, response);
    } catch (e) {
      response.message = 'Error: ' + clientMessage(e);
      return ResponseEntity.status(500, response);
    }
  }

  @Get()
  async getCinemas(
    @Query('page', new IntPipe(1)) page: number,
    @Query('size', new IntPipe(10)) size: number,
    @Query('search', new OptionalPipe()) search: string | null,
  ) {
    const response: Record<string, unknown> = {};
    try {
      const cinemaPage = await this.cinemaService.getAllCinemasPaged(page, size, search);

      response.message = cinemaPage.isEmpty() ? 'No cinemas found' : 'Fetched cinemas successfully';
      response.cinemas = cinemaPage.getContent();
      response.currentPage = cinemaPage.getNumber() + 1;
      response.totalItems = cinemaPage.getTotalElements();
      response.totalPages = cinemaPage.getTotalPages();
      response.pageSize = cinemaPage.getSize();

      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Could not fetch cinema list: ' + clientMessage(e);
      return ResponseEntity.status(500, response);
    }
  }

  // declared before ':id' (Spring prefers the literal path)
  @Get('oldest-id')
  async getOldestCinemaId() {
    const response: Record<string, unknown> = {};
    try {
      const oldestId = await this.cinemaService.getOldestCinemaId();
      response.message = 'Oldest cinema ID fetched successfully';
      response.data = oldestId;
      return ResponseEntity.ok(response);
    } catch (e) {
      if (isRuntimeException(e)) {
        response.message = clientMessage(e);
        return ResponseEntity.status(404, response);
      }
      response.message = 'System error: ' + clientMessage(e);
      return ResponseEntity.status(500, response);
    }
  }

  @Get(':id')
  async getCinemaById(@Param('id', new UuidPipe()) id: string) {
    const response: Record<string, unknown> = {};
    try {
      const cinema = await this.cinemaService.getCinemaById(id);
      response.message = 'Fetched cinema details successfully';
      response.data = cinema;
      return ResponseEntity.ok(response);
    } catch (e) {
      if (isRuntimeException(e)) {
        response.message = 'Error: ' + clientMessage(e);
        return ResponseEntity.status(404, response);
      }
      response.message = 'System error: ' + clientMessage(e);
      return ResponseEntity.status(500, response);
    }
  }

  @Put(':id')
  async updateCinema(@Param('id', new UuidPipe()) id: string, @Req() req: Request) {
    const cinemaDetails = requestBody(req, { kind: 'bean', bean: CINEMA_BEAN });
    const response: Record<string, unknown> = {};
    try {
      // (Java's `id == null` check can never be true: a missing path variable does not match the route)
      const updatedCinema = await this.cinemaService.updateCinema(id, cinemaDetails);
      response.message = 'Cinema updated successfully';
      response.data = updatedCinema;
      return ResponseEntity.ok(response);
    } catch (e) {
      if (isRuntimeException(e)) {
        response.message = 'Error: ' + clientMessage(e);
        return ResponseEntity.status(404, response);
      }
      response.message = 'Update error: ' + clientMessage(e);
      return ResponseEntity.status(500, response);
    }
  }

  @Delete(':id')
  async deleteCinema(@Param('id', new UuidPipe()) id: string) {
    const response: Record<string, unknown> = {};
    try {
      await this.cinemaService.deleteCinema(id);
      response.message = 'Cinema deleted successfully';
      return ResponseEntity.ok(response);
    } catch (e) {
      if (isRuntimeException(e)) {
        response.message = 'Error: ' + clientMessage(e);
        return ResponseEntity.status(404, response);
      }
      response.message = 'System error: ' + clientMessage(e);
      return ResponseEntity.status(500, response);
    }
  }
}
