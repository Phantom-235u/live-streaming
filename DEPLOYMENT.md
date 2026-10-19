# 🚀 StreamVault — Deployment & Interview Showcase Guide

This guide contains everything you need to **showcase this project to interviewers** and **deploy it to the cloud** (Free Tier or VPS).

---

## 🎯 Part 1: How to Demo to an Interviewer (The 2-Minute Live Demo)

When an interviewer asks you to showcase your project, **speed and reliability are key**. Do NOT waste time configuring OBS Studio during an interview. Use the **In-Browser Live Studio** built into the app!

### 🎬 The Step-by-Step Interview Demo Flow:

1. **Step 1 — Show the Homepage & Discovery:**
   - Open the web app.
   - Show the smooth video hero background, live streams grid, category filters, and global instant search.

2. **Step 2 — Demonstrate In-Browser Live Streaming (The "WOW" Moment):**
   - Click **"Go Live"** in the top navbar.
   - Choose **In-Browser Studio (Webcam / Screen Share)**.
   - Show hardware camera toggle, audio VU meter, and start streaming!
   - *Technical highlight to tell the interviewer:* *"The browser captures MediaRecorder WebM chunks, pipes them over Socket.io to the backend, where an FFmpeg relay transcodes it into HLS multi-bitrate streams in real-time."*

3. **Step 3 — Dual-Window Real-Time Sync:**
   - Open an **Incognito Window** as a second user (Viewer).
   - Watch the live stream in the incognito window.
   - Send chat messages from both sides (instant bidirectional Socket.io delivery).
   - Send a **Super Chat** with color tiers — watch the confetti explosion and audio chime!
   - Show the viewer counter syncing dynamically via Redis `INCR`/`DECR`.

4. **Step 4 — Graceful Stream End & Instant VOD:**
   - Click **"End Stream"** in the broadcaster window.
   - Notice the incognito viewer automatically gets the stream-ended alert.
   - Refresh or navigate to **Videos**: the recorded stream is immediately available as a VOD with seeking, speed controls, and comments!

5. **Step 5 — Streamer Analytics Dashboard:**
   - Navigate to `/dashboard`.
   - Show the MongoDB Aggregation Pipeline computing lifetime air time, peak viewers, avg viewers, and like totals.

---

## ☁️ Part 2: Cloud Deployment (100% Free Tier)

You can host this entire stack online for free using:
- **MongoDB**: MongoDB Atlas (Free 512MB M0 cluster)
- **Redis**: Redis Cloud or Upstash Redis (Free 30MB)
- **Backend (API + Socket.io + HLS)**: Render.com (Free Web Service) or Railway
- **Frontend**: Vercel or Netlify (Free Vite SPA)

### Step 1: Cloud Databases Setup

1. **MongoDB Atlas**:
   - Create a free cluster at [mongodb.com/atlas](https://www.mongodb.com/atlas).
   - Allow IP access from anywhere (`0.0.0.0/0`).
   - Copy connection string: `mongodb+srv://<user>:<pwd>@cluster.mongodb.net/livestream`.

2. **Redis Cloud**:
   - Create a free database at [redis.io](https://redis.io).
   - Note down `REDIS_HOST`, `REDIS_PORT`, and `REDIS_PASSWORD` (or connection URL `REDIS_URL`).

---

### Step 2: Deploy Backend to Render.com

1. Push your repository to GitHub.
2. Sign in to [Render.com](https://render.com) and click **New + > Web Service**.
3. Connect your GitHub repository.
4. Select **Docker** environment (Render will automatically detect `backend/Dockerfile` and install FFmpeg).
   - Root Directory: `backend`
   - Dockerfile Path: `Dockerfile`
5. Add Environment Variables:
   ```env
   PORT=5000
   MONGO_URI=mongodb+srv://...
   REDIS_HOST=...
   REDIS_PORT=...
   REDIS_PASSWORD=...
   JWT_SECRET=<generate using: openssl rand -hex 32>
   CLIENT_URL=https://your-frontend.vercel.app
   FFMPEG_PATH=ffmpeg
   ```
6. Click **Deploy Web Service**.
7. Copy your backend URL: `https://your-backend.onrender.com`.

---

### Step 3: Deploy Frontend to Vercel

1. Sign in to [Vercel.com](https://vercel.com) and click **Add New > Project**.
2. Select your repository.
3. In Project Settings:
   - Root Directory: `frontend`
   - Build Command: `npm run build`
   - Output Directory: `dist`
4. In **Environment Variables**, add:
   ```env
   VITE_API_URL=https://your-backend.onrender.com
   VITE_SOCKET_URL=https://your-backend.onrender.com
   ```
5. Click **Deploy**.
6. Once deployed, copy your frontend domain and ensure it is listed in the backend `CLIENT_URL` environment variable!

---

## 🐳 Part 3: Single-Command Docker Deployment (VPS)

If you or an interviewer want to run the complete stack locally or on a VPS (DigitalOcean / AWS EC2 / Hetzner):

```bash
# Clone the repository
git clone https://github.com/Phantom-235u/live-streaming.git
cd live-streaming

# 1. Copy .env.example to .env
cp .env.example .env    # On Windows: copy .env.example .env

# 2. Generate a secure JWT secret and update .env
# Linux/macOS:
openssl rand -hex 32
# Set the generated value into .env: JWT_SECRET=<generated_secret>

# 3. Start all services (Backend, MongoDB, Redis)
docker compose up -d

# Check running status
docker compose ps
```

The services will spin up automatically:
- **Backend API & Sockets**: `http://localhost:5000` (Publicly mapped)
- **RTMP Port for OBS**: `rtmp://localhost:1935/live` (Publicly mapped for stream ingestion)
- **MongoDB & Redis (Zero-Trust Internal Network)**: MongoDB and Redis are **not** publicly exposed to the internet or host machine. They communicate exclusively within Docker's private bridge network via container names (`mongo:27017` and `redis:6379`), preventing unauthorized external database access. (If local GUI inspection like Compass/Redis Commander is needed on localhost, bind only to `127.0.0.1:27017` / `127.0.0.1:6379`).

To start the frontend dev server:
```bash
cd frontend && npm install && npm run dev
```

---

## 💡 What to Highlight in System Design Questions

When the interviewer asks architectural questions about this project:

1. **Why RTMP to HLS?**
   > *"RTMP has low latency during ingestion from broadcast software like OBS, while HLS is HTTP-based, firewall-friendly, CDN-cacheable, and natively playable in modern browsers via Hls.js without custom plugins."*

2. **Why Redis for Viewer Counts?**
   > *"Writing viewer joins/leaves directly to MongoDB on high concurrency creates connection choke and write amplification. Using Redis `INCR` and `DECR` guarantees atomic O(1) performance in memory. We also use Redis Sets (`SADD`) to deduplicate unique view counts per IP/user."*

3. **How does horizontal scaling work with Socket.io?**
   > *"We integrated `@socket.io/redis-adapter` with dedicated Redis Pub/Sub clients. If we deploy multiple backend instances behind a load balancer, any chat message or viewer event broadcasted on instance A is instantly published across all other instances through Redis."*

4. **How do you prevent video segment caching bugs?**
   > *"Express static file delivery for `/hls` includes strict `Cache-Control: no-cache, no-store, must-revalidate` headers. Additionally, when a stream ends, we programmatically write `#EXT-X-ENDLIST` to all multi-bitrate variant playlists (`0`, `1`, `2`) so the player knows the recording is complete and doesn't loop infinitely."*
