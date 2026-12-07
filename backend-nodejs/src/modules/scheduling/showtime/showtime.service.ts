import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { Page, PageRequest } from '../../../common/page';
import { compareLocal, isBefore, nowLocalDateTime, plusDays, plusMinutes, toLocalDate } from '../../../common/local-date-time';
import { Cinema, Movie, Room, Showtime } from '../../../entities';
import {
  IllegalArgumentError,
  NoSuchElementError,
  hibernateStatementError,
  javaCompare,
  javaEqualsIgnoreCase,
  npe,
  springPage,
} from '../common/java-support';
import { MovieShowtimeResponse, ShowtimeInfo, ShowtimeRequest } from './dto/showtime.dto';
import { LIKE_ESCAPE, likeContaining } from '../../../common/sql-like';

const INSERT_SQL =
  'insert into showtimes (base_price,created_at,end_time,format,movie_id,room_id,start_time,updated_at,id) values (?,?,?,?,?,?,?,?,?)';
const UPDATE_SQL =
  'update showtimes set base_price=?,created_at=?,end_time=?,format=?,movie_id=?,room_id=?,start_time=?,updated_at=? where id=?';
const DELETE_SQL = 'delete from showtimes where id=?';

// JDK 21 helpful NullPointerException messages (verified against the running Java backend)
const NPE_RELEASE_DATE = 'Cannot invoke "java.time.chrono.ChronoLocalDate.toEpochDay()" because "other" is null';
const NPE_FORMATS =
  'Cannot invoke "java.util.List.contains(Object)" because the return value of "com.example.cinema_booking_backend.entity.Movie.getSelectedFormats()" is null';
const NPE_DURATION =
  'Cannot invoke "java.lang.Integer.intValue()" because the return value of "com.example.cinema_booking_backend.entity.Movie.getDuration()" is null';
const NPE_REQUEST_START =
  'Cannot invoke "java.time.LocalDateTime.toLocalDate()" because the return value of "com.example.cinema_booking_backend.dto.showtime.ShowtimeRequest.getStartTime()" is null';
const NPE_ROOM_TYPE =
  'Cannot invoke "String.equalsIgnoreCase(String)" because the return value of "com.example.cinema_booking_backend.entity.Room.getRoomType()" is null';
/** Spring Data findById(null) */
const ID_MUST_NOT_BE_NULL = 'The given id must not be null';

/** Port of services/admin/ShowtimeService.java */
@Injectable()
export class ShowtimeService {
  constructor(
    @InjectRepository(Showtime) private readonly showtimeRepository: Repository<Showtime>,
    @InjectRepository(Movie) private readonly movieRepository: Repository<Movie>,
    @InjectRepository(Room) private readonly roomRepository: Repository<Room>,
    @InjectRepository(Cinema) private readonly cinemaRepository: Repository<Cinema>,
  ) {}

