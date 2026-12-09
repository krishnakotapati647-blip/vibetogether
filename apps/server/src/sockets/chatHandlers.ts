import { Server as SocketIOServer, Socket } from 'socket.io';
import type { Logger } from 'pino';
import type { SocketUser } from './index.js';
import { getRoomForSocket } from './roomHandlers.js';
import {
  SOCKET_EVENTS,
  CHAT_MAX_LENGTH,
  CHAT_HISTORY_SIZE,
  CHAT_EDIT_WINDOW_MS,
  CHAT_RATE_LIMIT,
  CHAT_EDIT_RATE_LIMIT,
  CHAT_REACTION_RATE_LIMIT,
  ChatSendSchema,
  ChatEditSchema,
  ChatReactionSchema,
  ChatHistoryRequestSchema,
  type ChatMessage,
  type ChatReactionSummary,
} from '@vibetogether/shared';
import { prisma } from '@vibetogether/database';
import { checkDbConnectivity, roomStore } from '../services/roomStore.js';
import { randomUUID } from 'crypto';

export type StoredChatMessage = ChatMessage;

// ─── In-memory fallback / cache per room (Max CHAT_HISTORY_SIZE) ──
const roomChatHistory = new Map<string, StoredChatMessage[]>();

function aggregateReactions(
  rows: Array<{ participantId: string; emoji: string }>
): ChatReactionSummary[] {
  const byEmoji = new Map<string, string[]>();
  for (const r of rows) {
    const list = byEmoji.get(r.emoji) ?? [];
    if (!list.includes(r.participantId)) {
      list.push(r.participantId);
    }
    byEmoji.set(r.emoji, list);
  }
  return Array.from(byEmoji.entries()).map(([emoji, userIds]) => ({
    emoji,
    count: userIds.length,
    userIds,
  }));
}

function mapDbMessage(row: any): StoredChatMessage {
  return {
    id: row.id,
    userId: row.userId ?? row.guestId ?? null,
    guestId: row.guestId ?? null,
    displayName: row.displayName,
    body: row.body,
    type: row.type === 'SYSTEM' ? 'SYSTEM' : 'TEXT',
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
    editedAt: row.editedAt
      ? row.editedAt instanceof Date
        ? row.editedAt.toISOString()
        : String(row.editedAt)
      : null,
    replyToId: row.replyToId ?? null,
    replyTo: row.replyTo
      ? {
          id: row.replyTo.id,
          displayName: row.replyTo.displayName,
          body: row.replyTo.body,
          userId: row.replyTo.userId ?? row.replyTo.guestId ?? null,
        }
      : null,
    reactions: Array.isArray(row.reactions) ? aggregateReactions(row.reactions) : [],
  };
}

function pushMemoryMessage(roomId: string, message: StoredChatMessage) {
  if (!roomChatHistory.has(roomId)) {
    roomChatHistory.set(roomId, []);
  }
  const history = roomChatHistory.get(roomId)!;
  const existingIdx = history.findIndex((m) => m.id === message.id);
  if (existingIdx >= 0) {
    history[existingIdx] = message;
  } else {
    history.push(message);
    if (history.length > CHAT_HISTORY_SIZE) {
      history.shift();
    }
  }
}

export async function getRecentChat(publicId: string, limit = 50): Promise<StoredChatMessage[]> {
  const safeLimit = Math.min(Math.max(1, limit), CHAT_HISTORY_SIZE);
  try {
    const dbOnline = await checkDbConnectivity();
    if (dbOnline) {
      const room = await roomStore.findByPublicId(publicId);
      if (room) {
        const rows = await prisma.chatMessage.findMany({
          where: { roomId: room.id },
          orderBy: { createdAt: 'desc' },
          take: safeLimit,
          include: {
            replyTo: {
              select: { id: true, displayName: true, body: true, userId: true, guestId: true },
            },
            reactions: {
              select: { participantId: true, emoji: true },
            },
          },
        });
        const mapped = rows.reverse().map(mapDbMessage);
        roomChatHistory.set(publicId, mapped);
        return mapped;
      }
    }
  } catch {
    // Fallback to in-memory cache if DB query fails in non-strict mode
  }
  const mem = roomChatHistory.get(publicId) ?? [];
  return mem.slice(-safeLimit);
}

export function clearRoomChat(roomId: string) {
  roomChatHistory.delete(roomId);
}

