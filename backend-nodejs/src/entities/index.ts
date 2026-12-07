export * from './audit-log.entity';
export * from './cinema.entity';
export * from './movie.entity';
export * from './movie-show-date.entity';
export * from './payment-transaction.entity';
export * from './post.entity';
export * from './refund-request.entity';
export * from './room.entity';
export * from './seat.entity';
export * from './showtime.entity';
export * from './ticket.entity';
export * from './ticket-price.entity';
export * from './user.entity';
export * from './verification-token.entity';
export * from './enums';

import { AuditLog } from './audit-log.entity';
import { Cinema } from './cinema.entity';
import { Movie } from './movie.entity';
import { MovieShowDate } from './movie-show-date.entity';
import { PaymentTransaction } from './payment-transaction.entity';
import { Post } from './post.entity';
import { RefundRequest } from './refund-request.entity';
import { Room } from './room.entity';
import { Seat } from './seat.entity';
import { Showtime } from './showtime.entity';
import { Ticket } from './ticket.entity';
import { TicketPrice } from './ticket-price.entity';
import { User } from './user.entity';
import { VerificationToken } from './verification-token.entity';

export const ALL_ENTITIES = [Cinema, Movie, MovieShowDate, Post, Room, Seat, Showtime, Ticket, TicketPrice, User, VerificationToken,
  PaymentTransaction, RefundRequest, AuditLog];
