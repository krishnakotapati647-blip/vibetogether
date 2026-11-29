# VibeTogether 🎬

> **Real-time Cinematic Watch Party Platform**
> Watch Movies Together, Even When Miles Apart.

---

## 🌟 Overview

**VibeTogether** is an original, production-ready real-time watch party platform designed with a dark cinematic aesthetic, ultra-low-latency synchronization, interactive social features, and flexible media modes.

### 🎥 Supported Media Modes
1. **YouTube Sync**: Synchronized playback, pause, seek, and drift corrections for public YouTube links via the official IFrame Player API.
2. **Local Video Mode**: Direct playback of local media files (MP4, MKV, WebM) from each user's device. Local SHA-256 partial file hash verification ensures identical video files without server uploads.
3. **Party Clock (Any OTT)**: Shared synchronized clock and 3-2-1 countdowns designed for watching on third-party streaming services (Netflix, Prime Video, Disney+) without violating terms or DRM.
4. **WebRTC Screen Sharing**: Low-latency browser tab or window streaming via LiveKit SFU.

---

## 🛠️ Technology Stack

- **Frontend**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Framer Motion, Lucide Icons
- **Backend**: Node.js, Express.js, TypeScript, Socket.IO, pino logger, helmet, cors
- **Real-time & Media**: Socket.IO, LiveKit SFU, NTP Clock Sync, SyncController drift correction
- **Database & Cache**: PostgreSQL, Prisma ORM, Redis
- **Auth**: Auth.js, JWT Sessions, Instant Guest Access
- **Metadata**: TMDB API v3 Proxy & Cache
- **Monorepo**: pnpm workspaces + Turborepo

---

## 🚀 Getting Started

### Prerequisites
- Node.js >= 20.0.0
- pnpm >= 9.0.0 (or pnpm 12)
- Docker & Docker Compose (for PostgreSQL and Redis)

### 1. Clone & Install Dependencies
```bash
# In the project root:
pnpm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

Key environment variables:
```env
NODE_ENV=development
APP_URL=http://localhost:3000
API_URL=http://localhost:4000
DATABASE_URL=postgresql://vibetogether:vibetogether@localhost:5432/vibetogether
REDIS_URL=redis://localhost:6379
AUTH_SECRET=your-32-char-random-secret
GUEST_TOKEN_SECRET=your-guest-token-secret
TMDB_READ_ACCESS_TOKEN=your-tmdb-token  # Optional for dev (mock data included)
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=devkey
LIVEKIT_API_SECRET=secret
```

### 3. Start Database & Redis (Docker)
```bash
docker compose up -d
```

### 4. Push Database Schema (Prisma)
```bash
pnpm db:generate
pnpm db:push
```

### 5. Run Development Servers
```bash
# Run both Next.js web (port 3000) and Express server (port 4000)
pnpm dev
```
Or run individually:
```bash
pnpm dev:web     # Next.js app at http://localhost:3000
pnpm dev:server  # Express API at http://localhost:4000
```

---

## 📐 Architecture & Synchronization Protocol

- **NTP-Style Clock Synchronization**: The client pings the server periodically (`clock:ping` / `clock:pong`) to calculate round-trip time and clock offset using median filtering.
- **Server-Authoritative State**: Playback state (`version`, `anchorPositionMs`, `anchorServerTs`, `status`, `rate`) is stored and incremented on every valid state change.
- **Drift Correction**:
  - `|drift| < 250ms`: Perfect sync, no adjustment.
  - `250ms - 2000ms`: Soft rate nudging (0.95x or 1.05x).
  - `> 2000ms`: Hard seek to calculated anchor timestamp.
- **Loop Echo Suppression**: Automated player state changes suppress redundant re-broadcasts to prevent infinite playback loops.

---

## 📄 Application Pages
1. **Landing Page** (`/`): Cinematic hero, quick create/join, 4 viewing mode showcases, trending preview.
2. **Login Page** (`/login`): Instant Guest Access (no password needed) and account login.
3. **Signup Page** (`/signup`): Create persistent profile for watchlist & party history.
4. **Dashboard** (`/dashboard`): Personal party metrics, saved watchlist, active rooms.
5. **Create Party** (`/create`): Room configuration, password protection, host-only permission controls.
6. **Join Party** (`/join`): Direct 10-character code entry or invite URL parsing.
7. **Watch Party Room** (`/room/[roomId]`): Real-time synchronized player, LiveKit voice/video, chat with spoiler tags (`||text||`), hype reactions, synchronized break timers, polls, and QR code invitations.
8. **Movie Discovery** (`/discover`): Trending, popular, top-rated, and upcoming movies powered by TMDB.
9. **Movie Details** (`/movie/[id]`): Detailed overview, cast credits, similar movies, watchlist toggle, and one-click "Start Party".
10. **TV Shows** (`/tv`): Series discovery and episode watch parties.
11. **Anime** (`/anime`): Anime discovery hub.
12. **Watchlist** (`/watchlist`): Saved movies and shows.
13. **User Profile** (`/profile`): Display name customization and session status.
14. **Settings** (`/settings`): Smart Network Mode (High, Balanced, Data Saver), Movie-Mode Mic (push-to-talk), and notification audio.
15. **About** (`/about`): Mission, privacy compliance, legal attribution.
16. **404 Page** (`/not-found`): Cinematic custom 404 page.

---

## 📜 Legal & Compliance Notice
- VibeTogether does not stream, host, or scrape protected third-party video content.
- Screen sharing complies with standard browser WebRTC APIs and explicitly notifies users when DRM content is protected.
- Metadata is provided via TMDB API attribution in compliance with terms of service.
