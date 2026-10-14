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
            } catch (err) {}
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

        // ── 3. Pin announcement message in chat ──────────────────────────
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

        // ── 4. Unpin announcement message ────────────────────────────────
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

        // ── 5. Real-time Stream Like broadcast ───────────────────────────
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

module.exports = initSocket
