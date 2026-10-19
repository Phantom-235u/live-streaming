const mongoose = require('mongoose')
const Stream = require('../models/stream.model')
const User = require('../models/user.model')
const ApiError = require('../utils/ApiError')
const ApiResponse = require('../utils/ApiResponse')
const nms = require('../config/mediaServer')
const redisClient = require('../config/redis')  // Redis se live viewer count fetch karne ke liye
const fs = require('fs')
const path = require('path')
const { getIO, stopWebcamStreamByStreamId } = require('../socket/socket')





async function createStream(req, res, next) {
    try {
        const { title, description, category, scheduledAt } = req.body
        const streamer = req.user.id
        if (!title) {
            return next(new ApiError(422, 'Title is required'))
        }

        const streamData = {
            title,
            streamer,
            status: 'scheduled'
        }

        if (description) streamData.description = description
        if (category) streamData.category = category
        if (scheduledAt) {
            const scheduledDate = new Date(scheduledAt)
            if (isNaN(scheduledDate.getTime())) {
                return next(new ApiError(422, 'Invalid scheduled date'))
            }
            streamData.scheduledAt = scheduledDate
        }

        const stream = await Stream.create(streamData)

        res.status(201).json(new ApiResponse(201, stream, scheduledAt ? "Stream scheduled successfully" : "Stream created successfully"))
    }
    catch (error) {
        return next(error)
    }
}

async function getAllStreams(req, res, next) {
    try {
        // ?status=live → sirf live streams (HomePage use karta hai)
        // ?status nahi → SARE streams (DashboardPage use karta hai — apne sab streams chahiye)
        const filter = {}
        if (req.query.status) {
            filter.status = req.query.status
        }
        if (req.query.category && req.query.category !== 'All') {
            filter.category = req.query.category
        }

        // Pagination parameters (Max cap 50 per page to protect server memory)
        const hasExplicitPagination = req.query.page !== undefined || req.query.limit !== undefined
        const page = Math.max(1, parseInt(req.query.page) || 1)
        const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 12))
        const skip = (page - 1) * limit

        let query = Stream.find(filter)
            .sort({ createdAt: -1 })
            .populate('streamer', 'name username streamKey')
            .lean()

        if (hasExplicitPagination) {
            query = query.skip(skip).limit(limit)
        }

        // Concurrent data & total count fetch
        const [streams, total] = await Promise.all([
            query,
            Stream.countDocuments(filter)
        ])
            
        // Agar stream LIVE hai toh MongoDB views ko Redis ke "concurrent" views se overwrite karo
        for (let s of streams) {
            if (s.status === 'live') {
                const liveCount = await redisClient.get(`stream:${s._id}:viewers`)
                if (liveCount !== null) {
                    s.viewers = Math.max(0, parseInt(liveCount) || 0)
                }
            }
        }

        const totalPages = Math.ceil(total / (hasExplicitPagination ? limit : (total || 1)))

        // Standard REST pagination headers
        res.setHeader('X-Total-Count', total)
        res.setHeader('X-Total-Pages', totalPages)
        res.setHeader('X-Current-Page', page)

        if (hasExplicitPagination) {
            return res.status(200).json(new ApiResponse(200, {
                streams,
                pagination: {
                    total,
                    page,
                    limit,
                    totalPages,
                    hasNextPage: page < totalPages,
                    hasPrevPage: page > 1
                }
            }, "Streams fetched successfully with pagination"))
        }

        // Legacy format for backward compatibility with existing frontend
        res.status(200).json(new ApiResponse(200, streams, "All streams fetched successfully"))
    }
    catch (error) {
        return next(error)
    }
}

async function getStreamById(req, res, next) {
    try {
        const streamId = req.params.id
        const stream = await Stream.findById(streamId).populate('streamer', 'username name streamKey')

        if (!stream) {
            return next(new ApiError(404, 'Stream not found'))
        }

        const streamObj = stream.toObject()

        if (stream.status === 'live') {
            // BUG FIX: hgetall (hash method) ki jagah get use karo — viewers ek STRING key hai
            // socket.js mein: redisClient.incr(`stream:${streamId}:viewers`) → string store hoti hai
            // hgetall hash pe kaam karta hai — wrong type → null return hota tha
            const liveViewers = await redisClient.get(`stream:${streamId}:viewers`)
            if (liveViewers !== null) {
                streamObj.viewers = Math.max(0, parseInt(liveViewers) || 0)
            }
        }

        res.status(200).json(new ApiResponse(200, streamObj, stream.status === 'live' ? "Stream is live" : "Stream fetched"))


    }
    catch (error) {
        return next(error)
    }
}

