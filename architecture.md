# VibeTogether — Architecture & Development Plan

> Status: **Planning document (pre-implementation).** No application code has been written yet.
> Scope: full-stack real-time watch party platform with YouTube, local-file, screen-share and "Party Clock" (any-OTT) modes.
> Reference studied: `reelipse.com` (home page + `/watch-party`), analysed on 29 Nov 2026.

---

## 0. How to read this document

| Section | Purpose |
|---|---|
| 1 | What the reference site does (observed) and how VibeTogether differs |
| 2 | Goals, non-goals, legal boundaries |
| 3 | System architecture |
| 4 | Tech stack decisions and caveats |
| 5 | Monorepo structure |
| 6 | Design system and homepage |
| 7 | Rooms, roles, permissions |
| 8 | **Playback synchronization engine (core module)** |
| 9 | Media modes (YouTube / Local / Screen share / Party Clock) |
| 10 | LiveKit voice and video |
| 11 | Chat, reactions, polls, breaks, recap |
| 12 | Smart Network Mode |
| 13 | Movie discovery (TMDB) |
| 14 | Authentication |
| 15 | Data model (Prisma) and Redis keys |
| 16 | Security |
| 17 | Testing strategy |
| 18 | DevOps and deployment |
| 19 | Phased implementation plan |
| 20 | Risks and open decisions |
| 21 | Environment variables |

---

## 1. Reference analysis

### 1.1 What Reelipse does (observed from public pages)

**Home page (discovery product)**
- TMDB-powered catalogue: trending (refreshed every ~30 min), in cinemas, coming soon (with countdown), trending TV, trending in India, anime, "movies like X".
- A "verdict" label derived from TMDB scores (Absolute Cinema ≥ 7.9, Worth the Hype 7–7.8, Popcorn Flick 6–6.9, Snoozefest < 6; minimum 40 ratings).
- Mood browsing (feel-good, mind-bending, tearjerker…), AI tools (Pick For Me, Mood Match, Blend, Movie Map), watch orders, curated lists.
- Watchlist stored in the browser (no account required).
- Multi-language UI, including Telugu, Hindi, Tamil and others.
- Attribution: TMDB (metadata), JustWatch (streaming availability), Trakt (related titles).

**Watch Party page (`/watch-party`)**
- No sign-up, no extension. Name + emoji avatar to join. Private link + party code + QR code. WhatsApp/Telegram/X share buttons.
- Four modes: **Any OTT** (each person plays their own Netflix/Prime/etc. and a shared party clock with a 3-2-1 countdown keeps everyone aligned), **YouTube**, **Video file** (each user opens their own copy, nothing uploaded, speed nudges to avoid drift), **Screen share** (DRM-protected services show black).
- Face cams + voice, speaking glow, per-friend volume, picture-in-picture "pop-out faces".
- **Movie-mode mic:** muted while film plays, hold Space to talk (avoids echo from TV audio).
- Snack/bathroom breaks, live emoji reactions + hype meter, polls and 5-star rating, "Call it" predictions revealed at the end, ||spoiler|| tags, ready check, host lock / host-only control / mute / remove, party recap.
- Peer-to-peer calls, recommended up to ~8 people.
- Terms gate: 18+ or parental permission, conduct rules.

### 1.2 What VibeTogether does differently (original identity, improved UX)

| Area | Reference approach | VibeTogether approach |
|---|---|---|
| Transport | Peer-to-peer mesh (limits to ~8) | **LiveKit SFU** → stable group calls, server-side quality adaptation, larger rooms |
| Sync authority | Host/peer driven | **Server-authoritative state** in Redis with versioning, clock offset and drift correction |
| Persistence | Mostly ephemeral | Accounts, history, watchlists, recaps (optional; guests still supported) |
| Moderation | Host controls | Host controls + roles + request-permission mode + audit trail |
| Network | Advice only ("turn cameras off") | **Smart Network Mode** with measured adaptation |
| Identity | Reelipse brand | Original brand, dark cinematic purple/blue design system, no copied assets or code |

> **Addition beyond the written spec:** a fourth viewing mode, **Party Clock (Any OTT)**. It is legally clean (we never touch the stream), works for Netflix/Prime/JioHotstar/Aha users in India, and is a major reason people use watch-party tools. Included as Mode D; can be dropped if out of scope.

---

## 2. Goals, non-goals, legal boundaries

### 2.1 Priorities (in order)
1. Synchronization accuracy
2. Low-latency communication
3. Low-bandwidth behaviour
4. Security and privacy
5. Responsive UI
6. Scalability
7. UX polish

### 2.2 Non-goals / hard boundaries
- **No DRM circumvention.** Protected OTT content in screen share will appear black; the UI says so.
- **No server-side hosting or streaming of copyrighted movies.** Local-file mode is device-only.
- **No scraping or re-hosting** of reference-site code, branding, copy or assets.
- **YouTube:** use the official IFrame Player API only; no hiding ads, no overlays covering the player, no downloading.
- **TMDB:** attribution is required (logo + "This product uses the TMDB API but is not endorsed or certified by TMDB"). Cache within TMDB's terms; do not mirror their whole dataset.
- We do not claim identical quality on poor networks (see §12).

---

## 3. System architecture

```
                          ┌───────────────────────────────┐
                          │         Cloudflare            │
                          │  CDN · WAF · DNS · R2 (assets)│
                          └──────────────┬────────────────┘
                                         │
          ┌──────────────────────────────┼───────────────────────────────┐
          │                              │                               │
 ┌────────▼─────────┐          ┌─────────▼──────────┐           ┌────────▼────────┐
 │  Next.js (web)   │  HTTPS   │  Express API       │   WSS     │  LiveKit Server │
 │  Vercel          │─────────▶│  REST + Socket.IO  │           │  (SFU) + TURN   │
 │  Auth.js         │          │  (Node, TS)        │           │  Cloud or VPS   │
 └────────┬─────────┘          └───┬───────────┬────┘           └────────▲────────┘
          │                        │           │                         │
          │  WSS (Socket.IO)       │           │ token mint (server only)│
          └────────────────────────┤           └─────────────────────────┘
                                   │
                  ┌────────────────┼──────────────────┐
                  │                │                  │
           ┌──────▼──────┐  ┌──────▼───────┐   ┌──────▼───────┐
           │ PostgreSQL  │  │    Redis     │   │ TMDB API     │
           │ (Prisma)    │  │ room state,  │   │ (via server  │
           │ durable data│  │ pub/sub,     │   │  proxy+cache)│
           └─────────────┘  │ rate limits  │   └──────────────┘
                            └──────────────┘
```

