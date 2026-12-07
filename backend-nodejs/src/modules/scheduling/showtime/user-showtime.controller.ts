import { Controller, Get, Param, Query } from '@nestjs/common';
import { clientMessage } from '../../../common/errors';
import { IntPipe, StringPipe, UuidPipe } from '../../../common/pipes';
import { ResponseEntity } from '../../../common/response-entity';
import { StrictLocalDatePipe } from '../common/pipes';
import { ShowtimeService } from './showtime.service';

/** Port of controllers/user/UserShowtimeController.java */
@Controller('api/showtimes')
export class UserShowtimeController {
  constructor(private readonly showtimeService: ShowtimeService) {}

  @Get('cinema/:cinemaId')
  async getByCinema(
    @Param('cinemaId', new UuidPipe()) cinemaId: string,
    @Query('page', new IntPipe(1)) page: number,
    @Query('size', new IntPipe(10)) size: number,
  ) {
    const response: Record<string, unknown> = {};
    try {
      const showtimePage = await this.showtimeService.getShowtimesByCinema(cinemaId, page, size);
      response.message = showtimePage.isEmpty()
        ? 'No showtimes found for this cinema'
        : 'Fetched cinema showtimes successfully';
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

  @Get('detail/:id')
  async getById(@Param('id', new UuidPipe()) id: string) {
    const response: Record<string, unknown> = {};
    try {
      const showtime = await this.showtimeService.getShowtimeById(id);
      response.message = 'Fetched showtime details successfully';
      response.data = showtime;
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Error: ' + clientMessage(e);
      return ResponseEntity.status(404, response);
    }
  }

  @Get('grouped')
  async getGrouped(
    @Query('cinemaId', new UuidPipe()) cinemaId: string,
    @Query('date', new StrictLocalDatePipe()) date: string,
  ) {
    const response: Record<string, unknown> = {};
    try {
      const groupedData = await this.showtimeService.getGroupedShowtimesByCinemaAndDate(cinemaId, date);
      response.message = 'Fetched grouped showtimes for cinema successfully';
      response.data = groupedData;
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Error: ' + clientMessage(e);
      return ResponseEntity.status(500, response);
    }
  }

  @Get('grouped/:movieId')
  async getGroupedByMovie(
    @Param('movieId', new UuidPipe()) movieId: string,
    @Query('cinemaId', new UuidPipe()) cinemaId: string,
    @Query('date', new StrictLocalDatePipe()) date: string,
    @Query('roomType', new StringPipe(true)) roomType: string,
  ) {
    const response: Record<string, unknown> = {};
    try {
      const data = await this.showtimeService.getGroupedShowtimesByMovieAndCinema(movieId, cinemaId, date, roomType);
      response.message = 'Fetched showtimes for movie ' + movieId + ' successfully';
      response.data = data;
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Error: ' + clientMessage(e);
      return ResponseEntity.status(500, response);
    }
  }
}
