/** Ports of the Java enums (stored as STRING in the DB). */
export const CustomerType = ['ADULT', 'STUDENT', 'CHILD', 'ELDER'] as const;
export type CustomerType = (typeof CustomerType)[number];

export const DayType = ['WEEKDAY', 'WEEKEND', 'HOLIDAY'] as const;
export type DayType = (typeof DayType)[number];

export const MovieFormat = ['_2D', '_3D', 'IMAX', 'SCREENX', 'LASER_CINEMA', 'GOLD_CLASS'] as const;
export type MovieFormat = (typeof MovieFormat)[number];

export const SeatType = ['STANDARD', 'VIP', 'SWEETBOX'] as const;
export type SeatType = (typeof SeatType)[number];

export const Role = ['ROLE_USER', 'ROLE_ADMIN'] as const;
export type Role = (typeof Role)[number];

/** How an order is paid: the VNPay gateway, or a bank transfer by VietQR code confirmed by the SePay webhook. */
export const PaymentMethod = ['VNPAY', 'SEPAY'] as const;
export type PaymentMethod = (typeof PaymentMethod)[number];

export const TicketStatus = ['PENDING', 'BOOKED', 'CANCELLED', 'EXPIRED'] as const;
export type TicketStatus = (typeof TicketStatus)[number];

export const PostCategory = ['NEWS', 'PROMOTION', 'FESTIVAL', 'ANNOUNCEMENT'] as const;
export type PostCategory = (typeof PostCategory)[number];

export const PostStatus = ['DRAFT', 'PUBLISHED', 'HIDDEN'] as const;
export type PostStatus = (typeof PostStatus)[number];

/** Enum.valueOf(...) - throws IllegalArgumentException-like error on unknown constant. */
export function enumValueOf<T extends string>(values: readonly T[], name: unknown, enumName: string): T {
  if (typeof name === 'string' && (values as readonly string[]).includes(name)) return name as T;
  throw new Error(`No enum constant com.example.cinema_booking_backend.enums.${enumName}.${name}`);
}