async function endStream(req, res, next) {
    try {
        const streamId = req.params.id
        const stream = await Stream.findById(streamId)
        if (!stream) {
            return next(new ApiError(404, 'Not found'))
        }
        if (stream.streamer.toString() !== req.user.id) {
            return next(new ApiError(403, 'Forbidden'))
        }

        const { permanent } = req.query

        if (permanent === 'true') {
            await Stream.findByIdAndDelete(streamId)
            
            // 1. OBS disconnect agar stream live chal rahi thi
            try {
                if (nms && typeof nms.forceDisconnectOBS === 'function') {
                    nms.forceDisconnectOBS(streamId)
                }
            } catch (nmsErr) {
                console.warn('[endStream] forceDisconnectOBS error:', nmsErr.message)
            }

            // 2. Server se physically video files aur thumbnail folder delete karo
            try {
                const streamDir = path.join(__dirname, '../../public/hls/live', streamId)
                if (fs.existsSync(streamDir)) {
                    fs.rmSync(streamDir, { recursive: true, force: true })
                    console.log(`🗑️ Deleted video files folder for stream: ${streamId}`)
                }
            } catch (fsErr) {
                console.warn('[endStream] Failed to delete HLS files:', fsErr.message)
            }

            // 3. Redis keys clean karo
            try {
                await redisClient.del(`stream:${streamId}:viewers`)
                await redisClient.del(`stream:${streamId}`)
                // IMPROVEMENT: unique_viewers SET bhi delete karo — warna Redis mein accumulate hota hai
                await redisClient.del(`stream:${streamId}:unique_viewers`)
                await redisClient.del(`stream:${streamId}:pinned_message`)
            } catch (rErr) {}

            return res.status(200).json(new ApiResponse(200, null, "Stream and files deleted permanently"))
        } else {
            if (stream.status === 'ended') {
                return res.status(200).json(new ApiResponse(200, stream, "Stream already ended"))
            }
            const updatedStream = await Stream.findByIdAndUpdate(
                streamId,
                { $set: { status: "ended", endedAt: Date.now() } },
                { new: true }
            )

            // OBS ko forcefully disconnect karo NMS se!
            try {
                if (nms && typeof nms.forceDisconnectOBS === 'function') {
                    nms.forceDisconnectOBS(streamId)
                }
            } catch (nmsErr) {
                // NMS error se API fail nahi hogi — log karke aage badho
                console.warn('[endStream] forceDisconnectOBS error (non-fatal):', nmsErr.message)
            }

            // In-browser webcam FFmpeg relay process band karo agar active hai
            try {
                if (typeof stopWebcamStreamByStreamId === 'function') {
                    stopWebcamStreamByStreamId(streamId)
                }
            } catch (wErr) {
                console.warn('[endStream] stopWebcamStreamByStreamId error:', wErr.message)
            }

            // Socket.io se sabhi open tabs/viewers ko notify karo
            try {
                const io = typeof getIO === 'function' ? getIO() : null
                if (io) {
                    io.to(streamId).emit('stream-ended', { streamId })
                }
            } catch (sErr) {}

            // Cleanup pinned announcement in Redis
            try {
                await redisClient.del(`stream:${streamId}:pinned_message`)
            } catch (rErr) {}

            return res.status(200).json(new ApiResponse(200, updatedStream, "Stream ended"))
        }

    } catch (error) {
        return next(error)
    }
}

