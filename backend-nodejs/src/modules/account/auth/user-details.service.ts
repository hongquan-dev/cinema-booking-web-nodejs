import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../../entities/user.entity';
import { eqOrNull } from '../common/spring-data';

/** Port of interfaces/UserDetailsServiceImpl.java */
@Injectable()
export class UserDetailsServiceImpl {
  constructor(@InjectRepository(User) private readonly userRepository: Repository<User>) {}

  /** Throws UsernameNotFoundException("User not found: " + username) (a RuntimeException). */
  async loadUserByUsername(username: string | null): Promise<User> {
    const user = await this.userRepository.findOne({ where: { username: eqOrNull(username) } });
    if (!user) throw new Error('User not found: ' + username);
    return user;
  }
}
