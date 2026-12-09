import { Server as SocketIOServer, Socket } from 'socket.io';
import type { Logger } from 'pino';
import type { SocketUser } from './index.js';
import {
  SOCKET_EVENTS,
  DEFAULT_MAX_PARTICIPANTS,
  AvStateChangeSchema,
} from '@vibetogether/shared';
import { getPlayback, updatePlaybackHost } from './videoHandlers.js';
import { getRecentChat } from './chatHandlers.js';

// ─── In-memory room state ───────────────────────────────────
// roomId -> Set of socket IDs
export const roomMembers = new Map<string, Set<string>>();

// socketId -> Set of roomIds (for cleanup on disconnect)
const socketRooms = new Map<string, Set<string>>();

// socketId -> SocketUser metadata
const socketUsers = new Map<string, SocketUser>();

// roomId -> current host userId
export const roomHosts = new Map<string, string>();

// roomId -> Map of socketId/userId -> { micEnabled: boolean, camEnabled: boolean, screenEnabled?: boolean }
export const roomAvStates = new Map<
  string,
  Map<string, { micEnabled: boolean; camEnabled: boolean; screenEnabled?: boolean }>
>();

// ─── Helpers ────────────────────────────────────────────────
function joinRoom(roomId: string, socketId: string) {
  if (!roomMembers.has(roomId)) {
    roomMembers.set(roomId, new Set());
  }
  roomMembers.get(roomId)!.add(socketId);

  if (!socketRooms.has(socketId)) {
    socketRooms.set(socketId, new Set());
  }
  socketRooms.get(socketId)!.add(roomId);
}

function leaveRoom(roomId: string, socketId: string) {
  const members = roomMembers.get(roomId);
  if (members) {
    members.delete(socketId);
    if (members.size === 0) {
      roomMembers.delete(roomId);
      roomHosts.delete(roomId);
      roomAvStates.delete(roomId);
    }
  }
  socketRooms.get(socketId)?.delete(roomId);
  roomAvStates.get(roomId)?.delete(socketId);
}

/** Returns the room a socket is currently in, or null. */
export function getRoomForSocket(socketId: string): string | null {
  const rooms = socketRooms.get(socketId);
  if (!rooms || rooms.size === 0) return null;
  return rooms.values().next().value ?? null;
}

/** Returns the user metadata for a socket, or null. */
export function getUserForSocket(socketId: string): SocketUser | null {
  return socketUsers.get(socketId) ?? null;
}

/** Returns true if the given userId currently has an active socket in the room. */
export function isUserInSocketRoom(roomId: string, userId: string): boolean {
  const members = roomMembers.get(roomId);
  if (!members) return false;
  for (const sid of members) {
    if (socketUsers.get(sid)?.id === userId) {
      return true;
    }
  }
  return false;
}

/** Returns all participant metadata for a room. */
export function getRoomParticipants(roomId: string) {
  const members = roomMembers.get(roomId);
  if (!members) return [];
  const currentHostId = roomHosts.get(roomId);

  return Array.from(members).map((sid) => {
    const u = socketUsers.get(sid);
    const userId = u?.id ?? 'unknown';
    return {
      socketId: sid,
      userId,
      displayName: u?.displayName ?? 'Anonymous',
      isGuest: u?.isGuest ?? true,
      role: (currentHostId === userId ? 'HOST' : 'MEMBER') as 'HOST' | 'MEMBER',
    };
  });
}

function handleHostChangeOnDeparture(
  io: SocketIOServer,
  roomId: string,
  departedUserId: string,
  logger: Logger
) {
  const currentHost = roomHosts.get(roomId);
  if (currentHost !== departedUserId) return;

  const remainingParticipants = getRoomParticipants(roomId);
  if (remainingParticipants.length > 0) {
    const newHost = remainingParticipants[0];
    roomHosts.set(roomId, newHost.userId);
    updatePlaybackHost(roomId, newHost.userId);

    logger.info(
      { roomId, oldHostId: departedUserId, newHostId: newHost.userId },
      'Host transferred to next participant'
    );

    io.to(roomId).emit(SOCKET_EVENTS.ROOM_HOST_CHANGED, {
      roomId,
      previousHostId: departedUserId,
      newHostId: newHost.userId,
      newHostName: newHost.displayName,
    });
  } else {
    roomHosts.delete(roomId);
  }
}