// ── Stream Analytics Controller (Dashboard ke liye) ──────────────────
async function getStreamAnalytics(req, res, next) {
    try {
        const streamerId = new mongoose.Types.ObjectId(req.user.id)

        // MongoDB Aggregation Pipeline se user ke saare metrics aggregate karo
        const stats = await Stream.aggregate([
            {
                $match: { streamer: streamerId }
            },
            {
                $group: {
                    _id: null,
                    totalStreams: { $sum: 1 },
                    peakViewers: { $max: "$viewers" },
                    avgViewers: { $avg: "$viewers" },
                    totalLikes: { $sum: "$likes" },
                    // Total Duration ms mein calculate karo agar startedAt aur endedAt available hain
                    totalDurationMs: {
                        $sum: {
                            $cond: [
                                { $and: ["$startedAt", "$endedAt"] },
                                { $subtract: ["$endedAt", "$startedAt"] },
                                0
                            ]
                        }
                    },
                    liveStreams: {
                        $sum: {
                            $cond: [{ $eq: ["$status", "live"] }, 1, 0]
                        }
                    },
                    endedStreams: {
                        $sum: {
                            $cond: [{ $eq: ["$status", "ended"] }, 1, 0]
                        }
                    },
                    scheduledStreams: {
                        $sum: {
                            $cond: [{ $eq: ["$status", "scheduled"] }, 1, 0]
                        }
                    }
                }
            }
        ])

        // Safe Fallback agar user ki pehli stream bhi na ho
        const defaultAnalytics = {
            totalStreams: 0,
            peakViewers: 0,
            avgViewers: 0,
            totalLikes: 0,
            totalDurationMs: 0,
            liveStreams: 0,
            endedStreams: 0,
            scheduledStreams: 0
        }

        const analytics = stats.length > 0 ? {
            totalStreams: stats[0].totalStreams || 0,
            peakViewers: stats[0].peakViewers || 0,
            avgViewers: Math.round((stats[0].avgViewers || 0) * 10) / 10,
            totalLikes: stats[0].totalLikes || 0,
            totalDurationMs: stats[0].totalDurationMs || 0,
            liveStreams: stats[0].liveStreams || 0,
            endedStreams: stats[0].endedStreams || 0,
            scheduledStreams: stats[0].scheduledStreams || 0
        } : defaultAnalytics

        return res.status(200).json(new ApiResponse(200, analytics, "Stream analytics fetched successfully"))
    } catch (error) {
        return next(error)
    }
}

// ── Toggle Like Stream (1 User = 1 Like) ──────────────────────────
async function toggleLikeStream(req, res, next) {
    try {
        const streamId = req.params.id
        const userId = req.user?.id || req.user?._id

        const stream = await Stream.findById(streamId)
        if (!stream) {
            return next(new ApiError(404, "Stream not found"))
        }

        const isLiked = stream.likedBy && stream.likedBy.some(id => id.toString() === userId.toString())

        if (isLiked) {
            // Already liked -> Unlike
            const updated = await Stream.findByIdAndUpdate(
                streamId,
                {
                    $pull: { likedBy: userId },
                    $inc: { likes: -1 }
                },
                { new: true }
            )
            const cleanLikes = Math.max(0, updated?.likes || 0)
            if (updated?.likes < 0) {
                await Stream.findByIdAndUpdate(streamId, { $set: { likes: 0 } })
            }
            return res.status(200).json(new ApiResponse(200, {
                isLiked: false,
                isDisliked: false,
                likesCount: cleanLikes
            }, "Stream unliked"))
        } else {
            // Not liked -> Like (and also clear dislike if present)
            const updated = await Stream.findByIdAndUpdate(
                streamId,
                {
                    $addToSet: { likedBy: userId },
                    $pull: { dislikedBy: userId },
                    $inc: { likes: 1 }
                },
                { new: true }
            )
            return res.status(200).json(new ApiResponse(200, {
                isLiked: true,
                isDisliked: false,
                likesCount: updated?.likes || 1
            }, "Stream liked successfully"))
        }
    } catch (error) {
        return next(error)
    }
}

