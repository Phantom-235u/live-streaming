# 🎥 PhantomStream — Full-Stack Live Streaming Platform

> A production-grade live streaming platform built from scratch, inspired by Twitch & YouTube Live. Supports RTMP ingestion via OBS, in-browser webcam/screen-share broadcasting, HLS adaptive bitrate playback, real-time chat, Super Chat donations, VOD recordings, and a complete streamer analytics dashboard.

[![Node.js](https://img.shields.io/badge/Node.js-v20+-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose%209-47A248?logo=mongodb&logoColor=white)](https://mongodb.com)
[![Redis](https://img.shields.io/badge/Redis-ioredis-DC382D?logo=redis&logoColor=white)](https://redis.io)
[![Socket.io](https://img.shields.io/badge/Socket.io-v4-010101?logo=socket.io)](https://socket.io)
[![License: Non-Commercial](https://img.shields.io/badge/License-Non--Commercial-orange.svg)](LICENSE)

---

## 📐 Architecture Overview

![Architecture Diagram](./architecture.jpg)

### Flow Summary

```
Browser / OBS
    │
    ├─ OBS Studio ──RTMP:1935──► Node-Media-Server ──► FFmpeg Transcoder
    │                                                        │
    │                                              Triple HLS (1080p/720p/480p)
    │                                                        │
    │                                              Express Static /hls
    │
    ├─ In-Browser Studio ──WebM chunks──► Socket.io ──► FFmpeg relay ──► RTMP
    │
    └─ React SPA (Vite) ──REST + WebSocket──► Express API ──► MongoDB / Redis
```

---

## 🛠️ Tech Stack

### Backend

| Technology | Version | Purpose |
|-----------|---------|---------|
| **Node.js** | v20+ | Runtime environment |
| **Express** | v5 | REST API framework |
| **MongoDB + Mongoose** | v9 | Primary database — streams, users, comments, notifications |
| **Redis (ioredis)** | v6 | Live viewer counts, pinned messages, Super Chat TTL, slow-mode state |
| **Socket.io** | v4 | Real-time bidirectional communication (chat, viewer count, events) |
| **Node-Media-Server** | v4.4.3 | RTMP ingest server on port 1935 |
| **FFmpeg** | Native binary | Hardware-accelerated HLS transcoding (NVENC), in-browser relay, thumbnail extraction |
| **BullMQ** | v6 | Background job queues |
| **Helmet** | v8 | HTTP security headers |
| **express-rate-limit** | v8 | API rate limiting — 100 req/15min general, 10 req/15min auth |
| **Zod** | v4 | Schema-based request validation |
| **Winston** | v3 | Structured logging (file + console transport) |
| **Morgan** | v1 | HTTP request logging piped through Winston |
| **bcryptjs** | v3 | Password hashing with auto-salting |
| **jsonwebtoken** | v9 | JWT authentication tokens |
| **uuid** | v14 | Unique stream key generation |
| **multer** | v2 | Multipart file upload handling |
| **cors** | v2 | Cross-Origin Resource Sharing |

### Frontend

| Technology | Version | Purpose |
|-----------|---------|---------|
| **React** | v19 | UI component framework |
| **Vite** | v8 | Build tool and dev server |
| **React Router** | v8 | Client-side routing |
| **Hls.js** | v1.7 | HLS adaptive bitrate video playback in browser |
| **Socket.io-client** | v4 | Real-time WebSocket communication |
| **emoji-picker-react** | v4 | In-chat emoji picker |
| **canvas-confetti** | v1.9 | Super Chat confetti animation |
| **lucide-react** | v1.48 | Icon library |
| **Vanilla CSS** | — | 8700+ lines custom design system, glassmorphism, animations |

---

## ✨ Feature Set

### 1. 🔐 Authentication & User Management
- JWT token-based auth with `Authorization: Bearer <token>`
- Bcrypt password hashing via Mongoose pre-save hook
- Unique stream key auto-generated on signup (`uuid.v4()`)
- Full profile management (name, username, bio, gender, DOB)
- Follow / Unfollow system with real-time counter

### 2. 📡 RTMP Ingestion & HLS Transcoding (OBS)
- RTMP server at `rtmp://localhost/live` on port **1935** (Node-Media-Server)
- Stream key validated against MongoDB before allowing broadcast
- **FFmpeg** spawned via `child_process.spawn` with GPU hardware-accelerated encoding (`h264_nvenc`)
- **Triple multi-bitrate HLS** — master `index.m3u8` with 3 renditions:
  - `1080p` — 3000k
  - `720p` — 1600k
  - `480p` — 700k
- 2-second HLS segments with forced IDR keyframes (`-g 60 -forced-idr 1`)
- Live thumbnail capture from 720p stream → `thumbnail.jpg`
- No-cache headers (`Cache-Control: no-cache, no-store`) to prevent stale playlist bugs
- Graceful shutdown: stale segment clearance, `EXT-X-ENDLIST` appended to all playlists

### 3. 🖥️ In-Browser Live Studio
- Stream directly from browser — **no OBS required**
- WebM chunks streamed via Socket.io → FFmpeg relay → RTMP → HLS pipeline
- Camera/Screen share source toggle
- Hardware camera toggle (stops sensor LEDs via `track.stop()`)
- Microphone mute with Web Audio API **VU meter**
- Screen share with automatic fallback on display stream stop
- Embedded directly inside the stream page — zero modal disruption

### 4. 🎬 Custom HLS Video Player
- **Hls.js** with low-latency config: `liveSyncDurationCount: 2`, `liveMaxLatencyDurationCount: 3`, `backBufferLength: 0`
- Glassmorphic floating controls: Play/Pause, Volume, Fullscreen, PiP
- Dynamic **Quality Selector** — Auto/1080p/720p/480p powered by HLS.js level switching
- **Picture-in-Picture** (PiP) mode — native browser API
- **Theater / Cinema Mode** — expands video with collapsible sidebar
- Real-time viewer counter via Socket.io
- **Keyboard Shortcuts** (auto-disabled inside chat input):

  | Key | Action |
  |:---:|--------|
  | `Space` / `K` | Play / Pause |
  | `M` | Mute / Unmute |
  | `F` | Fullscreen |
  | `T` | Theater Mode |
  | `P` | Picture-in-Picture |
  | `← →` | Seek ±5s |
  | `↑ ↓` | Volume ±10% |

### 5. ⏰ Scheduled Streams & Premiere Waiting Room
- Stream lifecycle: `scheduled` → `live` → `ended`
- Countdown timer with ticking DAYS:HOURS:MINUTES:SECONDS cards (neon glow)
- Auto-transition to `🔴 STARTING SHORTLY` banner at zero
- `🔔 Notify Me` reminder toggle with localStorage persistence
- OBS credentials banner inside waiting room for broadcaster

### 6. 💬 Real-Time Chat & Moderation
- Socket.io room-based architecture — messages scoped per stream
- **Emoji picker** with click-outside auto-dismiss
- **Deterministic avatar colors** — consistent HSL per username
- **Pinned announcements** — persisted in Redis with TTL
- **Slow Mode** — configurable cooldown between messages
- **Clear Chat**, **Delete Message**, **Timeout User** moderation tools

### 7. 💎 Super Chat (Highlighted Donations)
- 7 color tiers ($2 → $100+): Navy, Cyan, Green, Yellow, Orange, Magenta, Red
- Slider + quick-pick amount pills UI
- Multi-color **confetti explosion** + synthesized Web Audio chime
- Pinned Super Chat countdown banner above chat (auto-dismisses after TTL)
- `superChatTotal` aggregated per stream in MongoDB

### 8. 👍 Reaction System (Likes & Dislikes)
- YouTube-style segmented pill with mutual exclusivity
- Real-time Socket.io sync across all viewers during live streams
- Works identically on **Live Streams** and **VODs**

### 9. 🎞️ VOD Recording & Playback
- Recordings auto-available when stream ends — no re-upload
- Custom dark glassmorphic player with interactive seekbar (buffered chunk + scrub thumb)
- **Unified Settings Menu** — Quality + Playback Speed (`0.5x → 2x`)
- Relative time display, stream duration calculation, one-click share link

### 10. 🔍 Content Discovery
- **Browse Page** — instant search, category pills, status toggle, sort options
- **Following Feed** — exclusively from followed creators
- **Global Search** — searches streams, channels, and VODs simultaneously

### 11. 📊 Streamer Dashboard & Analytics
- MongoDB Aggregation Pipeline: Total Broadcasts, Peak Viewers, Avg Viewers, Total Air Time, Total Likes, Followers
- Stream key manager (hidden by default + copy button)
- Stream history table with status pills, duration, VOD links
- Profile customizer modal

### 12. 🔒 Security & Production Hardening
- `Helmet` HTTP security headers
- `express-rate-limit` — 100 req/15min on all APIs, 10 req/15min on auth
- `Zod` schema validation on all incoming request bodies
- `Winston` structured logging

---

## 📁 Project Structure

```
live-streaming/
├── backend/
│   ├── server.js                  # HTTP + Socket.io + NMS bootstrap
│   └── src/
│       ├── app.js                 # Express app, middlewares, routes
│       ├── config/                # DB, Redis, MediaServer config
│       ├── controllers/           # auth, stream, user, comment, notification
│       ├── middlewares/           # auth, validate, rateLimiter, errorhandler
│       ├── models/                # Mongoose schemas
│       ├── routes/                # Express routers
│       ├── socket/socket.js       # All Socket.io event handlers
│       ├── utils/                 # ApiError, ApiResponse, Winston logger
│       └── validators/            # Zod schemas
└── frontend/
    └── src/
        ├── pages/                 # 11 pages (Stream, VOD, Dashboard, etc.)
        ├── components/            # 10 reusable components
        ├── context/               # PlayerContext (global miniplayer)
        └── index.css              # ~8700 lines design system
```

---

## 🚀 Local Setup

### Prerequisites

| Requirement | Note |
|------------|------|
| Node.js v20+ | — |
| MongoDB | Local or Atlas URI |
| Redis | Running on port 6379 |
| FFmpeg | Installed, path in `.env` |

### 1. Clone & Install

```bash
git clone https://github.com/Phantom-235u/live-streaming.git
cd live-streaming

cd backend && npm install
cd ../frontend && npm install
```

### 2. Configure Environment — `backend/.env`

```env
PORT=5000
MONGO_URI=mongodb://localhost:27017/livestream
JWT_SECRET=your_jwt_secret_here
REDIS_URL=redis://localhost:6379
FFMPEG_PATH=C:/path/to/ffmpeg.exe
```

### 3. Run Dev Servers

```bash
# Terminal 1 — Backend (port 5000, RTMP 1935)
cd backend && npm run dev

# Terminal 2 — Frontend (port 5173)
cd frontend && npm run dev
```

### 4. OBS Studio Setup

Settings → Stream → Custom  
Server: `rtmp://localhost/live`  
Stream Key: *(from Dashboard → Stream Key)*

### 5. Docker Deployment (One-Command)

```bash
docker compose up -d
```

> 📖 **Full Cloud Deployment & Interview Showcase Guide:** See [DEPLOYMENT.md](DEPLOYMENT.md) for step-by-step instructions on deploying to Render + Vercel and executing the 2-minute live demo for interviewers.

---

## 🔌 API Reference

> **Auth column:** `Public` = No login needed &nbsp;|&nbsp; `🔐 JWT` = Send `Authorization: Bearer <token>` header

| Method | Endpoint | Auth | Description |
|:------:|----------|:----:|-------------|
| `POST` | `/api/v1/auth/register` | Public | Register a new user |
| `POST` | `/api/v1/auth/login` | Public | Login — returns JWT token |
| `GET` | `/api/v1/streams` | Public | Get all streams (filter + paginate) |
| `POST` | `/api/v1/streams` | 🔐 JWT | Create / schedule a stream |
| `GET` | `/api/v1/streams/:id` | Public | Get a stream by ID |
| `PATCH` | `/api/v1/streams/:id/end` | 🔐 JWT | End or permanently delete stream |
| `GET` | `/api/v1/streams/analytics` | 🔐 JWT | Aggregated streamer analytics |
| `POST` | `/api/v1/streams/:id/like` | 🔐 JWT | Toggle like on a stream |
| `POST` | `/api/v1/streams/:id/dislike` | 🔐 JWT | Toggle dislike on a stream |
| `GET` | `/api/v1/streams/search` | Public | Global search (streams, channels, VODs) |
| `GET` | `/api/v1/users/profile` | 🔐 JWT | Get logged-in user profile |
| `PATCH` | `/api/v1/users/profile` | 🔐 JWT | Update profile (name, bio, username) |
| `POST` | `/api/v1/users/:id/follow` | 🔐 JWT | Follow / Unfollow a user |
| `GET` | `/api/v1/comments/:streamId` | Public | Get comments for a VOD |
| `POST` | `/api/v1/comments/:streamId` | 🔐 JWT | Post a comment on a VOD |
| `DELETE` | `/api/v1/comments/:id` | 🔐 JWT | Delete a comment |
| `GET` | `/api/v1/notifications` | 🔐 JWT | Get user notifications |

---

## 📄 License

Non-Commercial License © 2026 Raj (Phantom-235u) — see [LICENSE](LICENSE) for details. Free for personal, educational, and portfolio use; commercial use requires written permission.
