// ─────────────────────────────────────────────────────────────────
// validate.middleware.js — ZOD REQUEST VALIDATION MIDDLEWARE
// Request data (body, query, params) ko Zod schema se validate karta hai
// Agar invalid ho toh controller tak request jaane se pehle 400 Bad Request deta hai
// ─────────────────────────────────────────────────────────────────

const ApiError = require('../utils/ApiError')

/**
 * Reusable validation middleware for Express routes
 * @param {Object} schema - Zod schema to validate against
 * @param {'body' | 'query' | 'params'} [source='body'] - Part of request to validate
 */
const validate = (schema, source = 'body') => {
    return (req, res, next) => {
        try {
            const result = schema.safeParse(req[source])

            if (!result.success) {
                // Zod validation errors ko format karo
                const errors = (result.error.issues || []).map((issue) => ({
                    field: issue.path.join('.') || source,
                    message: issue.message
                }))

                // Pehla error primary message banega, baaki errors array mein milenge
                const primaryMessage = errors[0]?.message || 'Invalid input data'
                return next(new ApiError(400, primaryMessage, errors))
            }

            // Sanitized & validated data wapas assign karo
            req[source] = result.data
            next()
        } catch (error) {
            return next(new ApiError(500, 'Validation processing failed', [error.message]))
        }
    }
}

module.exports = validate
