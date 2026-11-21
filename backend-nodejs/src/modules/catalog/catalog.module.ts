import { Module } from '@nestjs/common';
import { CinemaController } from './cinema/cinema.controller';
import { CinemaService } from './cinema/cinema.service';
import { MovieShowDateController } from './movie-show-date/movie-show-date.controller';
import { MovieShowDateService } from './movie-show-date/movie-show-date.service';
import { AdminMovieController } from './movie/admin-movie.controller';
import { MovieService } from './movie/movie.service';
import { UserMovieController } from './movie/user-movie.controller';
import { PostController } from './post/post.controller';
import { PostService } from './post/post.service';
import { RoomController } from './room/room.controller';
import { RoomService } from './room/room.service';

/** Catalog group: cinemas, rooms + seats, movies (admin + user), posts, movie show dates. */
@Module({
  controllers: [
    CinemaController,
    RoomController,
    AdminMovieController,
    UserMovieController,
    PostController,
    MovieShowDateController,
  ],
  providers: [CinemaService, RoomService, MovieService, PostService, MovieShowDateService],
})
export class CatalogModule {}
