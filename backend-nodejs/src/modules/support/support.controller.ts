import { Body, Controller, Get, Param, Post, Put, Query, Req, Res, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { AnyFilesInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { CurrentUser } from '../../auth/current-user.decorator';
import { SpringHttpError } from '../../common/errors';
import { avatarUploadOptions } from '../../common/http-security';
import { IntPipe } from '../../common/pipes';
import { ResponseEntity } from '../../common/response-entity';
import { appConfig } from '../../config';
import type { User } from '../../entities/user.entity';
import { JsonBody } from '../account/common/jackson';
import { SupportEvents } from './support-events';
import { SupportError, SupportService } from './support.service';

/** Runs a handler; a SupportError becomes its status + {message, code}. */
export async function supportResponse(handler: () => Promise<unknown>, successStatus = 200) {
  try {
    return ResponseEntity.status(successStatus, await handler());
  } catch (e) {
    if (e instanceof SupportError) return ResponseEntity.status(e.status, { message: e.message, code: e.code });
    throw e;
  }
}

/** multipart/form-data with one picture in "file" (MAX_FILE_SIZE_MB) and an optional text in "content". */
export const supportImageInterceptor = () => AnyFilesInterceptor(avatarUploadOptions(appConfig.maxFileSizeBytes));

/** The uploaded picture; its content is checked by SupportService. */
export function uploadedImage(req: Request, files: Express.Multer.File[] | undefined): Buffer {
  if (!req.is('multipart/form-data')) throw new SpringHttpError(415);
  const file = (files ?? []).find((f) => f.fieldname === 'file');
  if (!file) throw new SpringHttpError(400);
  return file.buffer;
}

/** Sends a private picture, or the error of supportResponse. */
export async function sendImage(res: Response, load: () => Promise<{ bytes: Buffer; contentType: string }>) {
  try {
    const { bytes, contentType } = await load();
    res.setHeader('Content-Type', contentType);
    // kept by this browser only, and only for the same access token: another account logging in on a shared computer
    // has to go through the access check
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.vary('Authorization');
    res.send(bytes);
  } catch (e) {
    if (!(e instanceof SupportError)) throw e;
    res.status(e.status).json({ message: e.message, code: e.code });
  }
}

/** `lastMessageId` of the two "mark as read" routes. */
export function lastMessageIdOf(body: Record<string, unknown>): number {
  const id = body.lastMessageId;
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1) throw new SpringHttpError(400);
  return id;
}

/**
 * NOT IN JAVA: the customer's side of the customer care chat. Login required (SecurityMiddleware); the conversation
 * is always the one of the authenticated user, no id is accepted from the client.
 *   GET  /api/support/summary                  -> 200 {hasConversation, unreadCount}
 *   GET  /api/support/messages?before={id}     -> 200 {messages (oldest first), hasMore}
 *   POST /api/support/messages {content}       -> 201 {message}
 *   POST /api/support/images (multipart)       -> 201 {message} (file, optional content)
 *   GET  /api/support/images/{message id}      -> 200 the picture
 *   PUT  /api/support/read {lastMessageId}     -> 200
 *   GET  /api/support/stream                   -> text/event-stream (see SupportEvents)
 * Errors: {message, code} with code SUPPORT_*.
 */
@Controller('api/support')
export class SupportController {
  constructor(
    private readonly supportService: SupportService,
    private readonly events: SupportEvents,
  ) {}

  @Get('summary')
  summary(@CurrentUser() me: User) {
    return supportResponse(() => this.supportService.customerSummary(me));
  }

  @Get('messages')
  messages(@CurrentUser() me: User, @Query('before', new IntPipe(undefined, false)) before: number | null) {
    return supportResponse(() => this.supportService.customerMessages(me, before));
  }

  @Post('messages')
  send(@CurrentUser() me: User, @JsonBody() body: Record<string, unknown>) {
    return supportResponse(async () => ({ message: await this.supportService.sendAsCustomer(me, body.content) }), 201);
  }

  @Post('images')
  @UseInterceptors(supportImageInterceptor())
  sendImage(
    @CurrentUser() me: User,
    @Req() req: Request,
    @UploadedFiles() files: Express.Multer.File[] | undefined,
    @Body() body: Record<string, unknown> | undefined,
  ) {
    const image = uploadedImage(req, files);
    return supportResponse(async () => ({ message: await this.supportService.sendAsCustomer(me, body?.content, image) }), 201);
  }

  @Get('images/:messageId')
  image(@CurrentUser() me: User, @Param('messageId', new IntPipe()) messageId: number, @Res() res: Response) {
    return sendImage(res, () => this.supportService.customerImage(me, messageId));
  }

  @Put('read')
  markRead(@CurrentUser() me: User, @JsonBody() body: Record<string, unknown>) {
    const lastMessageId = lastMessageIdOf(body);
    return supportResponse(async () => {
      await this.supportService.markReadByCustomer(me, lastMessageId);
      return { message: 'Marked as read' };
    });
  }

  @Get('stream')
  stream(@CurrentUser() me: User, @Res() res: Response) {
    this.events.openCustomerStream(me.id, res);
  }
}
