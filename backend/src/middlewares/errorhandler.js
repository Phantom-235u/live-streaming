const logger = require('../utils/logger')

const errorHandler = (err, req, res, next) => {
    const statusCode = err.statusCode || 500
    const message = err.message || "Internal Server Error"

    // 5xx errors ko full stack trace ke saath error level pe log karo
    if (statusCode >= 500) {
        logger.error(`[${req.method}] ${req.originalUrl || req.url} - ${statusCode} - ${message}`, {
            stack: err.stack,
            errors: err.errors
        })
    } else {
        // 4xx validation / client errors ko warn level pe log karo
        logger.warn(`[${req.method}] ${req.originalUrl || req.url} - ${statusCode} - ${message}`)
    }

    res.status(statusCode).json({
        success: false,
        statusCode: statusCode,
        message: message,
        errors: err.errors || []
    })
}

module.exports = errorHandler