### 3.1 Key architectural decisions

| # | Decision | Reason |
|---|---|---|
| D1 | Express + Socket.IO is the **single authority** for room state | Prevents client-trusted permissions and divergent state |
| D2 | Redis holds hot room state; PostgreSQL holds durable records | High-frequency playback events never hit Postgres |
| D3 | LiveKit (SFU) for all audio/video/screen-share tracks | Avoids O(n²) mesh uploads; built-in simulcast, adaptive stream, reconnection, TURN |
| D4 | Screen share is a **LiveKit screen track**, not hand-rolled peer connections | Same WebRTC underneath, far fewer failure modes |
| D5 | Local-file mode shares **only fingerprints and timestamps**, never video bytes | Privacy + legality + bandwidth |
| D6 | Socket.IO **WebSocket-only transport** + Redis adapter | Avoids sticky-session requirement on multiple instances |
| D7 | Next.js and API share a parent domain (`app.example.com` / `api.example.com`) | First-party cookies, simpler CSRF and CORS |
| D8 | Commands are **intent-based and idempotent** (`play at t`, not `toggle`) | Safe under duplication, delay and reordering |

---

## 4. Technology stack and caveats

| Layer | Choice | Notes |
|---|---|---|
| Frontend | Next.js (App Router), React, TypeScript, Tailwind CSS, Framer Motion, Lucide | Pin to current stable versions at install time; verify peer-dependency compatibility before locking |
| Backend | Node.js LTS, Express, TypeScript | `zod` for validation, `pino` for logging, `helmet`, `cors`, `rate-limiter-flexible` |
| Realtime | Socket.IO + `@socket.io/redis-adapter` | Namespaces: `/room` |
| A/V | LiveKit (`livekit-server-sdk`, `livekit-client`, `@livekit/components-react`) | Start with LiveKit Cloud free tier; self-host later |
| DB | PostgreSQL + Prisma | Migrations committed to repo |
| Cache | Redis | Room state, presence, rate limits, pub/sub |
| Auth | Auth.js (Google, Email magic link / credentials) | See §14 for cross-service verification |
| Video | YouTube IFrame API, HTML5 `<video>`, `hls.js` (only if HLS URLs are ever supported) | FFmpeg **not needed** in MVP; omit to avoid dependency weight |
| Metadata | TMDB API v3 (read access token) | Server proxy + cache |
| Storage | Cloudflare R2 | Only for avatars, recap images, static assets. **Not** for user movies |
| Deploy | Vercel (web), VPS/AWS (API + Redis), Cloudflare in front | Docker Compose for local and VPS |
| Tooling | pnpm workspaces + Turborepo, ESLint, Prettier, Husky | Added to the suggested structure |

**Dependency policy:** no library is added without a named feature requiring it. Each phase lists the packages it introduces.

---

## 5. Monorepo structure

Improved from the suggested layout (adds `turbo`, `ui` package, `e2e`, typed socket contracts).

```
vibetogether/
├─ apps/
│  ├─ web/                       # Next.js
│  │  ├─ app/
│  │  │  ├─ (marketing)/         # landing, pricing/faq
│  │  │  ├─ (auth)/              # login, signup, recover
│  │  │  ├─ room/[roomId]/       # watch room
│  │  │  ├─ discover/            # TMDB pages
│  │  │  ├─ watchlist/
│  │  │  └─ api/auth/[...nextauth]/
│  │  ├─ components/             # feature components
│  │  ├─ hooks/                  # useRoom, useSyncEngine, useNetworkQuality…
│  │  ├─ services/               # api client, socket client, livekit client
│  │  ├─ lib/                    # clock sync, drift controller, fingerprint
│  │  └─ styles/
│  └─ server/                    # Express + Socket.IO
│     ├─ controllers/
│     ├─ routes/
│     ├─ middleware/             # auth, rateLimit, validate, errorHandler
│     ├─ sockets/                # roomGateway, syncHandlers, chatHandlers…
│     ├─ services/               # roomService, playbackService, livekitService, tmdbService
│     ├─ jobs/                   # room expiry, cleanup
│     └─ utils/
├─ packages/
│  ├─ database/                  # Prisma schema, migrations, client
│  ├─ shared/                    # zod schemas, socket event types, constants
│  ├─ ui/                        # design-system components (shared tokens)
│  └─ config/                    # eslint, tsconfig, tailwind preset
├─ e2e/                          # Playwright multi-user tests
├─ docker/
│  ├─ Dockerfile.server
│  ├─ Dockerfile.web
│  └─ livekit.yaml
├─ documentation/
│  ├─ architecture.md            # this file
│  ├─ sync-protocol.md
│  ├─ runbook.md
│  └─ api.md
├─ docker-compose.yml
├─ turbo.json
├─ pnpm-workspace.yaml
├─ package.json
├─ README.md
└─ .env.example
```

`packages/shared` is the contract: every socket event name and payload is a typed `zod` schema imported by both client and server.

---

## 6. Design system and homepage

### 6.1 Tokens (original identity)

| Token | Value / direction |
|---|---|
| Background | `#07060d` (near-black), `#0b0f24` (deep navy) layered gradients |
| Surface (glass) | `rgba(255,255,255,0.04)` + `backdrop-blur-xl`, 1px `rgba(255,255,255,0.08)` border |
| Accent primary | Violet `#7c5cff` |
| Accent secondary | Electric blue `#3ea6ff` |
| Success / warn / danger | `#34d399` / `#fbbf24` / `#f87171` |
| Radius | 12 / 16 / 24 px |
| Typography | Display: a distinctive geometric sans (e.g. *Sora* or *Outfit*); body: *Inter*; tabular numerals for timers |
| Motion | Framer Motion; 150–250 ms ease-out; respect `prefers-reduced-motion` |

