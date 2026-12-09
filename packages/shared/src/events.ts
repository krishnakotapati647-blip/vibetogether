// Socket event names
export const SOCKET_EVENTS = {
  // Room events
  ROOM_JOIN: 'room:join',
  ROOM_LEAVE: 'room:leave',
  ROOM_SNAPSHOT: 'room:snapshot',
  ROOM_PARTICIPANT_JOINED: 'room:participant_joined',
  ROOM_PARTICIPANT_LEFT: 'room:participant_left',
  ROOM_HOST_CHANGED: 'room:host_changed',
  ROOM_SETTINGS_CHANGED: 'room:settings_changed',
  ROOM_LOCKED: 'room:locked',
  ROOM_ENDED: 'room:ended',
  ROOM_ERROR: 'room:error',

  // Video sync events
  VIDEO_LOAD: 'video:load',
  VIDEO_PLAY: 'video:play',
  VIDEO_PAUSE: 'video:pause',
  VIDEO_SEEK: 'video:seek',
  VIDEO_RATE: 'video:rate',
  VIDEO_SYNC: 'video:sync',
  VIDEO_BUFFERING: 'video:buffering',
  VIDEO_READY: 'video:ready',
  VIDEO_ERROR: 'video:error',
  VIDEO_REPORT: 'video:report',

  // Clock sync
  CLOCK_PING: 'clock:ping',
  CLOCK_PONG: 'clock:pong',

  // Chat events
  CHAT_SEND: 'chat:send',
  CHAT_MESSAGE: 'chat:message',
  CHAT_EDIT: 'chat:edit',
  CHAT_EDITED: 'chat:edited',
  CHAT_REACTION: 'chat:reaction',
  CHAT_REACTION_UPDATED: 'chat:reaction_updated',
  CHAT_TYPING: 'chat:typing',
  CHAT_TYPING_UPDATE: 'chat:typing_update',
  CHAT_HISTORY: 'chat:history',
  CHAT_DELETE: 'chat:delete',

  // Reaction events
  REACTION_SEND: 'reaction:send',
  REACTION_BROADCAST: 'reaction:broadcast',
  REACTION_HYPE: 'reaction:hype',

  // Poll events
  POLL_CREATE: 'poll:create',
  POLL_STARTED: 'poll:started',
  POLL_VOTE: 'poll:vote',
  POLL_UPDATE: 'poll:update',
  POLL_END: 'poll:end',

  // Break events
  BREAK_START: 'break:start',
  BREAK_STARTED: 'break:started',
  BREAK_END: 'break:end',
  READY_START: 'ready:start',
  READY_ACK: 'ready:ack',
  READY_STATUS: 'ready:status',

  // Audio / Video & LiveKit state
  AV_STATE_CHANGE: 'av:state_change',
  AV_STATE_BROADCAST: 'av:state_broadcast',
} as const;

export type SocketEvent = (typeof SOCKET_EVENTS)[keyof typeof SOCKET_EVENTS];
