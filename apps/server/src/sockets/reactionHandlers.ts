import { Server as SocketIOServer, Socket } from 'socket.io';
import type { Logger } from 'pino';
import type { SocketUser } from './index.js';
import { getRoomForSocket } from './roomHandlers.js';
import {
  SOCKET_EVENTS,
  REACTION_RATE_LIMIT,
  ReactionSendSchema,
} from '@vibetogether/shared';

// ─── Simple sliding-window rate limiter ─────────────────────
interface RateBucket {
  timestamps: number[];
}

const reactionRateLimits = new Map<string, RateBucket>();

function isRateLimited(socketId: string): boolean {
  const now = Date.now();
  const windowMs = REACTION_RATE_LIMIT.windowSec * 1000;

  let bucket = reactionRateLimits.get(socketId);
  if (!bucket) {
    bucket = { timestamps: [] };
    reactionRateLimits.set(socketId, bucket);
  }

  // Prune old entries
  bucket.timestamps = bucket.timestamps.filter((t) => now - t < windowMs);

  if (bucket.timestamps.length >= REACTION_RATE_LIMIT.count) {
    return true;
  }

  bucket.timestamps.push(now);
  return false;
}

// ─── Handler ────────────────────────────────────────────────
export function reactionHandlers(
  io: SocketIOServer,
  socket: Socket,
  user: SocketUser,
  logger: Logger,
) {
  // ── reaction:send ─────────────────────────────────────────
  socket.on(SOCKET_EVENTS.REACTION_SEND, (data: unknown) => {
    try {
      const roomId = getRoomForSocket(socket.id);
      if (!roomId) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'NOT_IN_ROOM',
          message: 'You must join a room first',
        });
        return;
      }

      // Validate payload
      const parsed = ReactionSendSchema.safeParse(data);
      if (!parsed.success) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'INVALID_REACTION',
          message: 'Invalid emoji',
        });
        return;
      }

      // Rate limit
      if (isRateLimited(socket.id)) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'RATE_LIMITED',
          message: 'You are sending reactions too fast',
        });
        return;
      }

      // Broadcast to everyone in the room (including sender for local feedback)
      io.to(roomId).emit(SOCKET_EVENTS.REACTION_BROADCAST, {
        userId: user.id,
        displayName: user.displayName,
        emoji: parsed.data.emoji,
        ts: Date.now(),
      });

      logger.debug(
        { roomId, userId: user.id, emoji: parsed.data.emoji },
        'Reaction sent',
      );
    } catch (error) {
      logger.error({ error, socketId: socket.id }, 'reaction:send failed');
      socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
        code: 'REACTION_ERROR',
        message: 'Failed to send reaction',
      });
    }
  });

  // Cleanup rate limit bucket on disconnect
  socket.on('disconnect', () => {
    reactionRateLimits.delete(socket.id);
  });
}