Reusable components: `Button`, `IconButton`, `GlassCard`, `Modal`, `Drawer`, `Tabs`, `Tooltip`, `Toast`, `Avatar`, `Badge`, `Slider`, `Switch`, `Skeleton`, `Input`, `CopyField`, `QRCard`, `ParticipantTile`, `ReactionBurst`.

### 6.2 Homepage sections
1. Navigation bar
2. Hero — headline **"Watch Movies Together, Even When Miles Apart."**, primary CTA *Create Watch Party*, secondary *Join with code*
3. Create / Join panel (functional, not decorative — creates a real room / validates a code)
4. How it works (3 steps)
5. Features grid
6. Viewing modes (YouTube · Local file · Screen share · Party Clock)
7. Discovery preview (live TMDB data)
8. Testimonials (**must be real or clearly labelled sample content; no fabricated quotes at launch**; use an empty-state or "Early access" block until real ones exist)
9. FAQ
10. Footer (TMDB attribution, terms, privacy)

### 6.3 Responsive behaviour
Room layout: desktop = player + right sidebar (chat/people/polls) + floating call tiles; tablet = player + collapsible drawer; mobile = player on top, bottom sheet for chat/people, compact call strip, landscape fullscreen.

---

## 7. Rooms, roles, permissions

### 7.1 Room lifecycle
`created → open → (locked ⇄ open) → ended | expired`

- **Room ID:** 10-char URL-safe random (`nanoid`, ~60 bits) stored as `publicId`; internal UUID primary key.
- **Invite URL:** `/room/{publicId}`; optional `?k=` invite key if room is private.
- **QR code:** generated client-side from the invite URL.
- **Password:** hashed with argon2/bcrypt; verified server-side before a join token is issued.
- **Expiry:** Redis TTL refreshed by activity; default idle expiry 6 h, hard max 24 h. A cron job (`jobs/cleanup`) removes expired Redis keys and marks DB rooms `EXPIRED`.
- **Public rooms:** optional, listed only if host opts in; requires moderation tools (report, remove, lock) before enabling.

### 7.2 Roles

| Role | Capabilities |
|---|---|
| `HOST` | everything below + transfer host, end room, set playback mode, lock/unlock, remove, mute |
| `COHOST` (optional) | playback control, remove guests, start breaks |
| `MEMBER` | chat, react, vote, control playback if mode allows |
| `GUEST` | like member but configurable restrictions (e.g. no chat links, cannot change media) |

### 7.3 Playback control modes
1. **Host Only** — only host/cohost commands accepted.
2. **Everyone** — any participant's command accepted (still serialized by version).
3. **Request Permission** — non-host commands become `control:request`; host approves/denies; approved command is applied by the server.

> **Rule:** permissions are always evaluated **on the server** from the participant record in Redis. The client's claimed role is ignored.

### 7.4 Host disconnect
If host disconnects > 60 s, auto-promote the longest-present cohost/member (configurable), broadcast `room:host_changed`. Host can manually transfer.

---

## 8. Playback synchronization engine (core)

### 8.1 Authoritative state (Redis hash `room:{id}:playback`)

```ts
interface PlaybackState {
  version: number;            // monotonically increasing, incremented on every accepted change
  mediaId: string | null;     // opaque id (YouTube id, file fingerprint id, clock session)
  mediaType: 'youtube' | 'local' | 'screen' | 'partyclock' | null;
  status: 'playing' | 'paused' | 'waiting'; // 'waiting' = holding for buffering/ready
  anchorPositionMs: number;   // media position at anchorServerTs
  anchorServerTs: number;     // server epoch ms when anchor was set
  rate: number;               // playback speed (1 default)
  hostId: string;
  controlMode: 'host_only' | 'everyone' | 'request';
  updatedBy: string;
}
```

**Expected position** (computed by anyone with a clock offset):

```
expected(now) = status === 'playing'
  ? anchorPositionMs + (serverNow(now) - anchorServerTs) * rate
  : anchorPositionMs
```

The server stores an **anchor**, not a ticking position. Nothing needs to be broadcast every 100 ms — clients extrapolate.

### 8.2 Clock synchronization (NTP-style)
- Client sends `clock:ping {t0}`; server replies `{t0, ts}` (server time); client receives at `t1`.
- `rtt = t1 - t0`; `offset = ts + rtt/2 - t1`.
- Client takes 8 samples at join, keeps the **median of the 5 lowest-RTT samples**, re-samples every 30 s (and after reconnect).
- `serverNow() = Date.now() + offset`. Smooth offset changes (EMA) to avoid jumps.
- Reported RTT feeds Smart Network Mode (§12).

### 8.3 Events

| Event | Direction | Purpose |
|---|---|---|
| `video:load` | C→S, S→room | Set/replace media (permission-checked) |
| `video:play` | C→S | Request play at position `p` (`baseVersion`) |
| `video:pause` | C→S | Request pause at position `p` |
| `video:seek` | C→S | Request seek to `p` (preserves play/pause status) |
| `video:rate` | C→S | Request speed change (maps to `video:sync` result) |
| **`video:sync`** | S→room / S→client | **The only event that mutates client playback.** Carries full `PlaybackState` + `serverNow` |
| `video:buffering` | C→S | Client stalled (start/end) |
| `video:ready` | C→S | Client loaded media and parked at expected position |
| `video:error` | C→S / S→C | Load failure (e.g. embed disabled), mismatch |
| `clock:ping` / `clock:pong` | both | Offset estimation |
| `video:report` | C→S (every 5 s) | Client position/drift report for stats and host diagnostics |

Naming follows the spec; `video:rate` and `video:report` are small additions.

