const express = require('express')
const router = express.Router()
const protect = require('../middlewares/auth.middleware')
const validate = require('../middlewares/validate.middleware')
const { updateProfileSchema } = require('../validators/user.validator')
const jwt = require('jsonwebtoken')
const { toggleFollow, getFollowStatus, getFollowingFeed, updateProfile, getChannelProfile } = require('../controllers/user.controller')

// Optional Auth: Logged in user ke liye isFollowing boolean nikal sake,
// aur logged out user ke liye bhi crash na ho (sirf followers count dikhega)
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

// ── Public Channel Profile Route ──────────────────────────────────
router.get('/channel/:username', optionalAuth, getChannelProfile)

// ── Profile Update Route ──────────────────────────────────────────
router.put('/profile', protect, validate(updateProfileSchema), updateProfile)

// ── User Following Routes ─────────────────────────────────────────
router.get('/following/feed', protect, getFollowingFeed)
router.post('/:id/follow', protect, toggleFollow)
router.get('/:id/follow-status', optionalAuth, getFollowStatus)

module.exports = router
