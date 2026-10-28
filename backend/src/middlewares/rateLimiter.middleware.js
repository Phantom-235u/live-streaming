const redisClient = require('../config/redis');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');

/**
 * ─────────────────────────────────────────────────────────────────
 * REDIS SLIDING WINDOW (ROLLING WINDOW) RATE LIMITER
 * ─────────────────────────────────────────────────────────────────
 * Algorithm:
 *   Uses Redis Sorted Sets (ZSET) with millisecond epoch timestamps as scores.
 *   Executed via an atomic Redis pipeline (multi):
 *     1. ZREMRANGEBYSCORE: Remove all entries older than (now - windowMs)
 *     2. ZADD: Add current request timestamp with a unique random nonce
 *     3. ZCARD: Count total valid hits in the rolling window
 *     4. EXPIRE: Set TTL to prevent stale key accumulation in Redis
 * 
 * Benefits over Fixed Window:
 *   - 100% immune to window boundary bursts
 *   - Clustered / multi-instance ready across horizontal servers
 *   - Fail-open resilience: If Redis is temporarily down, requests proceed
 *     without crashing, while warning is logged to Winston.
 * ─────────────────────────────────────────────────────────────────
 */
const createRedisSlidingLimiter = ({ windowMs, limit, keyPrefix, message }) => {
    const windowSeconds = Math.ceil(windowMs / 1000);

    return async (req, res, next) => {
        // Resolve client IP (supporting reverse proxies / load balancers)
        const ip = req.headers['x-forwarded-for']?.split(',')[0].trim() || 
                   req.ip || 
                   req.socket?.remoteAddress || 
                   '127.0.0.1';

        const redisKey = `ratelimit:${keyPrefix}:${ip}`;
        const now = Date.now();
        const windowStart = now - windowMs;
        const memberId = `${now}-${Math.random().toString(36).substring(2, 9)}`;

        try {
            // Atomic pipeline execution in 1 network roundtrip
            const pipeline = redisClient.multi();
            pipeline.zremrangebyscore(redisKey, 0, windowStart); // Drop stale requests
            pipeline.zadd(redisKey, now, memberId);               // Record current hit
            pipeline.zcard(redisKey);                             // Count rolling window hits
            pipeline.expire(redisKey, windowSeconds);             // Auto-cleanup TTL

            const results = await pipeline.exec();

            // Handle pipeline execution failure
            if (!results || results.some(([err]) => err)) {
                logger.warn(`[RateLimiter] Redis pipeline returned error for IP ${ip}, failing open.`);
                return next();
            }

            // zcard result is at index 2: [err, count]
            const totalHits = results[2][1];
            const remaining = Math.max(0, limit - totalHits);

            // Standard RateLimit response headers (IETF draft standard)
            res.setHeader('RateLimit-Limit', limit);
            res.setHeader('RateLimit-Remaining', remaining);
            res.setHeader('RateLimit-Reset', windowSeconds);

            // Threshold breach check
            if (totalHits > limit) {
                res.setHeader('Retry-After', windowSeconds);
                logger.warn(`[RateLimiter] Rate limit exceeded on [${keyPrefix}] by IP: ${ip} (${totalHits}/${limit})`);
                return next(new ApiError(429, message || "Too many requests, please try again later."));
            }

            return next();
        } catch (error) {
            // Fail-open: Never block legitimate users if Redis experiences a momentary hiccup
            logger.error(`[RateLimiter] Redis error on IP ${ip}: ${error.message}. Failing open.`);
            return next();
        }
    };
};

/**
 * 1. General API Sliding Window Limiter
 * Applied across all /api/v1 routes
 * 15 minutes rolling window, 100 requests max
 */
const isDev = process.env.NODE_ENV !== 'production';

/**
 * 1. General API Sliding Window Limiter
 * Applied across all /api/v1 routes
 * Production: 100 req / 15 min | Development: 1000 req / 15 min
 */
const apiLimiter = createRedisSlidingLimiter({
    windowMs: 15 * 60 * 1000,
    limit: isDev ? 1000 : 100,
    keyPrefix: 'api',
    message: 'Too many requests from this IP, please try again after 15 minutes.'
});

/**
 * 2. Strict Auth Sliding Window Limiter
 * Applied to /api/v1/auth/login and /api/v1/auth/register
 * Production: 10 attempts / 15 min | Development: 100 attempts / 15 min
 */
const authLimiter = createRedisSlidingLimiter({
    windowMs: 15 * 60 * 1000,
    limit: isDev ? 100 : 10,
    keyPrefix: 'auth',
    message: 'Too many authentication attempts from this IP, please try again after 15 minutes.'
});

module.exports = {
    createRedisSlidingLimiter,
    apiLimiter,
    authLimiter
};
