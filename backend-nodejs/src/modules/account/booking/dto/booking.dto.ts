import type { Seat } from '../../../../entities/seat.entity';
import type { Showtime } from '../../../../entities/showtime.entity';
import type { TicketStatus } from '../../../../entities/enums';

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

/** dto/ticket/TicketListResponse.java (note the "createAt" key) */
export interface TicketListResponse {
  orderCode: string;
  showtime: Showtime | null;
  seat: Seat | null;
  finalPrice: number | null;
  status: TicketStatus | null;
  createAt: string | null;
}

/** dto/ticket/OrderListResponse.java (note the "createAt" key) */
export interface OrderListResponse {
  orderCode: string;
  showtime: Showtime | null;
  finalPrice: number | null;
  status: TicketStatus | null;
  createAt: string | null;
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
}
