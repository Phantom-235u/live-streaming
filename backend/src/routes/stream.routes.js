const express = require('express');
const router = express.Router()
const protect = require('../middlewares/auth.middleware')
const validate = require('../middlewares/validate.middleware')
const { createStreamSchema } = require('../validators/stream.validator')
const jwt = require('jsonwebtoken')
const {
    createStream,
    getAllStreams,
    getStreamById,
    endStream,
    getStreamAnalytics,
    toggleLikeStream,
    toggleDislikeStream,
    getStreamLikeStatus,
    globalSearch
} = require('../controllers/stream.controller');

// Optional Auth: agar user logged in hai toh decoded user set karo
const optionalAuth = (req, res, next) => {
    const token = req.headers.authorization?.split(' ')[1]
    if (token) {
        try {
            const decoded = jwt.verify(token, process.env.JWT_SECRET)
            req.user = decoded
        } catch {
            req.user = null
        }
    }
    next()
}

// ── Search & Analytics Routes (Must be defined BEFORE /:id) ─────────
router.get('/search', globalSearch)
router.get('/analytics', protect, getStreamAnalytics)

router.post('/', protect, validate(createStreamSchema), createStream)
router.get('/', getAllStreams)

// ── Reaction (Like & Dislike) Routes ───────────────────────────────
router.post('/:id/like', protect, toggleLikeStream)
router.post('/:id/dislike', protect, toggleDislikeStream)
router.get('/:id/like-status', optionalAuth, getStreamLikeStatus)

router.get('/:id', getStreamById)
router.delete('/:id', protect, endStream)

module.exports = router