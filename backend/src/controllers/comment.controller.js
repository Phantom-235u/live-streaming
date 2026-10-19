const Comment = require('../models/comment.model')
const Stream = require('../models/stream.model')
const ApiError = require('../utils/ApiError')
const ApiResponse = require('../utils/ApiResponse')

// ── 1. Get Comments for a Stream (with smart pagination support) ────
async function getCommentsByStream(req, res, next) {
    try {
        const { streamId } = req.params

        const hasExplicitPagination = req.query.page !== undefined || req.query.limit !== undefined
        const page = Math.max(1, parseInt(req.query.page) || 1)
        const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 20))
        const skip = (page - 1) * limit

        let query = Comment.find({ stream: streamId })
            .populate('user', 'name username')
            .sort({ createdAt: -1 })

        if (hasExplicitPagination) {
            query = query.skip(skip).limit(limit)
        }

        const [comments, total] = await Promise.all([
            query,
            Comment.countDocuments({ stream: streamId })
        ])

        const totalPages = Math.ceil(total / (hasExplicitPagination ? limit : (total || 1)))

        res.setHeader('X-Total-Count', total)
        res.setHeader('X-Total-Pages', totalPages)
        res.setHeader('X-Current-Page', page)

        if (hasExplicitPagination) {
            return res.status(200).json(
                new ApiResponse(200, {
                    comments,
                    pagination: {
                        total,
                        page,
                        limit,
                        totalPages,
                        hasNextPage: page < totalPages,
                        hasPrevPage: page > 1
                    }
                }, "Comments fetched successfully with pagination")
            )
        }

        return res.status(200).json(
            new ApiResponse(200, comments, "Comments fetched successfully")
        )
    } catch (error) {
        return next(error)
    }
}

// ── 2. Create Comment on Stream ────────────────────────────────────
async function createComment(req, res, next) {
    try {
        const { streamId } = req.params
        const { text } = req.body
        const userId = req.user?.id || req.user?._id

        if (!text || !text.trim()) {
            return next(new ApiError(400, "Comment text cannot be empty"))
        }

        const stream = await Stream.findById(streamId)
        if (!stream) {
            return next(new ApiError(404, "Stream not found"))
        }

        const newComment = await Comment.create({
            stream: streamId,
            user: userId,
            text: text.trim()
        })

        const populated = await newComment.populate('user', 'name username')

        return res.status(201).json(
            new ApiResponse(201, populated, "Comment added successfully")
        )
    } catch (error) {
        return next(error)
    }
}

// ── 3. Delete Comment ──────────────────────────────────────────────
async function deleteComment(req, res, next) {
    try {
        const { id } = req.params
        const userId = req.user?.id || req.user?._id

        const comment = await Comment.findById(id).populate('stream', 'streamer')
        if (!comment) {
            return next(new ApiError(404, "Comment not found"))
        }

        // Only author or video creator can delete
        const isAuthor = comment.user.toString() === userId.toString()
        const isStreamer = comment.stream && comment.stream.streamer.toString() === userId.toString()

        if (!isAuthor && !isStreamer) {
            return next(new ApiError(403, "You are not authorized to delete this comment"))
        }

        await Comment.findByIdAndDelete(id)

        return res.status(200).json(
            new ApiResponse(200, { commentId: id }, "Comment deleted successfully")
        )
    } catch (error) {
        return next(error)
    }
}

// ── 4. Toggle Like on Comment ──────────────────────────────────────
async function toggleLikeComment(req, res, next) {
    try {
        const { id } = req.params
        const userId = req.user?.id || req.user?._id

        const comment = await Comment.findById(id)
        if (!comment) {
            return next(new ApiError(404, "Comment not found"))
        }

        const isLiked = comment.likedBy && comment.likedBy.some(uid => uid.toString() === userId.toString())

        let updated
        if (isLiked) {
            updated = await Comment.findByIdAndUpdate(
                id,
                {
                    $pull: { likedBy: userId },
                    $inc: { likes: -1 }
                },
                { new: true }
            )
        } else {
            updated = await Comment.findByIdAndUpdate(
                id,
                {
                    $addToSet: { likedBy: userId },
                    $inc: { likes: 1 }
                },
                { new: true }
            )
        }

        return res.status(200).json(
            new ApiResponse(200, {
                isLiked: !isLiked,
                likes: Math.max(0, updated?.likes || 0)
            }, isLiked ? "Comment unliked" : "Comment liked")
        )
    } catch (error) {
        return next(error)
    }
}

module.exports = {
    getCommentsByStream,
    createComment,
    deleteComment,
    toggleLikeComment
}
