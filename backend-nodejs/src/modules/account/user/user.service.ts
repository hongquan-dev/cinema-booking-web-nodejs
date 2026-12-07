import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { DataSource, In, Repository } from 'typeorm';
import { CloudinaryService } from '../../../common/cloudinary.service';
import { AuthException, messageOf, wrapError } from '../../../common/errors';
import { escapeHtml } from '../../../common/html';
import { isImageContent } from '../../../common/image-content';
import { MailService } from '../../../common/mail.service';
import { Page, PageRequest } from '../../../common/page';
import { securityLog } from '../../../common/security-log';
import { checkPasswordPolicy } from '../../../common/validation';
import { appConfig } from '../../../config';
import { User } from '../../../entities/user.entity';
import { VerificationToken } from '../../../entities/verification-token.entity';
import { LoginAttempts } from '../auth/login-attempts';
import { bumpTokenVersion } from '../../../auth/session';
import { bcryptEncode, bcryptMatches, JavaIllegalArgumentException, javaTrim } from '../common/java-compat';
import { HIBERNATE_SQL, offsetOf, springPage, translateSqlError } from '../common/spring-data';
import type { AdminUpdateUserDto, UpdateProfileDto } from './dto/update-profile.dto';
import { mapToUserResponse, UserResponse } from './dto/user-response';
import { LIKE_ESCAPE, likeContainingOrNull } from '../../../common/sql-like';

/** Uploaded part (multer file) - MultipartFile */
/** OWASP A10-5: avatar content must really be JPEG, PNG or WebP (magic bytes, the client MIME type is not trusted). */
export function isAvatarImage(buf: Buffer | null | undefined): boolean {
  return isImageContent(buf, ['jpeg', 'png', 'webp']); // shared check (common/image-content.ts), no GIF avatars
}

export interface UploadedPart {
  buffer: Buffer;
  size: number;
}

/**
 * Message of the Spring MailException thrown by JavaMailSender.send() for a nodemailer failure.
 * (MailAuthenticationException -> "Authentication failed"; connection problems -> MailSendException
 * wrapping Angus Mail's MailConnectException.)
 */
function mailExceptionMessage(err: any): string {
  const code: string | undefined = err?.code;
  if (code === 'EAUTH') return 'Authentication failed';
  if (code === 'ECONNECTION' || code === 'ETIMEDOUT' || code === 'ESOCKET' || code === 'EDNS') {
    const cause = /ECONNREFUSED/.test(String(err?.message)) ? 'java.net.ConnectException: Connection refused'
      : /ENOTFOUND|EAI_AGAIN/.test(String(err?.message)) ? `java.net.UnknownHostException: ${appConfig.mail.host}`
      : 'java.net.SocketTimeoutException: Connect timed out';
    return (
      'Mail server connection failed. Failed messages: org.eclipse.angus.mail.util.MailConnectException: ' +
      `Couldn't connect to host, port: ${appConfig.mail.host}, ${appConfig.mail.port}; timeout 5000;\n` +
      `  nested exception is:\n\t${cause}`
    );
  }
  return 'Failed messages: ' + (messageOf(err) ?? 'null');
}

/** OWASP A07-8: answer (429) once too many wrong `currentPassword` were sent to change the email. */
export const EMAIL_CHANGE_LOCKED_MESSAGE = 'Too many incorrect password attempts, please try again later';

/** OWASP A07-8: "ab***@example.com" (enough for the owner to recognise it, not the whole address). */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at < 1) return '***';
  return email.slice(0, Math.min(2, at)) + '***' + email.slice(at);
}

/** Port of services/user/UserService.java */
@Injectable()
export class UserService {
  /**
   * OWASP A07-8: wrong `currentPassword` on PUT /api/users/me (email change), counted per user id with the login
   * lockout policy (5 failures -> locked 1, 2, 4 ... minutes; in memory, per instance).
   */
  readonly emailChangeAttempts = new LoginAttempts();

  constructor(
    @InjectRepository(User) private readonly userRepository: Repository<User>,
    @InjectRepository(VerificationToken) private readonly tokenRepository: Repository<VerificationToken>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly cloudinary: CloudinaryService,
    private readonly mailService: MailService,
  ) {}

