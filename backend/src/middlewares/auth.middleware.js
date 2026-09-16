const jwt = require('jsonwebtoken')
const ApiError = require('../utils/ApiError')

const protect = (req, res, next) => {
    const token = req.headers.authorization?.split(' ')[1]
    if (!token) {
        return next(new ApiError(401, "Unauthorized"))
    }
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET)
        req.user = decoded
        next()
    } catch (error) {
        return next(new ApiError(401, "Unauthorized"))
    }
}


module.exports = protect