### 8.4 Command handling (race-condition protection)
1. Client sends command with `baseVersion` (the last state it applied).
2. Server runs an **atomic Lua script** (or `WATCH/MULTI`) on the Redis hash: check permission → check media id matches → compute new anchor → `version += 1` → write.
3. Server broadcasts `video:sync` with the new state to the room.
4. Clients apply a `video:sync` **only if `state.version > localVersion`**; stale or duplicate packets are dropped.
5. Conflicts (two users press play/pause simultaneously): last write wins by server arrival order; the loser receives the winning `video:sync` and reconciles. No client ever applies its own command locally as truth — it may show an **optimistic UI** that is rolled back if the broadcast disagrees.
6. Commands are **idempotent by intent** (`pause at 120.4 s`), so retries and duplicates are harmless.

### 8.5 Drift detection and correction (client `SyncController`)
Runs every 250–500 ms while `playing`:

```
drift = actualPosition - expectedPosition   // + = ahead, - = behind
|drift| < 0.25 s     → do nothing
0.25 s – 2.0 s       → soft correct: nudge playbackRate (e.g. 0.95× or 1.05×) until |drift| < 0.1 s   [HTML5 only]
> 2.0 s              → hard seek to expected position (with 1 s cooldown to avoid seek loops)
```

- **YouTube:** the IFrame API exposes limited discrete rates (0.25–2) and rate changes can be coarse; use **hard seek** above ~0.7 s and a single micro-nudge only if the video supports the rate. Do not fight the player.
- **Echo-loop guard:** when we programmatically play/pause/seek, mark `suppressNextEvent` so the player's own `onStateChange` is not re-emitted to the server as a user command.
- **Buffering-aware:** do not compute drift while the local player is buffering.

### 8.6 Buffering policy
- `video:buffering {active:true}` sent after a stall > 1.5 s (debounced).
- Room setting **"Wait for everyone"** (default on for ≤ 8 people): server sets `status='waiting'`, anchors position, broadcasts; when all buffering clients send `video:ready` (or after an 8 s timeout, which drops stragglers from the wait set) the server resumes `playing` with a new anchor ~500 ms in the future so everyone starts together.
- Option off: playback continues; laggards hard-seek on recovery.

### 8.7 Reconnection and late join
- On connect/reconnect the server sends a full snapshot (`room:snapshot`: state, participants, chat tail, policy).
- Client re-syncs the clock first, then loads media, then seeks to `expected()` and applies status.
- **Autoplay policy:** browsers may block unmuted autoplay. If `play()` is rejected, show a **"Tap to join in sync"** overlay; on tap, seek to `expected()` and play.
- Missed events are irrelevant because state is a snapshot with a version, not an event log.

### 8.8 Scaling
- Socket.IO Redis adapter fans out room events across instances.
- Room state lives only in Redis; any instance can serve any room.
- Per-room command rate limit (e.g. 10 commands/s) prevents seek-spam.

### 8.9 Persistence rules
- **Not** stored in Postgres: play/pause/seek events, clock pings, drift reports.
- Stored: room metadata, participants (joins/leaves), chat messages (optional retention), aggregated recap stats written once at end of party.

---

## 9. Media modes

### Mode A — YouTube
- Parse URL → `videoId` (support `watch?v=`, `youtu.be/`, `shorts/`, embed, playlist ignored in MVP). Validate with strict regex on the server; reject anything else.
- Load via official IFrame API; handle `onReady`, `onStateChange`, `onError` (codes 2, 5, 100, 101/150 = embedding disabled → show a clear message).
- Host controls apply through the sync engine (§8). Viewer-side controls obey `controlMode`; when a viewer cannot control, overlay a transparent shield **without covering or altering ads/branding** (YouTube policy) — simplest: hide custom controls and set `controls=0` only if the host-only mode is on; otherwise leave native controls and intercept events via the engine.
- Quality: `setPlaybackQuality` is deprecated/unreliable; treat YouTube quality as controlled by YouTube's own adaptive streaming and only *advise* users in Data Saver mode.

### Mode B — Local video
- User selects a file via `<input type="file">`; `URL.createObjectURL` → `<video>`. **No upload.**
- **File fingerprint** computed locally: `{name, sizeBytes, durationSec, mimeType, partialHash}` where `partialHash = SHA-256(first 1 MB + last 1 MB + size)` via Web Crypto (fast on multi-GB files).
- Host's fingerprint is the reference. Each participant's fingerprint is reported to the server (`video:ready` with `fingerprint`), compared server-side:
  - exact hash match → ✅
  - same duration ±0.5 s but different hash → ⚠️ "likely different encode; sync may be off"
  - mismatch → ❌ "different file"
- Sync via §8 including rate nudging. Playback speed synchronization supported.
- Resolution/quality is never reduced because of network (each device plays original file).
- Buffering indicator = local `waiting` events (rare for local files, but seeking in large files can stall).

### Mode C — Screen share
- Implemented through **LiveKit screen-share track** (`getDisplayMedia` under the hood).
- Share tab / window / screen; system audio only where the browser supports it (typically Chromium tab audio; **not** available on all OS/browsers; show capability notice).
- Only one active sharer at a time (server-enforced); host controls who may share.
- **DRM:** protected content renders black; show explicit message: *"Netflix, Prime Video, JioHotstar and similar services block screen capture. Use Party Clock mode instead."*
- Network adaptation: `contentHint = 'detail'` for slides, `'motion'` for video; simulcast layers and capped bitrate per Smart Network mode.

### Mode D — Party Clock (Any OTT) *(addition)*
- Shared synchronized clock + 3-2-1 countdown + shared pause/break/seek-to-time events; each user plays on their own service.
- Uses the **same engine** with `mediaType='partyclock'`; "position" is the party time that users set (`h:mm:ss`).
- Ready-check shows who has parked at the right timestamp.
- No access to third-party streams; works on phone/TV (companion device use).

---

## 10. Voice and video (LiveKit)

### 10.1 Token service
- `POST /api/rooms/:id/livekit-token` (authenticated): server verifies room membership and role, then mints a short-lived (≈ 10 min, refreshed) token via `livekit-server-sdk`.
- Grants: `roomJoin`, `room = vt_{roomId}`, `canPublish`, `canSubscribe`, `canPublishData`, `canPublishSources` limited by role/settings (e.g. guests cannot screen share).
- `LIVEKIT_API_SECRET` never leaves the server.

