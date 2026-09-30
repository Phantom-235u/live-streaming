const dns = require('dns')
dns.setServers(['8.8.8.8', '8.8.4.4'])
require('dotenv').config();
const http = require('http')
const { Server } = require('socket.io')
const redisClient = require('./src/config/redis')
const app = require('./src/app');
const connectDB = require('./src/config/db');
const initSocket = require('./src/socket/socket')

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

connectDB()
    .then(() => {
        server.listen(PORT, () => {
            console.log(`Server is running on port ${PORT}`)
            console.log(`Socket.io ready ⚡`)
        })
    })
    .catch((error) => {
        console.error('DB connection failed:', error.message);
        process.exit(1);
    })