import type { Movie } from '../../../../entities';
import { readBigDecimal, readLocalDateTime, readUuid } from '../../common/jackson';

/** Port of dto/showtime/ShowtimeRequest.java (bound like Jackson; unknown keys ignored). */
export interface ShowtimeRequest {
  movieId: string | null;
  roomId: string | null;
  /** LocalDateTime, Jackson format */
  startTime: string | null;
  /** BigDecimal */
  basePrice: number | null;
}

export function bindShowtimeRequest(body: Record<string, unknown>): ShowtimeRequest {
  return {
    movieId: readUuid(body.movieId),
    roomId: readUuid(body.roomId),
    startTime: readLocalDateTime(body.startTime),
    basePrice: readBigDecimal(body.basePrice),
  };
}

/** Port of MovieShowtimeResponse.ShowtimeInfo */
export interface ShowtimeInfo {
  id: string;
  startTime: string;
  format: string;
  roomName: string;
  basePrice: number;
}

/** Port of dto/showtime/MovieShowtimeResponse.java */
export interface MovieShowtimeResponse {
  movie: Movie;
  roomType: string;
  showtimes: ShowtimeInfo[];
}