### 10.2 Client features

| Feature | Implementation |
|---|---|
| Group video/voice grid | `@livekit/components-react` or custom tiles from `Room` events |
| Mute / camera toggle | `localParticipant.setMicrophoneEnabled / setCameraEnabled` |
| Active speaker + speaking glow | `RoomEvent.ActiveSpeakersChanged` |
| Per-participant volume | `RemoteParticipant.setVolume()` (stored locally) |
| Camera preview | pre-join `getUserMedia` preview with device picker |
| Device selection | `Room.getLocalDevices`, `switchActiveDevice` |
| Connection quality | `ConnectionQualityChanged` → indicator (excellent/good/poor/lost) |
| Reconnection | built-in `Reconnecting/Reconnected` states surfaced in UI |
| Host mute | server uses LiveKit `RoomServiceClient.mutePublishedTrack`; participant can unmute only if allowed. Label as "mute request" where the platform can't force |
| **Movie-mode mic** | mic muted by default during playback; hold **Space** to talk (push-to-talk); toggle in settings |
| Picture-in-picture faces | Document PiP API where supported, fallback to in-page floating panel |

### 10.3 Self-hosting notes
TURN (UDP 3478 + TCP/TLS 443/5349) must be reachable; document ports in the runbook. Start on LiveKit Cloud; move to a VPS when traffic justifies.

---

## 11. Chat, reactions, polls, breaks, recap

### 11.1 Chat (Socket.IO)
- Events: `chat:send`, `chat:message`, `chat:typing`, `chat:history`, `chat:delete`.
- Server validates length (≤ 500 chars), sanitizes (render as text; no raw HTML), rate-limits (e.g. 5 msg / 5 s), and checks `chatEnabled` + role permissions.
- **Spoiler tags:** `||text||` rendered blurred until tapped.
- Timestamps, avatars, unread badge + optional notification sound.
- History: last 100 messages kept in Redis; persisted to Postgres only if the room has history enabled.

### 11.2 Reactions
- `reaction:send {emoji}` → broadcast; client animates floating emoji (capped concurrent nodes, canvas/CSS transform only).
- Server aggregates counts per 5 s bucket for the **hype meter** and for "most-reacted moments" (store `{positionMs, count}` buckets in Redis, flush summary at end).

### 11.3 Polls and voting
- Host or members (per setting) create a poll (`question`, 2–6 options, optional timer). One vote per participant, changeable until close. Results live. Also supports "rate this film 1–5".
- "Call it" predictions (optional): lock guesses, reveal together.

### 11.4 Breaks and countdown
- `break:start {type:'snack'|'bathroom'|'custom', durationSec}` → server pauses playback (via the sync engine), sets `breakEndsAt` (server time), broadcasts.
- Everyone sees a synchronized countdown (using server-time offset). At end: ready check → 3-2-1 → resume together.

### 11.5 Ready check and party activity
- `ready:start` → participants answer `ready:ack`; UI shows who is ready/not ready; countdown starts when all (or host forces).

### 11.6 Recap
At room end (or host action) aggregate: duration watched, participant join/leave times, message count, reaction totals, top-N reaction moments, poll results → write one `PartyRecap` row; shareable recap card (image generated client-side).

---

## 12. Smart Network Mode

### 12.1 Signals

| Signal | Source |
|---|---|
| RTT to server | `clock:ping` samples (median) |
| Online/offline | `navigator.onLine` + socket state |
| Rough bandwidth/type | `navigator.connection` (`effectiveType`, `downlink`, `saveData`) — **Chromium-only, advisory** |
| WebRTC stats (bitrate, packet loss, jitter, RTT, freeze count) | `RTCPeerConnection.getStats()` via LiveKit's stats/quality events |
| Connection quality | LiveKit `ConnectionQuality` |
| Playback stalls | buffering events per minute from the player |

A `useNetworkQuality` hook produces a score (`good | fair | poor`) with hysteresis (change tier only after ~10 s of sustained signal) to avoid flapping.

### 12.2 Modes and actions

| Mode | Camera publish | Screen share | Audio | Subscribe behaviour |
|---|---|---|---|---|
| **High Quality** | up to 720p @ 30 fps, simulcast | up to 1080p @ 30 fps (`detail`/`motion`) | Opus ~48–64 kbps | `adaptiveStream` on, highest layer for focused tile |
| **Balanced** *(default)* | 360–540p @ 24 fps | 720p @ 24 fps | Opus ~32 kbps, DTX | `adaptiveStream` + `dynacast` |
| **Data Saver** | 180p @ 15 fps or **cameras off (audio-only option)** | 720p @ 15 fps / 540p | Opus ~24 kbps, DTX, RED off | lowest simulcast layers; hide off-screen tiles |

- **Auto** mode picks among the three from the quality score; user can pin a mode manually.
- **Smart reconnection:** exponential backoff for Socket.IO; LiveKit built-in ICE restart; show non-blocking banner; resync playback on recovery (§8.7).
- **Buffer management (HTML5 local mode):** monitor `buffered` ranges; if seeking triggers repeated stalls, show tip but **never alter source quality**.
- **Drift correction** stays on in all modes; in `poor` network, widen soft-correct thresholds slightly to reduce visible jitter.

### 12.3 Honest limitations (shown in UI "Network & quality" panel)
- Local file mode: video is the user's original file; only sync traffic uses the network. Poor network can delay corrections, but picture quality is unchanged.
- YouTube: quality is chosen by YouTube; we cannot force it.
- Screen share and cameras: quality will drop, freeze or disconnect on very poor links; **identical quality is not guaranteed**.
- Browser support for bandwidth hints, system-audio capture and PiP varies.

---

## 13. Movie discovery (TMDB)

