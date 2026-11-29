# VIBETOGETHER — NO-DOMAIN ZERO-COST STAGING DEPLOYMENT GUIDE

**Target:** Controlled staging deployment to test VibeTogether with friends  
**Cost:** **$0.00 / month (Zero purchases, No custom domain, 100% Free Hosting Tiers)**  
**Platform Architecture:**
- **Frontend:** **Vercel** (`https://<your-project>.vercel.app`) — Free global edge CDN, automatic HTTPS, optimized for Next.js 15.
- **Backend:** **Render Web Service** (`https://<your-api>.onrender.com`) — Free persistent Node.js service supporting continuous stateful WebSocket connections (`wss://`), automated HTTPS/WSS certificates.
- **Database:** **Render PostgreSQL** or **Supabase PostgreSQL** — Free managed PostgreSQL with Prisma migration support.
- **Voice & Video:** **LiveKit Cloud** (`wss://<project>.livekit.cloud`) — Free tier (50 GB/mo, 100 concurrent participants, built-in global TURN relays).
- **Movie Discovery:** **TMDB API** — Free developer tier.

---

## 1. ARCHITECTURE & FREE-TIER SUBDOMAIN ROUTING

```mermaid
flowchart LR
    subgraph Browser Clients ["Friends' Devices / Browsers"]
        C1["Host Browser"]
        C2["Friend 1 Browser"]
        C3["Friend 2 Browser"]
    end

    subgraph Frontend ["Vercel (Free Tier)"]
        V["Next.js 15 App<br>https://vibetogether-web.vercel.app"]
    end

    subgraph Backend ["Render (Free Web Service)"]
        R["Express + Socket.IO Server<br>https://vibetogether-api.onrender.com<br>wss://vibetogether-api.onrender.com"]
    end

    subgraph Database ["Render or Supabase (Free Tier)"]
        DB[("PostgreSQL 16 Database<br>Permanent Persistence")]
    end

    subgraph Media ["LiveKit Cloud (Free Tier)"]
        LK["LiveKit SFU + Global TURN<br>wss://vibetogether-staging.livekit.cloud"]
    end

    C1 & C2 & C3 -->|"HTTPS (Static & SSR)"| V
    C1 & C2 & C3 <-->|"WSS / HTTPS (Sync, Chat, REST)"| R
    C1 & C2 & C3 <-->|"WebRTC Audio / Video / Screen"| LK
    R <-->|"Prisma ORM (Port 5432)"| DB
    R -->|"Mint Access Tokens"| LK
```

### Why This Split is Required
1. **Serverless Limitations for WebSockets:** Next.js hosted on Vercel runs in ephemeral serverless lambda functions that terminate after requests. They **cannot maintain long-lived stateful Socket.IO connections** required for millisecond video drift tracking and clock ping/pong sync.
2. **Persistent WebSockets on Render:** Render's free Web Service runs as a continuous long-running Node.js process with native WebSocket support (`wss://`), keeping room sessions in memory while reading/writing permanent records to PostgreSQL.
3. **Automated Subdomains & Free SSL:** Both Vercel (`.vercel.app`) and Render (`.onrender.com`) automatically issue and renew trusted Let's Encrypt wildcard TLS/SSL certificates without needing a custom domain.

---

## 2. SERVICES REQUIRING FREE ACCOUNTS

No credit card is required for the core free tiers of these platforms:

