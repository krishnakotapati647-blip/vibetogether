import { Server as SocketIOServer, Socket } from 'socket.io';
import type { Logger } from 'pino';
import type { SocketUser } from './index.js';
import { getRoomForSocket, roomHosts } from './roomHandlers.js';
import { roomStore } from '../services/roomStore.js';
import {
  SOCKET_EVENTS,
  VideoLoadSchema,
  VideoCommandSchema,
  VideoBufferingSchema,
} from '@vibetogether/shared';
import type { ControlMode, PlaybackState } from '@vibetogether/shared';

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

async function resolveAndAuthorizePlayback(
  socket: Socket,
  user: SocketUser
): Promise<{ roomId: string; hostId: string; controlMode: ControlMode; current: PlaybackState | null } | null> {
  const roomId = getRoomForSocket(socket.id);
  if (!roomId) {
    socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
      code: 'NOT_IN_ROOM',
      message: 'You must join a room first',
    });
    return null;
  }

  const current = getPlayback(roomId);
  const roomRecord = await roomStore.findByPublicId(roomId).catch(() => null);
  const hostId = roomHosts.get(roomId) ?? current?.hostId ?? roomRecord?.hostId ?? user.id;
  const controlMode: ControlMode = current?.controlMode ?? roomRecord?.controlMode ?? 'EVERYONE';

  if ((controlMode === 'HOST_ONLY' || controlMode === 'REQUEST') && user.id !== hostId) {
    socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
      code: 'FORBIDDEN',
      message: 'Only the host can control playback in this room',
    });
    return null;
  }

  return { roomId, hostId, controlMode, current };
}

