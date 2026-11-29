import { Server as SocketIOServer } from 'socket.io';
import type { Logger } from 'pino';
import { roomHandlers } from './roomHandlers.js';
import { chatHandlers } from './chatHandlers.js';
import { videoHandlers } from './videoHandlers.js';
import { reactionHandlers } from './reactionHandlers.js';
import { featureHandlers } from './featureHandlers.js';
import jsonwebtoken from 'jsonwebtoken';
import { SOCKET_EVENTS } from '@vibetogether/shared';

const { verify } = jsonwebtoken;

const AUTH_SECRET = process.env.AUTH_SECRET || 'dev-auth-secret';
const GUEST_TOKEN_SECRET = process.env.GUEST_TOKEN_SECRET || 'dev-guest-secret';

interface SocketUser {
  id: string;
  displayName: string;
  isGuest: boolean;
}

export function setupSocketHandlers(io: SocketIOServer, logger: Logger) {
  // Authentication middleware
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) {
      return next(new Error('Authentication required'));
    }

    let payload: any = null;
    try {
      payload = verify(token, AUTH_SECRET);
    } catch {
      try {
        payload = verify(token, GUEST_TOKEN_SECRET);
      } catch {
        return next(new Error('Invalid token'));
      }
    }

    (socket as any).user = {
      id: payload.sub || payload.id,
      displayName: payload.name || payload.displayName || 'Anonymous',
      isGuest: payload.isGuest || false,
    } satisfies SocketUser;
    next();
  });

  io.on('connection', (socket) => {
    const user = (socket as any).user as SocketUser;
    logger.info({ socketId: socket.id, userId: user.id }, 'Socket connected');

    // Clock sync
    socket.on(SOCKET_EVENTS.CLOCK_PING, (data: { t0: number }) => {
      socket.emit(SOCKET_EVENTS.CLOCK_PONG, { t0: data.t0, ts: Date.now() });
    });

    // Register handlers
    roomHandlers(io, socket, user, logger);
    chatHandlers(io, socket, user, logger);
    videoHandlers(io, socket, user, logger);
    reactionHandlers(io, socket, user, logger);
    featureHandlers(io, socket, user, logger);

    socket.on('disconnect', (reason) => {
      logger.info({ socketId: socket.id, userId: user.id, reason }, 'Socket disconnected');
    });
  });
}

export type { SocketUser };