### 13.1 Server proxy
- All TMDB calls go through `apps/server` (`/api/tmdb/*`) using a **read access token** in env; the token never ships to the browser.
- Cache in Redis with TTLs: trending 30 min, details 24 h, genres 7 d. Add request coalescing and rate limiting.
- Images served from TMDB's image CDN (as TMDB allows) with `next/image` remote patterns; **TMDB attribution block** in footer and discovery pages.

### 13.2 Features

| Feature | Source |
|---|---|
| Trending / Popular / Top rated / Upcoming / Now playing | TMDB list endpoints |
| TV shows | `/tv/*` |
| Anime discovery | `/discover` with genre Animation + `with_original_language=ja` |
| Movie details, cast, genres, similar | `/movie/{id}` + `append_to_response=credits,similar,videos` |
| Search | `/search/multi` (debounced) |
| Region/language (India focus) | `with_original_language` for te/hi/ta/ml/kn; `region=IN` |
| Watchlist & personal lists | Postgres (logged in) / localStorage (guest) with merge on login |
| Mood-based recommendations | Mood → genre/keyword map (rule-based, deterministic) |
| Random movie picker | `/discover` with random page + filters |
| Similarity | TMDB `similar`/`recommendations`; optional verdict label from vote average (≥ N votes) |
| "Watch together" button | From a title → create room with that title attached (metadata only) |
| AI recommendations | **Future module** (interface stubbed: `RecommendationProvider`) |

---

## 14. Authentication

### 14.1 Flows
- Google OAuth, email auth, **guest access** (display name + avatar emoji; no account).
- Signup, login, logout, profile (username, avatar), account settings, password recovery.

### 14.2 Cross-service design (Next.js ↔ Express)
Auth.js lives in the Next.js app. To let the standalone Express/Socket.IO server trust it:
- Use **JWT session strategy** with a shared `AUTH_SECRET`; set cookie on the parent domain (`.example.com`), `HttpOnly`, `Secure`, `SameSite=Lax`.
- Express middleware verifies the Auth.js JWT (shared secret / JWE decode) and attaches `req.user`.
- Socket.IO handshake: client passes a **short-lived socket token** minted by `POST /api/auth/socket-token` (server verifies session first); server validates in `io.use()`.
- **Guests:** `POST /api/guests` issues a signed guest JWT (random id, display name, 24 h expiry). Guests have a restricted permission set.
- Password handling (if credentials provider is enabled): argon2id, breach-safe policy, rate-limited login, email verification and reset tokens (single use, hashed in DB, 30 min expiry). Prefer **magic link + Google** to minimize password risk; make email/password optional.

> **Decision needed (§20):** Auth.js is designed for Next.js; splitting it from an Express API adds complexity. The plan above keeps it, per the spec, with a clean verification boundary.

---

## 15. Data model

### 15.1 Prisma schema (sketch)

```prisma
model User {
  id            String   @id @default(cuid())
  email         String?  @unique
  emailVerified DateTime?
  username      String?  @unique
  name          String?
  image         String?
  passwordHash  String?
  createdAt     DateTime @default(now())
  accounts      Account[]
  sessions      Session[]
  rooms         Room[]            @relation("HostedRooms")
  participants  RoomParticipant[]
  messages      ChatMessage[]
  watchlist     Watchlist[]
  lists         MovieList[]
  history       WatchHistory[]
  preferences   UserPreference?
}

model Account  { /* Auth.js adapter fields */ }
model Session  { /* Auth.js adapter fields (unused with JWT strategy but kept for adapter) */ }

model Room {
  id            String   @id @default(uuid())
  publicId      String   @unique
  name          String
  hostId        String
  host          User     @relation("HostedRooms", fields: [hostId], references: [id])
  visibility    RoomVisibility @default(PRIVATE)
  passwordHash  String?
  locked        Boolean  @default(false)
  controlMode   ControlMode @default(HOST_ONLY)
  chatEnabled   Boolean  @default(true)
  status        RoomStatus @default(ACTIVE)
  expiresAt     DateTime
  createdAt     DateTime @default(now())
  endedAt       DateTime?
  participants  RoomParticipant[]
  invitations   RoomInvitation[]
  messages      ChatMessage[]
  reactions     Reaction[]
  playbackState PlaybackState?
  recap         PartyRecap?
}

model RoomParticipant {
  id        String @id @default(uuid())
  roomId    String
  userId    String?        // null for guests
  guestId   String?
  displayName String
  role      ParticipantRole
  joinedAt  DateTime @default(now())
  leftAt    DateTime?
  removed   Boolean  @default(false)
  @@index([roomId])
}

model RoomInvitation {
  id        String @id @default(uuid())
  roomId    String
  tokenHash String @unique
  expiresAt DateTime
  maxUses   Int?
  uses      Int @default(0)
}

// Snapshot only (last known state, written on pause/load/end — NOT per tick)
model PlaybackState {
  roomId    String @id
  mediaType String?
  mediaRef  String?
  positionMs Int @default(0)
  updatedAt DateTime @updatedAt
}

model ChatMessage { id String @id @default(uuid()) roomId String userId String? displayName String body String createdAt DateTime @default(now()) @@index([roomId, createdAt]) }
model Reaction    { id String @id @default(uuid()) roomId String userId String? emoji String positionMs Int? createdAt DateTime @default(now()) }
model WatchHistory{ id String @id @default(uuid()) userId String tmdbId Int mediaType String watchedAt DateTime @default(now()) }
model Watchlist   { id String @id @default(uuid()) userId String tmdbId Int mediaType String addedAt DateTime @default(now()) @@unique([userId, tmdbId, mediaType]) }
model MovieList   { id String @id @default(uuid()) userId String name String isPublic Boolean @default(false) items Json }
model UserPreference { userId String @id networkMode String @default("auto") movieModeMic Boolean @default(true) theme String @default("dark") locale String @default("en") }
model PartyRecap  { roomId String @id durationSec Int stats Json topMoments Json createdAt DateTime @default(now()) }

enum RoomVisibility { PRIVATE PUBLIC }
enum ControlMode    { HOST_ONLY EVERYONE REQUEST }
enum RoomStatus     { ACTIVE ENDED EXPIRED }
enum ParticipantRole{ HOST COHOST MEMBER GUEST }
```

