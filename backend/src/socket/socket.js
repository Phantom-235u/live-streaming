const redisClient = require('../config/redis')

function initSocket(io) {

    io.on('connection', (socket) => {
        console.log(`🔌 Socket connected: ${socket.id}`)

        // ── 1. Viewer stream join karta hai ──────────────────────────────
        socket.on('join-stream', async ({ streamId }) => {
            if (!streamId) return

            socket.join(streamId)
            console.log(`👁️  ${socket.id} joined stream: ${streamId}`)

            // Redis mein viewer count badhao
            await redisClient.incr(`stream:${streamId}:viewers`)
            const count = await redisClient.get(`stream:${streamId}:viewers`)

            // Us room ke sab logon ko updated count bhejo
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

        // ── 3. Viewer disconnect ─────────────────────────────────────────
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
