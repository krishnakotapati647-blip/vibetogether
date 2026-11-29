import { prisma } from '@vibetogether/database';
import { nanoid } from 'nanoid';
import bcrypt from 'bcryptjs';

export interface RoomRecord {
  id: string;
  publicId: string;
  name: string;
  hostId: string;
  visibility: 'PRIVATE' | 'PUBLIC';
  passwordHash: string | null;
  locked: boolean;
  controlMode: 'HOST_ONLY' | 'EVERYONE' | 'REQUEST';
  maxParticipants: number;
  chatEnabled: boolean;
  status: 'ACTIVE' | 'ENDED' | 'EXPIRED';
  mediaType: string | null;
  mediaTitle: string | null;
  expiresAt: Date;
  createdAt: Date;
  endedAt: Date | null;
  participants: ParticipantRecord[];
  playbackState?: {
    mediaType: string | null;
    mediaRef: string | null;
    positionMs: number;
    status: string;
    rate: number;
  } | null;
}

export interface ParticipantRecord {
  id: string;
  roomId: string;
  userId: string | null;
  guestId: string | null;
  displayName: string;
  avatar: string | null;
  role: 'HOST' | 'COHOST' | 'MEMBER' | 'GUEST';
  joinedAt: Date;
  leftAt: Date | null;
  removed: boolean;
}

// In-memory fallback repository when DB is offline or in testing
const inMemoryRooms = new Map<string, RoomRecord>();

let isDbReachable: boolean | null = null;

export const isStrictProduction = () =>
  process.env.NODE_ENV === 'production' || process.env.REQUIRE_DATABASE === 'true';

export async function checkDbConnectivity(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    isDbReachable = true;
    return true;
  } catch (err) {
    isDbReachable = false;
    if (isStrictProduction()) {
      console.error('FATAL: Database connection failed in production mode:', err);
      throw new Error(
        'DATABASE_UNAVAILABLE: PostgreSQL is required in production. In-memory fallback is disabled to prevent permanent data loss.'
      );
    }
    return false;
  }
}

