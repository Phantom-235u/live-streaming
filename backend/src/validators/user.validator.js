// ─────────────────────────────────────────────────────────────────
// user.validator.js — USER PROFILE UPDATE ZOD SCHEMAS
// ─────────────────────────────────────────────────────────────────

const { z } = require('zod')

const updateProfileSchema = z.object({
    name: z
        .string()
        .trim()
        .min(2, { message: 'Name must be at least 2 characters long' })
        .max(50, { message: 'Name cannot exceed 50 characters' })
        .optional(),
    username: z
        .string()
        .trim()
        .toLowerCase()
        .min(3, { message: 'Username must be at least 3 characters long' })
        .max(30, { message: 'Username cannot exceed 30 characters' })
        .regex(/^[a-zA-Z0-9_]+$/, {
            message: 'Username can only contain letters, numbers, and underscores'
        })
        .optional(),
    bio: z
        .string()
        .trim()
        .max(300, { message: 'Bio cannot exceed 300 characters' })
        .optional(),
    gender: z
        .enum(['male', 'female', 'other', 'prefer_not_to_say', ''], {
            message: 'Invalid gender selection'
        })
        .optional(),
    dob: z
        .string()
        .optional()
        .refine((val) => !val || !isNaN(Date.parse(val)), {
            message: 'Please provide a valid date of birth'
        }),
    bannerTheme: z
        .string()
        .max(50, { message: 'Banner theme cannot exceed 50 characters' })
        .optional(),
    socialLinks: z
        .record(z.string(), z.string().url({ message: 'Must be a valid URL' }).or(z.literal('')))
        .optional()
})

module.exports = {
    updateProfileSchema
}
