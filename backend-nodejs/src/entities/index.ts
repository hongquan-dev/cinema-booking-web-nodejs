export * from './cinema.entity';
export * from './movie.entity';
export * from './movie-show-date.entity';
export * from './post.entity';
export * from './room.entity';
export * from './seat.entity';
export * from './showtime.entity';
export * from './ticket.entity';
export * from './ticket-price.entity';
export * from './user.entity';
export * from './verification-token.entity';
export * from './enums';

import { Cinema } from './cinema.entity';
import { Movie } from './movie.entity';
import { MovieShowDate } from './movie-show-date.entity';
import { Post } from './post.entity';
import { Room } from './room.entity';
import { Seat } from './seat.entity';
import { Showtime } from './showtime.entity';
import { Ticket } from './ticket.entity';
import { TicketPrice } from './ticket-price.entity';
import { User } from './user.entity';
import { VerificationToken } from './verification-token.entity';

export const ALL_ENTITIES = [Cinema, Movie, MovieShowDate, Post, Room, Seat, Showtime, Ticket, TicketPrice, User, VerificationToken];