  async createShowtime(request: ShowtimeRequest): Promise<Showtime> {
    if (request.movieId == null) throw new IllegalArgumentError('ID phim không được để trống');
    if (request.roomId == null) throw new IllegalArgumentError('ID phòng không được để trống');
    if (request.startTime == null) throw new IllegalArgumentError('Thời gian bắt đầu không được để trống');
    if (request.basePrice == null) throw new IllegalArgumentError('Giá vé không được để trống');

    if (request.basePrice <= 0) throw new IllegalArgumentError('Giá vé phải lớn hơn 0');
    if (request.basePrice > 500000000) throw new IllegalArgumentError('Giá vé quá cao, vui lòng kiểm tra lại');

    const movie = await this.movieRepository.findOne({ where: { id: request.movieId } });
    if (!movie) throw new NoSuchElementError('Không tìm thấy phim với ID: ' + request.movieId);
    const room = await this.roomRepository.findOne({ where: { id: request.roomId } });
    if (!room) throw new NoSuchElementError('Không tìm thấy phòng với ID: ' + request.roomId);

    if (isBefore(request.startTime, nowLocalDateTime())) {
      throw new IllegalArgumentError('Không thể tạo suất chiếu cho thời gian đã trôi qua');
    }

    if (movie.releaseDate == null) throw npe(NPE_RELEASE_DATE);
    if (compareLocal(toLocalDate(request.startTime), movie.releaseDate) < 0) {
      throw new IllegalArgumentError('Không thể tạo suất chiếu. Phim khởi chiếu ngày: ' + movie.releaseDate);
    }

    if (movie.selectedFormats == null) throw npe(NPE_FORMATS);
    if (!movie.selectedFormats.includes(room.roomType as string)) {
      throw new IllegalArgumentError('Phim không hỗ trợ định dạng phòng: ' + room.roomType);
    }

    const showtime = new Showtime();
    showtime.movie = movie;
    showtime.room = room;
    showtime.startTime = request.startTime;
    showtime.basePrice = request.basePrice;
    showtime.format = room.roomType as string;

    if (movie.duration == null) throw npe(NPE_DURATION);
    // JAVA-PARITY: ShowtimeService.java:88-96 checks overlaps with a 15-minute buffer, but the entity's
    // @PrePersist (Showtime.calculateEndTime) then stores endTime = startTime + duration + 20 minutes.
    const durationWithBuffer = movie.duration + 15;
    showtime.endTime = plusMinutes(showtime.startTime, durationWithBuffer);

    const overlaps = await this.findOverlappingShowtimes(room.id, showtime.startTime, showtime.endTime, null);
    if (overlaps > 0) throw new IllegalArgumentError('Trùng lịch chiếu tại phòng này');

    try {
      return await this.showtimeRepository.save(showtime); // @BeforeInsert -> endTime = start + duration + 20
    } catch (e) {
      throw hibernateStatementError(e, INSERT_SQL);
    }
  }

  /** findByRoomId(roomId, PageRequest.of(page - 1, size, Sort.by("startTime").ascending())) */
  async getShowtimesByRoom(roomId: string, page: number, size: number): Promise<Page<Showtime>> {
    if (page < 1) throw new IllegalArgumentError('Page number must be at least 1');
    if (size <= 0) throw new IllegalArgumentError('Page size must be greater than 0');

    const pr = PageRequest.of(page - 1, size);
    const where = { room: { id: roomId } };
    const content = await this.showtimeRepository.find({ where, order: { startTime: 'ASC' }, skip: pr.offset, take: pr.size });
    return springPage(content, pr, () => this.showtimeRepository.count({ where }));
  }

  /** findByCinemaId(cinemaId, sort startTime ASC, room.name ASC) */
  async getShowtimesByCinema(cinemaId: string, page: number, size: number): Promise<Page<Showtime>> {
    if (page < 1) throw new IllegalArgumentError('Page number must be at least 1');
    if (size <= 0) throw new IllegalArgumentError('Page size must be greater than 0');

    const pr = PageRequest.of(page - 1, size);
    const qb = this.baseQuery()
      .where('c.id = :cinemaId', { cinemaId })
      .orderBy('s.startTime', 'ASC')
      .addOrderBy('r.name', 'ASC')
      .skip(pr.offset)
      .take(pr.size);
    const content = await qb.getMany();
    return springPage(content, pr, () => qb.getCount());
  }

  async deleteShowtime(id: string): Promise<void> {
    if (!(await this.showtimeRepository.exists({ where: { id } }))) {
      throw new Error('Showtime not found');
    }
    try {
      await this.showtimeRepository.delete({ id });
    } catch (e) {
      throw hibernateStatementError(e, DELETE_SQL);
    }
  }

