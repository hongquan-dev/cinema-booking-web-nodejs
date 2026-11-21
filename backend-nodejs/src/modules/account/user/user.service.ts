import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { DataSource, In, Repository } from 'typeorm';
import { CloudinaryService } from '../../../common/cloudinary.service';
import { messageOf } from '../../../common/errors';
import { MailService } from '../../../common/mail.service';
import { Page, PageRequest } from '../../../common/page';
import { appConfig } from '../../../config';
import { User } from '../../../entities/user.entity';
import { VerificationToken } from '../../../entities/verification-token.entity';
import { bcryptEncode, bcryptMatches, JavaIllegalArgumentException, javaTrim } from '../common/java-compat';
import { HIBERNATE_SQL, offsetOf, springPage, translateSqlError } from '../common/spring-data';
import type { UserBody } from '../common/user-body';
import { mapToUserResponse, UserResponse } from './dto/user-response';

/** Uploaded part (multer file) - MultipartFile */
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

/** Port of services/user/UserService.java */
@Injectable()
export class UserService {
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

    if (!bcryptMatches(request.oldPassword, user.password)) {
      throw new Error('Old password is incorrect');
    }

    user.password = bcryptEncode(request.newPassword);
    try {
      await this.userRepository.save(user);
    } catch (e) {
      throw translateSqlError(e, HIBERNATE_SQL.updateUser);
    }
  }

  async getUserProfile(id: string): Promise<UserResponse> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) throw new Error('User not found');
    return mapToUserResponse(user);
  }

  async updateProfile(id: string, updateData: UserBody): Promise<UserResponse> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) throw new Error('User not found');

    if (updateData.email != null && updateData.email.toLowerCase() !== (user.email ?? '').toLowerCase()) {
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
    // JAVA-PARITY: any authenticated user can change any user's role through this endpoint.
    if (updateData.role != null) user.role = updateData.role;

    let savedUser: User;
    try {
      savedUser = await this.userRepository.save(user);
    } catch (e) {
      throw translateSqlError(e, HIBERNATE_SQL.updateUser);
    }
    return mapToUserResponse(savedUser);
  }

  /** @Transactional(rollbackFor = Exception.class) - a single write at the end, nothing to roll back. */
  async updateAvatar(id: string, file: UploadedPart | null): Promise<UserResponse> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) throw new Error('User not found');

    if (file == null || file.size === 0) {
      throw new Error('File is empty');
    }

    if (user.avatar != null) {
      const publicId = this.extractPublicIdFromUrl(user.avatar);
      if (publicId != null) {
        await this.cloudinary.destroy(publicId, {});
      }
    }

    const uploadResult = await this.cloudinary.upload(file.buffer, { folder: 'userAvatars' });
    const imageUrl = (uploadResult as any).secure_url ?? null;

    user.avatar = imageUrl;
    let savedUser: User;
    try {
      savedUser = await this.userRepository.save(user);
    } catch (e) {
      throw translateSqlError(e, HIBERNATE_SQL.updateUser);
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
        '<p>Xin chào <strong>' + displayName + '</strong>,</p>' +
        "<p style='text-align: justify;'>Cảm ơn bạn đã đăng ký tài khoản tại <strong>Rạp chiếu phim quốc gia</strong>. Vui lòng nhấn vào nút bên dưới để hoàn tất quá trình xác thực tài khoản của bạn:</p>" +
        "<div style='text-align: center; margin: 30px 0;'>" +
        "<a href='" + verifyUrl + "' style='background-color: #1e90ff; color: white; padding: 12px 25px; text-decoration: none; font-weight: bold; border-radius: 5px; display: inline-block;'>Xác thực ngay</a>" +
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
        "(CAST($1 AS varchar) IS NULL OR LOWER(u.full_name) LIKE LOWER(('%' || CAST($1 AS varchar) || '%'))) AND " +
        "(CAST($2 AS varchar) IS NULL OR LOWER(u.email) LIKE LOWER(('%' || CAST($2 AS varchar) || '%'))) AND " +
        "(CAST($3 AS varchar) IS NULL OR u.phone_number LIKE ('%' || CAST($3 AS varchar) || '%'))";
      const params = [nameFilter, emailFilter, phoneFilter];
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
      throw new Error('Database error while filtering users: ' + messageOf(e));
    }
  }
}

