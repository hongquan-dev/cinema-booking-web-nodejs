import { SpringHttpError } from '../../../common/errors';
import { Role } from '../../../entities/enums';
import { jBooleanPrimitive, jEnum, jLocalDateTime, jString, jUuid } from './jackson';

/** A `User` entity as Jackson builds it from `@RequestBody User` (fields not in the JSON keep their defaults). */
export interface UserBody {
  id: string | null;
  username: string | null;
  password: string | null;
  email: string | null;
  phoneNumber: string | null;
  fullName: string | null;
  address: string | null;
  avatar: string | null;
  refreshToken: string | null;
  role: Role | null;
  isVerified: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

/**
 * Jackson deserialization of the User entity: every setter is bindable, including id, role,
 * refreshToken and verified (JAVA-PARITY: the Java endpoints accept all of them from the client).
 */
export function bindUserBody(body: Record<string, unknown>): UserBody {
  const u: UserBody = {
    id: null,
    username: null,
    password: null,
    email: null,
    phoneNumber: null,
    fullName: null,
    address: null,
    avatar: null,
    refreshToken: null,
    role: null,
    isVerified: false,
    createdAt: null,
    updatedAt: null,
  };
  for (const [key, v] of Object.entries(body)) {
    switch (key) {
      case 'id':
        u.id = jUuid(v);
        break;
      case 'username':
      case 'password':
      case 'email':
      case 'phoneNumber':
      case 'fullName':
      case 'address':
      case 'avatar':
      case 'refreshToken':
        u[key] = jString(v);
        break;
      case 'role':
        u.role = jEnum(Role, v);
        break;
      case 'verified': // setVerified(boolean)
        u.isVerified = jBooleanPrimitive(v);
        break;
      case 'createdAt':
      case 'updatedAt':
        u[key] = jLocalDateTime(v);
        break;
      case 'authorities':
        // JAVA-PARITY: setter-less Collection property -> Jackson calls getAuthorities() and adds to it:
        // role still null -> NPE, non-empty list -> immutable List.of / abstract GrantedAuthority -> 401.
        if (v === null) break;
        if (u.role == null || !Array.isArray(v) || v.length > 0) throw new SpringHttpError(400);
        break;
      default:
        break; // unknown / getter-only properties are ignored
    }
  }
  return u;
}
