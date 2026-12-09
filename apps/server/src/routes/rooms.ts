import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { AppError } from '../middleware/errorHandler.js';
import { CreateRoomSchema, JoinRoomSchema } from '@vibetogether/shared';
import { AccessToken } from 'livekit-server-sdk';
import { roomStore } from '../services/roomStore.js';
import { isUserInSocketRoom } from '../sockets/roomHandlers.js';

const router = Router();
const APP_URL = process.env.APP_URL || 'http://localhost:3000';

function getLiveKitConfig() {
  const apiKey = process.env.LIVEKIT_API_KEY?.trim();
  const apiSecret = process.env.LIVEKIT_API_SECRET?.trim();
  const url = (process.env.LIVEKIT_URL || process.env.NEXT_PUBLIC_LIVEKIT_URL)?.trim();
  return { apiKey, apiSecret, url };
}

// POST /api/rooms - Create Room
router.post('/', requireAuth, validate(CreateRoomSchema), async (req, res, next) => {
  try {
    const user = req.user!;
    const { name, visibility, password, maxParticipants, controlMode, chatEnabled, mediaType, mediaTitle } = req.body;

    const room = await roomStore.createRoom({
      name,
      hostId: user.id,
      hostName: user.name,
      isGuest: user.isGuest,
      visibility: visibility || 'PRIVATE',
      password,
      maxParticipants: maxParticipants || 12,
      controlMode: controlMode || 'EVERYONE',
      chatEnabled: chatEnabled !== false,
      mediaType: mediaType || undefined,
      mediaTitle: mediaTitle || undefined,
    });

    res.status(201).json({
      id: room.id,
      publicId: room.publicId,
      name: room.name,
      visibility: room.visibility,
      inviteUrl: `${APP_URL}/room/${room.publicId}`,
      hostId: room.hostId,
      controlMode: room.controlMode,
      chatEnabled: room.chatEnabled,
      maxParticipants: room.maxParticipants,
      mediaType: room.mediaType,
      mediaTitle: room.mediaTitle,
      status: room.status,
      createdAt: room.createdAt,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/rooms/:publicId - Room Details
router.get('/:publicId', optionalAuth, async (req, res, next) => {
  try {
    const publicId = String(req.params.publicId);
    const room = await roomStore.findByPublicId(publicId);

    if (!room) {
      throw new AppError(404, 'ROOM_NOT_FOUND', 'Room not found');
    }

    if (room.status === 'ENDED' || room.status === 'EXPIRED') {
      throw new AppError(410, 'ROOM_CLOSED', 'This room has ended or expired');
    }

    res.json({
      id: room.id,
      publicId: room.publicId,
      name: room.name,
      visibility: room.visibility,
      hasPassword: !!room.passwordHash,
      locked: room.locked,
      controlMode: room.controlMode,
      maxParticipants: room.maxParticipants,
      chatEnabled: room.chatEnabled,
      status: room.status,
      hostId: room.hostId,
      mediaType: room.mediaType,
      mediaTitle: room.mediaTitle,
      participants: room.participants,
      playback: room.playbackState,
      createdAt: room.createdAt,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/rooms/:publicId/join - Join Room
router.post('/:publicId/join', requireAuth, validate(JoinRoomSchema), async (req, res, next) => {
  try {
    const publicId = String(req.params.publicId);
    const { password, displayName } = req.body;
    const user = req.user!;

    const room = await roomStore.findByPublicId(publicId);

    if (!room) {
      throw new AppError(404, 'ROOM_NOT_FOUND', 'Room not found');
    }

    if (room.status !== 'ACTIVE') {
      throw new AppError(403, 'ROOM_INACTIVE', 'This room is no longer active');
    }

    if (room.locked && room.hostId !== user.id) {
      throw new AppError(403, 'ROOM_LOCKED', 'This room is currently locked by the host');
    }

    if (room.passwordHash && room.hostId !== user.id) {
      if (!password) {
        throw new AppError(401, 'PASSWORD_REQUIRED', 'Password is required to enter this room');
      }
      const match = await bcrypt.compare(password, room.passwordHash);
      if (!match) {
        throw new AppError(403, 'INVALID_PASSWORD', 'Incorrect password');
      }
    }

    // Check capacity
    const activeParticipants = room.participants.filter((p) => p.leftAt === null && !p.removed);
    if (activeParticipants.length >= room.maxParticipants && room.hostId !== user.id) {
      throw new AppError(403, 'ROOM_FULL', 'This room has reached maximum capacity');
    }

    const { participant } = await roomStore.joinRoom(
      publicId,
      { id: user.id, name: user.name, isGuest: user.isGuest },
      displayName
    );

    res.json({
      success: true,
      participant,
      room: {
        publicId: room.publicId,
        name: room.name,
        hostId: room.hostId,
        controlMode: room.controlMode,
        chatEnabled: room.chatEnabled,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/rooms/:publicId/leave - Leave Room
router.post('/:publicId/leave', requireAuth, async (req, res, next) => {
  try {
    const publicId = String(req.params.publicId);
    const user = req.user!;

    const room = await roomStore.findByPublicId(publicId);
    if (!room) throw new AppError(404, 'ROOM_NOT_FOUND', 'Room not found');

    await roomStore.leaveRoom(publicId, user.id);

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/rooms/:publicId - Update Room Settings (Host Only)
router.patch('/:publicId', requireAuth, async (req, res, next) => {
  try {
    const publicId = String(req.params.publicId);
    const user = req.user!;
    const { name, locked, controlMode, chatEnabled } = req.body;

    const room = await roomStore.findByPublicId(publicId);
    if (!room) throw new AppError(404, 'ROOM_NOT_FOUND', 'Room not found');

    if (room.hostId !== user.id) {
      throw new AppError(403, 'FORBIDDEN', 'Only the host can modify room settings');
    }

    const updated = await roomStore.updateRoom(publicId, {
      ...(name !== undefined && { name }),
      ...(locked !== undefined && { locked }),
      ...(controlMode !== undefined && { controlMode }),
      ...(chatEnabled !== undefined && { chatEnabled }),
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// POST /api/rooms/:publicId/end - End Room (Host Only)
router.post('/:publicId/end', requireAuth, async (req, res, next) => {
  try {
    const publicId = String(req.params.publicId);
    const user = req.user!;

    const room = await roomStore.findByPublicId(publicId);
    if (!room) throw new AppError(404, 'ROOM_NOT_FOUND', 'Room not found');

    if (room.hostId !== user.id) {
      throw new AppError(403, 'FORBIDDEN', 'Only the host can end the room');
    }

    await roomStore.endRoom(publicId);

    res.json({ success: true, message: 'Room ended' });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/rooms/:publicId/participants/:participantId - Remove Participant (Host Only)
router.delete('/:publicId/participants/:participantId', requireAuth, async (req, res, next) => {
  try {
    const publicId = String(req.params.publicId);
    const participantId = String(req.params.participantId);
    const user = req.user!;

    const room = await roomStore.findByPublicId(publicId);
    if (!room) throw new AppError(404, 'ROOM_NOT_FOUND', 'Room not found');

    if (room.hostId !== user.id) {
      throw new AppError(403, 'FORBIDDEN', 'Only the host can remove participants');
    }

    await roomStore.removeParticipant(publicId, participantId);

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// POST /api/rooms/:publicId/livekit-token - Mint LiveKit Token
router.post('/:publicId/livekit-token', requireAuth, async (req, res, next) => {
  try {
    const publicId = String(req.params.publicId);
    const user = req.user!;

    const room = await roomStore.findByPublicId(publicId);

    if (!room || room.status !== 'ACTIVE') {
      throw new AppError(404, 'ROOM_NOT_FOUND', 'Room not active or not found');
    }

    const isParticipant =
      room.hostId === user.id ||
      room.participants.some(
        (p) => !p.removed && !p.leftAt && ((user.isGuest && p.guestId === user.id) || (!user.isGuest && p.userId === user.id))
      ) ||
      isUserInSocketRoom(publicId, user.id);

    if (!isParticipant) {
      throw new AppError(403, 'NOT_A_MEMBER', 'You must join the room before requesting a media token');
    }

    const { apiKey, apiSecret, url: livekitUrl } = getLiveKitConfig();
    if (!apiKey || !apiSecret || !livekitUrl) {
      throw new AppError(
        503,
        'LIVEKIT_NOT_CONFIGURED',
        'LiveKit credentials are not configured on this server'
      );
    }

    const roomName = `vt_${room.publicId}`;
    const identity = user.id;

    // Create LiveKit access token
    const at = new AccessToken(apiKey, apiSecret, {
      identity,
      name: user.name,
      ttl: '1h',
    });

    at.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });

    const token = await at.toJwt();

    const iceServers = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      ...(process.env.TURN_URL
        ? [
            {
              urls: process.env.TURN_URL,
              username: process.env.TURN_USERNAME || '',
              credential: process.env.TURN_CREDENTIAL || '',
            },
          ]
        : []),
    ];

    res.json({ token, url: livekitUrl, roomName, identity, iceServers });
  } catch (err) {
    next(err);
  }
});

export { router as roomRouter };