// ─── Handler ────────────────────────────────────────────────
export function roomHandlers(
  io: SocketIOServer,
  socket: Socket,
  user: SocketUser,
  logger: Logger,
) {
  // Store user metadata
  socketUsers.set(socket.id, user);

  // ── room:join ─────────────────────────────────────────────
  socket.on(SOCKET_EVENTS.ROOM_JOIN, async (data: { publicId: string; password?: string }, ack?: (res: any) => void) => {
    try {
      const { publicId } = data;
      if (!publicId || typeof publicId !== 'string') {
        const err = { code: 'INVALID_ROOM', message: 'Room ID is required' };
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, err);
        ack?.({ ok: false, error: err });
        return;
      }

      // Check participant cap
      const currentMembers = roomMembers.get(publicId);
      if (currentMembers && currentMembers.size >= DEFAULT_MAX_PARTICIPANTS) {
        const err = { code: 'ROOM_FULL', message: 'Room is full' };
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, err);
        ack?.({ ok: false, error: err });
        return;
      }

      // If room has no active host yet, assign this user as host
      if (!roomHosts.has(publicId) || (currentMembers && currentMembers.size === 0)) {
        roomHosts.set(publicId, user.id);
      }

      // Join the Socket.IO room and track membership
      socket.join(publicId);
      joinRoom(publicId, socket.id);

      logger.info(
        { socketId: socket.id, userId: user.id, roomId: publicId },
        'User joined room',
      );

      const hostId = roomHosts.get(publicId) ?? user.id;

      // Broadcast participant_joined to others in the room
      socket.to(publicId).emit(SOCKET_EVENTS.ROOM_PARTICIPANT_JOINED, {
        socketId: socket.id,
        userId: user.id,
        displayName: user.displayName,
        isGuest: user.isGuest,
        role: user.id === hostId ? 'HOST' : 'MEMBER',
        joinedAt: new Date().toISOString(),
      });

      // Send snapshot to the joining client (with actual playback state and recent chat)
      const participants = getRoomParticipants(publicId);
      const playback = getPlayback(publicId);
      const chat = await getRecentChat(publicId);

      const snapshot = {
        room: {
          publicId,
          name: publicId,
          hostId,
          locked: false,
          controlMode: playback?.controlMode ?? ('EVERYONE' as const),
          chatEnabled: true,
          maxParticipants: DEFAULT_MAX_PARTICIPANTS,
          mediaType: playback?.mediaType ?? null,
          mediaTitle: playback?.mediaId ?? null,
        },
        playback,
        participants: participants.map((p) => ({
          id: p.socketId,
          socketId: p.socketId,
          userId: p.userId,
          guestId: p.isGuest ? p.userId : null,
          displayName: p.displayName,
          avatar: null,
          role: p.userId === hostId ? 'HOST' : 'MEMBER',
          joinedAt: new Date().toISOString(),
          isOnline: true,
        })),
        chat,
        avStates: Object.fromEntries(roomAvStates.get(publicId) ?? new Map()),
        serverNow: Date.now(),
      };

      socket.emit(SOCKET_EVENTS.ROOM_SNAPSHOT, snapshot);
      ack?.({ ok: true, snapshot });
    } catch (error) {
      logger.error({ error, socketId: socket.id }, 'room:join failed');
      socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
        code: 'JOIN_ERROR',
        message: 'Failed to join room',
      });
    }
  });

  // ── room:transfer_host ────────────────────────────────────
  socket.on('room:transfer_host', (data: { targetUserId: string }) => {
    try {
      const roomId = getRoomForSocket(socket.id);
      if (!roomId) return;

      const currentHost = roomHosts.get(roomId);
      if (currentHost !== user.id) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'FORBIDDEN',
          message: 'Only the room host can transfer leadership',
        });
        return;
      }

      const participants = getRoomParticipants(roomId);
      const target = participants.find((p) => p.userId === data?.targetUserId);
      if (!target) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'USER_NOT_FOUND',
          message: 'Target participant not found in room',
        });
        return;
      }

      roomHosts.set(roomId, target.userId);
      updatePlaybackHost(roomId, target.userId);

      io.to(roomId).emit(SOCKET_EVENTS.ROOM_HOST_CHANGED, {
        roomId,
        previousHostId: user.id,
        newHostId: target.userId,
        newHostName: target.displayName,
      });
    } catch (error) {
      logger.error({ error, socketId: socket.id }, 'room:transfer_host failed');
    }
  });

  // ── WebRTC Signaling & AV State ──────────────────────────
  socket.on('webrtc:signal', (data: { targetSocketId: string; signal: any }) => {
    try {
      if (data?.targetSocketId && data?.signal) {
        io.to(data.targetSocketId).emit('webrtc:signal', {
          senderSocketId: socket.id,
          senderUserId: user.id,
          signal: data.signal,
        });
      }
    } catch (error) {
      logger.error({ error, socketId: socket.id }, 'webrtc:signal failed');
    }
  });

  socket.on(SOCKET_EVENTS.AV_STATE_CHANGE, (rawData: unknown) => {
    try {
      const roomId = getRoomForSocket(socket.id);
      if (!roomId) return;

      const parsed = AvStateChangeSchema.safeParse(rawData);
      if (!parsed.success) return;

      const data = parsed.data;
      if (!roomAvStates.has(roomId)) {
        roomAvStates.set(roomId, new Map());
      }
      const prev = roomAvStates.get(roomId)!.get(user.id);
      const micEnabled = data.micEnabled ?? data.mic ?? prev?.micEnabled ?? false;
      const camEnabled = data.camEnabled ?? data.camera ?? prev?.camEnabled ?? false;
      const screenEnabled = data.screen ?? prev?.screenEnabled ?? false;

      const stateObj = { micEnabled, camEnabled, screenEnabled };
      roomAvStates.get(roomId)!.set(socket.id, stateObj);
      roomAvStates.get(roomId)!.set(user.id, stateObj);

      io.to(roomId).emit(SOCKET_EVENTS.AV_STATE_BROADCAST, {
        socketId: socket.id,
        userId: user.id,
        displayName: user.displayName,
        micEnabled,
        camEnabled,
        screenEnabled,
        mic: micEnabled,
        camera: camEnabled,
        screen: screenEnabled,
      });
    } catch (error) {
      logger.error({ error, socketId: socket.id }, 'av:state_change failed');
    }
  });

  // ── room:leave ────────────────────────────────────────────
  socket.on(SOCKET_EVENTS.ROOM_LEAVE, (data?: { publicId?: string }) => {
    try {
      const roomId = data?.publicId ?? getRoomForSocket(socket.id);
      if (!roomId) return;

      socket.leave(roomId);
      leaveRoom(roomId, socket.id);

      logger.info(
        { socketId: socket.id, userId: user.id, roomId },
        'User left room',
      );

      io.to(roomId).emit(SOCKET_EVENTS.ROOM_PARTICIPANT_LEFT, {
        socketId: socket.id,
        userId: user.id,
        displayName: user.displayName,
      });

      handleHostChangeOnDeparture(io, roomId, user.id, logger);
    } catch (error) {
      logger.error({ error, socketId: socket.id }, 'room:leave failed');
    }
  });

  // ── Disconnect: auto-leave all rooms ──────────────────────
  socket.on('disconnect', () => {
    const rooms = socketRooms.get(socket.id);
    if (rooms) {
      for (const roomId of rooms) {
        leaveRoom(roomId, socket.id);

        io.to(roomId).emit(SOCKET_EVENTS.ROOM_PARTICIPANT_LEFT, {
          socketId: socket.id,
          userId: user.id,
          displayName: user.displayName,
        });

        handleHostChangeOnDeparture(io, roomId, user.id, logger);
      }
    }
    socketRooms.delete(socket.id);
    socketUsers.delete(socket.id);
  });
}
