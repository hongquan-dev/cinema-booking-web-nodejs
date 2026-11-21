import type { Seat } from '../../../../entities/seat.entity';
import type { Showtime } from '../../../../entities/showtime.entity';
import type { TicketStatus } from '../../../../entities/enums';
import { jBigDecimal, jUuid, jUuidList } from '../../common/jackson';

/** dto/ticket/BookingRequest.java */
export interface BookingRequest {
  showtimeId: string | null;
  seatIds: (string | null)[] | null;
  userId: string | null;
  priceStandard: number | null;
  priceVip: number | null;
  priceSweetbox: number | null;
}

export function bindBookingRequest(body: Record<string, unknown>): BookingRequest {
  const r: BookingRequest = {
    showtimeId: null,
    seatIds: null,
    userId: null,
    priceStandard: null,
    priceVip: null,
    priceSweetbox: null,
  };
  for (const [k, v] of Object.entries(body)) {
    switch (k) {
      case 'showtimeId':
      case 'userId':
        r[k] = jUuid(v);
        break;
      case 'seatIds':
        r.seatIds = jUuidList(v);
        break;
      case 'priceStandard':
      case 'priceVip':
      case 'priceSweetbox':
        r[k] = jBigDecimal(v);
        break;
    }
  }
  return r;
}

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
