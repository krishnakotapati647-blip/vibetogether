# VibeTogether — Database Schema

> PostgreSQL + Prisma ORM | Redis for hot state

---

## Entity Relationship Diagram

```mermaid
erDiagram
    User ||--o{ Account : has
    User ||--o{ Session : has
    User ||--o{ Room : hosts
    User ||--o{ RoomParticipant : joins
    User ||--o{ ChatMessage : sends
    User ||--o{ Watchlist : manages
    User ||--o{ MovieList : creates
    User ||--o{ WatchHistory : tracks
    User ||--o| UserPreference : configures

    Room ||--o{ RoomParticipant : contains
    Room ||--o{ RoomInvitation : has
    Room ||--o{ ChatMessage : contains
    Room ||--o{ Reaction : receives
    Room ||--o| PlaybackState : tracks
    Room ||--o| PartyRecap : generates
```

---

## Prisma Models

### User
| Field | Type | Constraints |
|-------|------|------------|
| id | String | @id @default(cuid()) |
| email | String? | @unique |
| emailVerified | DateTime? | |
| username | String? | @unique |
| name | String? | |
| image | String? | |
| passwordHash | String? | |
| createdAt | DateTime | @default(now()) |
| updatedAt | DateTime | @updatedAt |

**Relations:** accounts[], sessions[], rooms[] (hosted), participants[], messages[], watchlist[], lists[], history[], preferences?

### Account (Auth.js)
| Field | Type | Constraints |
|-------|------|------------|
| id | String | @id @default(cuid()) |
| userId | String | FK → User |
| type | String | |
| provider | String | |
| providerAccountId | String | |
| refresh_token | String? | |
| access_token | String? | |
| expires_at | Int? | |
| token_type | String? | |
| scope | String? | |
| id_token | String? | |
| session_state | String? | |

**Unique:** @@unique([provider, providerAccountId])

### Session (Auth.js)
| Field | Type | Constraints |
|-------|------|------------|
| id | String | @id @default(cuid()) |
| sessionToken | String | @unique |
| userId | String | FK → User |
| expires | DateTime | |

### Room
| Field | Type | Constraints |
|-------|------|------------|
| id | String | @id @default(uuid()) |
| publicId | String | @unique (nanoid, 10 chars) |
| name | String | |
| hostId | String | FK → User |
| visibility | RoomVisibility | @default(PRIVATE) |
| passwordHash | String? | |
| locked | Boolean | @default(false) |
| controlMode | ControlMode | @default(HOST_ONLY) |
| maxParticipants | Int | @default(12) |
| chatEnabled | Boolean | @default(true) |
| waitForBuffering | Boolean | @default(true) |
| status | RoomStatus | @default(ACTIVE) |
| mediaType | String? | |
| mediaTitle | String? | |
| expiresAt | DateTime | |
| createdAt | DateTime | @default(now()) |
| endedAt | DateTime? | |

**Indexes:** @@index([hostId]), @@index([status])

### RoomParticipant
| Field | Type | Constraints |
|-------|------|------------|
| id | String | @id @default(uuid()) |
| roomId | String | FK → Room |
| userId | String? | FK → User (null for guests) |
| guestId | String? | |
| displayName | String | |
| avatar | String? | |
| role | ParticipantRole | |
| joinedAt | DateTime | @default(now()) |
| leftAt | DateTime? | |
| removed | Boolean | @default(false) |

**Indexes:** @@index([roomId]), @@index([userId])

### RoomInvitation
| Field | Type | Constraints |
|-------|------|------------|
| id | String | @id @default(uuid()) |
| roomId | String | FK → Room |
| tokenHash | String | @unique |
| expiresAt | DateTime | |
| maxUses | Int? | |
| uses | Int | @default(0) |
| createdAt | DateTime | @default(now()) |

### PlaybackState
| Field | Type | Constraints |
|-------|------|------------|
| roomId | String | @id (FK → Room) |
| mediaType | String? | |
| mediaRef | String? | |
| positionMs | Int | @default(0) |
| status | String | @default("paused") |
| rate | Float | @default(1.0) |
| updatedAt | DateTime | @updatedAt |

