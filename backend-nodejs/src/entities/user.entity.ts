import { randomUUID } from 'crypto';
import { BeforeInsert, BeforeUpdate, Column, Entity, PrimaryColumn } from 'typeorm';
import { LocalDateTimeColumn } from '../common/db-columns';
import { nowLocalDateTime } from '../common/local-date-time';
import type { Role } from './enums';
import { jsonOf } from './json';

@Entity({ name: 'users' })
export class User {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'varchar', name: 'username', unique: true })
  username: string;

  @Column({ type: 'varchar', name: 'password' })
  password: string;

  @Column({ type: 'varchar', name: 'email', unique: true })
  email: string;

  @Column({ type: 'varchar', name: 'phone_number', length: 20, nullable: true })
  phoneNumber: string | null;

  @Column({ type: 'varchar', name: 'full_name', nullable: true })
  fullName: string | null;

  @Column({ type: 'varchar', name: 'address', nullable: true })
  address: string | null;

  @Column({ type: 'text', name: 'avatar', nullable: true })
  avatar: string | null;

  @Column({ type: 'text', name: 'refresh_token', nullable: true })
  refreshToken: string | null;

  @Column({ type: 'varchar', name: 'role', nullable: true })
  role: Role | null;

  /** Java: `boolean isVerified` + getter isVerified() -> Jackson property "verified" */
  @Column({ type: 'boolean', name: 'is_verified' })
  isVerified: boolean = false;

  @LocalDateTimeColumn('created_at')
  createdAt: string | null;

  @LocalDateTimeColumn('updated_at')
  updatedAt: string | null;

  @BeforeInsert()
  protected onCreate() {
    if (!this.id) this.id = randomUUID();
    this.createdAt = nowLocalDateTime();
    this.updatedAt = nowLocalDateTime();
    if (this.role == null) this.role = 'ROLE_USER';
    this.isVerified = false;
  }

  @BeforeUpdate()
  protected onUpdate() {
    this.updatedAt = nowLocalDateTime();
  }

  /** UserDetails.getAuthorities() */
  getAuthorities() {
    return [{ authority: this.role }];
  }

  /** Same JSON Jackson produces for the Java User entity (implements UserDetails). */
  toJSON() {
    return {
      ...jsonOf(this, ['id', 'username', 'password', 'email', 'phoneNumber', 'refreshToken', 'role']),
      verified: this.isVerified,
      ...jsonOf(this, ['createdAt', 'updatedAt', 'fullName', 'address', 'avatar']),
      authorities: this.getAuthorities(),
      accountNonExpired: true,
      accountNonLocked: true,
      credentialsNonExpired: true,
      enabled: true,
    };
  }
}
