import { Server as SocketIOServer, Socket } from 'socket.io';
import type { Logger } from 'pino';
import type { SocketUser } from './index.js';
import { getRoomForSocket } from './roomHandlers.js';
import {
  SOCKET_EVENTS,
  VideoLoadSchema,
  VideoCommandSchema,
  VideoBufferingSchema,
} from '@vibetogether/shared';
import type { PlaybackState } from '@vibetogether/shared';

// ─── Per-room playback state ────────────────────────────────
const roomPlayback = new Map<string, PlaybackState>();

// ─── Per-room buffering tracking ────────────────────────────
// roomId -> Set of socketIds currently buffering
const roomBuffering = new Map<string, Set<string>>();

// ─── Helpers ────────────────────────────────────────────────
export function getPlayback(roomId: string): PlaybackState | null {
  return roomPlayback.get(roomId) ?? null;
}

export function setPlayback(roomId: string, state: PlaybackState) {
  roomPlayback.set(roomId, state);
}

export function updatePlaybackHost(roomId: string, newHostId: string) {
  const current = roomPlayback.get(roomId);
  if (current) {
    current.hostId = newHostId;
  }
}

export function clearRoomPlayback(roomId: string) {
  roomPlayback.delete(roomId);
  roomBuffering.delete(roomId);
}

function broadcastSync(io: SocketIOServer, roomId: string, state: PlaybackState) {
  io.to(roomId).emit(SOCKET_EVENTS.VIDEO_SYNC, state);
}

