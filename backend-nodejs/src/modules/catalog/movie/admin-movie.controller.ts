import { Controller, Delete, Get, Param, Post, Put, Query, Req, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { AnyFilesInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { clientMessage, isRuntimeException } from '../../../common/errors';
import { IntPipe, OptionalPipe, UuidPipe } from '../../../common/pipes';
import { ResponseEntity } from '../../../common/response-entity';
import { readValueStrict } from '../shared/jackson';
import { IllegalArgumentException } from '../shared/java';
import { MOVIE_BEAN } from '../shared/java-types';
import { MULTIPART_LIMITS, optionalFilePart, rejectNonImage, requiredStringPart, requireMultipart } from '../shared/spring-binding';
import { MovieService } from './movie.service';
import { normalizeTrailerUrl } from './youtube-url';

/** Refuses a non-YouTube trailerUrl with a 400 before the service runs (it would wrap the error into a 500). */
function badTrailer(movie: Record<string, any> | null): ResponseEntity | null {
  if (movie == null || !Object.prototype.hasOwnProperty.call(movie, 'trailerUrl')) return null;
  try {
    normalizeTrailerUrl(movie.trailerUrl);
    return null;
  } catch (e) {
    if (e instanceof IllegalArgumentException) return ResponseEntity.status(400, { message: 'Error: ' + e.message });
    throw e;
  }
}

/** Port of controllers/admin/AdminMovieController.java */
@Controller('api/admin/movies')
export class AdminMovieController {
  constructor(private readonly movieService: MovieService) {}

  @Post()
  @UseInterceptors(AnyFilesInterceptor(MULTIPART_LIMITS))
  async createMovie(@Req() req: Request, @UploadedFiles() files: Express.Multer.File[] | undefined) {
    requireMultipart(req);
    const movieJson = requiredStringPart(req, files, 'movie');
    const file = optionalFilePart(files, 'file');
    const notImage = rejectNonImage(file);
    if (notImage) return notImage;
    const response: Record<string, unknown> = {};
    try {
      // JAVA-PARITY: `new ObjectMapper()` + JavaTimeModule, NOT Spring's mapper: unknown JSON properties
      // fail (FAIL_ON_UNKNOWN_PROPERTIES), and every Jackson error message is returned in the body.
      const movie = readValueStrict(movieJson, { kind: 'bean', bean: MOVIE_BEAN });
      const invalidTrailer = badTrailer(movie);
      if (invalidTrailer) return invalidTrailer;

      const savedMovie = await this.movieService.saveMovieWithPoster(movie, file);

      response.message = 'Movie created successfully with poster';
      response.data = savedMovie;
      return ResponseEntity.status(201, response);
    } catch (e) {
      response.message = 'Error: ' + clientMessage(e);
      return ResponseEntity.status(500, response);
    }
  }

  @Get()
  async getMovies(
    @Query('page', new IntPipe(1)) page: number,
    @Query('size', new IntPipe(10)) size: number,
    @Query('search', new OptionalPipe()) search: string | null,
  ) {
    const response: Record<string, unknown> = {};
    try {
      const moviePage = await this.movieService.getAllMoviesPaged(page, size, search);

      if (moviePage.isEmpty()) {
        // JAVA-PARITY: without ?search= the message reads "No movies with name: null were found"
        response.message = 'No movies with name: ' + search + ' were found';
      } else {
        response.message = 'Fetched movies successfully';
      }
      response.movies = moviePage.getContent();
      response.currentPage = moviePage.getNumber() + 1;
      response.totalItems = moviePage.getTotalElements();
      response.totalPages = moviePage.getTotalPages();
      response.pageSize = moviePage.getSize();

      return ResponseEntity.ok(response);
    } catch (e) {
      if (e instanceof IllegalArgumentException) {
        response.message = 'Invalid parameters: ' + clientMessage(e);
        return ResponseEntity.status(400, response);
      }
      response.message = 'Could not fetch movie list: ' + clientMessage(e);
      return ResponseEntity.status(500, response);
    }
  }

  @Get(':id')
  async getMovieById(@Param('id', new UuidPipe()) id: string) {
    const response: Record<string, unknown> = {};
    try {
      const movie = await this.movieService.getMovieById(id);
      response.message = 'Fetched movie details successfully';
      response.data = movie;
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
  @UseInterceptors(AnyFilesInterceptor(MULTIPART_LIMITS))
  async updateMovie(
    @Param('id', new UuidPipe()) id: string,
    @Req() req: Request,
    @UploadedFiles() files: Express.Multer.File[] | undefined,
  ) {
    requireMultipart(req);
    const movieJson = requiredStringPart(req, files, 'movie');
    const file = optionalFilePart(files, 'file');
    const notImage = rejectNonImage(file);
    if (notImage) return notImage;
    const response: Record<string, unknown> = {};
    try {
      // JAVA-PARITY: bare ObjectMapper, see createMovie. The frontend sends createdAt/updatedAt as
      // `new Date(...)` -> "2026-11-21T01:29:12.955Z": the lenient JavaTimeModule accepts the trailing Z.
      const movieDetails = readValueStrict(movieJson, { kind: 'bean', bean: MOVIE_BEAN });
      const invalidTrailer = badTrailer(movieDetails);
      if (invalidTrailer) return invalidTrailer;

      const updatedMovie = await this.movieService.updateMovie(id, movieDetails, file);

      response.message = 'Movie updated successfully!';
      response.data = updatedMovie;
      return ResponseEntity.ok(response);
    } catch (e) {
      response.message = 'Update error: ' + clientMessage(e);
      return ResponseEntity.status(500, response);
    }
  }

  @Delete(':id')
  async deleteMovie(@Param('id', new UuidPipe()) id: string) {
    const response: Record<string, unknown> = {};
    try {
      await this.movieService.deleteMovie(id);
      response.message = 'Movie deleted successfully!';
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