  async updateShowtime(id: string, request: ShowtimeRequest): Promise<Showtime> {
    const existingShowtime = await this.showtimeRepository.findOne({ where: { id } });
    if (!existingShowtime) throw new Error('Showtime not found with id: ' + id);

    if (request.movieId == null) throw new Error(ID_MUST_NOT_BE_NULL);
    const movie = await this.movieRepository.findOne({ where: { id: request.movieId } });
    if (!movie) throw new Error('Movie not found');
    if (request.roomId == null) throw new Error(ID_MUST_NOT_BE_NULL);
    const room = await this.roomRepository.findOne({ where: { id: request.roomId } });
    if (!room) throw new Error('Room not found');

    if (request.startTime == null) throw npe(NPE_REQUEST_START);
    if (movie.releaseDate == null) throw npe(NPE_RELEASE_DATE);
    if (compareLocal(toLocalDate(request.startTime), movie.releaseDate) < 0) {
      throw new Error('Cannot create showtime. The movie is scheduled to be released on: ' + movie.releaseDate);
    }

    if (movie.selectedFormats == null) throw npe(NPE_FORMATS);
    if (!movie.selectedFormats.includes(room.roomType as string)) {
      throw new Error('Movie does not support ' + room.roomType);
    }

    existingShowtime.movie = movie;
    existingShowtime.room = room;
    existingShowtime.startTime = request.startTime;
    existingShowtime.basePrice = request.basePrice as number;
    existingShowtime.format = room.roomType as string;

    if (movie.duration == null) throw npe(NPE_DURATION);
    const durationWithBuffer = movie.duration + 20;
    existingShowtime.endTime = plusMinutes(request.startTime, durationWithBuffer);

    const overlaps = await this.findOverlappingShowtimes(room.id, existingShowtime.startTime, existingShowtime.endTime, id);
    if (overlaps > 0) throw new Error('Time conflict with another showtime in this room');

    try {
      return await this.showtimeRepository.save(existingShowtime);
    } catch (e) {
      throw hibernateStatementError(e, UPDATE_SQL);
    }
  }

  /** findAllWithFilters(movieName, roomName, cinemaName, sort room.cinema.name ASC, startTime ASC) */
  async getAllShowtimes(
    page: number,
    size: number,
    movieName: string | null,
    roomName: string | null,
    cinemaName: string | null,
  ): Promise<Page<Showtime>> {
    if (page < 1) page = 1;
    const pr = PageRequest.of(page - 1, size);

    // OWASP A05-3 (deviates from Java, which used the raw value): '%', '_' and '\' are matched literally;
    // "" still matches everything.
    const like = (col: string, param: string) => `LOWER(CAST(${col} AS text)) LIKE LOWER(CAST(:${param} AS text)) ${LIKE_ESCAPE}`;
    const qb = this.baseQuery().where(
      new Brackets((w) => {
        w.where('1=1');
        if (movieName != null) w.andWhere(like('m.movieName', 'movieName'), { movieName: likeContaining(movieName) });
        if (roomName != null) w.andWhere(like('r.name', 'roomName'), { roomName: likeContaining(roomName) });
        if (cinemaName != null) w.andWhere(like('c.name', 'cinemaName'), { cinemaName: likeContaining(cinemaName) });
      }),
    );
    qb.orderBy('c.name', 'ASC').addOrderBy('s.startTime', 'ASC').skip(pr.offset).take(pr.size);
    const content = await qb.getMany();
    return springPage(content, pr, () => qb.getCount());
  }

  async getShowtimeById(id: string): Promise<Showtime> {
    const showtime = await this.showtimeRepository.findOne({ where: { id } });
    if (!showtime) throw new Error('Showtime not found with id: ' + id);
    return showtime;
  }

  async getGroupedShowtimesByCinemaAndDate(cinemaId: string, date: string): Promise<MovieShowtimeResponse[]> {
    if (!(await this.cinemaRepository.exists({ where: { id: cinemaId } }))) {
      throw new Error('Cinema not found with ID: ' + cinemaId);
    }

    const allShowtimes = await this.findAllByCinemaAndDate(cinemaId, null, date);
    if (allShowtimes.length === 0) return [];

    // groupingBy(Showtime::getMovie, groupingBy(room.roomType)) - HashMaps, re-sorted below
    const byMovie = new Map<string, { movie: Movie; byType: Map<string, Showtime[]> }>();
    for (const s of allShowtimes) {
      let g = byMovie.get(s.movie.id);
      if (!g) byMovie.set(s.movie.id, (g = { movie: s.movie, byType: new Map() }));
      const roomType = s.room.roomType;
      // JAVA-PARITY: Collectors.groupingBy rejects null keys
      if (roomType == null) throw new Error('element cannot be mapped to a null key');
      const list = g.byType.get(roomType) ?? [];
      list.push(s);
      g.byType.set(roomType, list);
    }

    const finalResponse: MovieShowtimeResponse[] = [];
    for (const { movie, byType } of byMovie.values()) {
      for (const [roomType, showtimes] of byType) {
        finalResponse.push({ movie, roomType, showtimes: this.toInfoList(showtimes) });
      }
    }
    // stable sort, like Stream.sorted()
    return finalResponse.sort(
      (a, b) => javaCompare(a.movie.movieName, b.movie.movieName) || javaCompare(a.roomType, b.roomType),
    );
  }

