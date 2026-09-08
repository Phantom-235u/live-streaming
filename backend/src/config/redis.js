const Redis = require('ioredis');


const redisClient = new Redis({
    host: process.env.REDIS_HOST,
    port: parseInt(process.env.REDIS_PORT),
    password: process.env.REDIS_PASSWORD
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