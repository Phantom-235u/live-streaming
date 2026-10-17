const Notification = require('../models/notification.model')
const User = require('../models/user.model')
const { getIO } = require('../socket/socket')

/**
 * Send real-time notification to all followers when a streamer goes live
 */
async function sendLiveStreamNotification({ streamerId, streamId, streamTitle, category }) {
    try {
        const streamer = await User.findById(streamerId).select('name username')
        if (!streamer) return

        // Follower users dhoondo
        const followers = await User.find({ following: streamerId }).select('_id')
        if (!followers || followers.length === 0) {
            console.log(`[Notification] No followers found for streamer ${streamer.username}`)
            return
        }

        const io = getIO()
        const title = `🔴 ${streamer.name || streamer.username} is LIVE!`
        const message = streamTitle ? `Streaming: "${streamTitle}"` : `Started broadcasting live in ${category || 'Just Chatting'}`
        const link = `/stream/${streamId}`

        const notifDocs = followers.map(f => ({
            recipient: f._id,
            sender: streamerId,
            type: 'stream_live',
            title,
            message,
            streamId,
            link,
            read: false,
            metadata: {
                streamerUsername: streamer.username,
                streamerName: streamer.name,
                category: category || 'Just Chatting'
            }
        }))

        // Batch insert in DB
        const savedNotifications = await Notification.insertMany(notifDocs)
        console.log(`[Notification] Created ${savedNotifications.length} live notifications for followers of ${streamer.username}`)

        // Send real-time Socket.io event to online followers
        if (io) {
            savedNotifications.forEach(notif => {
                io.to(`user:${notif.recipient.toString()}`).emit('notification:new', {
                    _id: notif._id,
                    type: notif.type,
                    title: notif.title,
                    message: notif.message,
                    link: notif.link,
                    streamId: notif.streamId,
                    read: false,
                    createdAt: notif.createdAt,
                    sender: {
                        _id: streamer._id,
                        name: streamer.name,
                        username: streamer.username
                    }
                })
            })
        }
    } catch (err) {
        console.error('[Notification] Error sending live stream notification:', err.message)
    }
}

/**
 * Send notification when someone follows a channel
 */
async function sendFollowNotification({ streamerId, followerUser }) {
    try {
        if (!streamerId || !followerUser) return
        if (streamerId.toString() === followerUser._id.toString()) return

        const title = `🎉 New Follower!`
        const message = `@${followerUser.username} started following your channel.`
        const link = `/channel/${followerUser.username}`

        const notif = await Notification.create({
            recipient: streamerId,
            sender: followerUser._id,
            type: 'new_follower',
            title,
            message,
            link,
            read: false,
            metadata: {
                followerUsername: followerUser.username,
                followerName: followerUser.name
            }
        })

        const io = getIO()
        if (io) {
            io.to(`user:${streamerId.toString()}`).emit('notification:new', {
                _id: notif._id,
                type: notif.type,
                title: notif.title,
                message: notif.message,
                link: notif.link,
                read: false,
                createdAt: notif.createdAt,
                sender: {
                    _id: followerUser._id,
                    name: followerUser.name,
                    username: followerUser.username
                }
            })
        }
    } catch (err) {
        console.error('[Notification] Error sending follow notification:', err.message)
    }
}

module.exports = {
    sendLiveStreamNotification,
    sendFollowNotification
}
