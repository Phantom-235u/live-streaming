const ApiError = require("../utils/ApiError");
const User = require("../models/user.model")
const ApiResponse = require("../utils/ApiResponse");
const jwt = require('jsonwebtoken')
const redisClient = require('../config/redis')




async function register(req, res, next) {
    try {
        const { name, email, username, password } = req.body;
        if (!name || !email || !username || !password) {
            return next(new ApiError(422, "All fields are required"))
        }

        const existingUser = await User.findOne({
            $or: [{ email: email }, { username: username }]
        })
        if (existingUser) {
            return next(new ApiError(409, "User already exists"))
        }

        const user = await User.create({ name, email, username, password });

        const userObj = user.toObject()
        delete userObj.password

        res.status(201).json(new ApiResponse(201, userObj, "User Created "))
    }
    catch (error) {
        return next(error)
    }
}


async function login(req, res, next) {
    try {
        const { email, password } = req.body  // sirf email + password chahiye login ke liye
        const findUser = await User.findOne({ email })
        if (!findUser) {
            return next(new ApiError(404, "user not found "))
        }

        const isMatch = await findUser.comparePassword(password)

        if (!isMatch) {
            return next(new ApiError(401, "Invalid Credentials"))
        }

        const token = jwt.sign(
            { id: findUser._id },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
        )

        const userObj = findUser.toObject()
        delete userObj.password
        res.status(200).json(new ApiResponse(200, { user: userObj, token }, "token genereated successfully"))


    }
    catch (error) {
        return next(error)
    }
}


async function getMe(req, res, next) {
    try {
        const user = await User.findById(req.user.id)
        if (!user) {
            return next(new ApiError(404, "User not found"))
        }
        const userobj = user.toObject()
        delete userobj.password
        res.status(200).json(new ApiResponse(200, userobj, "User data"))

    }
    catch (error) {
        return next(error)
    }
}


async function logout(req, res, next) {
    try {
        const token = req.headers.authorization?.split(' ')[1]

        if (!token) {
            return next(new ApiError(401, "Unauthorized"))
        }

        const tokenBlacklist = await redisClient.set(token, 'blacklisted', 'EX', 604800)
        res.status(200).json(new ApiResponse(200, null, "Logged out Successfully"))

    }
    catch (error) {
        return next(error)
    }
}
module.exports = { register, login, getMe, logout }