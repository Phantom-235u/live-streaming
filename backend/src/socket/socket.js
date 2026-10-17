const { spawn } = require('child_process')
const redisClient = require('../config/redis')
const Stream = require('../models/stream.model')
const User = require('../models/user.model')

const FFMPEG_PATH = process.env.FFMPEG_PATH || 'C:/Users/rajbh/ffmpeg-8.1/bin/ffmpeg.exe'
const activeWebcamStreams = new Map()

let ioInstance = null

function initSocket(io) {
    ioInstance = io

    io.on('connection', (socket) => {
        console.log(`🔌 Socket connected: ${socket.id}`)

        // ── 0. Logged-in User personal room for real-time notifications ────
        socket.on('user-connected', ({ userId }) => {
            if (userId) {
                socket.join(`user:${userId}`)
                console.log(`👤 User connected to personal notification room: user:${userId}`)
            }
        })

        // ── 1. Viewer stream join karta hai ──────────────────────────────
        socket.on('join-stream', async ({ streamId, userId }) => {
            if (!streamId) return

            socket.join(streamId)
            console.log(`👁️  ${socket.id} joined stream: ${streamId}`)

            // Redis mein concurrent viewer count badhao (Current Live)
            let count = await redisClient.incr(`stream:${streamId}:viewers`)
            if (count <= 0) {
                count = 1
                await redisClient.set(`stream:${streamId}:viewers`, 1)
            }

            // ── UNIQUE VIEWS TRACKING (Refresh spam rokne ke liye) ──
            // Agar user logged in hai toh uski ID, warna uski IP address lo
            const uniqueViewerId = userId || socket.handshake.address
            const isNewViewer = await redisClient.sadd(`stream:${streamId}:unique_viewers`, uniqueViewerId)
            
            // isNewViewer === 1 matlb yeh user is stream par pehli baar aaya hai
            if (isNewViewer === 1) {
                // Sirf tabhi MongoDB mein "Total Views" +1 karo
                try {
                    await Stream.findByIdAndUpdate(streamId, { $inc: { viewers: 1 } })
                } catch (err) {}
            }

            // Us room ke sab logon ko updated live count bhejo
            io.to(streamId).emit('viewer-count', { count: Math.max(0, count) })

            // Agar koi active pinned announcement hai toh join karne wale ko bhejo
            try {
                const pinned = await redisClient.get(`stream:${streamId}:pinned_message`)
                if (pinned) {
                    socket.emit('pinned-message', JSON.parse(pinned))
                }
                const slowMode = await redisClient.get(`stream:${streamId}:slow_mode`)
                if (slowMode) {
                    socket.emit('slow-mode-updated', { seconds: parseInt(slowMode) || 0 })
                }
                const activeSuperChat = await redisClient.get(`stream:${streamId}:active_super_chat`)
                if (activeSuperChat) {
                    socket.emit('super-chat-active', JSON.parse(activeSuperChat))
                }
            } catch (err) {}
        })

        // ── 2. Chat message aaya ─────────────────────────────────────────
        socket.on('chat-message', ({ streamId, message, username }) => {
            if (!streamId || !message?.trim()) return

            const payload = {
                id: Date.now().toString(36) + Math.random().toString(36).substring(2, 6),
                username: username || 'Anonymous',
                message: message.trim(),
                timestamp: new Date().toISOString()
            }

            // Us room ke sab logon ko message bhejo (sender bhi)
            io.to(streamId).emit('chat-message', payload)
        })

        // ── 3. Chat Moderation: Clear Chat ───────────────────────────────
        socket.on('clear-chat', ({ streamId, username }) => {
            if (!streamId) return
            io.to(streamId).emit('chat-cleared', {
                clearedBy: username || 'Broadcaster',
                timestamp: new Date().toISOString()
            })
            console.log(`🧹 Chat cleared in stream ${streamId} by ${username}`)
        })

        // ── 4. Chat Moderation: Delete Single Message ────────────────────
        socket.on('delete-message', ({ streamId, messageId }) => {
            if (!streamId || !messageId) return
            io.to(streamId).emit('message-deleted', { messageId })
        })

        // ── 5. Chat Moderation: Slow Mode Toggle ─────────────────────────
        socket.on('slow-mode-change', async ({ streamId, seconds }) => {
            if (!streamId) return
            const duration = parseInt(seconds) || 0
            try {
                if (duration > 0) {
                    await redisClient.set(`stream:${streamId}:slow_mode`, duration)
                } else {
                    await redisClient.del(`stream:${streamId}:slow_mode`)
                }
                io.to(streamId).emit('slow-mode-updated', { seconds: duration })
                console.log(`⏱️ Slow mode set to ${duration}s in stream ${streamId}`)
            } catch (err) {}
        })

        // ── 6. Chat Moderation: Timeout User ─────────────────────────────
        socket.on('timeout-user', ({ streamId, username, durationSeconds }) => {
            if (!streamId || !username) return
            io.to(streamId).emit('user-timed-out', {
                username,
                durationSeconds: durationSeconds || 60,
                timestamp: new Date().toISOString()
            })
            console.log(`🔇 User ${username} timed out for ${durationSeconds || 60}s in stream ${streamId}`)
        })

        // ── 7. Pin announcement message in chat ──────────────────────────
        socket.on('pin-message', async ({ streamId, message, username }) => {
            if (!streamId || !message?.trim()) return

            const payload = {
                message: message.trim(),
                pinnedBy: username || 'Streamer',
                pinnedAt: new Date().toISOString()
            }

            try {
                await redisClient.set(`stream:${streamId}:pinned_message`, JSON.stringify(payload))
                io.to(streamId).emit('pinned-message', payload)
                console.log(`📌 Pinned message in stream ${streamId} by ${payload.pinnedBy}`)
            } catch (err) {
                console.error('Error pinning message:', err.message)
            }
        })

        // ── 8. Unpin announcement message ────────────────────────────────
        socket.on('unpin-message', async ({ streamId }) => {
            if (!streamId) return

            try {
                await redisClient.del(`stream:${streamId}:pinned_message`)
                io.to(streamId).emit('pinned-message', null)
                console.log(`📌 Unpinned message in stream ${streamId}`)
            } catch (err) {
                console.error('Error unpinning message:', err.message)
            }
        })

        // ── 9. Real-time Stream Like broadcast ───────────────────────────
        socket.on('like-stream', ({ streamId, likesCount }) => {
            if (!streamId) return
            io.to(streamId).emit('stream-liked', { likesCount })
        })

        // ── 10. In-Browser Live Streaming (Webcam & Screen Share Ingest) ─
        socket.on('browser-stream:start', async ({ streamKey, streamId, title, category }, callback) => {
            try {
                if (!streamKey) {
                    if (typeof callback === 'function') callback({ success: false, message: 'Stream key is required' })
                    return
                }

                const user = await User.findOne({ streamKey })
                if (!user) {
                    if (typeof callback === 'function') callback({ success: false, message: 'Invalid stream key' })
                    return
                }

                // Agar is socket ka pehle se koi active ffmpeg process chal raha ho toh band karo
                if (activeWebcamStreams.has(socket.id)) {
                    const old = activeWebcamStreams.get(socket.id)
                    try {
                        if (old.ffmpeg?.stdin?.writable) old.ffmpeg.stdin.end()
                        old.ffmpeg?.kill('SIGINT')
                    } catch (e) {}
                    activeWebcamStreams.delete(socket.id)
                }

                // Agar streamId provided nahi hai ya scheduled nahi hai, toh stream check ya create karo
                let targetStreamId = streamId
                if (!targetStreamId) {
                    let existingScheduled = await Stream.findOne({ streamer: user._id, status: 'scheduled' }).sort({ createdAt: -1 })
                    if (existingScheduled) {
                        targetStreamId = existingScheduled._id
                    } else {
                        const newStream = await Stream.create({
                            title: title || `${user.name || user.username}'s Live Stream`,
                            category: category || 'Just Chatting',
                            streamer: user._id,
                            status: 'scheduled'
                        })
                        targetStreamId = newStream._id
                    }
                }

                // Instantly mark stream as live in MongoDB
                if (targetStreamId) {
                    await Stream.findByIdAndUpdate(targetStreamId, { status: 'live', startedAt: new Date() })
                }

                console.log(`[BrowserStream] Starting FFmpeg relay for user ${user.username} (${streamKey})`)

                const ffmpeg = spawn(FFMPEG_PATH, [
                    '-f', 'webm',
                    '-i', 'pipe:0',
                    '-map', '0:v:0',
                    '-map', '0:a?',
                    '-c:v', 'libx264',
                    '-preset', 'ultrafast',
                    '-tune', 'zerolatency',
                    '-pix_fmt', 'yuv420p',
                    '-r', '30',
                    '-g', '60',
                    '-b:v', '2500k',
                    '-maxrate', '3000k',
                    '-bufsize', '5000k',
                    '-c:a', 'aac',
                    '-b:a', '128k',
                    '-ar', '44100',
                    '-f', 'flv',
                    `rtmp://127.0.0.1:1935/live/${streamKey}`
                ])

                ffmpeg.stdin.on('error', (err) => {
                    console.warn('[BrowserStream] FFmpeg stdin error:', err.message)
                })

                ffmpeg.stderr.on('data', (data) => {
                    const msg = data.toString()
                    if (msg.includes('Error') || msg.includes('fatal')) {
                        console.error('[BrowserStream FFmpeg Stderr]:', msg.trim())
                    }
                })

                ffmpeg.on('close', (code) => {
                    console.log(`[BrowserStream] FFmpeg process exited with code ${code}`)
                    activeWebcamStreams.delete(socket.id)
                })

                activeWebcamStreams.set(socket.id, {
                    ffmpeg,
                    streamKey,
                    streamId: targetStreamId,
                    userId: user._id
                })

                if (typeof callback === 'function') {
                    callback({ success: true, streamId: targetStreamId })
                }
            } catch (err) {
                console.error('[BrowserStream] Start error:', err.message)
                if (typeof callback === 'function') callback({ success: false, message: err.message })
            }
        })

        // WebM video/audio chunks from browser
        socket.on('browser-stream:chunk', (chunk) => {
            const session = activeWebcamStreams.get(socket.id)
            if (session && session.ffmpeg && session.ffmpeg.stdin && session.ffmpeg.stdin.writable) {
                try {
                    session.ffmpeg.stdin.write(Buffer.from(chunk))
                } catch (err) {
                    console.error('[BrowserStream] Error writing chunk:', err.message)
                }
            }
        })

        // Stop in-browser stream
        socket.on('browser-stream:stop', (data, callback) => {
            const session = activeWebcamStreams.get(socket.id)
            if (session) {
                console.log(`[BrowserStream] Stop requested for stream ${session.streamKey}`)
                try {
                    if (session.ffmpeg?.stdin?.writable) {
                        session.ffmpeg.stdin.end()
                    }
                    session.ffmpeg?.kill('SIGINT')
                } catch (e) {}
                activeWebcamStreams.delete(socket.id)
            }
            if (typeof callback === 'function') callback({ success: true })
        })

        // Broadcaster signals that stream has ended
        socket.on('end-stream', ({ streamId }) => {
            if (streamId) {
                console.log(`📡 Broadcast end-stream event received for stream: ${streamId}`)
                io.to(streamId).emit('stream-ended', { streamId })
                stopWebcamStreamByStreamId(streamId)
            }
        })

        // ── 11. Super Chat / Highlighted Donations ───────────────────────
        socket.on('super-chat', async ({ streamId, amount, message, username, color, durationSeconds }) => {
            if (!streamId || !amount || amount <= 0) return

            const parsedAmount = Math.max(1, parseInt(amount) || 20)
            const duration = parseInt(durationSeconds) || Math.min(300, Math.max(30, Math.round(parsedAmount * 1.5)))

            const payload = {
                id: 'sc_' + Date.now().toString(36) + Math.random().toString(36).substring(2, 6),
                username: username || 'Supporter',
                amount: parsedAmount,
                message: message ? message.trim() : '',
                color: color || '#06b6d4',
                durationSeconds: duration,
                timestamp: new Date().toISOString()
            }

            try {
                // Pin active super chat in Redis with TTL
                await redisClient.set(`stream:${streamId}:active_super_chat`, JSON.stringify(payload), 'EX', duration)

                // Update stream total superChat in MongoDB
                await Stream.findByIdAndUpdate(streamId, { $inc: { superChatTotal: parsedAmount } }).catch(() => {})
            } catch (err) {
                console.error('[SuperChat] Redis/DB error:', err.message)
            }

            // Broadcast to everyone in the stream room
            io.to(streamId).emit('super-chat-received', payload)
            console.log(`💎 Super Chat of ₹${parsedAmount} from ${payload.username} in stream ${streamId}`)
        })

        // ── 4. Viewer disconnect ─────────────────────────────────────────
        socket.on('leave-stream', async ({ streamId }) => {
            if (!streamId) return
            await decrementViewer(io, socket, streamId)
        })

        socket.on('disconnecting', async () => {
            // Clean up any active in-browser livestream relay
            if (activeWebcamStreams.has(socket.id)) {
                const session = activeWebcamStreams.get(socket.id)
                console.log(`[BrowserStream] Broadcaster socket disconnected, closing stream ${session.streamKey}`)
                try {
                    if (session.ffmpeg?.stdin?.writable) session.ffmpeg.stdin.end()
                    session.ffmpeg?.kill('SIGINT')
                } catch (e) {}
                activeWebcamStreams.delete(socket.id)
            }

            // socket.rooms mein woh sab rooms hain jisme yeh socket tha
            for (const room of socket.rooms) {
                if (room !== socket.id) {
                    await decrementViewer(io, socket, room)
                }
            }
        })
    })
}