// ─── Handler ────────────────────────────────────────────────
export function videoHandlers(
  io: SocketIOServer,
  socket: Socket,
  user: SocketUser,
  logger: Logger,
) {
  // ── video:load ────────────────────────────────────────────
  socket.on(SOCKET_EVENTS.VIDEO_LOAD, (data: unknown) => {
    try {
      const roomId = getRoomForSocket(socket.id);
      if (!roomId) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'NOT_IN_ROOM',
          message: 'You must join a room first',
        });
        return;
      }

      const parsed = VideoLoadSchema.safeParse(data);
      if (!parsed.success) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'INVALID_PAYLOAD',
          message: 'Invalid video load payload',
        });
        return;
      }

      const current = getPlayback(roomId);
      if (current && current.controlMode === 'HOST_ONLY' && current.hostId !== user.id) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'FORBIDDEN',
          message: 'Only the room host can load media in HOST_ONLY mode',
        });
        return;
      }

      const now = Date.now();
      const state: PlaybackState = {
        version: current ? current.version + 1 : 1,
        mediaId: parsed.data.mediaId,
        mediaType: parsed.data.mediaType,
        status: 'paused',
        anchorPositionMs: 0,
        anchorServerTs: now,
        rate: 1,
        hostId: current?.hostId ?? user.id,
        controlMode: current?.controlMode ?? 'HOST_ONLY',
        updatedBy: user.id,
      };

      setPlayback(roomId, state);
      broadcastSync(io, roomId, state);

      logger.info(
        { roomId, userId: user.id, mediaId: parsed.data.mediaId },
        'Video loaded',
      );
    } catch (error) {
      logger.error({ error, socketId: socket.id }, 'video:load failed');
      socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
        code: 'VIDEO_ERROR',
        message: 'Failed to load video',
      });
    }
  });

  // ── video:play ────────────────────────────────────────────
  socket.on(SOCKET_EVENTS.VIDEO_PLAY, (data: unknown) => {
    try {
      const roomId = getRoomForSocket(socket.id);
      if (!roomId) return;

      const parsed = VideoCommandSchema.safeParse(data);
      if (!parsed.success) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'INVALID_PAYLOAD',
          message: 'Invalid play command',
        });
        return;
      }

      const current = getPlayback(roomId);
      if (!current) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'NO_MEDIA',
          message: 'No media loaded in this room',
        });
        return;
      }

      // Check Host Only permission
      if (current.controlMode === 'HOST_ONLY' && current.hostId !== user.id) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'FORBIDDEN',
          message: 'Only the room host can control playback',
        });
        return;
      }

      // Version-based conflict resolution
      if (parsed.data.baseVersion !== current.version) {
        socket.emit(SOCKET_EVENTS.VIDEO_SYNC, current);
        return;
      }

      const now = Date.now();
      const updated: PlaybackState = {
        ...current,
        version: current.version + 1,
        status: 'playing',
        anchorPositionMs: parsed.data.positionMs,
        anchorServerTs: now,
        updatedBy: user.id,
      };

      setPlayback(roomId, updated);
      broadcastSync(io, roomId, updated);

      logger.debug({ roomId, userId: user.id }, 'Video play');
    } catch (error) {
      logger.error({ error, socketId: socket.id }, 'video:play failed');
      socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
        code: 'VIDEO_ERROR',
        message: 'Failed to play video',
      });
    }
  });

  // ── video:pause ───────────────────────────────────────────
  socket.on(SOCKET_EVENTS.VIDEO_PAUSE, (data: unknown) => {
    try {
      const roomId = getRoomForSocket(socket.id);
      if (!roomId) return;

      const parsed = VideoCommandSchema.safeParse(data);
      if (!parsed.success) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'INVALID_PAYLOAD',
          message: 'Invalid pause command',
        });
        return;
      }

      const current = getPlayback(roomId);
      if (!current) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'NO_MEDIA',
          message: 'No media loaded in this room',
        });
        return;
      }

      // Check Host Only permission
      if (current.controlMode === 'HOST_ONLY' && current.hostId !== user.id) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'FORBIDDEN',
          message: 'Only the room host can control playback',
        });
        return;
      }

      // Version-based conflict resolution
      if (parsed.data.baseVersion !== current.version) {
        socket.emit(SOCKET_EVENTS.VIDEO_SYNC, current);
        return;
      }

      const updated: PlaybackState = {
        ...current,
        version: current.version + 1,
        status: 'paused',
        anchorPositionMs: parsed.data.positionMs,
        anchorServerTs: Date.now(),
        updatedBy: user.id,
      };

      setPlayback(roomId, updated);
      broadcastSync(io, roomId, updated);

      logger.debug({ roomId, userId: user.id }, 'Video pause');
    } catch (error) {
      logger.error({ error, socketId: socket.id }, 'video:pause failed');
      socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
        code: 'VIDEO_ERROR',
        message: 'Failed to pause video',
      });
    }
  });

  // ── video:seek ────────────────────────────────────────────
  socket.on(SOCKET_EVENTS.VIDEO_SEEK, (data: unknown) => {
    try {
      const roomId = getRoomForSocket(socket.id);
      if (!roomId) return;

      const parsed = VideoCommandSchema.safeParse(data);
      if (!parsed.success) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'INVALID_PAYLOAD',
          message: 'Invalid seek command',
        });
        return;
      }

      const current = getPlayback(roomId);
      if (!current) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'NO_MEDIA',
          message: 'No media loaded in this room',
        });
        return;
      }

      // Check Host Only permission
      if (current.controlMode === 'HOST_ONLY' && current.hostId !== user.id) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'FORBIDDEN',
          message: 'Only the room host can control playback',
        });
        return;
      }

      // Version-based conflict resolution
      if (parsed.data.baseVersion !== current.version) {
        socket.emit(SOCKET_EVENTS.VIDEO_SYNC, current);
        return;
      }

      const updated: PlaybackState = {
        ...current,
        version: current.version + 1,
        anchorPositionMs: parsed.data.positionMs,
        anchorServerTs: Date.now(),
        updatedBy: user.id,
      };

      setPlayback(roomId, updated);
      broadcastSync(io, roomId, updated);

      logger.debug(
        { roomId, userId: user.id, positionMs: parsed.data.positionMs },
        'Video seek',
      );
    } catch (error) {
      logger.error({ error, socketId: socket.id }, 'video:seek failed');
      socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
        code: 'VIDEO_ERROR',
        message: 'Failed to seek video',
      });
    }
  });

  // ── video:rate (playback speed) ───────────────────────────
  socket.on(SOCKET_EVENTS.VIDEO_RATE, (data: { rate: number; baseVersion?: number }) => {
    try {
      const roomId = getRoomForSocket(socket.id);
      if (!roomId) return;

      const rate = Number(data?.rate);
      if (isNaN(rate) || rate < 0.25 || rate > 4.0) return;

      const current = getPlayback(roomId);
      if (!current) return;

      if (current.controlMode === 'HOST_ONLY' && current.hostId !== user.id) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'FORBIDDEN',
          message: 'Only the room host can change playback rate',
        });
        return;
      }

      const updated: PlaybackState = {
        ...current,
        version: current.version + 1,
        rate,
        anchorServerTs: Date.now(),
        updatedBy: user.id,
      };

      setPlayback(roomId, updated);
      broadcastSync(io, roomId, updated);
    } catch (error) {
      logger.error({ error, socketId: socket.id }, 'video:rate failed');
    }
  });

  // ── video:buffering ───────────────────────────────────────
  socket.on(SOCKET_EVENTS.VIDEO_BUFFERING, (data: unknown) => {
    try {
      const roomId = getRoomForSocket(socket.id);
      if (!roomId) return;

      const parsed = VideoBufferingSchema.safeParse(data);
      if (!parsed.success) return;

      if (!roomBuffering.has(roomId)) {
        roomBuffering.set(roomId, new Set());
      }
      const bufferingSet = roomBuffering.get(roomId)!;

      if (parsed.data.active) {
        bufferingSet.add(socket.id);
      } else {
        bufferingSet.delete(socket.id);
      }

      // Broadcast buffering status to the room
      io.to(roomId).emit(SOCKET_EVENTS.VIDEO_BUFFERING, {
        socketId: socket.id,
        userId: user.id,
        active: parsed.data.active,
        bufferingCount: bufferingSet.size,
      });

      logger.debug(
        { roomId, userId: user.id, buffering: parsed.data.active, bufferingCount: bufferingSet.size },
        'Buffering update',
      );
    } catch (error) {
      logger.error({ error, socketId: socket.id }, 'video:buffering failed');
    }
  });

  // ── video:report ──────────────────────────────────────────
  socket.on(SOCKET_EVENTS.VIDEO_REPORT, (data: unknown) => {
    try {
      const roomId = getRoomForSocket(socket.id);
      if (!roomId) return;

      // Log the drift report for diagnostics
      logger.info(
        { roomId, userId: user.id, socketId: socket.id, report: data },
        'Video drift report',
      );
    } catch (error) {
      logger.error({ error, socketId: socket.id }, 'video:report failed');
    }
  });

  // ── Cleanup on disconnect ─────────────────────────────────
  socket.on('disconnect', () => {
    // Remove from all buffering sets
    for (const [roomId, bufferingSet] of roomBuffering) {
      if (bufferingSet.delete(socket.id)) {
        io.to(roomId).emit(SOCKET_EVENTS.VIDEO_BUFFERING, {
          socketId: socket.id,
          userId: user.id,
          active: false,
          bufferingCount: bufferingSet.size,
        });
      }
      if (bufferingSet.size === 0) {
        roomBuffering.delete(roomId);
      }
    }
  });
}

export { roomPlayback };