// ─── Handler ────────────────────────────────────────────────
export function videoHandlers(
  io: SocketIOServer,
  socket: Socket,
  user: SocketUser,
  logger: Logger,
) {
  // ── video:load ────────────────────────────────────────────
  socket.on(SOCKET_EVENTS.VIDEO_LOAD, async (data: unknown) => {
    try {
      const authz = await resolveAndAuthorizePlayback(socket, user);
      if (!authz) return;
      const { roomId, hostId, controlMode, current } = authz;

      const parsed = VideoLoadSchema.safeParse(data);
      if (!parsed.success) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'INVALID_PAYLOAD',
          message: 'Invalid video load payload',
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
        hostId,
        controlMode,
        updatedBy: user.id,
      };

      setPlayback(roomId, state);
      broadcastSync(io, roomId, state);

      logger.info(
        { roomId, userId: user.id, mediaId: parsed.data.mediaId, mediaType: parsed.data.mediaType },
        'Video loaded and broadcasted to room',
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
  socket.on(SOCKET_EVENTS.VIDEO_PLAY, async (data: unknown) => {
    try {
      const authz = await resolveAndAuthorizePlayback(socket, user);
      if (!authz) return;
      const { roomId, hostId, controlMode, current } = authz;

      const raw = (data && typeof data === 'object') ? (data as any) : {};
      const pos = typeof raw.positionMs === 'number' && !isNaN(raw.positionMs) && raw.positionMs >= 0
        ? Math.round(raw.positionMs)
        : 0;
      const bVer = typeof raw.baseVersion === 'number' && !isNaN(raw.baseVersion)
        ? raw.baseVersion
        : 0;

      const now = Date.now();

      if (!current) {
        const created: PlaybackState = {
          version: 1,
          mediaId: null,
          mediaType: 'youtube',
          status: 'playing',
          anchorPositionMs: pos,
          anchorServerTs: now,
          rate: 1,
          hostId,
          controlMode,
          updatedBy: user.id,
        };
        setPlayback(roomId, created);
        broadcastSync(io, roomId, created);
        return;
      }

      const nextVersion = Math.max(current.version, bVer) + 1;
      const updated: PlaybackState = {
        ...current,
        version: nextVersion,
        status: 'playing',
        anchorPositionMs: pos,
        anchorServerTs: now,
        updatedBy: user.id,
      };

      setPlayback(roomId, updated);
      broadcastSync(io, roomId, updated);

      logger.info({ roomId, userId: user.id, positionMs: pos }, 'Video play broadcasted to room');
    } catch (error) {
      logger.error({ error, socketId: socket.id }, 'video:play failed');
      socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
        code: 'VIDEO_ERROR',
        message: 'Failed to play video',
      });
    }
  });

  // ── video:pause ───────────────────────────────────────────
  socket.on(SOCKET_EVENTS.VIDEO_PAUSE, async (data: unknown) => {
    try {
      const authz = await resolveAndAuthorizePlayback(socket, user);
      if (!authz) return;
      const { roomId, hostId, controlMode, current } = authz;

      const raw = (data && typeof data === 'object') ? (data as any) : {};
      const pos = typeof raw.positionMs === 'number' && !isNaN(raw.positionMs) && raw.positionMs >= 0
        ? Math.round(raw.positionMs)
        : 0;
      const bVer = typeof raw.baseVersion === 'number' && !isNaN(raw.baseVersion)
        ? raw.baseVersion
        : 0;

      const now = Date.now();

      if (!current) {
        const created: PlaybackState = {
          version: 1,
          mediaId: null,
          mediaType: 'youtube',
          status: 'paused',
          anchorPositionMs: pos,
          anchorServerTs: now,
          rate: 1,
          hostId,
          controlMode,
          updatedBy: user.id,
        };
        setPlayback(roomId, created);
        broadcastSync(io, roomId, created);
        return;
      }

      const nextVersion = Math.max(current.version, bVer) + 1;
      const updated: PlaybackState = {
        ...current,
        version: nextVersion,
        status: 'paused',
        anchorPositionMs: pos,
        anchorServerTs: now,
        updatedBy: user.id,
      };

      setPlayback(roomId, updated);
      broadcastSync(io, roomId, updated);

      logger.info({ roomId, userId: user.id, positionMs: pos }, 'Video pause broadcasted to room');
    } catch (error) {
      logger.error({ error, socketId: socket.id }, 'video:pause failed');
      socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
        code: 'VIDEO_ERROR',
        message: 'Failed to pause video',
      });
    }
  });

  // ── video:seek ────────────────────────────────────────────
  socket.on(SOCKET_EVENTS.VIDEO_SEEK, async (data: unknown) => {
    try {
      const authz = await resolveAndAuthorizePlayback(socket, user);
      if (!authz) return;
      const { roomId, hostId, controlMode, current } = authz;

      const raw = (data && typeof data === 'object') ? (data as any) : {};
      const pos = typeof raw.positionMs === 'number' && !isNaN(raw.positionMs) && raw.positionMs >= 0
        ? Math.round(raw.positionMs)
        : 0;
      const bVer = typeof raw.baseVersion === 'number' && !isNaN(raw.baseVersion)
        ? raw.baseVersion
        : 0;

      const now = Date.now();

      if (!current) {
        const created: PlaybackState = {
          version: 1,
          mediaId: null,
          mediaType: 'youtube',
          status: 'paused',
          anchorPositionMs: pos,
          anchorServerTs: now,
          rate: 1,
          hostId,
          controlMode,
          updatedBy: user.id,
        };
        setPlayback(roomId, created);
        broadcastSync(io, roomId, created);
        return;
      }

      const nextVersion = Math.max(current.version, bVer) + 1;
      const updated: PlaybackState = {
        ...current,
        version: nextVersion,
        anchorPositionMs: pos,
        anchorServerTs: now,
        updatedBy: user.id,
      };

      setPlayback(roomId, updated);
      broadcastSync(io, roomId, updated);

      logger.info(
        { roomId, userId: user.id, positionMs: pos },
        'Video seek broadcasted',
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
  socket.on(SOCKET_EVENTS.VIDEO_RATE, async (data: { rate: number; baseVersion?: number }) => {
    try {
      const authz = await resolveAndAuthorizePlayback(socket, user);
      if (!authz) return;
      const { roomId, current } = authz;

      const rate = Number(data?.rate);
      if (isNaN(rate) || rate < 0.25 || rate > 4.0) return;

      if (!current) return;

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
