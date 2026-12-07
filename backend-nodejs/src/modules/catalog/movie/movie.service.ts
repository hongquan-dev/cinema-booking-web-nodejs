import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Raw, Repository } from 'typeorm';
import { CloudinaryService } from '../../../common/cloudinary.service';
import { isRuntimeException, messageOf } from '../../../common/errors';
import { Page, PageRequest } from '../../../common/page';
import { Movie } from '../../../entities/movie.entity';
import { cloudinaryCall } from '../shared/cloudinary-errors';
import { flush } from '../shared/hibernate';
import {
  extractPublicIdFromUrl,
  IllegalArgumentException,
  javaTrim,
  npeMessage,
  prop,
  staleStateMessage,
} from '../shared/java';
import { likeContaining } from '../shared/spring-binding';
import { MovieListResponse, toMovieListResponse } from './dto/movie-list-response';

const FOLDER = 'moviePosters';

/** Port of services/admin/MovieService.java */
@Injectable()
export class MovieService {
  private readonly logger = new Logger('MovieService');

  constructor(
    @InjectRepository(Movie) private readonly movieRepository: Repository<Movie>,
    private readonly cloudinary: CloudinaryService,
  ) {}

  /** Copies the Jackson-bound properties onto an entity (missing ones = Movie field initializers). */
  private applyBean(target: Movie, bean: Record<string, any>) {
    target.movieName = prop(bean, 'movieName', null) as any;
    target.description = prop(bean, 'description', null);
    target.ageRating = prop(bean, 'ageRating', null);
    target.duration = prop(bean, 'duration', null);
    target.releaseDate = prop(bean, 'releaseDate', null);
    target.selectedGenres = prop(bean, 'selectedGenres', []);
    target.selectedFormats = prop(bean, 'selectedFormats', []);
    target.selectedLanguages = prop(bean, 'selectedLanguages', []);
    target.selectedDirectors = prop(bean, 'selectedDirectors', []);
    target.selectedActors = prop(bean, 'selectedActors', []);
    target.selectedCountries = prop(bean, 'selectedCountries', []);
  }

  /** @Transactional saveMovieWithPoster(Movie movie, MultipartFile file) */
  async saveMovieWithPoster(movie: Record<string, any> | null, file: Express.Multer.File | null): Promise<Movie> {
    let entity: Movie;
    let isNew = true;
    try {
      let posterUrl: string | null = movie ? prop(movie, 'posterUrl', null) : null;
      if (file != null && file.size > 0) {
        const uploadResult = await cloudinaryCall(() => this.cloudinary.upload(file.buffer, { folder: FOLDER }));
        if (movie == null) {
          throw new Error(npeMessage('com.example.cinema_booking_backend.entity.Movie.setPosterUrl(String)', 'movie'));
        }
        posterUrl = (uploadResult.secure_url as string) ?? null;
      }
      if (movie == null) throw new Error('Entity must not be null');

      // movieRepository.save(movie)
      entity = this.movieRepository.create();
      const id: string | null = prop(movie, 'id', null);
      if (id != null) {
        // JAVA-PARITY: save() of an entity carrying an id is em.merge() (see CinemaService)
        const existing = await this.movieRepository.findOne({ where: { id } });
        if (!existing) throw new Error(staleStateMessage('Movie', id));
        entity = existing;
        isNew = false;
        entity.createdAt = prop(movie, 'createdAt', null);
        entity.updatedAt = prop(movie, 'updatedAt', null);
      }
      this.applyBean(entity, movie);
      entity.posterUrl = posterUrl;
    } catch (e) {
      if (!isRuntimeException(e)) throw new Error('Image upload failed: ' + messageOf(e));
      throw new Error('System error while saving movie: ' + messageOf(e));
    }
    // JAVA-PARITY: INSERT/UPDATE happens at commit, outside the try/catch -> DB errors are not wrapped
    return flush(isNew ? 'insert' : 'update', 'movies', () => this.movieRepository.save(entity));
  }

