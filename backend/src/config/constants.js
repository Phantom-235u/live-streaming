const USER_ROLES = Object.freeze({
    VIEWER: 'viewer',
    STREAMER: 'streamer',
    ADMIN: 'admin'
});

const STREAM_STATUS = Object.freeze({
    SCHEDULED: 'scheduled',
    LIVE: 'live',
    ENDED: 'ended'
});

const NOTIFICATION_TYPES = Object.freeze({
    STREAM_STARTED: 'stream_started',
    NEW_FOLLOWER: 'new_follower',
    DONATION_RECEIVED: 'donation_received'
});

module.exports = { USER_ROLES, STREAM_STATUS, NOTIFICATION_TYPES };