export const roomStore = {
  checkDbConnectivity,

  getStorageInfo() {
    return {
      mode: isDbReachable ? 'POSTGRESQL' : 'IN_MEMORY_FALLBACK',
      isDbReachable: !!isDbReachable,
      isStrictProduction: isStrictProduction(),
      inMemoryRoomCount: inMemoryRooms.size,
    };
  },

  async createRoom(data: {
    name: string;
    hostId: string;
    hostName: string;
    isGuest: boolean;
    visibility?: 'PRIVATE' | 'PUBLIC';
    password?: string;
    maxParticipants?: number;
    controlMode?: 'HOST_ONLY' | 'EVERYONE' | 'REQUEST';
    chatEnabled?: boolean;
    mediaType?: string;
    mediaTitle?: string;
  }): Promise<RoomRecord> {
    const publicId = nanoid(10);
    const passwordHash = data.password ? await bcrypt.hash(data.password, 10) : null;
    const expiresAt = new Date(Date.now() + 6 * 60 * 60 * 1000);
    const id = nanoid();

    const dbOnline = await checkDbConnectivity();
    if (dbOnline) {
      try {
        await prisma.user.upsert({
          where: { id: data.hostId },
          update: { name: data.hostName },
          create: {
            id: data.hostId,
            email: data.isGuest ? null : `${data.hostId}@vibetogether.local`,
            name: data.hostName,
          },
        });

        const created = await prisma.room.create({
          data: {
            publicId,
            name: data.name,
            hostId: data.hostId,
            visibility: data.visibility || 'PRIVATE',
            passwordHash,
            maxParticipants: data.maxParticipants || 12,
            controlMode: data.controlMode || 'HOST_ONLY',
            chatEnabled: data.chatEnabled !== false,
            mediaType: data.mediaType || null,
            mediaTitle: data.mediaTitle || null,
            expiresAt,
            participants: {
              create: {
                userId: data.isGuest ? null : data.hostId,
                guestId: data.isGuest ? data.hostId : null,
                displayName: data.hostName,
                role: 'HOST',
              },
            },
            playbackState: {
              create: {
                mediaType: data.mediaType || null,
                positionMs: 0,
                status: 'paused',
                rate: 1.0,
              },
            },
          },
          include: {
            participants: true,
            playbackState: true,
          },
        });

        return created as unknown as RoomRecord;
      } catch (err) {
        if (isStrictProduction()) {
          throw err;
        }
        console.warn('PostgreSQL write failed, falling back to memory store:', err);
        isDbReachable = false;
      }
    }

    // Memory Store fallback (allowed only in non-production environments)
    const participant: ParticipantRecord = {
      id: nanoid(),
      roomId: id,
      userId: data.isGuest ? null : data.hostId,
      guestId: data.isGuest ? data.hostId : null,
      displayName: data.hostName,
      avatar: null,
      role: 'HOST',
      joinedAt: new Date(),
      leftAt: null,
      removed: false,
    };

    const room: RoomRecord = {
      id,
      publicId,
      name: data.name,
      hostId: data.hostId,
      visibility: data.visibility || 'PRIVATE',
      passwordHash,
      locked: false,
      controlMode: data.controlMode || 'HOST_ONLY',
      maxParticipants: data.maxParticipants || 12,
      chatEnabled: data.chatEnabled !== false,
      status: 'ACTIVE',
      mediaType: data.mediaType || null,
      mediaTitle: data.mediaTitle || null,
      expiresAt,
      createdAt: new Date(),
      endedAt: null,
      participants: [participant],
      playbackState: {
        mediaType: data.mediaType || null,
        mediaRef: null,
        positionMs: 0,
        status: 'paused',
        rate: 1.0,
      },
    };

    inMemoryRooms.set(publicId, room);
    return room;
  },

  async findByPublicId(publicId: string): Promise<RoomRecord | null> {
    const dbOnline = await checkDbConnectivity();
    if (dbOnline) {
      try {
        const found = await prisma.room.findUnique({
          where: { publicId },
          include: {
            participants: {
              where: { leftAt: null, removed: false },
            },
            playbackState: true,
          },
        });
        if (found) return found as unknown as RoomRecord;
      } catch (err) {
        if (isStrictProduction()) throw err;
        isDbReachable = false;
      }
    }

    const mem = inMemoryRooms.get(publicId);
    if (!mem) return null;
    return {
      ...mem,
      participants: mem.participants.filter((p) => p.leftAt === null && !p.removed),
    };
  },

  async joinRoom(
    publicId: string,
    user: { id: string; name: string; isGuest: boolean },
    displayName?: string
  ): Promise<{ room: RoomRecord; participant: ParticipantRecord }> {
    const room = await this.findByPublicId(publicId);
    if (!room) throw new Error('ROOM_NOT_FOUND');

    const nameToUse = displayName?.trim() || user.name || 'Party Member';

    const dbOnline = await checkDbConnectivity();
    if (dbOnline) {
      try {
        let participant = room.participants.find((p) =>
          (user.isGuest && p.guestId === user.id) || (!user.isGuest && p.userId === user.id)
        );

        if (!participant) {
          const created = await prisma.roomParticipant.create({
            data: {
              roomId: room.id,
              userId: user.isGuest ? null : user.id,
              guestId: user.isGuest ? user.id : null,
              displayName: nameToUse,
              role: room.hostId === user.id ? 'HOST' : 'MEMBER',
            },
          });
          participant = created as unknown as ParticipantRecord;
        }

        return { room, participant };
      } catch (err) {
        if (isStrictProduction()) throw err;
        isDbReachable = false;
      }
    }

    // Memory Store Join
    let participant = room.participants.find((p) =>
      (user.isGuest && p.guestId === user.id) || (!user.isGuest && p.userId === user.id)
    );

    if (!participant) {
      participant = {
        id: nanoid(),
        roomId: room.id,
        userId: user.isGuest ? null : user.id,
        guestId: user.isGuest ? user.id : null,
        displayName: nameToUse,
        avatar: null,
        role: room.hostId === user.id ? 'HOST' : 'MEMBER',
        joinedAt: new Date(),
        leftAt: null,
        removed: false,
      };
      room.participants.push(participant);
    } else {
      participant.leftAt = null;
      participant.removed = false;
    }

    inMemoryRooms.set(publicId, room);
    return { room, participant };
  },

  async leaveRoom(publicId: string, userId: string) {
    const dbOnline = await checkDbConnectivity();
    if (dbOnline) {
      try {
        const room = await prisma.room.findUnique({ where: { publicId } });
        if (room) {
          await prisma.roomParticipant.updateMany({
            where: {
              roomId: room.id,
              OR: [{ userId }, { guestId: userId }],
              leftAt: null,
            },
            data: { leftAt: new Date() },
          });
        }
      } catch (err) {
        if (isStrictProduction()) throw err;
        isDbReachable = false;
      }
    }

    const mem = inMemoryRooms.get(publicId);
    if (mem) {
      for (const p of mem.participants) {
        if (p.userId === userId || p.guestId === userId) {
          p.leftAt = new Date();
        }
      }
    }
  },

  async updateRoom(publicId: string, updates: Partial<RoomRecord>): Promise<RoomRecord> {
    const dbOnline = await checkDbConnectivity();
    if (dbOnline) {
      try {
        const updated = await prisma.room.update({
          where: { publicId },
          data: updates as any,
          include: { participants: true, playbackState: true },
        });
        return updated as unknown as RoomRecord;
      } catch (err) {
        if (isStrictProduction()) throw err;
        isDbReachable = false;
      }
    }

    const mem = inMemoryRooms.get(publicId);
    if (!mem) throw new Error('ROOM_NOT_FOUND');
    Object.assign(mem, updates);
    inMemoryRooms.set(publicId, mem);
    return mem;
  },

  async endRoom(publicId: string) {
    await this.updateRoom(publicId, { status: 'ENDED', endedAt: new Date() });
  },

  async removeParticipant(publicId: string, participantId: string) {
    const dbOnline = await checkDbConnectivity();
    if (dbOnline) {
      try {
        await prisma.roomParticipant.update({
          where: { id: participantId },
          data: { removed: true, leftAt: new Date() },
        });
      } catch (err) {
        if (isStrictProduction()) throw err;
        isDbReachable = false;
      }
    }

    const mem = inMemoryRooms.get(publicId);
    if (mem) {
      const p = mem.participants.find((part) => part.id === participantId);
      if (p) {
        p.removed = true;
        p.leftAt = new Date();
      }
    }
  },

  resetForTests() {
    inMemoryRooms.clear();
    isDbReachable = null;
  },
};
