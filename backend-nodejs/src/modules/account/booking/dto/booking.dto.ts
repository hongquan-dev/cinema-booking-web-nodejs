import type { Seat } from '../../../../entities/seat.entity';
import type { Showtime } from '../../../../entities/showtime.entity';
import type { TicketStatus } from '../../../../entities/enums';
import type { CheckinMethod } from '../../../../entities/order-checkin.entity';

/** dto/ticket/SeatWithStatusResponse.java - `boolean isReserved` + isReserved() -> JSON "reserved" */
export interface SeatWithStatusResponse {
  id: string;
  seatNumber: string;
  seatType: string | null;
  rowIndex: number;
  colIndex: number;
  colorCode: string | null;
  price: number;
  reserved: boolean;
}

/** NOT IN JAVA: one ticket (seat) of a UserOrderResponse */
export interface UserOrderTicket {
  seat: Seat | null;
  finalPrice: number | null;
}

/**
 * NOT IN JAVA: one order of GET /api/bookings/my-tickets (replaces the per-seat TicketListResponse of Java:
 * the seats booked together are one entry, so an order is never split across pages).
 */
export interface UserOrderResponse {
  orderCode: string;
  showtime: Showtime | null;
  status: TicketStatus | null;
  /** sum of the tickets' finalPrice (VND) */
  totalPrice: number;
  createAt: string | null;
  /** end of the VNPay payment window of a PENDING order, null otherwise */
  paymentExpiresAt: string | null;
  /** sorted by seat number */
  tickets: UserOrderTicket[];
  /** NOT IN JAVA: counter check-in time (order_checkins), null when not checked in */
  checkedInAt: string | null;
}

/** dto/ticket/OrderListResponse.java (note the "createAt" key) */
export interface OrderListResponse {
  orderCode: string;
  showtime: Showtime | null;
  finalPrice: number | null;
  status: TicketStatus | null;
  createAt: string | null;
  /** NOT IN JAVA: counter check-in time (order_checkins), null when not checked in */
  checkedInAt: string | null;
}

/** dto/ticket/OrderDetailResponse.java (Lombok @Data, `Boolean verify` -> "verify") */
export interface OrderDetailResponse {
  orderCode: string;
  status: TicketStatus | null;
  createdAt: string | null;
  totalAmount: number;
  discount: number;
  finalTotalAmount: number;
  customerName: string | null;
  userName: string;
  email: string;
  verify: boolean;
  phoneNumber: string | null;
  movieName: string;
  theaterName: string;
  roomName: string;
  roomType: string | null;
  startTime: string;
  endTime: string;
  seats: { seatNumber: string; seatType: string | null; price: number | null }[];
  /** NOT IN JAVA: counter check-in (order_checkins); null / 0 when not checked in */
  checkedInAt: string | null;
  checkinMethod: CheckinMethod | null;
  printedAt: string | null;
  printCount: number;
}
