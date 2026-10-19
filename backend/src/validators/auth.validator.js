// ─────────────────────────────────────────────────────────────────
// auth.validator.js — AUTHENTICATION ZOD SCHEMAS
// ─────────────────────────────────────────────────────────────────

const { z } = require('zod')

const registerSchema = z.object({
    name: z
        .string({ required_error: 'Name is required' })
        .trim()
        .min(2, { message: 'Name must be at least 2 characters long' })
        .max(50, { message: 'Name cannot exceed 50 characters' }),
    username: z
        .string({ required_error: 'Username is required' })
        .trim()
        .toLowerCase()
        .min(3, { message: 'Username must be at least 3 characters long' })
        .max(30, { message: 'Username cannot exceed 30 characters' })
        .regex(/^[a-zA-Z0-9_]+$/, {
            message: 'Username can only contain letters, numbers, and underscores'
        }),
    email: z
        .string({ required_error: 'Email is required' })
        .trim()
        .toLowerCase()
        .email({ message: 'Please provide a valid email address' }),
    password: z
        .string({ required_error: 'Password is required' })
        .min(6, { message: 'Password must be at least 6 characters long' })
        .max(100, { message: 'Password cannot exceed 100 characters' })
})

const loginSchema = z.object({
    email: z
        .string({ required_error: 'Email is required' })
        .trim()
        .toLowerCase()
        .email({ message: 'Please enter a valid email address' }),
    password: z
        .string({ required_error: 'Password is required' })
        .min(1, { message: 'Password is required' })
})

module.exports = {
    registerSchema,
    loginSchema
}
