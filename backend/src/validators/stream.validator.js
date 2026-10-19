// ─────────────────────────────────────────────────────────────────
// stream.validator.js — STREAM CREATION & MANAGEMENT ZOD SCHEMAS
// ─────────────────────────────────────────────────────────────────

const { z } = require('zod')

const createStreamSchema = z.object({
    title: z
        .string({ required_error: 'Stream title is required' })
        .trim()
        .min(3, { message: 'Title must be at least 3 characters long' })
        .max(120, { message: 'Title cannot exceed 120 characters' }),
    description: z
        .string()
        .trim()
        .max(1000, { message: 'Description cannot exceed 1000 characters' })
        .optional()
        .default(''),
    category: z
        .string()
        .trim()
        .max(50, { message: 'Category cannot exceed 50 characters' })
        .optional()
        .default('General'),
    scheduledAt: z
        .string()
        .optional()
        .refine((val) => !val || !isNaN(Date.parse(val)), {
            message: 'Please provide a valid scheduled date/time'
        })
})

module.exports = {
    createStreamSchema
}
