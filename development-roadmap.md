# VibeTogether — Development Roadmap

> Last updated: 2026-11-29

---

## Phase 1: Foundation (Current)

### Setup & Infrastructure
- [x] Architecture document
- [ ] Monorepo initialization (pnpm workspaces + Turborepo)
- [ ] Next.js web app setup
- [ ] Express server setup
- [ ] Prisma schema & database package
- [ ] Shared types package
- [ ] Docker Compose (Postgres + Redis)
- [ ] ESLint, Prettier, TypeScript configs
- [ ] Environment variable templates

### Design System
- [ ] Tailwind configuration with custom tokens
- [ ] Color palette (dark cinematic theme)
- [ ] Typography (Sora + Inter)
- [ ] Glass morphism components
- [ ] Button variants
- [ ] GlassCard component
- [ ] Modal & Drawer
- [ ] Input & Form components
- [ ] Toast notifications
- [ ] Avatar & Badge
- [ ] Skeleton loaders

### Pages (UI)
- [ ] Landing page (hero, features, how it works)
- [ ] Login page
- [ ] Signup page
- [ ] Dashboard
- [ ] About page
- [ ] 404 page
- [ ] Settings page
- [ ] User profile page

### Authentication
- [ ] Auth.js setup (JWT strategy)
- [ ] Google OAuth provider
- [ ] Credentials provider (email/password)
- [ ] Guest access flow
- [ ] Session management
- [ ] Protected routes middleware

### Exit Criteria
- Lint, typecheck, tests pass
- Homepage responsive at 4 breakpoints
- Auth flows working end-to-end

---

## Phase 2: Room System

### Room Management
- [ ] Create room API
- [ ] Room ID generation (nanoid)
- [ ] Join room flow
- [ ] Invite URL generation
- [ ] QR code generation
- [ ] Room password (hashed)
- [ ] Room locking
- [ ] Participant management
- [ ] Host/Cohost/Member/Guest roles
- [ ] Remove participant
- [ ] Leave room
- [ ] Host transfer
- [ ] Room expiry & cleanup job

### Pages
- [ ] Create Party page
- [ ] Join Party page
- [ ] Watch Party Room (layout)

### Exit Criteria
- Join rules enforced server-side
- Room expiry job tested
- Multi-user join tested

---

## Phase 3: YouTube + Sync Engine

### Core Sync Engine
- [ ] Redis playback state (hash)
- [ ] Clock synchronization (NTP-style)
- [ ] Anchor-based position extrapolation
- [ ] Atomic command handling (Lua scripts)
- [ ] Version-based conflict resolution
- [ ] Drift detection & correction (SyncController)
- [ ] Buffering policy ("wait for everyone")
- [ ] Reconnection & state recovery

### YouTube Integration
- [ ] YouTube IFrame API loader
- [ ] URL parsing & validation
- [ ] Play/pause/seek sync
- [ ] Error handling (embed disabled, etc.)
- [ ] Host control enforcement

### Socket.IO Events
- [ ] `video:load`, `video:play`, `video:pause`, `video:seek`
- [ ] `video:sync` (server → room broadcast)
- [ ] `video:buffering`, `video:ready`
- [ ] `clock:ping` / `clock:pong`

### Exit Criteria
- Simulated-latency tests meet drift target (<0.5s)
- 2+ browser E2E sync tests pass

---

## Phase 4: Local Video + Party Clock

### Local Video
- [ ] File picker with metadata display
- [ ] File fingerprint computation (SHA-256 partial)
- [ ] Fingerprint comparison (server-side)
- [ ] HTML5 video sync with rate nudging
- [ ] Mismatch warnings UI
- [ ] No upload verification

### Party Clock (Any OTT)
- [ ] Shared timer with countdown
- [ ] 3-2-1 countdown animation
- [ ] Ready check integration
- [ ] Seek-to-time events

### Exit Criteria
- Fingerprint tests pass
- Sync tests for HTML5 player pass
- No server upload verified

