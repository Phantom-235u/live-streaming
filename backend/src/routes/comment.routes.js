const express = require('express')
const router = express.Router()
const protect = require('../middlewares/auth.middleware')
const {
    getCommentsByStream,
    createComment,
    deleteComment,
    toggleLikeComment
} = require('../controllers/comment.controller')

// ── Public Routes ──────────────────────────────────────────────────
router.get('/stream/:streamId', getCommentsByStream)

// ── Protected Routes ───────────────────────────────────────────────
router.post('/stream/:streamId', protect, createComment)
router.delete('/:id', protect, deleteComment)
router.post('/:id/like', protect, toggleLikeComment)

module.exports = router