// Helper — viewer count kam karo aur broadcast karo
async function decrementViewer(io, socket, streamId) {
    try {
        // Pehle socket ko room se leave karao taaki disconnecting event dobara na ghate
        socket.leave(streamId)

        const raw = await redisClient.get(`stream:${streamId}:viewers`)
        const current = parseInt(raw) || 0
        const count = Math.max(0, current - 1)

        await redisClient.set(`stream:${streamId}:viewers`, count)

        io.to(streamId).emit('viewer-count', { count })
        console.log(`👋 ${socket.id} left stream: ${streamId} | viewers: ${count}`)
    } catch (err) {
        console.error('decrementViewer error:', err.message)
    }
}

function stopWebcamStreamByStreamId(streamId) {
    if (!streamId) return
    for (const [socketId, session] of activeWebcamStreams.entries()) {
        if (session.streamId && session.streamId.toString() === streamId.toString()) {
            console.log(`[BrowserStream] Terminating FFmpeg session for stream ${streamId}`)
            try {
                if (session.ffmpeg?.stdin?.writable) {
                    session.ffmpeg.stdin.end()
                }
                session.ffmpeg?.kill('SIGINT')
            } catch (e) {}
            activeWebcamStreams.delete(socketId)
        }
    }
}

initSocket.getIO = () => ioInstance
module.exports = initSocket
module.exports.initSocket = initSocket
module.exports.getIO = () => ioInstance
module.exports.stopWebcamStreamByStreamId = stopWebcamStreamByStreamId
