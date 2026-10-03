const { Queue, Worker } = require('bullmq')
const Stream = require('../models/stream.model')

// 1. Connection object for BullMQ
// BullMQ requires maxRetriesPerRequest: null to work properly
const connection = {
    host: process.env.REDIS_HOST,
    port: parseInt(process.env.REDIS_PORT),
    password: process.env.REDIS_PASSWORD,
    maxRetriesPerRequest: null
}

// 2. Create the Queue (Lifafe dalne ki jagah)
const streamQueue = new Queue('stream-events', { connection })

// 3. Create the Worker (Mazdoor jo background mein kaam karega)
const streamWorker = new Worker('stream-events', async (job) => {
    // Ye function tab chalega jab queue mein koi naya job aayega
    console.log(`[BullMQ] 👷 Worker started processing job: ${job.name} (ID: ${job.id})`)

    switch (job.name) {
        case 'stream.started':
            await handleStreamStarted(job.data)
            break
        case 'stream.ended':
            await handleStreamEnded(job.data)
            break
        default:
            console.warn(`[BullMQ] Unknown job name: ${job.name}`)
    }

    console.log(`[BullMQ] ✅ Job ${job.name} completed successfully!`)
}, { connection })

// ── Event Handlers for Jobs ──────────────────────────────────────────────────

async function handleStreamStarted(data) {
    const { streamId, streamerId, streamerUsername } = data
    
    // Future expansion: 
    // 1. Send push notifications/emails to followers
    // 2. Insert analytical record in DB
    // 3. Generate thumbnail placeholder
    
    console.log(`[BullMQ] 🚀 STREAM STARTED EVENT`)
    console.log(`[BullMQ] 👉 Streamer: ${streamerUsername} is now LIVE!`)
    console.log(`[BullMQ] 📨 Sending notifications to all followers... (Simulated delay)`)
    
    // Simulate long-running task (e.g. sending 1000s of emails)
    await new Promise(resolve => setTimeout(resolve, 3000))
    console.log(`[BullMQ] 📬 Notifications sent successfully!`)
}

async function handleStreamEnded(data) {
    const { streamId, streamerId } = data
    
    console.log(`[BullMQ] 🛑 STREAM ENDED EVENT`)
    console.log(`[BullMQ] 👉 Processing VOD (Recording) and calculating stats...`)
    
    // Yahan hum future mein AWS S3 par video upload trigger kar sakte hain
    // Ya phir stream ki total duration, max viewers, revenue calculate kar sakte hain.
    await new Promise(resolve => setTimeout(resolve, 2000))
    
    console.log(`[BullMQ] 📊 Analytics calculated for stream ${streamId}`)
}

// Event listeners for debugging worker status
streamWorker.on('completed', (job) => {
    // console.log(`[BullMQ] Job ${job.id} has completed!`)
})

streamWorker.on('failed', (job, err) => {
    console.error(`[BullMQ] ❌ Job ${job.id} has failed with error: ${err.message}`)
})

// Export the Queue so we can add jobs from mediaServer.js
module.exports = { streamQueue }
