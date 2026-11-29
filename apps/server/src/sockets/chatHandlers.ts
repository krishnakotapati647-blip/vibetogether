import { Server as SocketIOServer, Socket } from 'socket.io';
import type { Logger } from 'pino';
import type { SocketUser } from './index.js';
import { getRoomForSocket } from './roomHandlers.js';
import {
  SOCKET_EVENTS,
  CHAT_MAX_LENGTH,
  CHAT_RATE_LIMIT,
  ChatSendSchema,
} from '@vibetogether/shared';
import { randomUUID } from 'crypto';

export interface StoredChatMessage {
  id: string;
  userId: string;
  displayName: string;
  body: string;
  type: 'TEXT' | 'SYSTEM';
  createdAt: string;
}

// ─── Recent Chat History per room (Max 50) ──────────────────
const roomChatHistory = new Map<string, StoredChatMessage[]>();

export function getRecentChat(roomId: string): StoredChatMessage[] {
  return roomChatHistory.get(roomId) ?? [];
}

export function clearRoomChat(roomId: string) {
  roomChatHistory.delete(roomId);
}

// ─── Simple sliding-window rate limiter ─────────────────────
interface RateBucket {
  timestamps: number[];
}

const chatRateLimits = new Map<string, RateBucket>();

function isRateLimited(socketId: string): boolean {
  const now = Date.now();
  const windowMs = CHAT_RATE_LIMIT.windowSec * 1000;

  let bucket = chatRateLimits.get(socketId);
  if (!bucket) {
    bucket = { timestamps: [] };
    chatRateLimits.set(socketId, bucket);
  }

  // Prune old entries
  bucket.timestamps = bucket.timestamps.filter((t) => now - t < windowMs);

  if (bucket.timestamps.length >= CHAT_RATE_LIMIT.count) {
    return true;
  }

  bucket.timestamps.push(now);
  return false;
}

// ─── Handler ────────────────────────────────────────────────
export function chatHandlers(
  io: SocketIOServer,
  socket: Socket,
  user: SocketUser,
  logger: Logger,
) {
  // ── chat:send ─────────────────────────────────────────────
  socket.on(SOCKET_EVENTS.CHAT_SEND, (data: unknown) => {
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
      const parsed = ChatSendSchema.safeParse(data);
      if (!parsed.success) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'INVALID_MESSAGE',
          message: `Message must be between 1 and ${CHAT_MAX_LENGTH} characters`,
        });
        return;
      }

      // Rate limit
      if (isRateLimited(socket.id)) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'RATE_LIMITED',
          message: 'You are sending messages too fast',
        });
        return;
      }

      const message: StoredChatMessage = {
        id: randomUUID(),
        userId: user.id,
        displayName: user.displayName,
        body: parsed.data.body,
        type: 'TEXT',
        createdAt: new Date().toISOString(),
      };

      // Store in recent chat history
      if (!roomChatHistory.has(roomId)) {
        roomChatHistory.set(roomId, []);
      }
      const history = roomChatHistory.get(roomId)!;
      history.push(message);
      if (history.length > 50) {
        history.shift();
      }

      // Broadcast to everyone in the room (including sender)
      io.to(roomId).emit(SOCKET_EVENTS.CHAT_MESSAGE, message);

      logger.debug(
        { socketId: socket.id, userId: user.id, roomId, msgId: message.id },
        'Chat message sent',
      );
    } catch (error) {
      logger.error({ error, socketId: socket.id }, 'chat:send failed');
      socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
        code: 'CHAT_ERROR',
        message: 'Failed to send message',
      });
    }
  });

  // ── chat:typing ───────────────────────────────────────────
  socket.on(SOCKET_EVENTS.CHAT_TYPING, (data: { isTyping: boolean }) => {
    try {
      const roomId = getRoomForSocket(socket.id);
      if (!roomId) return;

      socket.to(roomId).emit(SOCKET_EVENTS.CHAT_TYPING_UPDATE, {
        userId: user.id,
        displayName: user.displayName,
        isTyping: !!data?.isTyping,
      });
    } catch (error) {
      logger.error({ error, socketId: socket.id }, 'chat:typing failed');
    }
  });

  // ── Cleanup rate limits on disconnect ─────────────────────
  socket.on('disconnect', () => {
    chatRateLimits.delete(socket.id);
  });
}
