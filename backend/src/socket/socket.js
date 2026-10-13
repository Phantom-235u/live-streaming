const redisClient = require('../config/redis')
const Stream = require('../models/stream.model')

function initSocket(io) {

    io.on('connection', (socket) => {
        console.log(`🔌 Socket connected: ${socket.id}`)

        // ── 1. Viewer stream join karta hai ──────────────────────────────
        socket.on('join-stream', async ({ streamId, userId }) => {
            if (!streamId) return

            socket.join(streamId)
            console.log(`👁️  ${socket.id} joined stream: ${streamId}`)

            // Redis mein concurrent viewer count badhao (Current Live)
            await redisClient.incr(`stream:${streamId}:viewers`)
            const count = await redisClient.get(`stream:${streamId}:viewers`)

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
            io.to(streamId).emit('viewer-count', { count: parseInt(count) })
        })

        // ── 2. Chat message aaya ─────────────────────────────────────────
        socket.on('chat-message', ({ streamId, message, username }) => {
            if (!streamId || !message?.trim()) return

            const payload = {
                username: username || 'Anonymous',
                message: message.trim(),
                timestamp: new Date().toISOString()
            }

            // Us room ke sab logon ko message bhejo (sender bhi)
            io.to(streamId).emit('chat-message', payload)
        })

        // ── 3. Real-time Stream Like broadcast ───────────────────────────
        socket.on('like-stream', ({ streamId, likesCount }) => {
            if (!streamId) return
            io.to(streamId).emit('stream-liked', { likesCount })
        })

        // ── 4. Viewer disconnect ─────────────────────────────────────────
        socket.on('leave-stream', async ({ streamId }) => {
            if (!streamId) return
            await decrementViewer(io, socket, streamId)
        })

        socket.on('disconnecting', async () => {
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
        await redisClient.decr(`stream:${streamId}:viewers`)
        const raw = await redisClient.get(`stream:${streamId}:viewers`)
        const count = Math.max(0, parseInt(raw) || 0)

        // Negative nahi jaana chahiye
        if (count <= 0) {
            await redisClient.set(`stream:${streamId}:viewers`, 0)
        }

        io.to(streamId).emit('viewer-count', { count })
        console.log(`👋 ${socket.id} left stream: ${streamId} | viewers: ${count}`)
    } catch (err) {
        console.error('decrementViewer error:', err.message)
    }
}

module.exports = initSocket
