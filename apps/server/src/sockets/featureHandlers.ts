import { Server as SocketIOServer, Socket } from 'socket.io';
import type { Logger } from 'pino';
import type { SocketUser } from './index.js';
import { getRoomForSocket } from './roomHandlers.js';
import {
  SOCKET_EVENTS,
  PollCreateSchema,
  PollVoteSchema,
  BreakStartSchema,
} from '@vibetogether/shared';
import { nanoid } from 'nanoid';

interface Poll {
  id: string;
  roomId: string;
  question: string;
  options: string[];
  votes: Map<string, number>; // userId -> optionIndex
  createdBy: string;
  createdAt: number;
}

// In-memory polls and break timers
const activePolls = new Map<string, Poll>(); // pollId -> Poll
const activeBreaks = new Map<string, { type: string; endsAt: number }>(); // roomId -> break info
const readyChecks = new Map<string, Set<string>>(); // roomId -> Set of ready userIds

export function featureHandlers(
  io: SocketIOServer,
  socket: Socket,
  user: SocketUser,
  logger: Logger
) {
  // ─── Polls ────────────────────────────────────────────────
  socket.on(SOCKET_EVENTS.POLL_CREATE, (data: unknown) => {
    try {
      const roomId = getRoomForSocket(socket.id);
      if (!roomId) return;

      const parsed = PollCreateSchema.safeParse(data);
      if (!parsed.success) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, {
          code: 'INVALID_POLL',
          message: 'Invalid poll data',
        });
        return;
      }

      const pollId = nanoid(8);
      const poll: Poll = {
        id: pollId,
        roomId,
        question: parsed.data.question,
        options: parsed.data.options,
        votes: new Map(),
        createdBy: user.id,
        createdAt: Date.now(),
      };

      activePolls.set(pollId, poll);

      io.to(roomId).emit(SOCKET_EVENTS.POLL_STARTED, {
        pollId,
        question: poll.question,
        options: poll.options,
        createdBy: user.displayName,
      });

      logger.info({ roomId, pollId }, 'Poll started');
    } catch (err) {
      logger.error({ err }, 'POLL_CREATE error');
    }
  });

  socket.on(SOCKET_EVENTS.POLL_VOTE, (data: unknown) => {
    try {
      const roomId = getRoomForSocket(socket.id);
      if (!roomId) return;

      const parsed = PollVoteSchema.safeParse(data);
      if (!parsed.success) return;

      const poll = activePolls.get(parsed.data.pollId);
      if (!poll || poll.roomId !== roomId) return;

      poll.votes.set(user.id, parsed.data.optionIndex);

      // Compute vote tally
      const tally = new Array(poll.options.length).fill(0);
      for (const optIdx of poll.votes.values()) {
        if (optIdx >= 0 && optIdx < tally.length) {
          tally[optIdx]++;
        }
      }

      io.to(roomId).emit(SOCKET_EVENTS.POLL_UPDATE, {
        pollId: poll.id,
        tally,
        totalVotes: poll.votes.size,
      });
    } catch (err) {
      logger.error({ err }, 'POLL_VOTE error');
    }
  });

  // ─── Breaks ───────────────────────────────────────────────
  socket.on(SOCKET_EVENTS.BREAK_START, (data: unknown) => {
    try {
      const roomId = getRoomForSocket(socket.id);
      if (!roomId) return;

      const parsed = BreakStartSchema.safeParse(data);
      const durationSec = parsed.success ? parsed.data.durationSec : 300;
      const breakType = parsed.success ? parsed.data.type : 'snack';
      const endsAt = Date.now() + durationSec * 1000;

      activeBreaks.set(roomId, { type: breakType, endsAt });

      io.to(roomId).emit(SOCKET_EVENTS.BREAK_STARTED, {
        type: breakType,
        endsAt,
        durationSec,
        initiatedBy: user.displayName,
      });

      logger.info({ roomId, breakType, durationSec }, 'Break started');
    } catch (err) {
      logger.error({ err }, 'BREAK_START error');
    }
  });

  socket.on(SOCKET_EVENTS.BREAK_END, () => {
    try {
      const roomId = getRoomForSocket(socket.id);
      if (!roomId) return;

      activeBreaks.delete(roomId);
      io.to(roomId).emit(SOCKET_EVENTS.BREAK_END, {
        endedBy: user.displayName,
      });
    } catch (err) {
      logger.error({ err }, 'BREAK_END error');
    }
  });

  // ─── Ready Checks ─────────────────────────────────────────
  socket.on(SOCKET_EVENTS.READY_START, () => {
    try {
      const roomId = getRoomForSocket(socket.id);
      if (!roomId) return;

      readyChecks.set(roomId, new Set());
      io.to(roomId).emit(SOCKET_EVENTS.READY_START, {
        initiatedBy: user.displayName,
      });
    } catch (err) {
      logger.error({ err }, 'READY_START error');
    }
  });

  socket.on(SOCKET_EVENTS.READY_ACK, () => {
    try {
      const roomId = getRoomForSocket(socket.id);
      if (!roomId) return;

      if (!readyChecks.has(roomId)) {
        readyChecks.set(roomId, new Set());
      }
      const readySet = readyChecks.get(roomId)!;
      readySet.add(user.id);

      io.to(roomId).emit(SOCKET_EVENTS.READY_STATUS, {
        readyCount: readySet.size,
        userId: user.id,
        displayName: user.displayName,
      });
    } catch (err) {
      logger.error({ err }, 'READY_ACK error');
    }
  });

  // ─── A/V Controls (Mic, Camera, Screen) ───────────────────
  socket.on(SOCKET_EVENTS.AV_STATE_CHANGE, (data: { mic?: boolean; camera?: boolean; screen?: boolean }) => {
    try {
      const roomId = getRoomForSocket(socket.id);
      if (!roomId) return;

      socket.to(roomId).emit(SOCKET_EVENTS.AV_STATE_BROADCAST, {
        socketId: socket.id,
        userId: user.id,
        displayName: user.displayName,
        mic: !!data?.mic,
        camera: !!data?.camera,
        screen: !!data?.screen,
      });
    } catch (err) {
      logger.error({ err }, 'AV_STATE_CHANGE error');
    }
  });
}