---

## Phase 5: Social Features

### Chat System
- [ ] Send/receive messages (Socket.IO)
- [ ] Typing indicators
- [ ] Spoiler tags (||text||)
- [ ] Chat history (Redis capped list)
- [ ] Rate limiting
- [ ] Message sanitization

### Reactions
- [ ] Emoji reactions broadcast
- [ ] Floating emoji animation
- [ ] Hype meter aggregation
- [ ] Top-reacted moments tracking

### Polls
- [ ] Create poll (host/members)
- [ ] Vote (one per participant)
- [ ] Live results
- [ ] Timer-based auto-close
- [ ] Film rating (1-5 stars)

### Breaks
- [ ] Snack/bathroom break with countdown
- [ ] Synchronized pause via sync engine
- [ ] Ready check → 3-2-1 → resume

### Exit Criteria
- Event tests + E2E pass
- Rate limits verified

---

## Phase 6: Voice & Video (LiveKit)

### LiveKit Integration
- [ ] Token generation endpoint
- [ ] Room connection
- [ ] Participant grid UI
- [ ] Mute/unmute controls
- [ ] Camera on/off controls
- [ ] Active speaker detection
- [ ] Per-participant volume
- [ ] Device picker (camera/mic)
- [ ] Connection quality indicators
- [ ] Movie-mode mic (push-to-talk)
- [ ] Reconnection handling

### Exit Criteria
- Token grants tested
- Multi-device test documented

---

## Phase 7: Screen Share + Network Mode

### Screen Sharing
- [ ] Screen share via LiveKit
- [ ] Tab/window/screen selection
- [ ] System audio (where supported)
- [ ] One-sharer enforcement
- [ ] DRM notice

### Smart Network Mode
- [ ] Network quality detection
- [ ] High Quality / Balanced / Data Saver profiles
- [ ] Auto mode with hysteresis
- [ ] WebRTC stats monitoring
- [ ] Reconnection UX (banners, state recovery)

### Exit Criteria
- Throttled-network tests pass
- Capability matrix documented

---

## Phase 8: Movie Discovery (TMDB)

### TMDB Integration
- [ ] Server proxy with caching
- [ ] Trending / Popular / Top Rated / Upcoming
- [ ] TV Shows & Anime discovery
- [ ] Movie details (cast, genres, similar)
- [ ] Search (debounced)
- [ ] Watchlist (Postgres + localStorage merge)
- [ ] Personal lists
- [ ] "Watch Together" button (create room with title)
- [ ] TMDB attribution

### Pages
- [ ] Movie Discovery page
- [ ] Movie Details page
- [ ] TV Shows page
- [ ] Anime page
- [ ] Watchlist page

### Exit Criteria
- Cache + rate-limit tests pass
- TMDB attribution present

---

## Phase 9: Hardening

- [ ] Security audit (authz bypass attempts, injection, CORS)
- [ ] Load testing (rooms × sockets)
- [ ] Performance budget enforcement
- [ ] Accessibility pass (a11y)
- [ ] E2E regression suite
- [ ] Error boundary & fallback UI
- [ ] Party recap generation

---

## Phase 10: Production & Docs

- [ ] Docker production configs
- [ ] CI/CD pipeline (GitHub Actions)
- [ ] Health endpoints
- [ ] Monitoring setup
- [ ] Comprehensive README
- [ ] API documentation
- [ ] Deployment runbook

---

## Timeline Estimate

| Phase | Estimated Effort |
|-------|-----------------|
| Phase 1 | Foundation |
| Phase 2 | Room System |
| Phase 3 | Sync Engine |
| Phase 4 | Local Video |
| Phase 5 | Social Features |
| Phase 6 | LiveKit |
| Phase 7 | Network Mode |
| Phase 8 | Discovery |
| Phase 9 | Hardening |
| Phase 10 | Production |

**MVP Cut:** Phases 1 → 2 → 3 → 5 (chat/reactions) → 6
