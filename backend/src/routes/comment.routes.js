const express = require('express')
const router = express.Router()
const protect = require('../middlewares/auth.middleware')
const validate = require('../middlewares/validate.middleware')
const { createCommentSchema } = require('../validators/comment.validator')
const {
    getCommentsByStream,
    createComment,
    deleteComment,
    toggleLikeComment
} = require('../controllers/comment.controller')

// ── Public Routes ──────────────────────────────────────────────────
router.get('/stream/:streamId', getCommentsByStream)

// ── Protected Routes ───────────────────────────────────────────────
router.post('/stream/:streamId', protect, validate(createCommentSchema), createComment)
router.delete('/:id', protect, deleteComment)
router.post('/:id/like', protect, toggleLikeComment)

module.exports = router
