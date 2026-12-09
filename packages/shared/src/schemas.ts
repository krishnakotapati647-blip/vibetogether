import { z } from 'zod';

// ─── Enums ──────────────────────────────────────────────────
export const RoomVisibility = z.enum(['PRIVATE', 'PUBLIC']);
export const ControlMode = z.enum(['HOST_ONLY', 'EVERYONE', 'REQUEST']);
export const RoomStatus = z.enum(['ACTIVE', 'ENDED', 'EXPIRED']);
export const ParticipantRole = z.enum(['HOST', 'COHOST', 'MEMBER', 'GUEST']);
export const MediaType = z.enum(['youtube', 'local', 'screen', 'partyclock']);
export const PlaybackStatus = z.enum(['playing', 'paused', 'waiting']);
export const NetworkMode = z.enum(['high', 'balanced', 'datasaver', 'auto']);

export type RoomVisibility = z.infer<typeof RoomVisibility>;
export type ControlMode = z.infer<typeof ControlMode>;
export type RoomStatus = z.infer<typeof RoomStatus>;
export type ParticipantRole = z.infer<typeof ParticipantRole>;
export type MediaType = z.infer<typeof MediaType>;
export type PlaybackStatus = z.infer<typeof PlaybackStatus>;
export type NetworkMode = z.infer<typeof NetworkMode>;

// ─── Playback State ─────────────────────────────────────────
export const PlaybackStateSchema = z.object({
  version: z.number(),
  mediaId: z.string().nullable(),
  mediaType: MediaType.nullable(),
  status: PlaybackStatus,
  anchorPositionMs: z.number(),
  anchorServerTs: z.number(),
  rate: z.number().default(1),
  hostId: z.string(),
  controlMode: ControlMode,
  updatedBy: z.string(),
});
export type PlaybackState = z.infer<typeof PlaybackStateSchema>;

// ─── Room ───────────────────────────────────────────────────
export const CreateRoomSchema = z.object({
  name: z.string().min(1).max(100),
  visibility: RoomVisibility.default('PRIVATE'),
  password: z.string().min(4).max(50).optional(),
  maxParticipants: z.number().int().min(2).max(50).default(12),
  controlMode: ControlMode.default('HOST_ONLY'),
  chatEnabled: z.boolean().default(true),
  mediaType: MediaType.optional(),
  mediaTitle: z.string().max(200).optional(),
});
export type CreateRoomInput = z.infer<typeof CreateRoomSchema>;

export const JoinRoomSchema = z.object({
  password: z.string().optional(),
  displayName: z.string().min(1).max(50).optional(),
});
export type JoinRoomInput = z.infer<typeof JoinRoomSchema>;

// ─── Socket Payloads ────────────────────────────────────────
export const VideoLoadSchema = z.object({
  mediaType: MediaType,
  mediaId: z.string().min(1),
  title: z.string().max(200).optional(),
});

export const VideoCommandSchema = z.object({
  baseVersion: z.number(),
  positionMs: z.number().min(0),
});

export const VideoRateSchema = z.object({
  baseVersion: z.number(),
  rate: z.number().min(0.25).max(2),
});

export const VideoBufferingSchema = z.object({
  active: z.boolean(),
});

export const VideoReadySchema = z.object({
  fingerprint: z.object({
    name: z.string(),
    sizeBytes: z.number(),
    durationSec: z.number(),
    mimeType: z.string(),
    partialHash: z.string(),
  }).optional(),
});

export const ChatSendSchema = z.object({
  body: z.string().trim().min(1).max(500),
  replyToId: z.string().min(1).optional(),
});

export const ChatEditSchema = z.object({
  messageId: z.string().min(1),
  body: z.string().trim().min(1).max(500),
});

export const ChatReactionSchema = z.object({
  messageId: z.string().min(1),
  emoji: z.string().trim().min(1).max(16),
});

export const ChatHistoryRequestSchema = z.object({
  limit: z.number().int().min(1).max(100).optional(),
});

