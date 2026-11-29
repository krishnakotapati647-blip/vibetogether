# VibeTogether — API Documentation

> Base URL: `http://localhost:4000/api` (development)

---

## Authentication

All authenticated endpoints require a valid JWT in the `Authorization: Bearer <token>` header or session cookie.

Guest endpoints accept a guest JWT issued by `POST /api/auth/guest`.

---

## Endpoints

### Auth

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/auth/guest` | None | Create guest session (returns guest JWT) |
| POST | `/api/auth/socket-token` | User/Guest | Mint short-lived Socket.IO auth token |
| GET | `/api/auth/me` | User | Get current user profile |

> Note: Primary auth (Google OAuth, credentials) is handled by Auth.js in the Next.js app at `/api/auth/*`.

---

### Rooms

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/rooms` | User/Guest | Create a new room |
| GET | `/api/rooms/:publicId` | User/Guest | Get room details |
| POST | `/api/rooms/:publicId/join` | User/Guest | Join a room |
| POST | `/api/rooms/:publicId/leave` | Participant | Leave a room |
| PATCH | `/api/rooms/:publicId` | Host | Update room settings |
| POST | `/api/rooms/:publicId/lock` | Host | Lock/unlock room |
| POST | `/api/rooms/:publicId/end` | Host | End the room |
| DELETE | `/api/rooms/:publicId/participants/:id` | Host | Remove participant |
| POST | `/api/rooms/:publicId/transfer-host` | Host | Transfer host role |
| POST | `/api/rooms/:publicId/invite` | Host | Generate invitation |
| GET | `/api/rooms/:publicId/invite/:token` | None | Validate invitation |

#### Create Room Request
```json
{
  "name": "Movie Night 🎬",
  "visibility": "PRIVATE",
  "password": "optional-password",
  "maxParticipants": 12,
  "controlMode": "HOST_ONLY",
  "chatEnabled": true,
  "mediaType": "youtube",
  "mediaTitle": "Interstellar"
}
```

#### Create Room Response
```json
{
  "id": "uuid",
  "publicId": "abc123defg",
  "name": "Movie Night 🎬",
  "inviteUrl": "https://app.vibetogether.com/room/abc123defg",
  "hostId": "user-id",
  "status": "ACTIVE",
  "createdAt": "2026-11-29T00:00:00Z"
}
```

---

### LiveKit

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/rooms/:publicId/livekit-token` | Participant | Generate LiveKit access token |

#### LiveKit Token Response
```json
{
  "token": "eyJ...",
  "url": "wss://project.livekit.cloud"
}
```

---

### TMDB (Movie Discovery)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/tmdb/trending/:timeWindow` | None | Trending movies (day/week) |
| GET | `/api/tmdb/movies/popular` | None | Popular movies |
| GET | `/api/tmdb/movies/top-rated` | None | Top rated movies |
| GET | `/api/tmdb/movies/upcoming` | None | Upcoming movies |
| GET | `/api/tmdb/movies/now-playing` | None | Now playing |
| GET | `/api/tmdb/movies/:id` | None | Movie details |
| GET | `/api/tmdb/tv/popular` | None | Popular TV shows |
| GET | `/api/tmdb/tv/top-rated` | None | Top rated TV shows |
| GET | `/api/tmdb/tv/:id` | None | TV show details |
| GET | `/api/tmdb/anime` | None | Anime discovery |
| GET | `/api/tmdb/search` | None | Search movies/TV |
| GET | `/api/tmdb/genres/:type` | None | Genre list |
| GET | `/api/tmdb/discover/:type` | None | Discover with filters |

#### Query Parameters (common)
- `page` (number, default: 1)
- `language` (string, default: "en-US")
- `region` (string, optional)

#### Search Parameters
- `query` (string, required)
- `page` (number)
- `type` (string: "movie" | "tv" | "multi")

---

### Watchlist

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/watchlist` | User | Get user's watchlist |
| POST | `/api/watchlist` | User | Add to watchlist |
| DELETE | `/api/watchlist/:id` | User | Remove from watchlist |
| GET | `/api/lists` | User | Get user's custom lists |
| POST | `/api/lists` | User | Create a custom list |
| PATCH | `/api/lists/:id` | User | Update a custom list |
| DELETE | `/api/lists/:id` | User | Delete a custom list |

---

### User

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/users/profile` | User | Get profile |
| PATCH | `/api/users/profile` | User | Update profile |
| GET | `/api/users/preferences` | User | Get preferences |
| PATCH | `/api/users/preferences` | User | Update preferences |
| GET | `/api/users/history` | User | Watch history |
| DELETE | `/api/users/history` | User | Clear watch history |

---

## Socket.IO Events

### Connection
- Namespace: `/`
- Auth: Socket token from `POST /api/auth/socket-token`

### Room Events

| Event | Direction | Payload | Description |
|-------|-----------|---------|-------------|
| `room:join` | C→S | `{ publicId, password? }` | Join room |
| `room:leave` | C→S | `{}` | Leave room |
| `room:snapshot` | S→C | `{ state, participants, chat[], serverNow }` | Full room state on join |
| `room:participant_joined` | S→Room | `{ participant }` | New participant |
| `room:participant_left` | S→Room | `{ participantId, reason }` | Participant left/removed |
| `room:host_changed` | S→Room | `{ newHostId }` | Host transferred |
| `room:settings_changed` | S→Room | `{ settings }` | Room settings updated |
| `room:locked` | S→Room | `{ locked }` | Room lock state changed |
| `room:ended` | S→Room | `{}` | Room ended by host |

### Video Sync Events

| Event | Direction | Payload | Description |
|-------|-----------|---------|-------------|
| `video:load` | C→S | `{ mediaType, mediaId, title? }` | Load media |
| `video:play` | C→S | `{ baseVersion, positionMs }` | Request play |
| `video:pause` | C→S | `{ baseVersion, positionMs }` | Request pause |
| `video:seek` | C→S | `{ baseVersion, positionMs }` | Request seek |
| `video:rate` | C→S | `{ baseVersion, rate }` | Change speed |
| `video:sync` | S→Room | `{ state: PlaybackState, serverNow }` | Authoritative state update |
| `video:buffering` | C→S | `{ active: boolean }` | Buffering status |
| `video:ready` | C→S | `{ fingerprint? }` | Client ready |
| `video:error` | C→S/S→C | `{ code, message }` | Error report |
| `video:report` | C→S | `{ positionMs, drift }` | Periodic position report |

### Clock Sync

| Event | Direction | Payload | Description |
|-------|-----------|---------|-------------|
| `clock:ping` | C→S | `{ t0 }` | Clock sync request |
| `clock:pong` | S→C | `{ t0, ts }` | Clock sync response |

### Chat Events

| Event | Direction | Payload | Description |
|-------|-----------|---------|-------------|
| `chat:send` | C→S | `{ body }` | Send message |
| `chat:message` | S→Room | `{ id, displayName, body, createdAt }` | New message |
| `chat:typing` | C→S | `{ typing: boolean }` | Typing indicator |
| `chat:typing_update` | S→Room | `{ userId, displayName, typing }` | Typing broadcast |
| `chat:history` | S→C | `{ messages[] }` | Chat history on join |
| `chat:delete` | C→S | `{ messageId }` | Delete message (host) |

### Reaction Events

| Event | Direction | Payload | Description |
|-------|-----------|---------|-------------|
| `reaction:send` | C→S | `{ emoji }` | Send reaction |
| `reaction:broadcast` | S→Room | `{ userId, emoji, displayName }` | Reaction to show |
| `reaction:hype` | S→Room | `{ count, top }` | Hype meter update |

### Poll Events

| Event | Direction | Payload | Description |
|-------|-----------|---------|-------------|
| `poll:create` | C→S | `{ question, options[], timerSec? }` | Create poll |
| `poll:started` | S→Room | `{ pollId, question, options[] }` | Poll started |
| `poll:vote` | C→S | `{ pollId, optionIndex }` | Cast vote |
| `poll:update` | S→Room | `{ pollId, results }` | Live results |
| `poll:end` | S→Room | `{ pollId, finalResults }` | Poll ended |

### Break Events

| Event | Direction | Payload | Description |
|-------|-----------|---------|-------------|
| `break:start` | C→S | `{ type, durationSec }` | Start break |
| `break:started` | S→Room | `{ type, endsAt }` | Break started |
| `break:end` | S→Room | `{}` | Break ended |
| `ready:start` | S→Room | `{}` | Ready check started |
| `ready:ack` | C→S | `{}` | Mark ready |
| `ready:status` | S→Room | `{ ready[], notReady[] }` | Ready status |

---

## Error Responses

All errors follow this format:

```json
{
  "error": {
    "code": "ROOM_NOT_FOUND",
    "message": "Room with the given ID was not found",
    "status": 404
  }
}
```

### Error Codes

| Code | Status | Description |
|------|--------|-------------|
| `UNAUTHORIZED` | 401 | Missing or invalid auth |
| `FORBIDDEN` | 403 | Insufficient permissions |
| `ROOM_NOT_FOUND` | 404 | Room doesn't exist |
| `ROOM_LOCKED` | 403 | Room is locked |
| `ROOM_FULL` | 403 | Room at max capacity |
| `INVALID_PASSWORD` | 403 | Wrong room password |
| `ALREADY_IN_ROOM` | 409 | Already a participant |
| `REMOVED_FROM_ROOM` | 403 | Previously removed |
| `VALIDATION_ERROR` | 400 | Invalid input |
| `RATE_LIMITED` | 429 | Too many requests |
| `INTERNAL_ERROR` | 500 | Server error |

---

## Rate Limits

| Endpoint | Limit |
|----------|-------|
| Auth endpoints | 5 req/min per IP |
| Room creation | 10 req/min per user |
| General API | 100 req/min per user |
| Chat messages | 5 msg/5s per socket |
| Reactions | 10/5s per socket |
| Video commands | 10/s per room |
| TMDB proxy | 40 req/10s per IP |
