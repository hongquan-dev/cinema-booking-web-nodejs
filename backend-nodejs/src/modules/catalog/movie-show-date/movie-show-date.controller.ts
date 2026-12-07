import { Controller, Delete, Get, Param, Post, Put, Req } from '@nestjs/common';
import type { Request } from 'express';
import { clientMessage, isRuntimeException } from '../../../common/errors';
import { UuidPipe } from '../../../common/pipes';
import { ResponseEntity } from '../../../common/response-entity';
import { MOVIE_SHOW_DATE_BEAN } from '../shared/java-types';
import { requestBody } from '../shared/spring-binding';
import { MovieShowDateService } from './movie-show-date.service';

/** Port of controllers/admin/MovieShowDateController.java */
@Controller('api/admin/movie-show-dates')
export class MovieShowDateController {
  constructor(private readonly movieShowDateService: MovieShowDateService) {}

  @Post()
  async create(@Req() req: Request) {
    const showDate = requestBody(req, { kind: 'bean', bean: MOVIE_SHOW_DATE_BEAN });
    const response: Record<string, unknown> = {};
    try {
      const savedDate = await this.movieShowDateService.createShowDate(showDate);
      response.message = 'Show date created successfully';
      response.data = savedDate;
      return ResponseEntity.status(201, response);
    } catch (e) {
      response.message = 'Error: ' + clientMessage(e);
      return ResponseEntity.status(500, response);
    }
  }

  @Get()
  async getAll() {
    const response: Record<string, unknown> = {};
    try {
      const dates = await this.movieShowDateService.getAllShowDates();
      response.message = 'Fetched all show dates successfully';
      response.data = dates;
      response.total = dates.length;
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Error: ' + clientMessage(e);
      return ResponseEntity.status(500, response);
    }
  }

  @Put(':id')
  async update(@Param('id', new UuidPipe()) id: string, @Req() req: Request) {
    const showDateDetails = requestBody(req, { kind: 'bean', bean: MOVIE_SHOW_DATE_BEAN });
    const response: Record<string, unknown> = {};
    try {
      const updatedDate = await this.movieShowDateService.updateShowDate(id, showDateDetails);
      response.message = 'Show date updated successfully';
      response.data = updatedDate;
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

  // declared before ':id' (Spring prefers the literal path)
  @Delete('all')
  async deleteAll() {
    const response: Record<string, unknown> = {};
    try {
      await this.movieShowDateService.deleteAllShowDates();
      response.message = 'All show dates deleted successfully';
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
      await this.movieShowDateService.deleteShowDate(id);
      response.message = 'Show date deleted successfully';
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
}
