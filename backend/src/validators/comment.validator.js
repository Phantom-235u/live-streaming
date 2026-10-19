// ─────────────────────────────────────────────────────────────────
// comment.validator.js — COMMENTS ZOD SCHEMAS
// ─────────────────────────────────────────────────────────────────

const { z } = require('zod')

const createCommentSchema = z.object({
    text: z
        .string({ required_error: 'Comment text is required' })
        .trim()
        .min(1, { message: 'Comment cannot be empty' })
        .max(500, { message: 'Comment cannot exceed 500 characters' })
})

module.exports = {
    createCommentSchema
}