| Service | Purpose | Free Tier Allowances | Account URL |
|---|---|---|---|
| **GitHub** | Code repository hosting for CI/CD deployments | Unlimited public/private repositories | [github.com](https://github.com) |
| **Vercel** | Hosting Next.js 15 Frontend | 100 GB bandwidth, unlimited staging subdomains | [vercel.com](https://vercel.com) |
| **Render** | Hosting Express + Socket.IO Backend & PostgreSQL | 750 free instance hours/month, 1GB PostgreSQL | [render.com](https://render.com) |
| **LiveKit Cloud** | Group voice, video, screen share, and global TURN relay | 50 GB monthly bandwidth, 100 concurrent participants | [cloud.livekit.io](https://cloud.livekit.io) |
| **TMDB** *(Optional)* | Real movie discovery posters, synopsis, cast | 10,000+ free API requests/day | [themoviedb.org](https://www.themoviedb.org) |

---

## 3. FREE-TIER LIMITATIONS TO BE AWARE OF

Before sharing the link with friends, keep these free-tier behaviors in mind:

1. **Render Web Service Inactivity Sleep (Cold Start):**
   - Free Web Services on Render spin down into sleep mode if they receive no HTTP or WebSocket traffic for **15 minutes**.
   - When the first friend visits the site after an idle period, the backend takes **~50 seconds** to wake up. Once awake, all video sync and WebSocket features operate at full speed.
   - *Tip:* Open `https://<your-api>.onrender.com/api/health` 1 minute before your party to wake up the server!
2. **LiveKit Cloud Bandwidth Cap:**
   - Free tier includes **50 GB/month** of WebRTC data transfer.
   - For audio + camera watch parties, 50 GB is sufficient for approximately **25 to 35 hours** of active multi-user watch parties with 4-5 participants.
3. **Render PostgreSQL 30-Day Expiration (or Supabase Alternative):**
   - Render's free PostgreSQL instances expire after 30 days unless recreated.
   - *Recommended Alternative:* Use **Supabase** (free tier includes 500MB PostgreSQL with no monthly expiration as long as it receives a query every week) or use Render's blueprint.
4. **Single-Instance Socket.IO Memory Mode:**
   - On the free single-instance backend, all friends in a room connect to the same server process. In-memory room clustering handles up to ~100 concurrent socket connections without needing an external Redis instance.

---

## 4. ENVIRONMENT VARIABLES AUDIT MATRIX

Here is the exact mapping of all environment variables across backend and frontend:

### Backend Variables (Render Dashboard $\rightarrow$ Environment):

| Variable Name | Required | Example Staging Value | Purpose |
|---|---|---|---|
| `NODE_ENV` | **YES** | `production` | Enforces production optimizations |
| `REQUIRE_DATABASE` | **YES** | `true` | Enforces PostgreSQL persistence (blocks silent fallback) |
| `DATABASE_URL` | **YES** | `postgresql://user:pass@host:5432/db?sslmode=require` | Connection string to PostgreSQL |
| `APP_URL` | **YES** | `https://vibetogether-web.vercel.app` | Frontend origin for invite links & redirect verification |
| `CORS_ORIGINS` | **YES** | `https://vibetogether-web.vercel.app` | Whitelists frontend domain for cross-origin API requests |
| `AUTH_SECRET` | **YES** | `c48bf7a1e0b5490df189c4501a3579...` (32+ chars) | Secret key for signing user authentication tokens |
| `GUEST_TOKEN_SECRET` | **YES** | `8d5e024fcba921e49d6712398240f...` (32+ chars) | Secret key for signing guest participant session tokens |
| `LIVEKIT_URL` | **YES** | `wss://<your-project>.livekit.cloud` | LiveKit Cloud WebSocket endpoint |
| `LIVEKIT_API_KEY` | **YES** | `APIxxxxxxxxxxxx` | LiveKit Cloud API Key (from project settings) |
| `LIVEKIT_API_SECRET` | **YES** | `secretxxxxxxxxxxxxxxxx` | LiveKit Cloud API Secret |
| `TMDB_READ_ACCESS_TOKEN` | Optional | `eyJhbGciOi...` | TMDB API v4 bearer token (if omitted, mock fallback active) |
| `REDIS_URL` | Optional | *(Leave empty for single-node)* | Optional Redis clustering (omitted on free single node) |

### Frontend Variables (Vercel Dashboard $\rightarrow$ Environment Variables):

| Variable Name | Required | Example Staging Value | Purpose |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | **YES** | `https://vibetogether-api.onrender.com` | Backend REST API and WebSocket base URL |
| `NEXT_PUBLIC_APP_URL` | **YES** | `https://vibetogether-web.vercel.app` | Frontend public domain |
| `NEXT_PUBLIC_LIVEKIT_URL`| **YES** | `wss://<your-project>.livekit.cloud` | Public LiveKit Cloud endpoint for WebRTC peer connections |

> [!IMPORTANT]
> Never place `AUTH_SECRET`, `GUEST_TOKEN_SECRET`, `LIVEKIT_API_SECRET`, or `DATABASE_URL` in the frontend (Vercel) environment. Only variables prefixed with `NEXT_PUBLIC_` are safe to expose to client browsers.

---

## 5. STEP-BY-STEP DEPLOYMENT GUIDE

### STEP 1: Push Code to GitHub
1. Create a new GitHub repository (public or private), e.g., `vibetogether`.
2. Push your project code to GitHub:
   ```bash
   git init
   git add .
   git commit -m "feat: complete vibetogether production watch party platform"
   git remote add origin https://github.com/<your-username>/vibetogether.git
   git branch -M main
   git push -u origin main
   ```

---

### STEP 2: Set Up Free LiveKit Cloud (Voice, Video, TURN)
1. Visit [cloud.livekit.io](https://cloud.livekit.io) and sign up with your GitHub account.
2. Click **Create Project** $\rightarrow$ Name it `vibetogether-staging`.
3. In the project dashboard:
   - Note the **WebSocket URL** (e.g. `wss://vibetogether-staging-xxxx.livekit.cloud`).
4. Navigate to **Settings** $\rightarrow$ **Keys**:
   - Generate a new API key.
   - Copy the **API Key** and **API Secret**.
5. *Note on TURN:* LiveKit Cloud includes built-in global TURN relays on all connections, so friends on mobile data or firewalled Wi-Fi will connect with zero extra setup!

---

### STEP 3: Deploy Backend & Database on Render
You can deploy using Render's Blueprint (`render.yaml`) with one click:

1. Log in to [render.com](https://render.com) using your GitHub account.
2. In the dashboard, click **New +** $\rightarrow$ **Blueprint**.
3. Select your `vibetogether` GitHub repository.
4. Render will detect [render.yaml](file:///c:/Users/krish/OneDrive/Desktop/vibetogeether/render.yaml) in the root and automatically configure:
   - **PostgreSQL Database:** `vibetogether-db` (Free tier).
   - **Web Service:** `vibetogether-api` (Free Node.js tier).
5. In the environment setup screen, provide:
   - `APP_URL`: Temporary placeholder `https://localhost:3000` (we will update this once Vercel gives us our frontend subdomain).
   - `CORS_ORIGINS`: Temporary placeholder `http://localhost:3000`.
   - `LIVEKIT_URL`: Your LiveKit WebSocket URL from Step 2.
   - `LIVEKIT_API_KEY`: Your LiveKit API key.
   - `LIVEKIT_API_SECRET`: Your LiveKit API secret.
   - `TMDB_READ_ACCESS_TOKEN`: Your TMDB token (or leave empty for fallback).
6. Click **Apply**.
7. Render will provision the PostgreSQL database and build the backend.
8. Once deployed, Render will display your backend URL (e.g. `https://vibetogether-api-xxxx.onrender.com`).
   - Copy this backend URL!

---

### STEP 4: Run Database Migrations on Remote PostgreSQL
Once the Render PostgreSQL database is provisioned:

1. In Render, click on `vibetogether-db` $\rightarrow$ Copy the **External Database URL**.
2. Run Prisma migrations from your local terminal against the remote database:
   ```bash
   # In your local project directory:
   DATABASE_URL="<paste-external-database-url-here>" pnpm db:migrate:deploy
   ```
3. This creates all 14 relational tables (`User`, `Room`, `RoomParticipant`, `PlaybackState`, `ChatMessage`, etc.) in your cloud database in under 5 seconds!

---

### STEP 5: Deploy Frontend on Vercel
1. Log in to [vercel.com](https://vercel.com) using your GitHub account.
2. Click **Add New...** $\rightarrow$ **Project**.
3. Import your `vibetogether` repository.
4. In the configuration screen:
   - **Framework Preset:** `Next.js`
   - **Root Directory:** Edit $\rightarrow$ Select `apps/web` (or leave root since `vercel.json` is configured).
   - **Build Command:** `pnpm --filter @vibetogether/web build`
   - **Output Directory:** `apps/web/.next`
5. Expand **Environment Variables** and add:
   - `NEXT_PUBLIC_API_URL` = `https://vibetogether-api-xxxx.onrender.com` (Your Render backend URL from Step 3).
   - `NEXT_PUBLIC_APP_URL` = `https://<your-project-name>.vercel.app` (Your chosen Vercel subdomain).
   - `NEXT_PUBLIC_LIVEKIT_URL` = `wss://vibetogether-staging-xxxx.livekit.cloud` (From Step 2).
6. Click **Deploy**.
7. In ~60 seconds, Vercel will finish building and present your live staging link:
   `https://<your-project-name>.vercel.app`.

---

### STEP 6: Connect CORS on the Backend
Now that you have your official Vercel staging URL:

1. Return to [render.com](https://render.com) $\rightarrow$ Click on `vibetogether-api`.
2. Navigate to **Environment**.
3. Update the two variables to match your live Vercel URL:
   - `APP_URL` = `https://<your-project-name>.vercel.app`
   - `CORS_ORIGINS` = `https://<your-project-name>.vercel.app`
4. Click **Save Changes**. Render will automatically redeploy the backend in ~30 seconds.

---

## 6. VERIFICATION CHECKLIST (NEVER ASSUME SUCCESS WITHOUT PROOF)

Once deployed, follow this checklist to verify your staging platform before inviting friends:

### Check 1: Backend Health & Readiness
Open in your browser:
```
https://<your-api>.onrender.com/api/health/ready
```
**Expected Response:**
```json
{
  "status": "ready",
  "environment": "production",
  "database": {
    "status": "connected",
    "storageMode": "POSTGRESQL",
    "enforced": true
  },
  "redis": {
    "status": "not_configured",
    "adapter": "in-memory-single-node"
  }
}
```
*Verification:* Confirms PostgreSQL is connected, the server is running, and strict production storage enforcement is active.

### Check 2: Frontend Load & HTTPS
Open:
```
https://<your-project>.vercel.app
```
**Expected Behavior:**
- Dark cinematic landing page renders with working navigation.
- Browser address bar shows the secure padlock (`https://`).
- Open Developer Tools (`F12`) $\rightarrow$ Console: Zero mixed-content warnings or CORS errors.

### Check 3: Watch Party Room Creation & Multi-Device Sync
1. On Device 1 (your laptop):
   - Click **Create Party** $\rightarrow$ Enter room name $\rightarrow$ Click Create.
   - You are redirected to `https://<your-project>.vercel.app/room/<roomId>`.
   - Copy the invite link.
2. On Device 2 (your phone or a friend's laptop):
   - Open the invite link.
   - Enter guest name "Friend" $\rightarrow$ Click Join.
3. On Device 1:
   - Paste a YouTube URL (e.g. trailer) $\rightarrow$ Hit Load.
   - Hit **Play** $\rightarrow$ Verify Device 2 plays synchronously.
   - Hit **Seek** $\rightarrow$ Verify Device 2 jumps to the exact timestamp.
   - Hit **Pause** $\rightarrow$ Verify Device 2 pauses.
4. Send a Chat message:
   - Type `"Watching together!"` on Device 2 $\rightarrow$ Verify Device 1 receives it in real time.

### Check 4: Voice & Video Calling
1. On Device 1: Click the **Microphone** icon to unmute.
2. On Device 2: Verify audio is received from Device 1 with no echo.
3. On Device 1: Click the **Camera** icon.
4. On Device 2: Verify Device 1's camera stream appears in the participant video strip.

---

## 7. SUMMARY

With this architecture:
- You pay **$0.00**.
- You need **no custom domain**.
- Your frontend runs on high-speed Vercel edge servers (`*.vercel.app`).
- Your backend maintains persistent, low-latency WebSockets on Render (`*.onrender.com`).
- Your rooms and history persist reliably in cloud PostgreSQL.
- Your voice and video stream smoothly across friends' devices via LiveKit Cloud.
