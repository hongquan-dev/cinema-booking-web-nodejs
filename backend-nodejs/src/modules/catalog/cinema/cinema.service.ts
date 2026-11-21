import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Raw, Repository } from 'typeorm';
import { messageOf } from '../../../common/errors';
import { Page, PageRequest } from '../../../common/page';
import { Cinema } from '../../../entities/cinema.entity';
import { flush } from '../shared/hibernate';
import { javaTrim, prop, staleStateMessage } from '../shared/java';
import { likeContaining } from '../shared/spring-binding';

/** Port of services/admin/CinemaService.java */
@Injectable()
export class CinemaService {
  constructor(
    @InjectRepository(Cinema) private readonly cinemaRepository: Repository<Cinema>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  /** @param bean Jackson-bound Cinema (only the JSON properties that were present) */
  async createCinema(bean: Record<string, any>): Promise<Cinema> {
    let entity: Cinema;
    let isNew = true;
    try {
      // cinemaRepository.save(cinema)
      entity = this.cinemaRepository.create();
      const id: string | null = prop(bean, 'id', null);
      if (id != null) {
        // JAVA-PARITY: Spring Data save() of an entity that carries an id is em.merge(): an unknown id
        // fails with Hibernate's StaleObjectStateException, a known id OVERWRITES that cinema with the
        // body (createdAt/updatedAt included, null when absent).
        const existing = await this.cinemaRepository.findOne({ where: { id } });
        if (!existing) throw new Error(staleStateMessage('Cinema', id));
        entity = existing;
        isNew = false;
        entity.createdAt = prop(bean, 'createdAt', null);
        entity.updatedAt = prop(bean, 'updatedAt', null);
      }
      entity.name = prop(bean, 'name', null) as any;
      entity.address = prop(bean, 'address', null) as any;
      entity.phoneNumber = prop(bean, 'phoneNumber', null);
    } catch (e) {
      throw new Error('System error while saving cinema: ' + messageOf(e));
    }
    // JAVA-PARITY: the INSERT/UPDATE runs at commit (outside the service's try/catch), so DB errors are not wrapped
    return flush(isNew ? 'insert' : 'update', 'cinemas', () => this.cinemaRepository.save(entity));
  }

  async getAllCinemasPaged(page: number, size: number, search: string | null): Promise<Page<Cinema>> {
    try {
      if (page < 1) throw new Error('Page number must be at least 1');
      if (size <= 0) throw new Error('Page size must be greater than 0');

      const pageable = PageRequest.of(page - 1, size);
      const where =
        search != null && javaTrim(search) !== ''
          ? { name: Raw((a) => `UPPER(${a}) LIKE UPPER(:term) ESCAPE '\\'`, { term: likeContaining(javaTrim(search)) }) }
          : {};
      const [rows, total] = await this.cinemaRepository.findAndCount({
        where,
        order: { createdAt: 'DESC' },
        skip: pageable.offset,
        take: pageable.size,
      });
      return new Page(rows, pageable, total);
    } catch (e) {
      throw new Error('Database error while retrieving cinemas: ' + messageOf(e));
    }
  }

  async getCinemaById(id: string): Promise<Cinema> {
    const cinema = await this.cinemaRepository.findOne({ where: { id } });
    if (!cinema) throw new Error('Cinema not found with id: ' + id);
    return cinema;
  }

  async updateCinema(id: string, details: Record<string, any>): Promise<Cinema> {
    const existing = await this.cinemaRepository.findOne({ where: { id } });
    if (!existing) throw new Error('Cinema not found with id: ' + id);

    existing.name = prop(details, 'name', null) as any;
    existing.address = prop(details, 'address', null) as any;
    existing.phoneNumber = prop(details, 'phoneNumber', null);

    return flush('update', 'cinemas', () => this.cinemaRepository.save(existing));
  }

  async deleteCinema(id: string): Promise<void> {
    const cinema = await this.cinemaRepository.findOne({ where: { id } });
    if (!cinema) throw new Error('No cinema found with ID: ' + id);
    // JAVA-PARITY: the DELETE is flushed at commit, outside the try/catch that would add
    // "System error when deleting cinema: " -> FK violations (cinema with rooms) surface unwrapped.
    await flush('delete', 'cinemas', () => this.cinemaRepository.delete({ id }));
  }

  async getOldestCinemaId(): Promise<string> {
    // @Query("SELECT c FROM Cinema c ORDER BY c.createdAt ASC LIMIT 1")
    const rows = await this.dataSource.query('SELECT c.id FROM cinemas c ORDER BY c.created_at ASC LIMIT 1');
    if (rows.length === 0) throw new Error('No cinemas found in the system');
    return rows[0].id;
  }
}
