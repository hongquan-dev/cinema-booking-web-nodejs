import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { messageOf } from '../../../common/errors';
import { MovieShowDate } from '../../../entities/movie-show-date.entity';
import { flush } from '../shared/hibernate';
import { prop, staleStateMessage } from '../shared/java';

/** Port of services/admin/MovieShowDateService.java */
@Injectable()
export class MovieShowDateService {
  constructor(@InjectRepository(MovieShowDate) private readonly movieShowDateRepository: Repository<MovieShowDate>) {}

  /** @Transactional createShowDate(MovieShowDate showDate) */
  async createShowDate(bean: Record<string, any>): Promise<MovieShowDate> {
    let entity: MovieShowDate;
    let isNew = true;
    try {
      entity = this.movieShowDateRepository.create();
      const id: string | null = prop(bean, 'id', null);
      if (id != null) {
        // JAVA-PARITY: save() with an id = em.merge() (unknown id -> StaleObjectStateException, known id -> overwrite)
        const existing = await this.movieShowDateRepository.findOne({ where: { id } });
        if (!existing) throw new Error(staleStateMessage('MovieShowDate', id));
        entity = existing;
        isNew = false;
      }
      entity.showDate = prop(bean, 'showDate', null) as any;
    } catch (e) {
      throw new Error('Error while creating show date: ' + messageOf(e));
    }
    // JAVA-PARITY: INSERT at commit -> not-null violation (showDate missing) is not wrapped by the service
    return flush(isNew ? 'insert' : 'update', 'movie_show_dates', () => this.movieShowDateRepository.save(entity));
  }

  async getAllShowDates(): Promise<MovieShowDate[]> {
    try {
      return await this.movieShowDateRepository.find({ order: { showDate: 'ASC' } });
    } catch (e) {
      throw new Error('Error while fetching show dates: ' + messageOf(e));
    }
  }

  /** @Transactional updateShowDate(UUID id, MovieShowDate showDateDetails) */
  async updateShowDate(id: string, details: Record<string, any>): Promise<MovieShowDate> {
    const existingDate = await this.movieShowDateRepository.findOne({ where: { id } });
    if (!existingDate) throw new Error('Show date not found with id: ' + id);

    const showDate: string | null = prop(details, 'showDate', null);
    // findByShowDate(showDate): Optional -> more than one match is an IncorrectResultSizeDataAccessException
    const found = await this.movieShowDateRepository.find({
      where: { showDate: showDate == null ? IsNull() : showDate } as any,
    });
    if (found.length > 1) {
      throw new Error(`Query did not return a unique result: ${found.length} results were returned`);
    }
    if (found.length === 1 && found[0].id !== id) {
      throw new Error("The show date '" + showDate + "' already exists in the system.");
    }

    existingDate.showDate = showDate as any;
    return flush('update', 'movie_show_dates', () => this.movieShowDateRepository.save(existingDate));
  }

  /** @Transactional deleteShowDate(UUID id) */
  async deleteShowDate(id: string): Promise<void> {
    if (!(await this.movieShowDateRepository.exists({ where: { id } }))) {
      throw new Error('Show date not found with id: ' + id);
    }
    await flush('delete', 'movie_show_dates', () => this.movieShowDateRepository.delete({ id }));
  }

  /** @Transactional deleteAllShowDates(): deleteAll() = findAll() + one DELETE per row at commit */
  async deleteAllShowDates(): Promise<void> {
    await this.movieShowDateRepository.manager.transaction(async (m) => {
      const all = await m.find(MovieShowDate);
      for (const d of all) {
        await flush('delete', 'movie_show_dates', () => m.delete(MovieShowDate, { id: d.id }));
      }
    });
  }
}
