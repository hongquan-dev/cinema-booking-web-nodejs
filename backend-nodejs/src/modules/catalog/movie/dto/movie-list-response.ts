import type { Movie } from '../../../../entities/movie.entity';

/** Port of dto/common/MovieListResponse.java */
export interface MovieListResponse {
  id: string;
  movieName: string | null;
  posterUrl: string | null;
  releaseDate: string | null;
  selectedGenres: string[] | null;
  selectedFormats: string[] | null;
  duration: number | null;
  createdAt: string | null;
}

export function toMovieListResponse(movie: Movie): MovieListResponse {
  return {
    id: movie.id,
    movieName: movie.movieName ?? null,
    posterUrl: movie.posterUrl ?? null,
    releaseDate: movie.releaseDate ?? null,
    selectedGenres: movie.selectedGenres ?? null,
    selectedFormats: movie.selectedFormats ?? null,
    duration: movie.duration ?? null,
    createdAt: movie.createdAt ?? null,
  };
}
