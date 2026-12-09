// Application-wide constants

export const APP_NAME = 'VibeTogether';
export const APP_DESCRIPTION = 'Watch Movies Together, Even When Miles Apart';

// Room defaults
export const DEFAULT_MAX_PARTICIPANTS = 12;
export const MAX_CAMERA_PUBLISHERS = 8;
export const ROOM_IDLE_EXPIRY_HOURS = 6;
export const ROOM_HARD_MAX_HOURS = 24;
export const ROOM_ID_LENGTH = 10;

// Sync engine
export const CLOCK_SYNC_SAMPLES = 8;
export const CLOCK_SYNC_KEEP_BEST = 5;
export const CLOCK_RESYNC_INTERVAL_MS = 30_000;
export const DRIFT_CHECK_INTERVAL_MS = 500;
export const DRIFT_SOFT_THRESHOLD_MS = 250;
export const DRIFT_HARD_THRESHOLD_MS = 2000;
export const HARD_SEEK_COOLDOWN_MS = 1000;
export const SOFT_CORRECT_RATE_FAST = 1.05;
export const SOFT_CORRECT_RATE_SLOW = 0.95;
export const BUFFERING_DEBOUNCE_MS = 1500;
export const BUFFERING_WAIT_TIMEOUT_MS = 8000;
export const RESUME_LEAD_TIME_MS = 500;

// Chat
export const CHAT_MAX_LENGTH = 500;
export const CHAT_HISTORY_SIZE = 100;
export const CHAT_EDIT_WINDOW_MS = 60 * 60 * 1000; // 60 minutes
export const CHAT_RATE_LIMIT = { count: 5, windowSec: 5 };
export const CHAT_EDIT_RATE_LIMIT = { count: 10, windowSec: 10 };
export const CHAT_REACTION_RATE_LIMIT = { count: 20, windowSec: 10 };
export const CHAT_REACTION_EMOJIS = ['❤️', '👍', '🔥', '😂', '😮', '😢'] as const;

// Reactions
export const REACTION_RATE_LIMIT = { count: 10, windowSec: 5 };
export const REACTION_BUCKET_SEC = 5;

// Video commands
export const VIDEO_COMMAND_RATE_LIMIT = { count: 10, windowSec: 1 };

// Network quality
export const NETWORK_TIER_HYSTERESIS_MS = 10_000;

// YouTube URL patterns
export const YOUTUBE_URL_REGEX = /^(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})(?:\S*)?$/;

// TMDB
export const TMDB_IMAGE_BASE_URL = 'https://image.tmdb.org/t/p';
export const TMDB_CACHE_TTL = {
  trending: 30 * 60,      // 30 min
  details: 24 * 60 * 60,  // 24 h
  genres: 7 * 24 * 60 * 60, // 7 days
  search: 10 * 60,        // 10 min
};

// Design tokens (for reference in code)
export const COLORS = {
  background: '#07060d',
  backgroundAlt: '#0b0f24',
  surfaceGlass: 'rgba(255, 255, 255, 0.04)',
  surfaceBorder: 'rgba(255, 255, 255, 0.08)',
  accentPrimary: '#7c5cff',
  accentSecondary: '#3ea6ff',
  success: '#34d399',
  warning: '#fbbf24',
  danger: '#f87171',
  textPrimary: '#f0f0f5',
  textSecondary: '#a0a0b8',
  textMuted: '#6b6b80',
};
