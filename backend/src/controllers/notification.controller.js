const Notification = require('../models/notification.model')
const ApiResponse = require('../utils/ApiResponse')
const ApiError = require('../utils/ApiError')
const { getIO } = require('../socket/socket')

// ── GET USER NOTIFICATIONS ──────────────────────────────────────────
async function getNotifications(req, res, next) {
    try {
        const userId = req.user.id

        const notifications = await Notification.find({ recipient: userId })
            .sort({ createdAt: -1 })
            .limit(30)
            .populate('sender', 'name username')
            .lean()

        const unreadCount = await Notification.countDocuments({ recipient: userId, read: false })

        return res.status(200).json(
            new ApiResponse(200, { notifications, unreadCount }, "Notifications fetched successfully")
        )
    } catch (err) {
        return next(err)
    }
}

// ── MARK ALL AS READ ────────────────────────────────────────────────
async function markAllAsRead(req, res, next) {
    try {
        const userId = req.user.id

        await Notification.updateMany(
            { recipient: userId, read: false },
            { $set: { read: true } }
        )

        return res.status(200).json(
            new ApiResponse(200, { success: true }, "All notifications marked as read")
        )
    } catch (err) {
        return next(err)
    }
}

// ── MARK SPECIFIC AS READ ───────────────────────────────────────────
async function markAsRead(req, res, next) {
    try {
        const { id } = req.params
        const userId = req.user.id

        const notification = await Notification.findOneAndUpdate(
            { _id: id, recipient: userId },
            { $set: { read: true } },
            { new: true }
        )

        if (!notification) {
            return next(new ApiError(404, "Notification not found"))
        }

        return res.status(200).json(
            new ApiResponse(200, notification, "Notification marked as read")
        )
    } catch (err) {
        return next(err)
    }
}

// ── DELETE NOTIFICATION ─────────────────────────────────────────────
async function deleteNotification(req, res, next) {
    try {
        const { id } = req.params
        const userId = req.user.id

        await Notification.findOneAndDelete({ _id: id, recipient: userId })

        return res.status(200).json(
            new ApiResponse(200, { success: true }, "Notification removed")
        )
    } catch (err) {
        return next(err)
    }
}

// ── TRIGGER TEST NOTIFICATION (For instant demo & verification) ──────
async function triggerTestNotification(req, res, next) {
    try {
        const userId = req.user.id
        const user = req.user

        const testNotification = await Notification.create({
            recipient: userId,
            sender: userId,
            type: 'stream_live',
            title: `🔴 ${user.username || 'ProStreamer'} is LIVE!`,
            message: `Playing Grand Theft Auto VI — Come watch!`,
            link: `/browse`,
            read: false,
            metadata: {
                streamerUsername: user.username,
                category: 'Gaming'
            }
        })

        // Real-time broadcast
        const io = getIO()
        if (io) {
            io.to(`user:${userId}`).emit('notification:new', {
                _id: testNotification._id,
                type: testNotification.type,
                title: testNotification.title,
                message: testNotification.message,
                link: testNotification.link,
                read: false,
                createdAt: testNotification.createdAt,
                sender: {
                    _id: user._id || userId,
                    name: user.name || user.username,
                    username: user.username
                }
            })
        }

        return res.status(201).json(
            new ApiResponse(201, testNotification, "Test notification triggered!")
        )
    } catch (err) {
        return next(err)
    }
}

module.exports = {
    getNotifications,
    markAllAsRead,
    markAsRead,
    deleteNotification,
    triggerTestNotification
}
