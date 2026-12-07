import { PASSWORD_RULE, type StringRule } from '../../../../common/validation';
import { ADDRESS_RULE, EMAIL_RULE, FULL_NAME_RULE, PHONE_RULE } from '../../user/dto/update-profile.dto';

/**
 * POST /api/auth/signup body (OWASP A01-2, A08-7). id, role, verified, refreshToken, avatar, ...
 * are dropped: the server always creates a NEW ROLE_USER account.
 */
export interface SignUpDto {
  username: string;
  password: string;
  email: string;
  phoneNumber: string;
  fullName: string | null;
  address: string | null;
}

export const SIGNUP_SCHEMA = {
  username: {
    required: true,
    min: 4,
    max: 30,
    pattern: /^[A-Za-z0-9_.]+$/,
    message: 'username may only contain letters, digits, "_" and "."',
  } as StringRule,
  password: PASSWORD_RULE, // + checkPasswordPolicy() (OWASP A07-3)
  email: { ...EMAIL_RULE, required: true },
  phoneNumber: { ...PHONE_RULE, required: true },
  fullName: FULL_NAME_RULE,
  address: ADDRESS_RULE,
};

/** POST /api/auth/login credentials (OWASP A05-4: length limits only, special characters are allowed). */
export interface LoginDto {
  username: string;
  password: string;
  /** OWASP A07-9: TOTP code, only needed when the account has MFA enabled */
  otp: string | null;
}

export const LOGIN_SCHEMA = {
  username: { required: true, max: 50 } as StringRule,
  password: { required: true, max: 128 } as StringRule,
  otp: { max: 10 } as StringRule,
};
