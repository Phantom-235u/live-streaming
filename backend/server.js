const dns = require('dns')
dns.setServers(['8.8.8.8', '8.8.4.4'])
require('dotenv').config();
const http = require('http')
const { Server } = require('socket.io')
const { createAdapter } = require('@socket.io/redis-adapter')
const redisClient = require('./src/config/redis')
const app = require('./src/app');
const connectDB = require('./src/config/db');
const initSocket = require('./src/socket/socket')
const nms = require('./src/config/mediaServer')

const logger = require('./src/utils/logger')

if (!process.env.JWT_SECRET) {
    logger.error('FATAL: JWT_SECRET environment variable is missing. Server refusing to start.')
    process.exit(1)
}

const PORT = process.env.PORT || 5000;

// http server banao — Express aur Socket.io dono isko share karenge
const server = http.createServer(app)

// Dedicated Redis clients for Socket.io Pub/Sub adapter (Multi-instance horizontal scaling)
const pubClient = redisClient.duplicate()
const subClient = redisClient.duplicate()

pubClient.on('error', (err) => {
    logger.error('[Redis PubClient Error]:', { message: err.message })
})

subClient.on('error', (err) => {
    logger.error('[Redis SubClient Error]:', { message: err.message })
})

// Socket.io attach karo same server pe with Redis cluster adapter
const allowedOrigins = process.env.CLIENT_URL
    ? (process.env.CLIENT_URL.includes(',') ? process.env.CLIENT_URL.split(',').map(u => u.trim()) : [process.env.CLIENT_URL, 'http://localhost:5173'])
    : '*'

const io = new Server(server, {
    cors: {
        origin: allowedOrigins,
        methods: ['GET', 'POST'],
        credentials: true
    },
    adapter: createAdapter(pubClient, subClient)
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
            logger.info('🧹 Cleaned up ghost streams on startup')
            const viewerKeys = await redisClient.keys('stream:*:viewers')
            if (viewerKeys && viewerKeys.length > 0) {
                await redisClient.del(...viewerKeys)
                logger.info(`🧹 Cleaned up ${viewerKeys.length} stale Redis viewer keys on startup`)
            }
        } catch(err) {
            logger.warn('Failed to clean ghost streams/keys', err)
        }

        server.listen(PORT, () => {
            nms.run()
            logger.info(`Server is running on port ${PORT}`)
            logger.info('RTMP server running on port 1935 🎥')
            logger.info(`Socket.io ready ⚡`)
        })
    })
    .catch((error) => {
        logger.error('DB connection failed:', { message: error.message, stack: error.stack });
        process.exit(1);
    })

// Process exception handlers taaki socket ECONNRESET crash na kare
process.on('uncaughtException', (err) => {
    logger.error('⚠️ [Server] Uncaught Exception:', { message: err.message, stack: err.stack })
})

process.on('unhandledRejection', (reason) => {
    logger.error('⚠️ [Server] Unhandled Rejection:', { reason })
})