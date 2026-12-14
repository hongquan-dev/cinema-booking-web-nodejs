import { Body, Controller, Get, Param, Post, Put, Query, Req, Res, UploadedFiles, UseInterceptors } from '@nestjs/common';
import type { Request, Response } from 'express';
import { CurrentUser } from '../../auth/current-user.decorator';
import { IntPipe, UuidPipe } from '../../common/pipes';
import type { User } from '../../entities/user.entity';
import { JsonBody } from '../account/common/jackson';
import { SupportEvents } from './support-events';
import { lastMessageIdOf, sendImage, supportImageInterceptor, supportResponse, uploadedImage } from './support.controller';
import { SupportService } from './support.service';

/**
 * NOT IN JAVA: the staff's side of the customer care chat. ROLE_ADMIN is enforced by SecurityMiddleware
 * (/api/admin/**). Replies are recorded by AuditInterceptor without their text.
 *   GET  /api/admin/support/unread                                  -> 200 {unreadConversations}
 *   GET  /api/admin/support/conversations?limit=                    -> 200 {conversations, hasMore}
 *   GET  /api/admin/support/conversations/{id}/messages?before={id} -> 200 {messages (oldest first), hasMore}
 *   POST /api/admin/support/conversations/{id}/messages {content}   -> 201 {message}
 *   POST /api/admin/support/conversations/{id}/images (multipart)   -> 201 {message} (file, optional content)
 *   GET  /api/admin/support/images/{message id}                     -> 200 the picture
 *   PUT  /api/admin/support/conversations/{id}/read {lastMessageId} -> 200
 *   GET  /api/admin/support/stream                                  -> text/event-stream (see SupportEvents)
 */
@Controller('api/admin/support')
export class AdminSupportController {
  constructor(
    private readonly supportService: SupportService,
    private readonly events: SupportEvents,
  ) {}

  @Get('unread')
  unread() {
    return supportResponse(async () => ({ unreadConversations: await this.supportService.unreadConversations() }));
  }

  @Get('conversations')
  conversations(@Query('limit', new IntPipe(50)) limit: number) {
    return supportResponse(() => this.supportService.conversations(limit));
  }

  @Get('conversations/:id/messages')
  messages(@Param('id', new UuidPipe()) id: string, @Query('before', new IntPipe(undefined, false)) before: number | null) {
    return supportResponse(() => this.supportService.adminMessages(id, before));
  }

  @Post('conversations/:id/messages')
  send(@Param('id', new UuidPipe()) id: string, @CurrentUser() admin: User, @JsonBody() body: Record<string, unknown>) {
    return supportResponse(async () => ({ message: await this.supportService.sendAsAdmin(admin, id, body.content) }), 201);
  }

  @Post('conversations/:id/images')
  @UseInterceptors(supportImageInterceptor())
  sendImage(
    @Param('id', new UuidPipe()) id: string,
    @CurrentUser() admin: User,
    @Req() req: Request,
    @UploadedFiles() files: Express.Multer.File[] | undefined,
    @Body() body: Record<string, unknown> | undefined,
  ) {
    const image = uploadedImage(req, files);
    return supportResponse(async () => ({ message: await this.supportService.sendAsAdmin(admin, id, body?.content, image) }), 201);
  }

  @Get('images/:messageId')
  image(@Param('messageId', new IntPipe()) messageId: number, @Res() res: Response) {
    return sendImage(res, () => this.supportService.adminImage(messageId));
  }

  @Put('conversations/:id/read')
  markRead(@Param('id', new UuidPipe()) id: string, @JsonBody() body: Record<string, unknown>) {
    const lastMessageId = lastMessageIdOf(body);
    return supportResponse(async () => {
      await this.supportService.markReadByAdmin(id, lastMessageId);
      return { message: 'Marked as read' };
    });
  }

  @Get('stream')
  stream(@CurrentUser() admin: User, @Res() res: Response) {
    this.events.openAdminStream(admin.id, res);
  }
}