export const AvStateChangeSchema = z.object({
  publicId: z.string().optional(),
  roomId: z.string().optional(),
  micEnabled: z.boolean().optional(),
  camEnabled: z.boolean().optional(),
  mic: z.boolean().optional(),
  camera: z.boolean().optional(),
  screen: z.boolean().optional(),
});

export const ReactionSendSchema = z.object({
  emoji: z.string().min(1).max(10),
});

export const PollCreateSchema = z.object({
  question: z.string().min(1).max(200),
  options: z.array(z.string().min(1).max(100)).min(2).max(6),
  timerSec: z.number().int().min(10).max(300).optional(),
});

export const PollVoteSchema = z.object({
  pollId: z.string(),
  optionIndex: z.number().int().min(0),
});

export const BreakStartSchema = z.object({
  type: z.enum(['snack', 'bathroom', 'custom']),
  durationSec: z.number().int().min(30).max(900).default(300),
});

export const ClockPingSchema = z.object({
  t0: z.number(),
});

// ─── Participant ────────────────────────────────────────────
export const ParticipantSchema = z.object({
  id: z.string(),
  userId: z.string().nullable(),
  guestId: z.string().nullable(),
  displayName: z.string(),
  avatar: z.string().nullable(),
  role: ParticipantRole,
  joinedAt: z.string(),
  isOnline: z.boolean().default(true),
});
export type Participant = z.infer<typeof ParticipantSchema>;

// ─── Chat Message ───────────────────────────────────────────
export const ChatReactionSummarySchema = z.object({
  emoji: z.string(),
  count: z.number().int().nonnegative(),
  userIds: z.array(z.string()),
});
export type ChatReactionSummary = z.infer<typeof ChatReactionSummarySchema>;

export const ChatReplyPreviewSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  body: z.string(),
  userId: z.string().nullable().optional(),
});
export type ChatReplyPreview = z.infer<typeof ChatReplyPreviewSchema>;

export const ChatMessageSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  body: z.string(),
  createdAt: z.string(),
  editedAt: z.string().nullable().optional(),
  userId: z.string().nullable().optional(),
  guestId: z.string().nullable().optional(),
  type: z.enum(['TEXT', 'SYSTEM']).default('TEXT'),
  replyToId: z.string().nullable().optional(),
  replyTo: ChatReplyPreviewSchema.nullable().optional(),
  reactions: z.array(ChatReactionSummarySchema).optional(),
});
export type ChatMessage = z.infer<typeof ChatMessageSchema>;

// ─── Room Snapshot ──────────────────────────────────────────
export const RoomSnapshotSchema = z.object({
  room: z.object({
    publicId: z.string(),
    name: z.string(),
    hostId: z.string(),
    locked: z.boolean(),
    controlMode: ControlMode,
    chatEnabled: z.boolean(),
    maxParticipants: z.number(),
    mediaType: z.string().nullable(),
    mediaTitle: z.string().nullable(),
  }),
  playback: PlaybackStateSchema.nullable(),
  participants: z.array(ParticipantSchema),
  chat: z.array(ChatMessageSchema),
  serverNow: z.number(),
});
export type RoomSnapshot = z.infer<typeof RoomSnapshotSchema>;

// ─── File Fingerprint ───────────────────────────────────────
export const FileFingerprintSchema = z.object({
  name: z.string(),
  sizeBytes: z.number(),
  durationSec: z.number(),
  mimeType: z.string(),
  partialHash: z.string(),
});
export type FileFingerprint = z.infer<typeof FileFingerprintSchema>;

// ─── API Responses ──────────────────────────────────────────
export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    status: z.number(),
  }),
});

export const RoomResponseSchema = z.object({
  id: z.string(),
  publicId: z.string(),
  name: z.string(),
  inviteUrl: z.string(),
  hostId: z.string(),
  status: RoomStatus,
  createdAt: z.string(),
});