// ─── Sliding-window rate limiters ───────────────────────────
interface RateBucket {
  timestamps: number[];
}

const chatRateLimits = new Map<string, RateBucket>();
const editRateLimits = new Map<string, RateBucket>();
const reactionRateLimits = new Map<string, RateBucket>();

function isRateLimited(
  store: Map<string, RateBucket>,
  key: string,
  limit: { count: number; windowSec: number }
): boolean {
  const now = Date.now();
  const windowMs = limit.windowSec * 1000;

  let bucket = store.get(key);
  if (!bucket) {
    bucket = { timestamps: [] };
    store.set(key, bucket);
  }

  bucket.timestamps = bucket.timestamps.filter((t) => now - t < windowMs);
  if (bucket.timestamps.length >= limit.count) {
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
  logger: Logger
) {
  // ── chat:send ─────────────────────────────────────────────
  socket.on(SOCKET_EVENTS.CHAT_SEND, async (data: unknown) => {
    try {
      const roomId = getRoomForSocket(socket.id);
      if (!roomId) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'NOT_IN_ROOM',
          message: 'You must join a room first',
        });
        return;
      }

      const parsed = ChatSendSchema.safeParse(data);
      if (!parsed.success) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'INVALID_MESSAGE',
          message: `Message must be between 1 and ${CHAT_MAX_LENGTH} characters`,
        });
        return;
      }

      if (isRateLimited(chatRateLimits, socket.id, CHAT_RATE_LIMIT)) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'RATE_LIMITED',
          message: 'You are sending messages too fast',
        });
        return;
      }

      const { body, replyToId } = parsed.data;
      let dbOnline = false;
      let dbRoomId: string | null = null;

      try {
        dbOnline = await checkDbConnectivity();
        if (dbOnline) {
          const room = await roomStore.findByPublicId(roomId);
          dbRoomId = room?.id ?? null;
        }
      } catch {
        dbOnline = false;
      }

      // Validate replyToId belongs to the SAME room
      let replyPreview: StoredChatMessage['replyTo'] = null;
      if (replyToId) {
        if (dbOnline && dbRoomId) {
          const target = await prisma.chatMessage.findFirst({
            where: { id: replyToId, roomId: dbRoomId },
            select: { id: true, displayName: true, body: true, userId: true, guestId: true },
          });
          if (!target) {
            socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
              code: 'INVALID_REPLY_TARGET',
              message: 'Replied message not found in this room',
            });
            return;
          }
          replyPreview = {
            id: target.id,
            displayName: target.displayName,
            body: target.body,
            userId: target.userId ?? target.guestId ?? null,
          };
        } else {
          const memHistory = roomChatHistory.get(roomId) ?? [];
          const target = memHistory.find((m) => m.id === replyToId);
          if (!target) {
            socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
              code: 'INVALID_REPLY_TARGET',
              message: 'Replied message not found in this room',
            });
            return;
          }
          replyPreview = {
            id: target.id,
            displayName: target.displayName,
            body: target.body,
            userId: target.userId ?? null,
          };
        }
      }

      let message: StoredChatMessage;
      if (dbOnline && dbRoomId) {
        const created = await prisma.chatMessage.create({
          data: {
            roomId: dbRoomId,
            userId: user.isGuest ? null : user.id,
            guestId: user.isGuest ? user.id : null,
            displayName: user.displayName,
            body,
            type: 'TEXT',
            replyToId: replyToId ?? null,
          },
          include: {
            replyTo: {
              select: { id: true, displayName: true, body: true, userId: true, guestId: true },
            },
            reactions: {
              select: { participantId: true, emoji: true },
            },
          },
        });
        message = mapDbMessage(created);
      } else {
        message = {
          id: randomUUID(),
          userId: user.id,
          guestId: user.isGuest ? user.id : null,
          displayName: user.displayName,
          body,
          type: 'TEXT',
          createdAt: new Date().toISOString(),
          editedAt: null,
          replyToId: replyToId ?? null,
          replyTo: replyPreview,
          reactions: [],
        };
      }

      pushMemoryMessage(roomId, message);
      io.to(roomId).emit(SOCKET_EVENTS.CHAT_MESSAGE, message);

      logger.debug(
        { socketId: socket.id, userId: user.id, roomId, msgId: message.id },
        'Chat message sent'
      );
    } catch (error) {
      logger.error({ error, socketId: socket.id }, 'chat:send failed');
      socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
        code: 'CHAT_ERROR',
        message: 'Failed to send message',
      });
    }
  });

  // ── chat:edit ─────────────────────────────────────────────
  socket.on(SOCKET_EVENTS.CHAT_EDIT, async (data: unknown) => {
    try {
      const roomId = getRoomForSocket(socket.id);
      if (!roomId) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'NOT_IN_ROOM',
          message: 'You must join a room first',
        });
        return;
      }

      const parsed = ChatEditSchema.safeParse(data);
      if (!parsed.success) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'INVALID_MESSAGE',
          message: `Edited message must be between 1 and ${CHAT_MAX_LENGTH} characters`,
        });
        return;
      }

      if (isRateLimited(editRateLimits, socket.id, CHAT_EDIT_RATE_LIMIT)) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'RATE_LIMITED',
          message: 'You are editing messages too fast',
        });
        return;
      }

      const { messageId, body } = parsed.data;
      const nowMs = Date.now();
      let dbOnline = false;
      let dbRoomId: string | null = null;

      try {
        dbOnline = await checkDbConnectivity();
        if (dbOnline) {
          const room = await roomStore.findByPublicId(roomId);
          dbRoomId = room?.id ?? null;
        }
      } catch {
        dbOnline = false;
      }

      if (dbOnline && dbRoomId) {
        const existing = await prisma.chatMessage.findFirst({
          where: { id: messageId, roomId: dbRoomId },
        });
        if (!existing) {
          socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
            code: 'MESSAGE_NOT_FOUND',
            message: 'Message not found in this room',
          });
          return;
        }

        const authorId = existing.userId ?? existing.guestId;
        if (authorId !== user.id) {
          socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
            code: 'FORBIDDEN',
            message: 'You can only edit your own messages',
          });
          return;
        }

        if (nowMs - existing.createdAt.getTime() > CHAT_EDIT_WINDOW_MS) {
          socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
            code: 'EDIT_WINDOW_EXPIRED',
            message: 'Messages can only be edited within 60 minutes of sending',
          });
          return;
        }

        const editedAt = new Date(nowMs);
        await prisma.chatMessage.update({
          where: { id: existing.id },
          data: { body, editedAt },
        });

        const memHistory = roomChatHistory.get(roomId);
        const memMsg = memHistory?.find((m) => m.id === messageId);
        if (memMsg) {
          memMsg.body = body;
          memMsg.editedAt = editedAt.toISOString();
        }

        io.to(roomId).emit(SOCKET_EVENTS.CHAT_EDITED, {
          id: existing.id,
          roomId,
          body,
          editedAt: editedAt.toISOString(),
        });
        return;
      }

      // In-memory fallback
      const memHistory = roomChatHistory.get(roomId) ?? [];
      const target = memHistory.find((m) => m.id === messageId);
      if (!target) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'MESSAGE_NOT_FOUND',
          message: 'Message not found in this room',
        });
        return;
      }

      const authorId = target.userId ?? target.guestId;
      if (authorId !== user.id) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'FORBIDDEN',
          message: 'You can only edit your own messages',
        });
        return;
      }

      const createdMs = new Date(target.createdAt).getTime();
      if (Number.isNaN(createdMs) || nowMs - createdMs > CHAT_EDIT_WINDOW_MS) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'EDIT_WINDOW_EXPIRED',
          message: 'Messages can only be edited within 60 minutes of sending',
        });
        return;
      }

      const editedAtIso = new Date(nowMs).toISOString();
      target.body = body;
      target.editedAt = editedAtIso;

      io.to(roomId).emit(SOCKET_EVENTS.CHAT_EDITED, {
        id: target.id,
        roomId,
        body,
        editedAt: editedAtIso,
      });
    } catch (error) {
      logger.error({ error, socketId: socket.id }, 'chat:edit failed');
      socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
        code: 'CHAT_ERROR',
        message: 'Failed to edit message',
      });
    }
  });

  // ── chat:reaction ─────────────────────────────────────────
  socket.on(SOCKET_EVENTS.CHAT_REACTION, async (data: unknown) => {
    try {
      const roomId = getRoomForSocket(socket.id);
      if (!roomId) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'NOT_IN_ROOM',
          message: 'You must join a room first',
        });
        return;
      }

      const parsed = ChatReactionSchema.safeParse(data);
      if (!parsed.success) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'INVALID_REACTION',
          message: 'Invalid reaction payload',
        });
        return;
      }

      if (isRateLimited(reactionRateLimits, socket.id, CHAT_REACTION_RATE_LIMIT)) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'RATE_LIMITED',
          message: 'You are reacting too fast',
        });
        return;
      }

      const { messageId, emoji } = parsed.data;
      let dbOnline = false;
      let dbRoomId: string | null = null;

      try {
        dbOnline = await checkDbConnectivity();
        if (dbOnline) {
          const room = await roomStore.findByPublicId(roomId);
          dbRoomId = room?.id ?? null;
        }
      } catch {
        dbOnline = false;
      }

      let updatedReactions: ChatReactionSummary[] = [];
      let action: 'added' | 'removed' = 'added';

      if (dbOnline && dbRoomId) {
        const msg = await prisma.chatMessage.findFirst({
          where: { id: messageId, roomId: dbRoomId },
          select: { id: true },
        });
        if (!msg) {
          socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
            code: 'MESSAGE_NOT_FOUND',
            message: 'Message not found in this room',
          });
          return;
        }

        const existing = await prisma.chatMessageReaction.findUnique({
          where: {
            messageId_participantId_emoji: {
              messageId,
              participantId: user.id,
              emoji,
            },
          },
        });

        if (existing) {
          await prisma.chatMessageReaction.delete({ where: { id: existing.id } });
          action = 'removed';
        } else {
          await prisma.chatMessageReaction.create({
            data: {
              messageId,
              participantId: user.id,
              emoji,
            },
          });
          action = 'added';
        }

        const allRows = await prisma.chatMessageReaction.findMany({
          where: { messageId },
          select: { participantId: true, emoji: true },
        });
        updatedReactions = aggregateReactions(allRows);

        const memHistory = roomChatHistory.get(roomId);
        const memMsg = memHistory?.find((m) => m.id === messageId);
        if (memMsg) {
          memMsg.reactions = updatedReactions;
        }
      } else {
        const memHistory = roomChatHistory.get(roomId) ?? [];
        const target = memHistory.find((m) => m.id === messageId);
        if (!target) {
          socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
            code: 'MESSAGE_NOT_FOUND',
            message: 'Message not found in this room',
          });
          return;
        }

        const list = [...(target.reactions ?? [])];
        const idx = list.findIndex((r) => r.emoji === emoji);
        if (idx >= 0) {
          const entry = { ...list[idx], userIds: [...list[idx].userIds] };
          if (entry.userIds.includes(user.id)) {
            entry.userIds = entry.userIds.filter((id) => id !== user.id);
            entry.count = entry.userIds.length;
            action = 'removed';
            if (entry.count === 0) {
              list.splice(idx, 1);
            } else {
              list[idx] = entry;
            }
          } else {
            entry.userIds.push(user.id);
            entry.count = entry.userIds.length;
            list[idx] = entry;
            action = 'added';
          }
        } else {
          list.push({ emoji, count: 1, userIds: [user.id] });
          action = 'added';
        }

        target.reactions = list;
        updatedReactions = list;
      }

      io.to(roomId).emit(SOCKET_EVENTS.CHAT_REACTION_UPDATED, {
        messageId,
        roomId,
        reactions: updatedReactions,
        actorUserId: user.id,
        emoji,
        action,
      });
    } catch (error) {
      logger.error({ error, socketId: socket.id }, 'chat:reaction failed');
      socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
        code: 'CHAT_ERROR',
        message: 'Failed to update reaction',
      });
    }
  });

  // ── chat:history ──────────────────────────────────────────
  socket.on(SOCKET_EVENTS.CHAT_HISTORY, async (data: unknown) => {
    try {
      const roomId = getRoomForSocket(socket.id);
      if (!roomId) return;

      const parsed = ChatHistoryRequestSchema.safeParse(data ?? {});
      const limit = parsed.success && parsed.data.limit ? parsed.data.limit : 50;
      const messages = await getRecentChat(roomId, limit);

      socket.emit(SOCKET_EVENTS.CHAT_HISTORY, { roomId, messages });
    } catch (error) {
      logger.error({ error, socketId: socket.id }, 'chat:history failed');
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
    editRateLimits.delete(socket.id);
    reactionRateLimits.delete(socket.id);
  });
}
