const dns = require('dns')
dns.setServers(['8.8.8.8', '8.8.4.4'])
require('dotenv').config();
const http = require('http')
const { Server } = require('socket.io')
const redisClient = require('./src/config/redis')
const app = require('./src/app');
const connectDB = require('./src/config/db');
const initSocket = require('./src/socket/socket')
const nms = require('./src/config/mediaServer')

const PORT = process.env.PORT || 5000;

// http server banao — Express aur Socket.io dono isko share karenge
const server = http.createServer(app)

// Socket.io attach karo same server pe
const io = new Server(server, {
    cors: {
        origin: 'http://localhost:5173', // Vite frontend
        methods: ['GET', 'POST']
    }
})

// Socket handlers initialize karo
initSocket(io)

const Stream = require('./src/models/stream.model')

connectDB()
    .then(async () => {
        // ── Clean up Ghost Streams ──
        // Agar server crash hoke restart hua hai, toh purani "live" streams stuck ho jati hain
        // Un sabko 'ended' mark kar do taaki homepage saaf rahe
        try {
            await Stream.updateMany({ status: 'live' }, { $set: { status: 'ended' } })
            console.log('🧹 Cleaned up ghost streams on startup')
            const viewerKeys = await redisClient.keys('stream:*:viewers')
            if (viewerKeys && viewerKeys.length > 0) {
                await redisClient.del(...viewerKeys)
                console.log(`🧹 Cleaned up ${viewerKeys.length} stale Redis viewer keys on startup`)
            }
        } catch(err) {
            console.log('Failed to clean ghost streams/keys', err)
        }

        server.listen(PORT, () => {
            nms.run()
            console.log(`Server is running on port ${PORT}`)
            console.log('RTMP server running on port 1935 🎥')
            console.log(`Socket.io ready ⚡`)
        })
    })
    .catch((error) => {
        console.error('DB connection failed:', error.message);
        process.exit(1);
    })

// Process exception handlers taaki socket ECONNRESET crash na kare
process.on('uncaughtException', (err) => {
    console.error('⚠️ [Server] Uncaught Exception:', err.message)
})

process.on('unhandledRejection', (reason) => {
    console.error('⚠️ [Server] Unhandled Rejection:', reason)
})