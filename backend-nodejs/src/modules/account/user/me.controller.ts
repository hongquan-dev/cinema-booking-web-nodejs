import { Controller, Get, Post, Put, Req, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { AnyFilesInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { CurrentUser } from '../../../auth/current-user.decorator';
import { messageOf, SpringHttpError } from '../../../common/errors';
import { avatarUploadOptions } from '../../../common/http-security';
import { ResponseEntity } from '../../../common/response-entity';
import { validateBody } from '../../../common/validation';
import { appConfig } from '../../../config';
import { User } from '../../../entities/user.entity';
import { JsonBody, jString } from '../common/jackson';
import { isIllegalArgument, javaMessageOf } from '../common/java-compat';
import { UPDATE_PROFILE_SCHEMA, UpdateProfileDto } from './dto/update-profile.dto';
import { UploadedPart, UserService } from './user.service';

/**
 * OWASP A01-5/A01-11: "my profile" API for any authenticated user (no Java counterpart).
 * The user is always taken from the token (SecurityMiddleware sets req.user; the route is not public),
 * never from the URL/body. Response shapes match the /api/admin/users/{id} equivalents.
 */
@Controller('api/users/me')
export class MeController {
  constructor(private readonly userService: UserService) {}

  @Get()
  async getMe(@CurrentUser() me: User) {
    try {
      const userResponse = await this.userService.getUserProfile(me.id);
      return ResponseEntity.ok({ data: userResponse, message: 'Fetch user information successfully' });
    } catch (e) {
      return ResponseEntity.badRequest({ message: messageOf(e) });
    }
  }

  /** Whitelist DTO (OWASP A05-4/A08-7): role, id, password, ... are dropped; invalid data -> 400 {message}. */
  @Put()
  async updateMe(@CurrentUser() me: User, @JsonBody() body: Record<string, unknown>) {
    try {
      const updateRequest = validateBody<UpdateProfileDto>(body, UPDATE_PROFILE_SCHEMA);
      const updatedUser = await this.userService.updateProfile(me.id, updateRequest);
      return ResponseEntity.ok(updatedUser);
    } catch (e) {
      return ResponseEntity.badRequest({ message: messageOf(e) });
    }
  }

  @Put('avatar')
  @UseInterceptors(AnyFilesInterceptor(avatarUploadOptions(appConfig.maxFileSizeBytes)))
  async updateMyAvatar(
    @CurrentUser() me: User,
    @Req() req: Request,
    @UploadedFiles() files: Express.Multer.File[] | undefined,
  ) {
    if (!req.is('multipart/form-data')) throw new SpringHttpError(415);
    const file = (files ?? []).find((f) => f.fieldname === 'file');
    if (!file) throw new SpringHttpError(400);

    try {
      const part: UploadedPart = { buffer: file.buffer, size: file.size };
      const updatedUser = await this.userService.updateAvatar(me.id, part);
      return ResponseEntity.ok({ data: updatedUser, message: 'Avatar updated successfully' });
    } catch (e) {
      // OWASP A10-11: only business errors are shown; Cloudinary/DB failures -> 500 generic (SpringErrorFilter)
      if (isIllegalArgument(e)) return ResponseEntity.badRequest({ message: 'Update avatar failed: ' + javaMessageOf(e) });
      throw e;
    }
  }

  @Post('change-password')
  async changeMyPassword(@CurrentUser() me: User, @JsonBody() body: Record<string, unknown>) {
    const request = { oldPassword: null as string | null, newPassword: null as string | null };
    for (const [k, v] of Object.entries(body)) {
      if (k === 'oldPassword') request.oldPassword = jString(v);
      else if (k === 'newPassword') request.newPassword = jString(v);
    }
    try {
      await this.userService.changePassword(me.username, request);
      return ResponseEntity.ok({ message: 'Password changed successfully' });
    } catch (e) {
      return ResponseEntity.badRequest({ message: javaMessageOf(e) });
    }
  }

  @Post('send-verification')
  async requestMyVerification(@CurrentUser() me: User) {
    try {
      if (me.isVerified) {
        return ResponseEntity.ok({ message: 'Your account has already been verified' });
      }
      await this.userService.sendVerificationEmail(me);
      return ResponseEntity.ok({ message: 'Verification link has been sent to your email' });
    } catch (e) {
      return ResponseEntity.badRequest({ message: 'Failed to send email: ' + messageOf(e) });
    }
  }
}
