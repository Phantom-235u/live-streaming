// ─────────────────────────────────────────────────────────────────
// user.controller.js — USER FOLLOWING & SOCIAL LOGIC
// ─────────────────────────────────────────────────────────────────

const User = require('../models/user.model')
const Stream = require('../models/stream.model')
const ApiError = require('../utils/ApiError')
const ApiResponse = require('../utils/ApiResponse')
const redisClient = require('../config/redis')

// ── Toggle Follow / Unfollow ─────────────────────────────────────
async function toggleFollow(req, res, next) {
    try {
        const targetUserId = req.params.id
        const currentUserId = req.user.id

        if (targetUserId === currentUserId) {
            return next(new ApiError(400, "You cannot follow yourself"))
        }

        const targetUser = await User.findById(targetUserId)
        if (!targetUser) {
            return next(new ApiError(404, "User not found"))
        }

        const currentUser = await User.findById(currentUserId)
        if (!currentUser) {
            return next(new ApiError(404, "Current user not found"))
        }

        const isFollowing = currentUser.following && currentUser.following.some(
            id => id.toString() === targetUserId
        )

        if (isFollowing) {
            // Unfollow
            await User.findByIdAndUpdate(currentUserId, { $pull: { following: targetUserId } })
            const updatedTarget = await User.findByIdAndUpdate(
                targetUserId,
                { $pull: { followers: currentUserId } },
                { new: true }
            )
            return res.status(200).json(new ApiResponse(200, {
                isFollowing: false,
                followersCount: updatedTarget.followers?.length || 0
            }, "Unfollowed successfully"))
        } else {
            // Follow
            await User.findByIdAndUpdate(currentUserId, { $addToSet: { following: targetUserId } })
            const updatedTarget = await User.findByIdAndUpdate(
                targetUserId,
                { $addToSet: { followers: currentUserId } },
                { new: true }
            )
            return res.status(200).json(new ApiResponse(200, {
                isFollowing: true,
                followersCount: updatedTarget.followers?.length || 0
            }, "Followed successfully"))
        }
    } catch (error) {
        return next(error)
    }
}

// ── Check Follow Status & Followers Count ────────────────────────
async function getFollowStatus(req, res, next) {
    try {
        const targetUserId = req.params.id
        const currentUserId = req.user?.id

        const targetUser = await User.findById(targetUserId).select('followers')
        if (!targetUser) {
            return next(new ApiError(404, "User not found"))
        }

        const followersCount = targetUser.followers?.length || 0
        let isFollowing = false

        if (currentUserId && targetUser.followers) {
            isFollowing = targetUser.followers.some(id => id.toString() === currentUserId)
        }

        return res.status(200).json(new ApiResponse(200, {
            isFollowing,
            followersCount
        }, "Follow status fetched"))
    } catch (error) {
        return next(error)
    }
}

// ── Following Feed (Live streams + recent broadcasts of followed creators) ──
async function getFollowingFeed(req, res, next) {
    try {
        const currentUserId = req.user.id
        const currentUser = await User.findById(currentUserId).select('following')

        if (!currentUser || !currentUser.following || currentUser.following.length === 0) {
            return res.status(200).json(new ApiResponse(200, {
                liveStreams: [],
                recentStreams: [],
                followedCreators: []
            }, "No followed creators"))
        }

        const followingIds = currentUser.following

        // 1. Followed creators ki active Live streams
        const liveStreams = await Stream.find({
            streamer: { $in: followingIds },
            status: 'live'
        })
            .sort({ createdAt: -1 })
            .populate('streamer', 'name username')
            .lean()

        // Redis se concurrent viewers sync karo
        for (let s of liveStreams) {
            const liveCount = await redisClient.get(`stream:${s._id}:viewers`)
            if (liveCount !== null) {
                s.viewers = parseInt(liveCount)
            }
        }

        // 2. Followed creators ke recent broadcasts (past streams)
        const recentStreams = await Stream.find({
            streamer: { $in: followingIds },
            status: 'ended'
        })
            .sort({ createdAt: -1 })
            .limit(12)
            .populate('streamer', 'name username')
            .lean()

        // 3. Followed creators profile summary
        const followedCreators = await User.find({
            _id: { $in: followingIds }
        })
            .select('name username followers')
            .lean()

        return res.status(200).json(new ApiResponse(200, {
            liveStreams,
            recentStreams,
            followedCreators
        }, "Following feed fetched successfully"))
    } catch (error) {
        return next(error)
    }
}

// ── Update User Profile ───────────────────────────────────────────
async function updateProfile(req, res, next) {
    try {
        const userId = req.user?.id || req.user?._id
        const { name, username, bio, gender, dob } = req.body

        const updateData = {}

        // Name validate & set
        if (name !== undefined) {
            if (!name.trim()) {
                return next(new ApiError(400, "Name cannot be empty"))
            }
            updateData.name = name.trim()
        }

        // Username validate & uniqueness check
        if (username !== undefined) {
            const cleanUsername = username.trim().toLowerCase()
            if (!cleanUsername) {
                return next(new ApiError(400, "Username cannot be empty"))
            }
            // Check if username is taken by anyone else
            const existingUser = await User.findOne({
                username: cleanUsername,
                _id: { $ne: userId }
            })
            if (existingUser) {
                return next(new ApiError(409, "Username is already taken"))
            }
            updateData.username = cleanUsername
        }

        // Bio set (max 200 chars)
        if (bio !== undefined) {
            if (bio.length > 200) {
                return next(new ApiError(400, "Bio cannot exceed 200 characters"))
            }
            updateData.bio = bio.trim()
        }

        // Gender & DOB
        if (gender !== undefined && gender !== '') {
            if (['male', 'female', 'others'].includes(gender)) {
                updateData.gender = gender
            }
        }

        if (dob !== undefined && dob !== '') {
            const parsedDob = new Date(dob)
            if (!isNaN(parsedDob.getTime())) {
                updateData.dob = parsedDob
            }
        }

        const updatedUser = await User.findByIdAndUpdate(
            userId,
            { $set: updateData },
            { new: true, runValidators: true }
        ).select('-password')

        if (!updatedUser) {
            return next(new ApiError(404, "User not found"))
        }

        return res.status(200).json(new ApiResponse(200, updatedUser, "Profile updated successfully"))
    } catch (error) {
        return next(error)
    }
}

module.exports = {
    toggleFollow,
    getFollowStatus,
    getFollowingFeed,
    updateProfile
}
