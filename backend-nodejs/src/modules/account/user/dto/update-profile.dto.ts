import type { StringRule } from '../../../../common/validation';
import { Role } from '../../../../entities/enums';

/** Field rules shared by the signup and profile DTOs (OWASP A05-4: describe what valid data looks like). */
export const EMAIL_RULE: StringRule = {
  max: 254,
  pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  message: 'email is not a valid email address',
};
export const PHONE_RULE: StringRule = {
  max: 10,
  pattern: /^0\d{9}$/,
  message: 'phoneNumber must be 10 digits starting with 0',
};
export const FULL_NAME_RULE: StringRule = {
  max: 100,
  pattern: /^[\p{L}\p{M}\s.'-]*$/u,
  message: 'fullName may only contain letters, spaces and . \' -',
};
export const ADDRESS_RULE: StringRule = { max: 255 };

/** PUT /api/users/me body. Anything else (id, role, password, verified, ...) is dropped. */
export interface UpdateProfileDto {
  fullName: string | null;
  email: string | null;
  phoneNumber: string | null;
  address: string | null;
}

export const UPDATE_PROFILE_SCHEMA = {
  fullName: FULL_NAME_RULE,
  email: EMAIL_RULE,
  phoneNumber: PHONE_RULE,
  address: ADDRESS_RULE,
};

/**
 * PUT /api/users/me body: the profile fields plus `currentPassword`, required only when the email changes
 * (OWASP A07-8). Checked against the stored hash, never stored, never logged.
 */
export interface UpdateMyProfileDto extends UpdateProfileDto {
  currentPassword: string | null;
}

export const UPDATE_MY_PROFILE_SCHEMA = {
  ...UPDATE_PROFILE_SCHEMA,
  currentPassword: { max: 1024 } as StringRule,
};

/** PUT /api/admin/users/{id} body (ROLE_ADMIN only): the profile fields plus the role. */
export interface AdminUpdateUserDto extends UpdateProfileDto {
  role: Role | null;
}

export const ADMIN_UPDATE_USER_SCHEMA = {
  ...UPDATE_PROFILE_SCHEMA,
  role: { max: 20, values: Role } as StringRule,
};
