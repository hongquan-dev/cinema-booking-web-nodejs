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

  /**
   * OWASP A04-2 (deviates from Java's plaintext refresh_token): SHA-256 hex of the current refresh token only
   * (migrations/003-refresh-token-hash.sql). null = no active session.
   */
  @Column({ type: 'varchar', name: 'refresh_token_hash', length: 64, nullable: true })
  refreshTokenHash: string | null;

  /** OWASP A07-5/A07-7: `ver` claim every valid token must carry; incremented to revoke all tokens of the user. */
  @Column({ type: 'integer', name: 'token_version', default: 0 })
  tokenVersion: number = 0;

  /** OWASP A07-9 (migrations/005-mfa.sql): TOTP second factor confirmed and required at login. */
  @Column({ type: 'boolean', name: 'mfa_enabled', default: false })
  mfaEnabled: boolean = false;

  /** OWASP A07-9: AES-256-GCM encrypted TOTP secret (pending or active, see auth/mfa.ts). Never serialized. */
  @Column({ type: 'text', name: 'mfa_secret_enc', nullable: true })
  mfaSecretEnc: string | null = null;

  /** OWASP A07-9: last accepted TOTP time step (replay protection). pg returns BIGINT as a string. */
  @Column({
    type: 'bigint',
    name: 'mfa_last_step',
    nullable: true,
    transformer: { to: (v: number | null) => v, from: (v: string | null) => (v == null ? null : Number(v)) },
  })
  mfaLastStep: number | null = null;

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

  /**
   * JSON Jackson produces for the Java User entity (implements UserDetails), in the same key order, MINUS the secrets.
   * OWASP A04-5 (deviates from Java, which wrote "password" (bcrypt hash) and "refreshToken"): password,
   * refreshToken, refreshTokenHash and tokenVersion are never serialized, whatever endpoint returns a User.
   * OWASP A07-9: neither are mfaEnabled / mfaSecretEnc / mfaLastStep (status: GET /api/users/me/mfa).
   */
  toJSON() {
    return {
      ...jsonOf(this, ['id', 'username', 'email', 'phoneNumber', 'role']),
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
