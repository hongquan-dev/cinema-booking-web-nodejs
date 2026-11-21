import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Raw, Repository } from 'typeorm';
import { messageOf } from '../../../common/errors';
import { Page, PageRequest } from '../../../common/page';
import { Cinema } from '../../../entities/cinema.entity';
import { Room } from '../../../entities/room.entity';
import { Seat } from '../../../entities/seat.entity';
import { flush } from '../shared/hibernate';
import { javaTrim, prop, staleStateMessage } from '../shared/java';
import { likeContaining } from '../shared/spring-binding';
import { SeatResponse, toSeatResponse } from './dto/seat-response';

/** Port of services/admin/RoomService.java (rooms + seats) */
@Injectable()
export class RoomService {
  constructor(
    @InjectRepository(Room) private readonly roomRepository: Repository<Room>,
    @InjectRepository(Seat) private readonly seatRepository: Repository<Seat>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  /** @Transactional createRoom(UUID cinemaId, Room room) */
  async createRoom(cinemaId: string, bean: Record<string, any>): Promise<Room> {
    // Room has field initializers rowsCount = 0, colsCount = 0, totalSeats = 0, roomType = "2D"
    this.validateRoomDimensions(prop(bean, 'rowsCount', 0), prop(bean, 'colsCount', 0));

    return this.dataSource.transaction(async (m) => {
      const cinema = await m.findOne(Cinema, { where: { id: cinemaId } });
      if (!cinema) throw new Error('Cinema not found with id: ' + cinemaId);

      let room: Room;
      let isNew = true;
      const id: string | null = prop(bean, 'id', null);
      if (id != null) {
        // JAVA-PARITY: save() of an entity with an id is em.merge(): unknown id -> StaleObjectStateException,
        // known id -> that room is overwritten by the body (and its seats regenerated below).
        const existing = await m.findOne(Room, { where: { id } });
        if (!existing) throw new Error(staleStateMessage('Room', id));
        room = existing;
        isNew = false;
        room.createdAt = prop(bean, 'createdAt', null);
        room.updatedAt = prop(bean, 'updatedAt', null);
      } else {
        room = m.create(Room);
      }
      room.name = prop(bean, 'name', null) as any;
      room.roomType = prop(bean, 'roomType', '2D');
      room.rowsCount = prop(bean, 'rowsCount', 0);
      room.colsCount = prop(bean, 'colsCount', 0);
      room.totalSeats = prop(bean, 'totalSeats', 0);
      room.cinema = cinema;

      if (isNew && room.totalSeats == null) {
        // JAVA-PARITY: @PrePersist evaluates `totalSeats == 0` on a null Integer -> NullPointerException
        throw new Error('Cannot invoke "java.lang.Integer.intValue()" because "this.totalSeats" is null');
      }

      const plan = await this.planSeatGeneration(m, room, isNew);
      // flush order at commit: inserts (room, seats) -> updates (room) -> deletes (old seats)
      if (isNew) await flush('insert', 'rooms', () => m.save(room));
      await this.insertSeats(m, plan.newSeats);
      if (!isNew) await flush('update', 'rooms', () => m.save(room));
      await this.deleteSeats(m, plan.oldSeatIds);
      return room;
    });
  }

  private validateRoomDimensions(rows: number | null, cols: number | null) {
    if (rows == null || cols == null) {
      throw new Error('Rows count and Columns count must not be null');
    }
    if (rows < 1 || cols < 1) {
      throw new Error('Minimum rows and columns must be at least 1');
    }
    if (rows > 10) {
      throw new Error('Maximum rows allowed is 10');
    }
    if (cols > 20) {
      throw new Error('Maximum columns allowed is 20');
    }
  }

  async getRoomsByCinema(cinemaId: string, page: number, size: number, search: string | null): Promise<Page<Room>> {
    try {
      if (page < 1) throw new Error('Page number must be at least 1');
      if (size <= 0) throw new Error('Page size must be greater than 0');

      const pageable = PageRequest.of(page - 1, size);
      const where: Record<string, any> = { cinema: { id: cinemaId } };
      if (search != null && javaTrim(search) !== '') {
        where.name = Raw((a) => `UPPER(${a}) LIKE UPPER(:term) ESCAPE '\\'`, { term: likeContaining(javaTrim(search)) });
      }
      const [rows, total] = await this.roomRepository.findAndCount({
        where,
        order: { createdAt: 'DESC' },
        skip: pageable.offset,
        take: pageable.size,
      });
      return new Page(rows, pageable, total);
    } catch (e) {
      throw new Error('Database error while retrieving rooms by cinema ID: ' + messageOf(e));
    }
  }

  async getRoomById(id: string): Promise<Room> {
    const room = await this.roomRepository.findOne({ where: { id } });
    if (!room) throw new Error('Room not found with id: ' + id);
    return room;
  }

  async updateRoom(id: string, details: Record<string, any>): Promise<Room> {
    const rows: number | null = prop(details, 'rowsCount', 0);
    const cols: number | null = prop(details, 'colsCount', 0);
    this.validateRoomDimensions(rows, cols);

    return this.dataSource.transaction(async (m) => {
      const existing = await m.findOne(Room, { where: { id } });
      if (!existing) throw new Error('Room not found with id: ' + id);

      const isDimensionsChanged = existing.rowsCount !== rows || existing.colsCount !== cols;

      existing.name = prop(details, 'name', null) as any;
      existing.roomType = prop(details, 'roomType', '2D'); // JAVA-PARITY: absent roomType -> Room default "2D"
      existing.rowsCount = rows!;
      existing.colsCount = cols!;

      if (isDimensionsChanged) {
        const plan = await this.planSeatGeneration(m, existing, false);
        await this.insertSeats(m, plan.newSeats);
        await flush('update', 'rooms', () => m.save(existing));
        await this.deleteSeats(m, plan.oldSeatIds);
      } else {
        await flush('update', 'rooms', () => m.save(existing));
      }
      return existing;
    });
  }

  async deleteRoom(id: string): Promise<void> {
    if (!(await this.roomRepository.exists({ where: { id } }))) {
      throw new Error('Room not found with id: ' + id);
    }
    // JAVA-PARITY: rooms have no cascade to seats, so deleting a room that has seats (= every room created
    // through the API) fails at commit with the FK violation message.
    await flush('delete', 'rooms', () => this.roomRepository.delete({ id }));
  }

  /** @Transactional generateSeatsForRoom(UUID roomId) (public endpoint variant) */
  async generateSeatsForRoom(roomId: string): Promise<void> {
    await this.dataSource.transaction(async (m) => {
      const room = await m.findOne(Room, { where: { id: roomId } });
      if (!room) throw new Error('Room not found');
      const plan = await this.planSeatGeneration(m, room, false);
      await this.insertSeats(m, plan.newSeats);
      await this.deleteSeats(m, plan.oldSeatIds);
    });
  }

  /**
   * seatRepository.deleteByRoomId(roomId) loads the seats (removed at flush) and new seats are created.
   * Statements are executed by the caller in Hibernate's flush order.
   */
  private async planSeatGeneration(m: EntityManager, room: Room, isNewRoom: boolean) {
    const oldSeatIds: string[] = isNewRoom
      ? []
      : (await m.query('SELECT s.id FROM seats s WHERE s.room_id = $1', [room.id])).map((r: any) => r.id);

    const totalRows = room.rowsCount;
    const totalCols = room.colsCount;

    const rowPadding = Math.floor(totalRows * 0.25);
    const colPadding = Math.floor(totalCols * 0.2);

    const rowStartVip = rowPadding + 1;
    const rowEndVip = totalRows - rowPadding;

    const colStartVip = colPadding + 1;
    const colEndVip = totalCols - colPadding;

    const newSeats: Seat[] = [];
    for (let r = 1; r <= totalRows; r++) {
      const rowLetter = String.fromCharCode('A'.charCodeAt(0) + r - 1);
      for (let c = 1; c <= totalCols; c++) {
        const seat = m.create(Seat);
        seat.room = room;
        seat.rowIndex = r;
        seat.colIndex = c;
        seat.seatNumber = rowLetter + c;
        seat.isActive = true;

        const isVipRow = r >= rowStartVip && r <= rowEndVip;
        const isVipCol = c >= colStartVip && c <= colEndVip;

        if (isVipRow && isVipCol) {
          seat.seatType = 'VIP';
          seat.colorCode = '#F59E0B';
          seat.extraPrice = 20000.0;
        } else {
          seat.seatType = 'STANDARD';
          seat.colorCode = '#CBD5E1';
          seat.extraPrice = 0;
        }
        newSeats.push(seat);
      }
    }
    return { oldSeatIds, newSeats };
  }

  private async insertSeats(m: EntityManager, seats: Seat[]) {
    if (seats.length) await flush('insert', 'seats', () => m.save(Seat, seats, { reload: false }));
  }

  private async deleteSeats(m: EntityManager, ids: string[]) {
    // one statement per entity, in load order (like Hibernate), so an FK error names the same seat
    for (const id of ids) {
      await flush('delete', 'seats', () => m.delete(Seat, { id }));
    }
  }

  async getSeatsByRoomId(roomId: string): Promise<SeatResponse[]> {
    if (!(await this.roomRepository.exists({ where: { id: roomId } }))) {
      throw new Error('Room not found with id: ' + roomId);
    }
    const seats = await this.seatRepository.find({
      where: { room: { id: roomId } },
      order: { rowIndex: 'ASC', colIndex: 'ASC' },
    });
    return seats.map(toSeatResponse);
  }

  /** @Transactional updateSeats(List<Seat> seats) */
  async updateSeats(seats: (Record<string, any> | null)[]): Promise<void> {
    await this.dataSource.transaction(async (m) => {
      // persistence context: each seat is loaded once, changes are flushed at commit in load order
      const managed = new Map<string, Seat>();
      for (const seat of seats) {
        if (seat == null) {
          throw new Error(
            'Cannot invoke "com.example.cinema_booking_backend.entity.Seat.getId()" because "seat" is null',
          );
        }
        const seatId: string | null = prop(seat, 'id', null);
        if (seatId == null) throw new Error('The given id must not be null');
        let existingSeat = managed.get(seatId);
        if (!existingSeat) {
          const found = await m.findOne(Seat, { where: { id: seatId } });
          if (!found) throw new Error('Seat not found: ' + seatId);
          existingSeat = found;
          managed.set(seatId, found);
        }
        // JAVA-PARITY: absent JSON keys keep the Seat field initializers (not null): seatType = "STANDARD", isActive = true, colorCode = "#CBD5E1"
        const seatType: string | null = prop(seat, 'seatType', 'STANDARD');
        existingSeat.seatType = seatType;
        existingSeat.isActive = prop(seat, 'isActive', true);
        existingSeat.colorCode = prop(seat, 'colorCode', '#CBD5E1');
        existingSeat.extraPrice = seatType === 'VIP' ? 20000.0 : 0;
      }
      for (const s of managed.values()) {
        await flush('update', 'seats', () => m.save(s));
      }
    });
  }
}
