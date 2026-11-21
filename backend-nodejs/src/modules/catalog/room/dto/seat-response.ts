import type { Seat } from '../../../../entities/seat.entity';

/** Port of dto/common/SeatResponse.java (Boolean isActive -> getIsActive() -> "isActive") */
export interface SeatResponse {
  id: string;
  rowIndex: number | null;
  colIndex: number | null;
  seatNumber: string | null;
  seatType: string | null;
  colorCode: string | null;
  extraPrice: number | null;
  isActive: boolean | null;
}

export function toSeatResponse(seat: Seat): SeatResponse {
  return {
    id: seat.id,
    rowIndex: seat.rowIndex ?? null,
    colIndex: seat.colIndex ?? null,
    seatNumber: seat.seatNumber ?? null,
    seatType: seat.seatType ?? null,
    colorCode: seat.colorCode ?? null,
    extraPrice: seat.extraPrice ?? null,
    isActive: seat.isActive ?? null,
  };
}