### ChatMessage
| Field | Type | Constraints |
|-------|------|------------|
| id | String | @id @default(uuid()) |
| roomId | String | FK → Room |
| userId | String? | FK → User |
| guestId | String? | |
| displayName | String | |
| body | String | max 500 chars |
| type | MessageType | @default(TEXT) |
| createdAt | DateTime | @default(now()) |

**Indexes:** @@index([roomId, createdAt])

### Reaction
| Field | Type | Constraints |
|-------|------|------------|
| id | String | @id @default(uuid()) |
| roomId | String | FK → Room |
| userId | String? | |
| emoji | String | |
| positionMs | Int? | |
| createdAt | DateTime | @default(now()) |

**Indexes:** @@index([roomId])

### WatchHistory
| Field | Type | Constraints |
|-------|------|------------|
| id | String | @id @default(uuid()) |
| userId | String | FK → User |
| tmdbId | Int | |
| mediaType | String | (movie/tv) |
| title | String? | |
| posterPath | String? | |
| watchedAt | DateTime | @default(now()) |

**Indexes:** @@index([userId])

### Watchlist
| Field | Type | Constraints |
|-------|------|------------|
| id | String | @id @default(uuid()) |
| userId | String | FK → User |
| tmdbId | Int | |
| mediaType | String | (movie/tv) |
| title | String? | |
| posterPath | String? | |
| addedAt | DateTime | @default(now()) |

**Unique:** @@unique([userId, tmdbId, mediaType])

### MovieList
| Field | Type | Constraints |
|-------|------|------------|
| id | String | @id @default(uuid()) |
| userId | String | FK → User |
| name | String | |
| description | String? | |
| isPublic | Boolean | @default(false) |
| items | Json | |
| createdAt | DateTime | @default(now()) |
| updatedAt | DateTime | @updatedAt |

### UserPreference
| Field | Type | Constraints |
|-------|------|------------|
| userId | String | @id (FK → User) |
| networkMode | String | @default("auto") |
| movieModeMic | Boolean | @default(true) |
| theme | String | @default("dark") |
| locale | String | @default("en") |
| notifications | Boolean | @default(true) |
| autoplayTrailers | Boolean | @default(true) |

### PartyRecap
| Field | Type | Constraints |
|-------|------|------------|
| roomId | String | @id (FK → Room) |
| durationSec | Int | |
| participantCount | Int | |
| messageCount | Int | |
| reactionCount | Int | |
| stats | Json | |
| topMoments | Json | |
| createdAt | DateTime | @default(now()) |

---

## Enums

```prisma
enum RoomVisibility  { PRIVATE PUBLIC }
enum ControlMode     { HOST_ONLY EVERYONE REQUEST }
enum RoomStatus      { ACTIVE ENDED EXPIRED }
enum ParticipantRole { HOST COHOST MEMBER GUEST }
enum MessageType     { TEXT SYSTEM }
```

---

## Redis Key Schema

| Key Pattern | Type | TTL | Purpose |
|-------------|------|-----|---------|
| `room:{id}:meta` | Hash | Room expiry | Room metadata (name, lock, host, control mode) |
| `room:{id}:playback` | Hash | Room expiry | Live playback state (version, anchor, rate, status) |
| `room:{id}:participants` | Hash | Room expiry | Active participants (socketId → role, name, status) |
| `room:{id}:chat` | List | Room expiry | Last 100 messages (capped) |
| `room:{id}:reactions:{bucket}` | Hash | 24h | Reaction counts per 5s bucket |
| `room:{id}:poll:{pollId}` | Hash | Room expiry | Poll options, votes, state |
| `room:{id}:break` | Hash | Room expiry | Active break state |
| `rl:{scope}:{key}` | String | Window | Rate limit counters |
| `tmdb:{endpoint}:{hash}` | String | Per endpoint | Cached TMDB responses |
| `guest:{guestId}` | String | 24h | Guest session data |

---

## Migration Strategy

1. Initial migration creates all tables and enums
2. Seed script creates development data
3. Migrations committed to repo
4. Production uses `prisma migrate deploy`
