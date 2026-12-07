import { Controller, Get, Param, Post, Put, Query, Req, Res, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { AnyFilesInterceptor } from '@nestjs/platform-express';
import { InjectRepository } from '@nestjs/typeorm';
import type { Request, Response } from 'express';
import { Repository } from 'typeorm';
import { CurrentUser } from '../../../auth/current-user.decorator';
import { clientMessage, SpringHttpError } from '../../../common/errors';
import { escapeHtml } from '../../../common/html';
import { avatarUploadOptions, VERIFY_PAGE_CSP } from '../../../common/http-security';
import { IntPipe, OptionalPipe, StringPipe, UuidPipe } from '../../../common/pipes';
import { ResponseEntity } from '../../../common/response-entity';
import { validateBody } from '../../../common/validation';
import { appConfig } from '../../../config';
import { User } from '../../../entities/user.entity';
import { VerificationToken } from '../../../entities/verification-token.entity';
import { isBefore, nowLocalDateTime } from '../../../common/local-date-time';
import { JsonBody, jString } from '../common/jackson';
import { isIllegalArgument, javaMessageOf, javaTrim } from '../common/java-compat';
import { ADMIN_UPDATE_USER_SCHEMA, AdminUpdateUserDto } from './dto/update-profile.dto';
import { UploadedPart, UserService } from './user.service';

const CENTER_TEXT_HTML =
  '<!DOCTYPE html>' +
  '<html>' +
  '<head>' +
  "<meta charset='UTF-8'>" +
  '<style>' +
  'body { ' +
  'margin: 0; ' +
  'display: flex; ' +
  'justify-content: center; ' +
  'align-items: center; ' +
  'height: 100vh; ' +
  'font-family: Arial, sans-serif; ' +
  'background-color: #f8f9fa; ' +
  '}' +
  'p { ' +
  'font-size: 24px; ' +
  'font-weight: bold; ' +
  'color: #333; ' +
  'text-align: center; ' +
  'line-height: 1.5; ' +
  'white-space: pre-line; ' +
  'padding: 20px; ' +
  '}' +
  '</style>' +
  '</head>' +
  '<body>' +
  '<p>%s</p>' +
  '</body>' +
  '</html>';

/** ResponseEntity...contentType(MediaType.TEXT_HTML).body(html) (StringHttpMessageConverter adds the charset). */
function sendHtml(res: Response, status: number, html: string) {
  // OWASP A02-1: the page only needs its inline <style>; scripts stay blocked (defense in depth, fullName is escaped)
  res.setHeader('Content-Security-Policy', VERIFY_PAGE_CSP);
  // OWASP A02/A04 (NOT IN JAVA): the URL carries the (single-use, expiring) verification token: never sent as
  // Referer to another site and never stored by browser / proxy caches. GET kept so e-mailed links still work.
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  res.status(status).type('text/html;charset=UTF-8').send(html);
}

/** Port of controllers/user/UserController.java */
@Controller('api/admin/users')
export class UserController {
  constructor(
    private readonly userService: UserService,
    @InjectRepository(VerificationToken) private readonly tokenRepository: Repository<VerificationToken>,
    @InjectRepository(User) private readonly userRepository: Repository<User>,
  ) {}

  /** JAVA-PARITY: {id} is parsed but ignored; the password of the AUTHENTICATED user is changed. */
  @Post('change-password/:id')
  async changePassword(
    @Param('id', new UuidPipe()) _id: string,
    @JsonBody() body: Record<string, unknown>,
    @CurrentUser() principal: User | null,
  ) {
    const request = { oldPassword: null as string | null, newPassword: null as string | null };
    for (const [k, v] of Object.entries(body)) {
      if (k === 'oldPassword') request.oldPassword = jString(v);
      else if (k === 'newPassword') request.newPassword = jString(v);
    }
    try {
      const username = principal!.username;
      await this.userService.changePassword(username, request);
      return ResponseEntity.ok({ message: 'Password changed successfully' });
    } catch (e) {
      return ResponseEntity.badRequest({ message: clientMessage(e, javaMessageOf) });
    }
  }

  /** Public route (SecurityConfig permitAll). Declared before ':id' so the literal path wins, like Spring. */
  @Get('verify')
  async verifyUser(@Query('token', new StringPipe(true)) token: string, @Res() res: Response) {
    const tokenOptional = await this.tokenRepository.findOne({ where: { token } });

    if (!tokenOptional) {
      const msg = 'Đã xảy ra lỗi!\nHãy kiểm tra tình trạng xác thực và quay lại sau ít phút!';
      return sendHtml(res, 400, CENTER_TEXT_HTML.replace('%s', escapeHtml(msg)));
    }

    const verificationToken = tokenOptional;

    if (isBefore(verificationToken.expiryDate!, nowLocalDateTime())) {
      const msg = 'Liên kết xác thực đã hết hạn!\nVui lòng yêu cầu gửi lại mã mới.';
      return sendHtml(res, 400, CENTER_TEXT_HTML.replace('%s', escapeHtml(msg)));
    }

    const user = verificationToken.user;
    user.isVerified = true;
    // OWASP A10-6: verifying the user and consuming the token succeed or fail together
    await this.userRepository.manager.transaction(async (m) => {
      await m.save(user);
      await m.remove(verificationToken);
    });

    const displayName = user.fullName != null && javaTrim(user.fullName).length > 0 ? user.fullName : 'Khách hàng';

    const successHtml =
      '<!DOCTYPE html>' +
      '<html>' +
      '<head>' +
      "<meta charset='UTF-8'>" +
      "<meta name='viewport' content='width=device-width, initial-scale=1.0'>" +
      '<style>' +
      "body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8f9fa; display: flex; justify-content: center; align-items: center; height: 100vh; margin: 0; }" +
      '.card { background: white; padding: 50px; border-radius: 16px; box-shadow: 0 10px 30px rgba(0,0,0,0.05); text-align: center; max-width: 450px; width: 90%; }' +
      '.icon { font-size: 70px; color: #2ecc71; margin-bottom: 20px; }' +
      'h1 { color: #2d3436; margin-bottom: 15px; font-size: 26px; }' +
      'p { color: #636e72; line-height: 1.6; font-size: 17px; margin: 0; }' +
      '</style>' +
      '</head>' +
      '<body>' +
      "<div class='card'>" +
      "<div class='icon'>✓</div>" +
      '<h1>Xác thực thành công</h1>' +
      // OWASP A05-1 (deviates from Java, which inserted fullName unescaped): user input is HTML-escaped
      '<p>Xin chào <strong>' + escapeHtml(displayName) + '</strong>, tài khoản của bạn tại <b>Rạp chiếu phim quốc gia</b> đã được kích hoạt thành công.</p>' +
      '</div>' +
      '</body>' +
      '</html>';

    return sendHtml(res, 200, successHtml);
  }

  @Get(':id')
  async getUserById(@Param('id', new UuidPipe()) id: string) {
    try {
      const userResponse = await this.userService.getUserProfile(id);
      return ResponseEntity.ok({ data: userResponse, message: 'Fetch user information successfully' });
    } catch (e) {
      return ResponseEntity.badRequest({ message: clientMessage(e) });
    }
  }

  @Put(':id')
  async updateProfile(@Param('id', new UuidPipe()) id: string, @JsonBody() body: Record<string, unknown>) {
    try {
      // Whitelist DTO (OWASP A05-4/A08-7): invalid data -> 400 {message}.
      // Route is ROLE_ADMIN-only (SecurityMiddleware), so the role may be changed here.
      const updateRequest = validateBody<AdminUpdateUserDto>(body, ADMIN_UPDATE_USER_SCHEMA);
      const updatedUser = await this.userService.updateProfile(id, updateRequest, true);
      // JAVA-PARITY: the controller builds {data, message} but returns the bare UserResponse.
      return ResponseEntity.ok(updatedUser);
    } catch (e) {
      return ResponseEntity.badRequest({ message: clientMessage(e) });
    }
  }

  @Put(':id/avatar')
  @UseInterceptors(AnyFilesInterceptor(avatarUploadOptions(appConfig.maxFileSizeBytes)))
  async updateAvatar(
    @Param('id', new UuidPipe()) id: string,
    @Req() req: Request,
    @UploadedFiles() files: Express.Multer.File[] | undefined,
  ) {
    // consumes = multipart/form-data (415 otherwise); @RequestPart("file") is required (400 otherwise)
    if (!req.is('multipart/form-data')) throw new SpringHttpError(415);
    const file = (files ?? []).find((f) => f.fieldname === 'file');
    if (!file) throw new SpringHttpError(400);

    try {
      const part: UploadedPart = { buffer: file.buffer, size: file.size };
      const updatedUser = await this.userService.updateAvatar(id, part);
      return ResponseEntity.ok({ data: updatedUser, message: 'Avatar updated successfully' });
    } catch (e) {
      // OWASP A10-11: only business errors are shown; Cloudinary/DB failures -> 500 generic (SpringErrorFilter)
      if (isIllegalArgument(e)) return ResponseEntity.badRequest({ message: 'Update avatar failed: ' + clientMessage(e, javaMessageOf) });
      throw e;
    }
  }

  @Post(':id/send-verification')
  async requestVerification(@Param('id', new UuidPipe()) id: string) {
    try {
      const user = await this.userRepository.findOne({ where: { id } });
      if (!user) throw new Error('User not found');

      if (user.isVerified) {
        return ResponseEntity.ok({ message: 'Your account has already been verified' });
      }

      await this.userService.sendVerificationEmail(user);

      return ResponseEntity.ok({ message: 'Verification link has been sent to your email' });
    } catch (e) {
      return ResponseEntity.badRequest({ message: 'Failed to send email: ' + clientMessage(e) });
    }
  }

  @Get()
  async getAllUsers(
    @Query('page', new IntPipe(1)) page: number,
    @Query('size', new IntPipe(10)) size: number,
    @Query('fullName', new OptionalPipe()) fullName: string | null,
    @Query('email', new OptionalPipe()) email: string | null,
    @Query('phoneNumber', new OptionalPipe()) phoneNumber: string | null,
  ) {
    const response: Record<string, unknown> = {};
    try {
      const userPage = await this.userService.getAllUsersPaged(page, size, fullName, email, phoneNumber);

      response.message = userPage.isEmpty() ? 'No users found with the provided filters' : 'Fetched users successfully';
      response.users = userPage.getContent();
      response.currentPage = userPage.getNumber() + 1;
      response.totalItems = userPage.getTotalElements();
      response.totalPages = userPage.getTotalPages();
      response.pageSize = userPage.getSize();

      return ResponseEntity.ok(response);
    } catch (e) {
      if (isIllegalArgument(e)) {
        response.message = 'Invalid parameters: ' + clientMessage(e, javaMessageOf);
        return ResponseEntity.status(400, response);
      }
      response.message = 'Could not fetch user list: ' + clientMessage(e);
      return ResponseEntity.status(500, response);
    }
  }
}
