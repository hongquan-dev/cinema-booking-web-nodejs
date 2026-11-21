import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { Request } from 'express';
import { DataSource } from 'typeorm';
import { nowLocalDateTime, plusMinutes } from '../../../common/local-date-time';
import { appConfig } from '../../../config';
import { Seat } from '../../../entities/seat.entity';
import { Showtime } from '../../../entities/showtime.entity';
import { Ticket } from '../../../entities/ticket.entity';
import { User } from '../../../entities/user.entity';
import { BookingService } from '../booking/booking.service';
import {
  JavaIllegalArgumentException,
  JavaNullPointerException,
  JavaNumberFormatException,
  javaCast,
  javaDoubleToLongString,
  javaDoubleToString,
  javaDoubleValueOf,
  javaToString,
  javaUuidFromString,
} from '../common/java-compat';
import { HIBERNATE_SQL, translateSqlError } from '../common/spring-data';
import { javaUrlEncode, VNPAYConfig } from './vnpay.config';

/** yyyyMMddHHmmss of a LocalDateTime string */
const vnpDate = (ldt: string) => ldt.slice(0, 19).replace(/[-T:]/g, '');

/** BigDecimal.valueOf(double) - NaN/Infinity are rejected by the BigDecimal(String) constructor. */
function bigDecimalValueOf(d: number): number {
  if (!Number.isFinite(d)) {
    const c = javaDoubleToString(d).replace(/^-/, '').charAt(0);
    throw new JavaNumberFormatException(
      `Character ${c} is neither a decimal digit number, decimal point, nor "e" notation exponential mark.`,
    );
  }
  return d;
}

