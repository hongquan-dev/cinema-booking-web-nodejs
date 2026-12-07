import { Controller, Get, Query } from '@nestjs/common';
import { clientMessage } from '../../../common/errors';
import { ResponseEntity } from '../../../common/response-entity';
import { IsoDateParamPipe } from '../shared/iso-date.pipe';
import { MovieService } from './movie.service';

/** Port of controllers/user/UserMovieController.java */
@Controller('api/movies')
export class UserMovieController {
  constructor(private readonly movieService: MovieService) {}

  @Get('coming-soon')
  async getComingSoonMovies(@Query('date', IsoDateParamPipe) date: string) {
    const response: Record<string, unknown> = {};
    try {
      const comingSoonMovies = await this.movieService.getComingSoonMovies(date);

      response.message = 'Fetched movie coming-soon list successfully';
      response.data = comingSoonMovies;
      response.total = comingSoonMovies.length;

      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Error: ' + clientMessage(e);
      return ResponseEntity.status(500, response);
    }
  }
}
