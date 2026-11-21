import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuthException } from '../../../common/errors';
import { User } from '../../../entities/user.entity';
import { bcryptEncode, bcryptMatches } from '../common/java-compat';
import { eqOrNull, HIBERNATE_SQL, translateSqlError } from '../common/spring-data';
import type { UserBody } from '../common/user-body';

/** Port of services/user/AuthService.java */
@Injectable()
export class AuthService {
  constructor(@InjectRepository(User) private readonly userRepository: Repository<User>) {}

  private exists(where: Partial<Record<'username' | 'email' | 'phoneNumber', string | null>>) {
    const [[k, v]] = Object.entries(where);
    return this.userRepository.exists({ where: { [k]: eqOrNull(v) } });
  }

  async signUp(user: UserBody): Promise<User> {
    if (await this.exists({ username: user.username })) {
      throw new Error('Username already exists');
    }
    if (await this.exists({ email: user.email })) {
      throw new Error('Email already exists');
    }
    // JAVA-PARITY: existsByPhoneNumber(null) is "phone_number IS NULL": once one user without a phone
    // number exists, every further signup without phoneNumber fails with this message.
    if (await this.exists({ phoneNumber: user.phoneNumber })) {
      throw new Error('Phone number already exists');
    }

    const hashedPassword = bcryptEncode(user.password);
    return this.save(user, hashedPassword);
  }

  /** userRepository.save(user) on the Jackson-built entity (persist, or merge when the client sent an id). */
  private async save(body: UserBody, hashedPassword: string): Promise<User> {
    if (body.id != null) {
      // JAVA-PARITY: an "id" in the signup JSON makes Spring Data call merge(): unknown id -> optimistic
      // lock failure; an existing id -> that user row is OVERWRITTEN with the request data.
      const existing = await this.userRepository.findOne({ where: { id: body.id } });
      if (!existing) {
        throw new Error(
          `Row was updated or deleted by another transaction (or unsaved-value mapping was incorrect): [com.example.cinema_booking_backend.entity.User#${body.id}]`,
        );
      }
      Object.assign(existing, {
        username: body.username,
        password: hashedPassword,
        email: body.email,
        phoneNumber: body.phoneNumber,
        fullName: body.fullName,
        address: body.address,
        avatar: body.avatar,
        refreshToken: body.refreshToken,
        role: body.role,
        isVerified: body.isVerified,
        createdAt: body.createdAt,
      });
      try {
        return await this.userRepository.save(existing);
      } catch (e) {
        throw translateSqlError(e, HIBERNATE_SQL.updateUser);
      }
    }

    const user = new User();
    Object.assign(user, {
      username: body.username,
      password: hashedPassword,
      email: body.email,
      phoneNumber: body.phoneNumber,
      fullName: body.fullName,
      address: body.address,
      avatar: body.avatar,
      refreshToken: body.refreshToken,
      role: body.role, // @PrePersist: ROLE_USER when null (JAVA-PARITY: "ROLE_ADMIN" from the client is kept)
    });
    try {
      return await this.userRepository.save(user);
    } catch (e) {
      throw translateSqlError(e, HIBERNATE_SQL.insertUser);
    }
  }

  async logIn(username: string, password: string): Promise<User> {
    const user = await this.userRepository.findOne({ where: { username } });
    if (!user) throw new AuthException('Username not found', 404);

    if (!bcryptMatches(password, user.password)) {
      throw new AuthException('Wrong password', 401);
    }
    return user;
  }
}
