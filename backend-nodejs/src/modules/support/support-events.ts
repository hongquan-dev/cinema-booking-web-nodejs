import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { EventEmitter } from 'events';
import type { Response } from 'express';
import type { SupportMessageView } from './support.service';

/*
 * Server-Sent Events of the customer care chat: every open chat / admin screen holds one GET request whose response
 * never ends, and the server writes each new message to it. Sending still goes through the normal POST routes.
 *
 * The bus lives in this process (one backend container). With several instances it would have to go through
 * PostgreSQL LISTEN/NOTIFY or Redis.
 */

export type SupportEvent =
  | { type: 'message'; data: { conversationId: string; message: SupportMessageView } }
  /** one side has read the conversation: the unread counters of that side's other screens are out of date */
  | { type: 'read'; data: { conversationId: string } };

/** A comment line keeps the connection alive: Nginx closes a response that stays silent for 60s. */
export const HEARTBEAT_MS = 25_000;
/**
 * The token is only checked when the stream opens, so a stream is ended after this time and the browser reconnects
 * with a fresh token. This bounds how long a revoked session can keep listening.
 */
export const MAX_STREAM_MS = 10 * 60_000;
/** Open streams per account (tabs, devices); beyond it the oldest one is closed. */
export const MAX_STREAMS_PER_USER = 10;

const ADMIN_CHANNEL = 'admins';
const userChannel = (userId: string) => `user:${userId}`;

export const formatSseEvent = (event: SupportEvent) => `event: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`;

@Injectable()
export class SupportEvents implements OnModuleDestroy {
  private readonly bus = new EventEmitter().setMaxListeners(0);
  /** functions closing the open streams of an account, oldest first */
  private readonly streams = new Map<string, Set<() => void>>();

  /** Sends an event to the open chats of one customer. */
  toCustomer(customerId: string, event: SupportEvent) {
    this.bus.emit(userChannel(customerId), event);
  }

  /** Sends an event to every open admin screen. */
  toAdmins(event: SupportEvent) {
    this.bus.emit(ADMIN_CHANNEL, event);
  }

  openCustomerStream(userId: string, res: Response) {
    this.open(userChannel(userId), userId, res);
  }

  openAdminStream(adminId: string, res: Response) {
    this.open(ADMIN_CHANNEL, adminId, res);
  }

  /** Open responses would otherwise keep the HTTP server from closing on SIGTERM. */
  onModuleDestroy() {
    for (const closers of [...this.streams.values()]) for (const close of [...closers]) close();
  }

  private open(channel: string, accountId: string, res: Response) {
    let own = this.streams.get(accountId);
    if (!own) this.streams.set(accountId, (own = new Set()));
    if (own.size >= MAX_STREAMS_PER_USER) [...own][0]();

    const closers = own;
    const send = (event: SupportEvent) => res.write(formatSseEvent(event));
    const heartbeat = setInterval(() => res.write(': ping\n\n'), HEARTBEAT_MS);
    const lifetime = setTimeout(() => close(), MAX_STREAM_MS);
    const close = () => {
      if (!closers.delete(close)) return; // already closed
      if (closers.size === 0) this.streams.delete(accountId);
      clearInterval(heartbeat);
      clearTimeout(lifetime);
      this.bus.off(channel, send);
      res.end();
    };
    closers.add(close);
    this.bus.on(channel, send);
    res.on('close', close); // browser gone

    // Subscribed before the headers are sent: once the browser sees the stream open, loading the messages with a
    // normal GET cannot miss any.
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-Accel-Buffering', 'no'); // Nginx: pass every event on immediately
    res.write(': connected\n\n');
  }
}