  async changePassword(username: string, request: { oldPassword: string | null; newPassword: string | null }) {
    const user = await this.userRepository.findOne({ where: { username } });
    if (!user) throw new Error('User not found');

    try {
      checkPasswordPolicy(request.newPassword, user, 'newPassword'); // OWASP A07-3
      if (!bcryptMatches(request.oldPassword, user.password)) {
        throw new Error('Old password is incorrect');
      }
    } catch (e) {
      // OWASP A09-1: reason only, never the passwords
      securityLog('USER_PASSWORD_CHANGE_FAILED', { outcome: 'failure', targetUserId: user.id, reason: messageOf(e) });
      throw e;
    }

    // OWASP A07-5 (deviates from Java): revoke every session, refresh token and still-valid access tokens alike,
    // in one atomic UPDATE (token_version + 1) that writes only password / refresh_token_hash / token_version
    try {
      await bumpTokenVersion(this.userRepository, user.id, { password: bcryptEncode(request.newPassword) });
    } catch (e) {
      throw translateSqlError(e, HIBERNATE_SQL.updateUser);
    }
    securityLog('USER_PASSWORD_CHANGED', { outcome: 'success', targetUserId: user.id, sessionsRevoked: true });
  }

  async getUserProfile(id: string): Promise<UserResponse> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) throw new Error('User not found');
    return mapToUserResponse(user);
  }

  /**
   * allowRoleChange: only the admin-only PUT /api/admin/users/{id} may change `role` (OWASP A01-4).
   * currentPassword: OWASP A07-8, for the self-service PUT /api/users/me (allowRoleChange = false) a new email is
   * only accepted with the user's current password (a stolen session alone cannot take the account over through
   * "forgot password" on a new address). The admin route does not ask for the admin's target user password.
   */
  async updateProfile(
    id: string,
    updateData: UpdateProfileDto | AdminUpdateUserDto,
    allowRoleChange = false,
    currentPassword: string | null = null,
  ): Promise<UserResponse> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) throw new Error('User not found');

    const emailChanged =
      updateData.email != null && updateData.email.toLowerCase() !== (user.email ?? '').toLowerCase();
    if (emailChanged && !allowRoleChange) {
      const lockedMs = this.emailChangeAttempts.lockedFor(user.id);
      if (lockedMs > 0) {
        securityLog('USER_EMAIL_CHANGE_FAILED', {
          outcome: 'failure',
          targetUserId: user.id,
          reason: 'locked',
          lockedSec: Math.ceil(lockedMs / 1000),
        });
        throw new AuthException(EMAIL_CHANGE_LOCKED_MESSAGE, 429);
      }
      const reason =
        currentPassword == null || currentPassword.length === 0
          ? 'Current password is required to change the email'
          : !bcryptMatches(currentPassword, user.password)
            ? 'Current password is incorrect'
            : null;
      if (reason != null) {
        // OWASP A09-1: reason only, never the password nor the addresses
        securityLog('USER_EMAIL_CHANGE_FAILED', { outcome: 'failure', targetUserId: user.id, reason });
        if (currentPassword) this.emailChangeAttempts.recordFailure(user.id);
        throw new Error(reason);
      }
      this.emailChangeAttempts.recordSuccess(user.id);
    }

    const previousEmail = user.email;
    if (emailChanged && updateData.email != null) {
      if (await this.userRepository.exists({ where: { email: updateData.email } })) {
        throw new Error('Email already exists in the system');
      }
      user.email = updateData.email;
      user.isVerified = false;
    }

    if (updateData.phoneNumber != null && updateData.phoneNumber !== user.phoneNumber) {
      if (await this.userRepository.exists({ where: { phoneNumber: updateData.phoneNumber } })) {
        throw new Error('Phone number already exists in the system');
      }
      user.phoneNumber = updateData.phoneNumber;
    }

    if (updateData.fullName != null) user.fullName = updateData.fullName;
    if (updateData.address != null) user.address = updateData.address;
    const previousRole = user.role;
    if (allowRoleChange && 'role' in updateData && updateData.role != null) user.role = updateData.role;

    let savedUser: User;
    try {
      savedUser = await this.userRepository.save(user);
    } catch (e) {
      throw translateSqlError(e, HIBERNATE_SQL.updateUser);
    }
    if (emailChanged) {
      securityLog('USER_EMAIL_CHANGED', { outcome: 'success', targetUserId: savedUser.id, byAdmin: allowRoleChange });
      if (previousEmail) void this.notifyEmailChanged(previousEmail, savedUser);
    }
    if (savedUser.role !== previousRole) {
      securityLog('USER_ROLE_CHANGED', { outcome: 'success', targetUserId: savedUser.id, from: previousRole, to: savedUser.role });
    }
    return mapToUserResponse(savedUser);
  }

  /**
   * OWASP A07-8: tells the OLD address that the account email was changed (the owner can react if it was not
   * them). Fire and forget: the update is already saved, a mail failure is only logged (no address, no message).
   */
  async notifyEmailChanged(oldEmail: string, user: User): Promise<void> {
    const html =
      "<div style='font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px'>" +
      '<h2>Email tài khoản đã được thay đổi</h2>' +
      `<p>Xin chào <strong>${escapeHtml(user.fullName || user.username)}</strong>,</p>` +
      `<p>Email của tài khoản <strong>${escapeHtml(user.username)}</strong> vừa được đổi sang ` +
      `<strong>${escapeHtml(maskEmail(user.email ?? ''))}</strong> lúc ${escapeHtml(new Date().toISOString())} (UTC).</p>` +
      '<p>Nếu bạn <strong>không</strong> thực hiện thay đổi này, hãy đổi mật khẩu ngay và liên hệ quản trị viên để ' +
      'khôi phục tài khoản.</p>' +
      "<p style='font-size: 12px; color: #999; text-align: center;'>Đây là email tự động, vui lòng không phản hồi email này.</p>" +
      '</div>';
    try {
      await this.mailService.sendHtml(oldEmail, 'Thông báo thay đổi email - Rạp chiếu phim quốc gia', html);
    } catch (err) {
      const code = (err as { code?: unknown } | null)?.code;
      securityLog('EXTERNAL_SERVICE_ERROR', {
        outcome: 'error',
        service: 'mail',
        purpose: 'email-change-notice',
        targetUserId: user.id,
        code: typeof code === 'string' ? code : null,
      });
    }
  }

  /**
   * OWASP A10-5 (deviates from Java, which destroyed the old image FIRST): upload the new image -> save the user
   * -> only then remove the old image. A failed save removes the new upload; a failed cleanup only leaves garbage.
   * Business errors (unknown user, empty/too large/not an image) are JavaIllegalArgumentException (400).
   */
  async updateAvatar(id: string, file: UploadedPart | null): Promise<UserResponse> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) throw new JavaIllegalArgumentException('User not found');

    if (file == null || file.size === 0) {
      throw new JavaIllegalArgumentException('File is empty');
    }
    if (file.size > appConfig.maxFileSizeBytes) throw new JavaIllegalArgumentException('File is too large');
    if (!isAvatarImage(file.buffer)) throw new JavaIllegalArgumentException('Only JPEG, PNG or WebP images are allowed');

    const oldPublicId = user.avatar != null ? this.extractPublicIdFromUrl(user.avatar) : null;

    const uploadResult = await this.cloudinary.upload(file.buffer, { folder: 'userAvatars' }); // 1. new image
    user.avatar = (uploadResult as any).secure_url ?? null;
    let savedUser: User;
    try {
      savedUser = await this.userRepository.save(user); // 2. save
    } catch (e) {
      await this.cloudinary.destroy(uploadResult.public_id, {}).catch(() => undefined); // undo 1.
      throw translateSqlError(e, HIBERNATE_SQL.updateUser);
    }
    if (oldPublicId != null && oldPublicId !== uploadResult.public_id) {
      // 3. clean up the old image; failure is logged, the request still succeeds
      await this.cloudinary.destroy(oldPublicId, {}).catch((e) =>
        securityLog('EXTERNAL_SERVICE_ERROR', { outcome: 'error', service: 'cloudinary', action: 'destroy', publicId: oldPublicId, error: messageOf(e) }),
      );
    }
    return mapToUserResponse(savedUser);
  }

  private extractPublicIdFromUrl(url: string | null): string | null {
    if (url == null || !url.includes('userAvatars/')) return null;
    const partAfterFolder = url.substring(url.indexOf('userAvatars/'));
    const dot = partAfterFolder.lastIndexOf('.');
    // JAVA-PARITY: substring(0, -1) throws StringIndexOutOfBoundsException -> caught -> null
    if (dot < 0) return null;
    return partAfterFolder.substring(0, dot);
  }

  /** @Transactional: token delete + insert are rolled back when sending the mail fails. */
  async sendVerificationEmail(user: User): Promise<void> {
    await this.dataSource.transaction(async (m) => {
      // deleteByUser: derived delete -> load then remove each
      const tokens = await m.find(VerificationToken, { where: { user: { id: user.id } } });
      if (tokens.length > 0) await m.remove(tokens);

      const tokenStr = randomUUID();
      const verificationToken = VerificationToken.of(tokenStr, user, 3);
      try {
        await m.save(verificationToken);
      } catch (e) {
        throw translateSqlError(e, HIBERNATE_SQL.insertVerificationToken);
      }

      const verifyUrl = appConfig.backendUrl + '/api/admin/users/verify?token=' + tokenStr;

      const displayName = user.fullName != null && javaTrim(user.fullName).length > 0 ? user.fullName : '';

      const htmlContent =
        "<div style='font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; border: 1px solid #ddd; padding: 5px 25px 0px 25px; border-radius: 10px;'>" +
        "<h3 style='color: #e50914; text-align: center;'>XÁC THỰC TÀI KHOẢN</h3>" +
        // OWASP A05-2: user-controlled values are HTML-escaped (text and attribute)
        '<p>Xin chào <strong>' + escapeHtml(displayName) + '</strong>,</p>' +
        "<p style='text-align: justify;'>Cảm ơn bạn đã đăng ký tài khoản tại <strong>Rạp chiếu phim quốc gia</strong>. Vui lòng nhấn vào nút bên dưới để hoàn tất quá trình xác thực tài khoản của bạn:</p>" +
        "<div style='text-align: center; margin: 30px 0;'>" +
        "<a href='" + escapeHtml(verifyUrl) + "' style='background-color: #1e90ff; color: white; padding: 12px 25px; text-decoration: none; font-weight: bold; border-radius: 5px; display: inline-block;'>Xác thực ngay</a>" +
        '</div>' +
        "<p style='color: #666; font-size: 13px; text-align: justify'>Lưu ý: Liên kết này sẽ hết hạn sau <strong>3 phút</strong>. Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email.</p>" +
        "<hr style='border: 0; border-top: 1px solid #eee;'>" +
        "<p style='font-size: 12px; color: #999; text-align: center;'>Đây là email tự động, vui lòng không phản hồi email này.</p>" +
        '</div>';

      try {
        await this.mailService.sendHtml(user.email, 'Xác thực tài khoản - Rạp chiếu phim quốc gia', htmlContent);
      } catch (err) {
        // JAVA-PARITY: mailSender.send() throws MailException (unchecked), not the caught MessagingException,
        // so the "Error when send verification email: " prefix is never used for send failures.
        throw new Error(mailExceptionMessage(err));
      }
    });
  }

  async getAllUsersPaged(
    page: number,
    size: number,
    fullName: string | null,
    email: string | null,
    phoneNumber: string | null,
  ): Promise<Page<UserResponse>> {
    if (page < 1) throw new JavaIllegalArgumentException('Page number must be at least 1');
    if (size <= 0) throw new JavaIllegalArgumentException('Page size must be greater than 0');

    const nameFilter = fullName != null && javaTrim(fullName).length > 0 ? javaTrim(fullName) : null;
    const emailFilter = email != null && javaTrim(email).length > 0 ? javaTrim(email) : null;
    const phoneFilter = phoneNumber != null && javaTrim(phoneNumber).length > 0 ? javaTrim(phoneNumber) : null;

    try {
      const pr = PageRequest.of(page - 1, size);
      const where =
        // OWASP A05-3 (deviates from Java): '%', '_' and '\' in the filters are matched literally
        `(CAST($1 AS varchar) IS NULL OR LOWER(u.full_name) LIKE LOWER(CAST($1 AS varchar)) ${LIKE_ESCAPE}) AND ` +
        `(CAST($2 AS varchar) IS NULL OR LOWER(u.email) LIKE LOWER(CAST($2 AS varchar)) ${LIKE_ESCAPE}) AND ` +
        `(CAST($3 AS varchar) IS NULL OR u.phone_number LIKE CAST($3 AS varchar) ${LIKE_ESCAPE})`;
      const params = [nameFilter, emailFilter, phoneFilter].map(likeContainingOrNull);
      const rows: { id: string }[] = await this.userRepository.query(
        `SELECT u.id FROM users u WHERE ${where} ORDER BY u.created_at DESC OFFSET $4 ROWS FETCH FIRST $5 ROWS ONLY`,
        [...params, offsetOf(pr), size],
      );
      const ids = rows.map((r) => r.id);
      const loaded = ids.length ? await this.userRepository.find({ where: { id: In(ids) } }) : [];
      const byId = new Map(loaded.map((u) => [u.id, u]));
      const users = ids.map((i) => byId.get(i)!).filter(Boolean);

      const userPage = await springPage(users, pr, async () => {
        const [{ count }] = await this.userRepository.query(`SELECT count(u.id) AS count FROM users u WHERE ${where}`, params);
        return Number(count);
      });
      return userPage.map(mapToUserResponse);
    } catch (e) {
      throw wrapError('Database error while filtering users: ', e);
    }
  }
}

