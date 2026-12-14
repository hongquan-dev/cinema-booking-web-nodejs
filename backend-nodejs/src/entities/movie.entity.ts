import { randomUUID } from 'crypto';
import { BeforeInsert, BeforeUpdate, Column, Entity, PrimaryColumn } from 'typeorm';
import { LocalDateColumn, LocalDateTimeColumn } from '../common/db-columns';
import { nowLocalDateTime } from '../common/local-date-time';
import { jsonOf } from './json';

@Entity({ name: 'movies' })
export class Movie {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'varchar', name: 'movie_name' })
  movieName: string;

  @Column({ type: 'text', name: 'description', nullable: true })
  description: string | null;

  @Column({ type: 'int', name: 'age_rating', nullable: true })
  ageRating: number | null;

  @Column({ type: 'int', name: 'duration', nullable: true })
  duration: number | null;

  /** LocalDate, serialized "yyyy-MM-dd" */
  @LocalDateColumn('release_date')
  releaseDate: string | null;

  @Column({ type: 'text', name: 'poster_url', nullable: true })
  posterUrl: string | null;

  /** YouTube trailer, stored as "https://www.youtube.com/watch?v=<id>" (see catalog/movie/youtube-url.ts) */
  @Column({ type: 'text', name: 'trailer_url', nullable: true })
  trailerUrl: string | null = null;

  @Column({ type: 'jsonb', name: 'selected_genres', nullable: true })
  selectedGenres: string[] | null = [];

  @Column({ type: 'jsonb', name: 'selected_formats', nullable: true })
  selectedFormats: string[] | null = [];

  @Column({ type: 'jsonb', name: 'selected_languages', nullable: true })
  selectedLanguages: string[] | null = [];

  @Column({ type: 'jsonb', name: 'selected_directors', nullable: true })
  selectedDirectors: string[] | null = [];

  @Column({ type: 'jsonb', name: 'selected_actors', nullable: true })
  selectedActors: string[] | null = [];

  @Column({ type: 'jsonb', name: 'selected_countries', nullable: true })
  selectedCountries: string[] | null = [];

  @LocalDateTimeColumn('created_at')
  createdAt: string | null;

  @LocalDateTimeColumn('updated_at')
  updatedAt: string | null;

  @BeforeInsert()
  protected onCreate() {
    if (!this.id) this.id = randomUUID();
    this.createdAt = nowLocalDateTime();
    this.updatedAt = nowLocalDateTime();
  }

  @BeforeUpdate()
  protected onUpdate() {
    this.updatedAt = nowLocalDateTime();
  }

  toJSON() {
    return jsonOf(this, [
      'id', 'movieName', 'description', 'ageRating', 'duration', 'releaseDate', 'posterUrl', 'trailerUrl',
      'selectedGenres', 'selectedFormats', 'selectedLanguages', 'selectedDirectors', 'selectedActors',
      'selectedCountries', 'createdAt', 'updatedAt',
    ]);
  }
}
