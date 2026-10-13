const mongoose = require('mongoose')

const commentSchema = new mongoose.Schema({
    stream: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Stream',
        required: true,
        index: true
    },
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    text: {
        type: String,
        required: true,
        trim: true,
        maxlength: 1000
    },
    likes: {
        type: Number,
        default: 0
    },
    likedBy: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }]
}, { timestamps: true })

module.exports = mongoose.model('Comment', commentSchema)
