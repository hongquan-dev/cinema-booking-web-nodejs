import { Controller, Post } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as jwt from 'jsonwebtoken';
import { Repository } from 'typeorm';
import { JwtUtil } from '../../../auth/jwt.util';
import { CurrentUser } from '../../../auth/current-user.decorator';
import { AuthException, messageOf } from '../../../common/errors';
import { ResponseEntity } from '../../../common/response-entity';
import { User } from '../../../entities/user.entity';
import { jBooleanPrimitive, JsonBody, jString, jStringMap } from '../common/jackson';
import { javaTrim } from '../common/java-compat';
import { bindUserBody } from '../common/user-body';
import { AuthService } from './auth.service';
import { InputValidator } from './input-validator';
import { UserDetailsServiceImpl } from './user-details.service';

/** dto/auth/UserResponse (public fields) */
function authUserResponse(user: User, withFullName: boolean) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    phoneNumber: user.phoneNumber,
    fullName: withFullName ? user.fullName : null,
  };
}

/** dto/auth/LogInResponse (public fields, nulls printed) */
function logInResponse(p: Partial<Record<'message' | 'accessToken' | 'refreshToken' | 'role' | 'data', unknown>>) {
  return { message: null, accessToken: null, refreshToken: null, role: null, data: null, ...p };
}

/** Message of the RuntimeException JJWT 0.11.5 throws for a token jsonwebtoken rejected (expiry handled separately). */
function jjwtMessage(e: unknown, token: string): string | null {
  if (e instanceof jwt.JsonWebTokenError) {
    if (e.message === 'invalid signature') {
      return 'JWT signature does not match locally computed signature. JWT validity cannot be asserted and should not be trusted.';
    }
    const periods = token.split('.').length - 1;
    if (periods !== 2) return `JWT strings must contain exactly 2 period characters. Found: ${periods}`;
    if (e.message === 'jwt signature is required') return 'Unsigned Claims JWTs are not supported.';
  }
  return messageOf(e);
}

/** Port of controllers/user/AuthController.java */
@Controller('api/auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly jwtUtil: JwtUtil,
    private readonly userDetailsService: UserDetailsServiceImpl,
    @InjectRepository(User) private readonly userRepository: Repository<User>,
  ) {}

  @Post('signup')
  async signUp(@JsonBody() body: Record<string, unknown>) {
    const user = bindUserBody(body);
    try {
      const savedUser = await this.authService.signUp(user);
      return ResponseEntity.status(201, {
        message: 'User registered successfully',
        data: authUserResponse(savedUser, false),
      });
    } catch (e) {
      return ResponseEntity.badRequest({ message: messageOf(e), data: null });
    }
  }

  @Post('login')
  async signIn(@JsonBody() body: Record<string, unknown>) {
    // LogInRequest: public String username, password; public boolean rememberMe = false
    let username: string | null = null;
    let password: string | null = null;
    let rememberMe = false;
    for (const [k, v] of Object.entries(body)) {
      if (k === 'username') username = jString(v);
      else if (k === 'password') password = jString(v);
      else if (k === 'rememberMe') rememberMe = jBooleanPrimitive(v);
    }

    if (InputValidator.isInvalid(username) || InputValidator.isInvalid(password)) {
      return ResponseEntity.badRequest(logInResponse({ message: 'Invalid input' }));
    }

    try {
      const user = await this.authService.logIn(username!, password!);

      const accessToken = this.jwtUtil.generateAccessToken(user.username);
      const refreshToken = this.jwtUtil.generateRefreshToken(user.username, rememberMe);

      user.refreshToken = refreshToken;
      await this.userRepository.save(user);

      return ResponseEntity.ok(
        logInResponse({
          message: 'Login successful',
          accessToken,
          refreshToken,
          role: user.role,
          data: authUserResponse(user, true),
        }),
      );
    } catch (e) {
      if (e instanceof AuthException) {
        return ResponseEntity.status(e.getStatus(), logInResponse({ message: e.message }));
      }
      return ResponseEntity.status(500, logInResponse({ message: 'Server error' }));
    }
  }

  @Post('refresh')
  async refreshToken(@JsonBody() body: Record<string, unknown>) {
    const refreshToken = jStringMap(body).get('refreshToken') ?? null;

    if (refreshToken == null || javaTrim(refreshToken).length === 0) {
      return ResponseEntity.status(401, 'Refresh Token is missing');
    }

    try {
      const found = await this.userRepository.find({ where: { refreshToken }, take: 2 });
      if (found.length > 1) {
        throw new Error(`Query did not return a unique result: ${found.length} results were returned`);
      }
      if (found.length === 0) throw new Error('Token not found in database');

      let username: string | null;
      try {
        username = this.jwtUtil.extractUsername(refreshToken) ?? null;
      } catch (e) {
        if (e instanceof jwt.TokenExpiredError) {
          return ResponseEntity.status(401, 'Refresh Token has expired. Please log in again');
        }
        return ResponseEntity.status(401, jjwtMessage(e, refreshToken));
      }

      const userDetails = await this.userDetailsService.loadUserByUsername(username);

      if (this.jwtUtil.validateToken(refreshToken, userDetails.username)) {
        const newAccessToken = this.jwtUtil.generateAccessToken(userDetails.username);
        return ResponseEntity.ok({ accessToken: newAccessToken });
      }
    } catch (e) {
      if (e instanceof jwt.TokenExpiredError) {
        return ResponseEntity.status(401, 'Refresh Token has expired. Please log in again');
      }
      return ResponseEntity.status(401, messageOf(e));
    }
    return ResponseEntity.status(401, 'Refresh Token expired or invalid');
  }

  @Post('logout')
  async logout(@CurrentUser() principal: User | null) {
    try {
      const username = principal!.username;
      const user = await this.userRepository.findOne({ where: { username } });
      if (!user) throw new Error('User not found');

      user.refreshToken = null;
      await this.userRepository.save(user);

      return ResponseEntity.ok({ message: 'Logged out successfully' });
    } catch (e) {
      return ResponseEntity.status(401, { message: 'Logout failed: ' + messageOf(e) });
    }
  }
}
