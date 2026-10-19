const dns = require('dns')
// DNS fix: Redis Cloud reconnect pe ENOTFOUND aata tha
// server.js wala setServers background reconnects mein kaam nahi karta
// Isliye yahan bhi set kar diya — belt + suspenders approach
dns.setServers(['8.8.8.8', '8.8.4.4'])

const Redis = require('ioredis');

const redisOptions = {
    keepAlive: 10000,
    connectTimeout: 10000,
    maxRetriesPerRequest: 3,
    // Reconnect strategy: exponential backoff
    retryStrategy(times) {
        if (times > 10) {
            console.error('[Redis] Too many retries, giving up.')
            return null // Stop retrying
        }
        return Math.min(times * 500, 5000) // 500ms, 1s, 1.5s... max 5s
    }
}

const redisClient = process.env.REDIS_URL
    ? new Redis(process.env.REDIS_URL, redisOptions)
    : new Redis({
        host: process.env.REDIS_HOST || '127.0.0.1',
        port: parseInt(process.env.REDIS_PORT) || 6379,
        password: process.env.REDIS_PASSWORD || undefined,
        ...redisOptions
    })

redisClient.on('connect', () => {
    console.log(" Redis Connected successfully")
})

redisClient.on('error', (err) => {
    console.error('Redis Client Error:', err.message)
})

redisClient.on('reconnecting', () => {
    console.log('reconnecting to redis')
})


module.exports = redisClient;