// ── Toggle Dislike Stream ──────────────────────────────────────────
async function toggleDislikeStream(req, res, next) {
    try {
        const streamId = req.params.id
        const userId = req.user?.id || req.user?._id

        const stream = await Stream.findById(streamId)
        if (!stream) {
            return next(new ApiError(404, "Stream not found"))
        }

        const isDisliked = stream.dislikedBy && stream.dislikedBy.some(id => id.toString() === userId.toString())
        const isLiked = stream.likedBy && stream.likedBy.some(id => id.toString() === userId.toString())

        if (isDisliked) {
            // Already disliked -> Remove dislike
            await Stream.findByIdAndUpdate(
                streamId,
                { $pull: { dislikedBy: userId } }
            )
            return res.status(200).json(new ApiResponse(200, {
                isLiked: false,
                isDisliked: false,
                likesCount: Math.max(0, stream.likes || 0)
            }, "Dislike removed"))
        } else {
            // Not disliked -> Dislike (and clear like if present)
            const updateOps = {
                $addToSet: { dislikedBy: userId }
            }
            if (isLiked) {
                updateOps.$pull = { likedBy: userId }
                updateOps.$inc = { likes: -1 }
            }

            const updated = await Stream.findByIdAndUpdate(streamId, updateOps, { new: true })
            const cleanLikes = Math.max(0, updated?.likes || 0)
            if (updated?.likes < 0) {
                await Stream.findByIdAndUpdate(streamId, { $set: { likes: 0 } })
            }

            return res.status(200).json(new ApiResponse(200, {
                isLiked: false,
                isDisliked: true,
                likesCount: cleanLikes
            }, "Stream disliked"))
        }
    } catch (error) {
        return next(error)
    }
}

// ── Get Stream Like & Dislike Status ──────────────────────────────
async function getStreamLikeStatus(req, res, next) {
    try {
        const streamId = req.params.id
        const userId = req.user?.id || req.user?._id

        const stream = await Stream.findById(streamId).select('likes likedBy dislikedBy')
        if (!stream) {
            return next(new ApiError(404, "Stream not found"))
        }

        const isLiked = userId && stream.likedBy
            ? stream.likedBy.some(id => id.toString() === userId.toString())
            : false

        const isDisliked = userId && stream.dislikedBy
            ? stream.dislikedBy.some(id => id.toString() === userId.toString())
            : false

        return res.status(200).json(new ApiResponse(200, {
            isLiked,
            isDisliked,
            likesCount: Math.max(0, stream.likes || 0)
        }, "Reaction status fetched"))
    } catch (error) {
        return next(error)
    }
}

// ── GLOBAL SEARCH CONTROLLER ─────────────────────────────────────────
async function globalSearch(req, res, next) {
    try {
        const query = (req.query.q || '').trim()
        if (!query) {
            return res.status(200).json(new ApiResponse(200, { streams: [], channels: [], videos: [] }, "Empty query"))
        }

        const regex = new RegExp(query, 'i')

        // 1. Search Live/Scheduled Streams
        const streams = await Stream.find({
            status: { $in: ['live', 'scheduled'] },
            $or: [{ title: regex }, { category: regex }, { description: regex }]
        })
        .populate('streamer', 'name username')
        .limit(6)
        .lean()

        // Sync live viewers from Redis
        for (let s of streams) {
            if (s.status === 'live') {
                const liveCount = await redisClient.get(`stream:${s._id}:viewers`)
                if (liveCount !== null) {
                    s.viewers = Math.max(0, parseInt(liveCount) || 0)
                }
            }
        }

        // 2. Search Channels
        const channels = await User.find({
            $or: [{ username: regex }, { name: regex }]
        })
        .select('name username bio followers')
        .limit(5)
        .lean()

        // 3. Search Ended Streams / VODs
        const videos = await Stream.find({
            status: 'ended',
            $or: [{ title: regex }, { category: regex }]
        })
        .populate('streamer', 'name username')
        .limit(5)
        .lean()

        return res.status(200).json(new ApiResponse(200, {
            streams,
            channels: channels.map(c => ({
                ...c,
                followersCount: c.followers?.length || 0
            })),
            videos
        }, "Search results fetched successfully"))
    } catch (err) {
        return next(err)
    }
}

module.exports = {
    createStream,
    getAllStreams,
    getStreamById,
    endStream,
    getStreamAnalytics,
    toggleLikeStream,
    toggleDislikeStream,
    getStreamLikeStatus,
    globalSearch
}