  async getAllMoviesPaged(page: number, size: number, search: string | null): Promise<Page<MovieListResponse>> {
    if (page < 1) throw new IllegalArgumentException('Page number must be at least 1');
    if (size <= 0) throw new IllegalArgumentException('Page size must be greater than 0');
    try {
      const pageable = PageRequest.of(page - 1, size);
      const where =
        search != null && javaTrim(search) !== ''
          ? {
              movieName: Raw((a) => `UPPER(${a}) LIKE UPPER(:term) ESCAPE '\\'`, {
                term: likeContaining(javaTrim(search)),
              }),
            }
          : {};
      const [rows, total] = await this.movieRepository.findAndCount({
        where,
        order: { releaseDate: 'ASC' },
        skip: pageable.offset,
        take: pageable.size,
      });
      return new Page(rows, pageable, total).map(toMovieListResponse);
    } catch (e) {
      throw new Error('Database error while retrieving movies: ' + messageOf(e));
    }
  }

  async getMovieById(id: string): Promise<Movie> {
    const movie = await this.movieRepository.findOne({ where: { id } });
    if (!movie) throw new Error('Movie not found with id: ' + id);
    return movie;
  }

  /** @Transactional updateMovie(UUID id, Movie movieDetails, MultipartFile file) */
  async updateMovie(id: string, movieDetails: Record<string, any> | null, file: Express.Multer.File | null): Promise<Movie> {
    const existingMovie = await this.movieRepository.findOne({ where: { id } });
    if (!existingMovie) throw new Error('Movie not found with id: ' + id);

    if (movieDetails == null) {
      throw new Error(npeMessage('com.example.cinema_booking_backend.entity.Movie.getMovieName()', 'movieDetails'));
    }
    this.applyBean(existingMovie, movieDetails);

    if (file != null && file.size > 0) {
      try {
        const oldUrl = existingMovie.posterUrl;
        const publicId = extractPublicIdFromUrl(oldUrl, FOLDER + '/');

        if (publicId != null) {
          await cloudinaryCall(() => this.cloudinary.destroy(publicId));
          this.logger.log(`Deleted old image: ${publicId}`);
        }

        const uploadResult = await cloudinaryCall(() => this.cloudinary.upload(file.buffer, { folder: FOLDER }));
        existingMovie.posterUrl = (uploadResult.secure_url as string) ?? null;
      } catch (e) {
        if (!isRuntimeException(e)) throw new Error('Image update failed: ' + messageOf(e));
        throw e;
      }
    }

    return flush('update', 'movies', () => this.movieRepository.save(existingMovie));
  }

  /** @Transactional deleteMovie(UUID id) */
  async deleteMovie(id: string): Promise<void> {
    const movie = await this.movieRepository.findOne({ where: { id } });
    if (!movie) throw new Error('No movie were found with ID: ' + id);

    try {
      const posterUrl = movie.posterUrl;
      const publicId = extractPublicIdFromUrl(posterUrl, FOLDER + '/');

      if (publicId != null) {
        const result = await cloudinaryCall(() => this.cloudinary.destroy(publicId));
        this.logger.log(`Cloudinary deletion result: ${result?.result ?? null}`);
      }
    } catch (e) {
      if (!isRuntimeException(e)) throw new Error('Error when deleting photos on Cloudinary: ' + messageOf(e));
      throw new Error('System error when deleting a movie: ' + messageOf(e));
    }
    // JAVA-PARITY: the DELETE is flushed at commit -> FK violations (movie used by showtimes) are not wrapped
    await flush('delete', 'movies', () => this.movieRepository.delete({ id }));
  }

  /** findByReleaseDateAfterOrderByReleaseDateAsc(date) */
  async getComingSoonMovies(date: string): Promise<Movie[]> {
    try {
      return await this.movieRepository.find({
        where: { releaseDate: MoreThan(date) },
        order: { releaseDate: 'ASC' },
      });
    } catch (e) {
      throw new Error('Error when fetching movie coming-soon list: ' + messageOf(e));
    }
  }
}
