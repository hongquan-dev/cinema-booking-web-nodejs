import type { User } from '../../../../entities/user.entity';
import { JavaNullPointerException } from '../../common/java-compat';

/** dto/user/UserResponse.java - `boolean isVerified` with getter isVerified() -> JSON "verified". */
export interface UserResponse {
  id: string;
  username: string;
  email: string;
  fullName: string | null;
  address: string | null;
  phoneNumber: string | null;
  role: string;
  avatar: string | null;
  verified: boolean;
  createdAt: string | null;
}

/** UserService.mapToResponse */
export function mapToUserResponse(user: User): UserResponse {
  if (user.role == null) {
    throw new JavaNullPointerException(
      'Cannot invoke "com.example.cinema_booking_backend.enums.common.Role.name()" because the return value of "com.example.cinema_booking_backend.entity.User.getRole()" is null',
    );
  }
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    fullName: user.fullName ?? null,
    address: user.address ?? null,
    phoneNumber: user.phoneNumber ?? null,
    role: user.role,
    avatar: user.avatar ?? null,
    verified: user.isVerified,
    createdAt: user.createdAt ?? null,
  };
}