### 15.2 Redis keys

| Key | Type | TTL | Content |
|---|---|---|---|
| `room:{id}:meta` | hash | room expiry | name, lock, controlMode, chatEnabled, hostId |
| `room:{id}:playback` | hash | room expiry | `PlaybackState` (§8.1) |
| `room:{id}:participants` | hash | room expiry | socketId, role, joinedAt, fingerprint, readiness |
| `room:{id}:chat` | list (capped 100) | room expiry | recent messages |
| `room:{id}:reactions:{bucket}` | hash | 24 h | emoji counts + media position |
| `room:{id}:poll:{pid}` | hash | room expiry | options, votes |
| `rl:{scope}:{key}` | string | window | rate limits |
| `tmdb:{endpoint}:{hash}` | string | per §13 | cached TMDB response |

---

## 16. Security

| Area | Control |
|---|---|
| AuthN | Auth.js JWT verified in Express middleware; guest JWTs signed and short-lived |
| AuthZ | Role and permission checks **only server-side**; never trust client-sent `isHost` |
| Room access | Join requires: valid `publicId` + (not locked or host approval) + password if set + not removed; join token issued by server |
| Socket auth | `io.use()` verifies token at handshake; per-event permission checks; disconnect on invalid token |
| Input validation | `zod` on every REST body/query and socket payload (shared schemas); max sizes |
| Rate limiting | Per IP and per user on REST; per socket on events (chat, reactions, commands); stricter on auth endpoints |
| XSS | Chat rendered as text; React escapes; CSP via Helmet / Next headers (no `unsafe-inline` where possible); URL fields parsed and allowlisted (YouTube only) |
| CSRF | Auth.js CSRF for its routes; for cookie-authenticated mutating REST calls use `SameSite=Lax` + Origin check (or double-submit token); socket token flow avoids cookie dependence |
| CORS | Allowlist exact origins; `credentials: true` only for those |
| Secrets | Env only; `.env.example` has placeholders; secrets never in `NEXT_PUBLIC_*` |
| LiveKit | Tokens minted server-side, short TTL, grants scoped to role |
| Files | Local video never uploaded. Avatar uploads (if enabled): MIME sniffing, size ≤ 2 MB, re-encode, store in R2 under random keys |
| Passwords | argon2id, lockout/backoff, reset tokens hashed + single use |
| Privacy | Room IDs unguessable; no public listing by default; chat retention configurable; clear Terms (18+/parental consent, conduct rules) |
| Abuse | Remove/ban participant (ban stored in Redis for room lifetime), report button for public rooms |
| Logging | `pino` structured logs without tokens/PII; audit log for host actions |
| Dependencies | `pnpm audit`, Dependabot/Renovate, lockfile committed |

---

## 17. Testing strategy

| Layer | Tool | What |
|---|---|---|
| Unit | Vitest | clock offset math, `expected()` calculation, drift controller thresholds, URL parsing, fingerprint comparison, permission matrix, network-tier hysteresis |
| API | Supertest + test DB/Redis (Docker) | auth, room CRUD, join rules, validation errors, rate limits, LiveKit token grants |
| Socket.IO | Vitest + `socket.io-client` | command ordering, version rejection, permission modes, reconnect snapshot, buffering wait/timeout |
| Sync simulation | Vitest with **fake clocks** and injected latency/jitter/loss | N simulated clients; assert max drift bound after convergence; duplicate/out-of-order packet handling |
| Multi-user E2E | Playwright (multiple browser contexts) | create → join → play/pause/seek propagate; late join; reconnect (offline toggle); host controls; chat; breaks |
| Responsive | Playwright viewports (mobile/tablet/laptop/desktop) + visual snapshots | layout integrity, drawers/sheets |
| Security | Supertest abuse cases, ZAP baseline scan, header checks | authz bypass attempts, injection, CORS, rate limits |
| Network | Chrome DevTools throttling via Playwright (CDP) | Smart Network Mode transitions, banners |

**Definition of done per feature:** code + validation + loading/error states + tests passing + documented. Features are not reported complete without passing tests; manual-only checks (e.g. real-device screen share, system audio) are labelled as such.

---

## 18. DevOps and deployment

- **Local:** `docker compose up` → Postgres, Redis, LiveKit (dev), server, web.
- **CI (GitHub Actions):** install → lint → typecheck → unit → API/socket tests (service containers) → build → Playwright (nightly + on PR for core flows).
- **Prod:**
  - Web on Vercel.
  - API on a VPS / AWS (Docker; Nginx or Caddy for TLS; WebSocket upgrade enabled; PM2 or container restarts).
  - Managed Postgres (Neon/RDS/Supabase) and Redis (Upstash/ElastiCache or VPS).
  - Cloudflare: DNS, WAF, rate-limit rules, caching static assets; WebSockets proxied.
  - LiveKit Cloud initially; self-host later with TURN ports open.
- **Observability:** health endpoints (`/healthz`, `/readyz`), structured logs, error tracking (e.g. Sentry), basic metrics (rooms, sockets, command rate, drift p95).
- **Cleanup jobs:** expire idle rooms; prune old chat/recap per retention policy.
- **Backups:** daily Postgres snapshots; Redis treated as ephemeral.

---

## 19. Phased implementation plan

Each phase ends with: **explain work → list modified files → run tests → fix errors → list remaining tasks.**

