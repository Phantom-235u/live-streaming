const Stream = require('../models/stream.model')
const ApiError = require('../utils/ApiError')
const ApiResponse = require('../utils/ApiResponse')
const redisClient = require('../config/redis')




async function createStream(req, res, next) {
    try {
        const { title } = req.body
        const streamer = req.user.id
        if (!title) {
            return next(new ApiError(422, 'Title is required'))
        }

        const stream = await Stream.create({
            title,
            streamer
        })

        res.status(201).json(new ApiResponse(201, stream, "Stream has started "))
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
        const stream = await Stream.find(filter)
            .sort({ createdAt: -1 })
            .populate('streamer', 'name username')
        res.status(200).json(new ApiResponse(200, stream, "All streams fetched successfully"))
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

        if (stream.status === 'live') {
            const redisData = await redisClient.hgetall('stream:' + streamId)
            const finalData = { ...stream.toObject(), ...redisData }
            res.status(200).json(new ApiResponse(200, finalData, "Stream has  started"))
        }
        else {
            res.status(200).json(new ApiResponse(200, stream, "Stream fetched"))
        }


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

        if (stream.status === 'ended') {
            // Agar stream already ended hai, toh usko DB se hamesha ke liye delete kardo
            await Stream.findByIdAndDelete(streamId)
            return res.status(200).json(new ApiResponse(200, null, "Stream deleted permanently"))
        } else {
            // Agar live ya scheduled hai, toh usko sirf end/cancel karo
            const updatedStream = await Stream.findByIdAndUpdate(
                streamId,
                { $set: { status: "ended", endedAt: Date.now() } },
                { new: true }
            )
            await redisClient.del('stream:' + streamId)
            return res.status(200).json(new ApiResponse(200, updatedStream, "Stream ended"))
        }

    } catch (error) {
        return next(error)
    }
}

module.exports = { createStream, getAllStreams, getStreamById, endStream }