  async getGroupedShowtimesByMovieAndCinema(
    movieId: string,
    cinemaId: string,
    date: string,
    roomType: string,
  ): Promise<MovieShowtimeResponse> {
    const movie = await this.movieRepository.findOne({ where: { id: movieId } });
    if (!movie) throw new Error('Movie not found');
    if (!(await this.cinemaRepository.exists({ where: { id: cinemaId } }))) {
      throw new Error('Cinema not found');
    }

    const showtimes = await this.findAllByCinemaAndDate(cinemaId, movieId, date);
    const filtered = showtimes.filter((s) => {
      if (s.room.roomType == null) throw npe(NPE_ROOM_TYPE);
      return javaEqualsIgnoreCase(s.room.roomType, roomType);
    });

    return { movie, roomType, showtimes: this.toInfoList(filtered) };
  }

  private toInfoList(showtimes: Showtime[]): ShowtimeInfo[] {
    return [...showtimes]
      .sort((a, b) => compareLocal(a.startTime, b.startTime))
      .map((s) => ({
        id: s.id,
        startTime: s.startTime,
        format: s.format,
        roomName: s.room.name,
        basePrice: s.basePrice,
      }));
  }

  private baseQuery() {
    return this.showtimeRepository
      .createQueryBuilder('s')
      .innerJoinAndSelect('s.movie', 'm')
      .innerJoinAndSelect('s.room', 'r')
      .innerJoinAndSelect('r.cinema', 'c');
  }

  /** SELECT s FROM Showtime s WHERE s.room.id = :roomId [AND s.id <> :excludeId] AND s.startTime < :end AND s.endTime > :start */
  private findOverlappingShowtimes(roomId: string, startTime: string, endTime: string, excludeId: string | null) {
    const qb = this.showtimeRepository
      .createQueryBuilder('s')
      .where('s.room_id = :roomId', { roomId })
      .andWhere('s.start_time < CAST(:endTime AS timestamp)', { endTime })
      .andWhere('s.end_time > CAST(:startTime AS timestamp)', { startTime });
    if (excludeId != null) qb.andWhere('s.id <> :excludeId', { excludeId });
    return qb.getCount();
  }

  /**
   * findAllByCinemaAndDate / findAllByMovieCinemaAndDate: s.startTime BETWEEN date.atStartOfDay() AND date.atTime(LocalTime.MAX)
   */
  private findAllByCinemaAndDate(cinemaId: string, movieId: string | null, date: string): Promise<Showtime[]> {
    const startOfDay = `${date} 00:00:00`;
    // JAVA-PARITY: LocalTime.MAX (23:59:59.999999999) is rounded by pgjdbc to the next microsecond,
    // i.e. the next day's 00:00:00, so a showtime starting exactly at midnight of the next day is included
    // (verified against the running Java backend).
    const endOfDay = `${plusDays(date, 1)} 00:00:00`;
    const qb = this.baseQuery()
      .where('c.id = :cinemaId', { cinemaId })
      .andWhere('s.start_time BETWEEN CAST(:startOfDay AS timestamp) AND CAST(:endOfDay AS timestamp)', { startOfDay, endOfDay });
    if (movieId != null) qb.andWhere('m.id = :movieId', { movieId });
    return qb.getMany();
  }
}