| Phase | Scope | Key deliverables | Exit criteria |
|---|---|---|---|
| **1** | Setup, design system, homepage, auth, responsive UI | Monorepo, tokens/components, landing page, Auth.js (Google + email + guest), profile/settings, Prisma base + migrations | Lint/type/tests green; homepage responsive at 4 breakpoints; auth flows tested |
| **2** | Rooms | Create/join, IDs, invite link, QR, password, lock, participants list, host/guest roles, remove, leave, expiry + cleanup job | Join rules enforced server-side; expiry job tested |
| **3** | YouTube + sync engine | `SyncController`, clock sync, Redis state + Lua, `video:*` events, drift correction, reconnect snapshot | Simulated-latency tests meet drift target; 2+ browser E2E passes |
| **4** | Local video + Party Clock | File picker, fingerprint compare, rate nudging, mismatch warnings, buffering UI; Party Clock + countdown | Fingerprint tests; sync tests for HTML5; no upload verified |
| **5** | Chat, reactions, polls, breaks | Chat + typing + spoiler, reactions + hype meter, polls, snack/bathroom breaks, ready check | Event tests + E2E; rate limits verified |
| **6** | LiveKit A/V | Token endpoint, grid, mute/camera, active speaker, volumes, device picker, quality indicators, movie-mode mic | Token grants tested; manual multi-device test documented |
| **7** | Screen share + Smart Network Mode | Screen track, one-sharer rule, DRM notice, network score, three modes + auto, reconnect UX, limitations panel | Throttled-network tests; capability matrix documented |
| **8** | Discovery | TMDB proxy/cache, lists, details, search, anime, mood/random, watchlist & lists, "watch together" | Cache + rate-limit tests; attribution present |
| **9** | Hardening | Security review, load test (rooms × sockets), performance budget, a11y pass, e2e regression | No high/critical findings open; target latency/drift documented |
| **10** | Production | Deployment configs, CI/CD, monitoring, runbook, README, API docs | Staging → prod smoke tests pass |

**Suggested MVP cut (fastest path to a usable product):** Phases 1 → 2 → 3 → 5 (chat/reactions only) → 6. Then 4, 7, 8.

---

## 20. Risks and open decisions

| # | Item | Risk / question | Proposed handling |
|---|---|---|---|
| R1 | YouTube embed restrictions | Some videos disallow embedding; ads may desync users | Detect error 101/150; explain in UI; ads can't be controlled → drift tolerance + resync |
| R2 | Autoplay policies (esp. iOS Safari) | Play blocked after reconnect or late join | "Tap to join in sync" overlay |
| R3 | System-audio capture | Not available on all browsers/OS | Capability detection + notice |
| R4 | DRM black screen | Users expect Netflix screen share | Clear warning; promote Party Clock |
| R5 | Auth.js + separate Express | Added integration complexity | Keep JWT boundary (§14); fallback: move auth into Express with Passport if it proves brittle |
| R6 | LiveKit cost at scale | Egress/bandwidth | Start on free tier; cap room size (e.g. 12 camera publishers), audio-only fallback |
| R7 | Local file fingerprint mismatches | Same movie, different encodes → drift/offset | Warn; allow host-provided manual offset adjustment per user (±N s) |
| R8 | Legal/ToS | Public rooms, copyrighted screen sharing, minors | Terms + 18+/parental consent gate, report/remove tools, no public rooms until moderation ready |
| R9 | TMDB terms | Attribution, caching limits, commercial use | Follow terms; apply for commercial licence if monetized |
| R10 | Testimonials | Fabricated testimonials are inappropriate | Use real/early-access quotes only |
| O1 | Room size limits | Default cap? | Proposal: 12 participants, camera publishers ≤ 8 by default |
| O2 | Account requirement | Required for hosting? | Proposal: guests can host private rooms (reduces friction); persistence features require login |
| O3 | i18n | Telugu/Hindi UI? | Add `next-intl` scaffolding in Phase 1; ship English first, Telugu/Hindi next |
| O4 | Include Party Clock | Beyond written spec | Recommended — confirm |
| O5 | Chat persistence | Store messages long-term? | Default: ephemeral (Redis) with opt-in history |

---

## 21. Environment variables (`.env.example`)

```bash
# --- Shared ---
NODE_ENV=development
APP_URL=http://localhost:3000
API_URL=http://localhost:4000

# --- Database / Redis ---
DATABASE_URL=postgresql://user:pass@localhost:5432/vibetogether
REDIS_URL=redis://localhost:6379

# --- Auth.js (web) + verification (server) ---
AUTH_SECRET=                # openssl rand -base64 32  (shared by web and server)
AUTH_URL=http://localhost:3000
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
EMAIL_SERVER=               # SMTP URL for magic links
EMAIL_FROM=VibeTogether <no-reply@example.com>
GUEST_TOKEN_SECRET=         # separate secret for guest JWTs

# --- LiveKit (server only) ---
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=
LIVEKIT_API_SECRET=
# Public (safe for browser):
NEXT_PUBLIC_LIVEKIT_URL=wss://your-project.livekit.cloud

# --- TMDB (server only) ---
TMDB_READ_ACCESS_TOKEN=

# --- Cloudflare R2 (server only) ---
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET=
R2_PUBLIC_BASE_URL=

# --- Security ---
CORS_ORIGINS=http://localhost:3000
RATE_LIMIT_ENABLED=true
```

**How to obtain credentials:** Google (Cloud Console → OAuth client), LiveKit (Cloud project → API keys), TMDB (account → API → read access token), R2 (Cloudflare dashboard → R2 → API tokens). Detailed steps go into `README.md` in Phase 1.

---

## Appendix A — Sync protocol cheat sheet

```
join:        C→S  room:join {publicId, password?, token}
             S→C  room:snapshot {state, participants, chat[], serverNow}
clock:       C→S  clock:ping {t0}      S→C clock:pong {t0, ts}
command:     C→S  video:play|pause|seek|rate {baseVersion, positionMs, ...}
authority:   S→*  video:sync {state(version=n+1), serverNow}
client rule: apply iff state.version > localVersion
extrapolate: pos = anchor + (serverNow - anchorTs) * rate   (if playing)
drift:       <0.25s ignore | 0.25–2s nudge rate (HTML5) | >2s hard seek (cooldown 1s)
buffering:   C→S video:buffering {active}  → server may set status='waiting'
resume:      server sets new anchor (now + 500ms) and broadcasts video:sync(playing)
```

## Appendix B — Immediate next step

On approval of this plan: begin **Phase 1** — initialize the monorepo, configure tooling, implement the design system and homepage, and set up authentication. Before writing code, inspect the existing project directory (if any) and avoid overwriting existing working files.