/** Port of services/user/PaymentService.java */
@Injectable()
export class PaymentService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /** @Transactional */
  async createPaymentUrl(payload: Record<string, unknown>, request: Request): Promise<string> {
    return this.dataSource.transaction(async (m) => {
      const userIdStr = javaCast<string | null>(payload['userId'], 'java.lang.String');
      const showtimeIdStr = javaCast<string | null>(payload['showtimeId'], 'java.lang.String');
      const seatIdsStr = javaCast<unknown[] | null>(payload['seatIds'], 'java.util.List');
      const rawTotal = payload['totalPrice'];
      if (rawTotal == null) {
        throw new JavaNullPointerException(
          'Cannot invoke "Object.toString()" because the return value of "java.util.Map.get(Object)" is null',
        );
      }
      const totalPrice = javaDoubleValueOf(javaToString(rawTotal));

      const orderCode = await BookingService.generateUniqueOrderCode(m);

      const user = await m.findOne(User, { where: { id: javaUuidFromString(userIdStr) } });
      const showtime = await m.findOne(Showtime, { where: { id: javaUuidFromString(showtimeIdStr) } });

      if (user == null || showtime == null) {
        throw new JavaIllegalArgumentException('User information or showtime details do not exist.');
      }

      // NOT IN JAVA (safety): serialize concurrent payments/bookings for the same showtime so the
      // "seat already taken" count below and the PENDING inserts are atomic between Node requests.
      await m.query('SELECT s.id FROM showtimes s WHERE s.id = $1 FOR UPDATE', [showtime.id]);

      if (seatIdsStr == null) {
        throw new JavaNullPointerException('Cannot invoke "java.util.List.stream()" because "seatIdsStr" is null');
      }
      // JAVA-PARITY: unchecked List<String> - elements are cast when used
      const seatUuids = seatIdsStr.map((s) => javaUuidFromString(javaCast<string | null>(s, 'java.lang.String')));
      const [{ count }] = await m.query(
        'SELECT count(t.id) AS count FROM tickets t WHERE t.showtime_id = $1 AND t.seat_id = ANY($2::uuid[]) ' +
          "AND (t.status = 'BOOKED' OR t.status = 'PENDING')",
        [showtime.id, seatUuids],
      );
      const activeTicketsCount = Number(count);

      if (activeTicketsCount > 0) {
        throw new JavaIllegalArgumentException(
          'One or more selected seats are currently being processed or already booked.',
        );
      }

      for (const seatIdStr of seatIdsStr) {
        const seat = await m.findOne(Seat, { where: { id: javaUuidFromString(seatIdStr as string) } });
        // JAVA-PARITY: unknown seat ids are silently skipped (but still count in the price division)
        if (seat != null) {
          const ticket = new Ticket();
          ticket.orderCode = orderCode;
          ticket.user = user;
          ticket.showtime = showtime;
          ticket.seat = seat;
          ticket.status = 'PENDING';
          ticket.finalPrice = bigDecimalValueOf(totalPrice / seatIdsStr.length);
          try {
            await m.save(ticket);
          } catch (e) {
            throw translateSqlError(e, HIBERNATE_SQL.insertTicket);
          }
        }
      }

      const amount = javaDoubleToLongString(totalPrice * 100);

      const vnpParams = new Map<string, string | null>();
      vnpParams.set('vnp_Version', '2.1.0');
      vnpParams.set('vnp_Command', 'pay');
      vnpParams.set('vnp_TmnCode', appConfig.vnpay.tmnCode);
      vnpParams.set('vnp_Amount', amount);
      vnpParams.set('vnp_CurrCode', 'VND');
      vnpParams.set('vnp_TxnRef', orderCode);
      vnpParams.set('vnp_OrderInfo', 'Thanh toan ve xem phim cho don hang: ' + orderCode);
      vnpParams.set('vnp_OrderType', 'other');
      vnpParams.set('vnp_Locale', 'vn');
      vnpParams.set('vnp_ReturnUrl', appConfig.vnpay.returnUrl);
      vnpParams.set('vnp_IpAddr', VNPAYConfig.getIpAddress(request));

      // JAVA-PARITY: the Calendar is created in "Etc/GMT+7" but SimpleDateFormat formats in the JVM default
      // time zone, so the dates are simply the server's local wall-clock time.
      const now = nowLocalDateTime();
      vnpParams.set('vnp_CreateDate', vnpDate(now));
      vnpParams.set('vnp_ExpireDate', vnpDate(plusMinutes(now, 5)));

      return PaymentService.buildPaymentUrl(appConfig.vnpay.url, appConfig.vnpay.hashSecret, vnpParams);
    });
  }

  /** The sorted query / hash-data loop of createPaymentUrl, byte-for-byte. */
  static buildPaymentUrl(vnpUrl: string, hashSecret: string | null, vnpParams: Map<string, string | null>): string {
    const fieldNames = [...vnpParams.keys()].sort();
    let hashData = '';
    let query = '';
    for (let i = 0; i < fieldNames.length; i++) {
      const fieldName = fieldNames[i];
      const fieldValue = vnpParams.get(fieldName);
      if (fieldValue != null && fieldValue.length > 0) {
        hashData += fieldName + '=' + javaUrlEncode(fieldValue, 'US-ASCII');
        query += javaUrlEncode(fieldName, 'US-ASCII') + '=' + javaUrlEncode(fieldValue, 'US-ASCII');
        if (i + 1 < fieldNames.length) {
          query += '&';
          hashData += '&';
        }
      }
    }
    let queryUrl = query;
    const vnpSecureHash = VNPAYConfig.hmacSHA512(hashSecret, hashData);
    queryUrl += '&vnp_SecureHash=' + vnpSecureHash;
    return vnpUrl + '?' + queryUrl;
  }

  /** @Transactional */
  async processCallback(orderCode: string, responseCode: string): Promise<Record<string, string>> {
    return this.dataSource.transaction(async (m) => {
      const rows: { id: string }[] = await m.query('SELECT t.id FROM tickets t WHERE t.order_code = $1', [orderCode]);
      const tickets = rows.length ? await m.find(Ticket, { where: rows.map((r) => ({ id: r.id })) }) : [];

      if (tickets.length === 0) {
        return { status: 'NOT_FOUND', message: 'No matching order found.' };
      }

      // JAVA-PARITY: no vnp_SecureHash verification and no status check - the caller decides the outcome.
      const status = responseCode === '00' ? 'BOOKED' : 'CANCELLED';
      for (const ticket of tickets) ticket.status = status;
      try {
        await m.save(tickets);
      } catch (e) {
        throw translateSqlError(e, HIBERNATE_SQL.updateTicket);
      }
      return responseCode === '00'
        ? { status: 'SUCCESS', message: 'Booking successfully.' }
        : { status: 'FAILED', message: 'Booking failed.' };
    });
  }
}
