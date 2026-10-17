const mongoose = require('mongoose')

const streamSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true
    },
    description: String,
    streamer: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    status: {
        type: String,
        enum: ['scheduled', 'live', 'ended'],
        default: 'scheduled'
    },
    scheduledAt: {
        type: Date
    },
    startedAt: {
        type: Date
    },
    endedAt: {
        type: Date
    },
    viewers: {
        type: Number,
        default: 0
    },
    likes: {
        type: Number,
        default: 0
    },
    likedBy: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }],
    dislikedBy: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }],
    thumbnail: {
        type: String
    },
    recording: [{ quality: String, url: String }],
    category: String,
    superChatTotal: {
        type: Number,
        default: 0
    }
}, { timestamps: true })

module.exports = mongoose.model('Stream', streamSchema)