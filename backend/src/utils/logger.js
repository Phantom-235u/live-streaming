// ─────────────────────────────────────────────────────────────────
// logger.js — WINSTON STRUCTURED APPLICATION LOGGER
// Features:
//   1. Colorized console output for local development
//   2. Persistent error.log & combined.log files with size rotation
//   3. Morgan HTTP request stream integration
//   4. Clean stack trace capture on errors
// ─────────────────────────────────────────────────────────────────

const winston = require('winston')
const path = require('path')
const fs = require('fs')

// Ensure backend/logs folder exists
const logsDir = path.join(__dirname, '../../logs')
if (!fs.existsSync(logsDir)) {
    try {
        fs.mkdirSync(logsDir, { recursive: true })
    } catch {
        // Ignored if permissions restrict directory creation
    }
}

const { createLogger, format, transports } = winston
const { combine, timestamp, printf, colorize, errors, json } = format

// Custom readable console format
const consoleFormat = printf(({ level, message, timestamp, stack }) => {
    if (stack) {
        return `${timestamp} [${level}]: ${message}\n${stack}`
    }
    return `${timestamp} [${level}]: ${message}`
})

const logger = createLogger({
    level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
    format: combine(
        timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
        errors({ stack: true })
    ),
    transports: [
        // 1. Error Logs File (only error level logs)
        new transports.File({
            filename: path.join(logsDir, 'error.log'),
            level: 'error',
            format: combine(timestamp(), json()),
            maxsize: 5 * 1024 * 1024, // 5MB max per file
            maxFiles: 5
        }),

        // 2. Combined Logs File (all info, warn, error logs)
        new transports.File({
            filename: path.join(logsDir, 'combined.log'),
            format: combine(timestamp(), json()),
            maxsize: 5 * 1024 * 1024, // 5MB max per file
            maxFiles: 5
        }),

        // 3. Colorized Console Output
        new transports.Console({
            format: combine(
                colorize({ all: true }),
                consoleFormat
            )
        })
    ]
})

// Stream interface for Morgan HTTP logger integration
logger.stream = {
    write: (message) => {
        logger.http ? logger.http(message.trim()) : logger.info(message.trim())
    }
}

module.exports = logger
