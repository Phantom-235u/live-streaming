import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, CheckCheck, Trash2, Radio, Heart, Sparkles, ExternalLink } from 'lucide-react'
import { useNotification } from '../context/NotificationContext'

function formatTimeAgo(dateString) {
    if (!dateString) return ''
    const diffSec = Math.floor((new Date() - new Date(dateString)) / 1000)
    if (diffSec < 60) return 'Just now'
    const diffMin = Math.floor(diffSec / 60)
    if (diffMin < 60) return `${diffMin}m ago`
    const diffHr = Math.floor(diffMin / 60)
    if (diffHr < 24) return `${diffHr}h ago`
    const diffDays = Math.floor(diffHr / 24)
    return `${diffDays}d ago`
}

function getRandomColor(str) {
    let hash = 0
    for (let i = 0; i < (str || '').length; i++) {
        hash = str.charCodeAt(i) + ((hash << 5) - hash)
    }
    const hue = Math.abs(hash) % 360
    return `hsl(${hue}, 65%, 60%)`
}

function NotificationDropdown() {
    const [isOpen, setIsOpen] = useState(false)
    const { 
        notifications, 
        unreadCount, 
        markAllAsRead, 
        markAsRead, 
        deleteNotification, 
        triggerTestNotification 
    } = useNotification()
    const dropdownRef = useRef(null)
    const navigate = useNavigate()

    // Click outside to close dropdown
    useEffect(() => {
        function handleClickOutside(event) {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsOpen(false)
            }
        }
        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside)
        }
        return () => document.removeEventListener('mousedown', handleClickOutside)
    }, [isOpen])

    function handleItemClick(notif) {
        if (!notif.read) {
            markAsRead(notif._id)
        }
        setIsOpen(false)
        if (notif.link) {
            navigate(notif.link)
        }
    }

    return (
        <div className="notification-wrapper" ref={dropdownRef}>
            {/* Bell Icon Trigger */}
            <button 
                className={`btn-notification-bell ${isOpen ? 'active' : ''}`}
                onClick={() => setIsOpen(prev => !prev)}
                title="Notifications"
                aria-label="Notifications"
            >
                <Bell size={19} />
                {unreadCount > 0 && (
                    <span className="notification-badge">
                        {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                )}
            </button>

            {/* Dropdown Menu Panel */}
            {isOpen && (
                <div className="notification-dropdown-panel">
                    {/* Header */}
                    <div className="notif-dropdown-header">
                        <div className="notif-header-title">
                            <h3>Notifications</h3>
                            {unreadCount > 0 && (
                                <span className="notif-count-pill">{unreadCount} new</span>
                            )}
                        </div>

                        <div className="notif-header-actions">
                            <button 
                                className="btn-notif-test"
                                onClick={triggerTestNotification}
                                title="Send test live notification"
                            >
                                <Sparkles size={13} />
                                <span>Test Alert</span>
                            </button>

                            {unreadCount > 0 && (
                                <button 
                                    className="btn-mark-all-read"
                                    onClick={markAllAsRead}
                                    title="Mark all as read"
                                >
                                    <CheckCheck size={14} />
                                    <span>Read all</span>
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Notification List */}
                    <div className="notif-dropdown-list">
                        {notifications.length === 0 ? (
                            <div className="notif-empty-state">
                                <div className="notif-empty-icon">
                                    <Bell size={28} />
                                </div>
                                <h4>No notifications yet</h4>
                                <p>When channels you follow go live or you get new followers, they'll show up here.</p>
                                <button 
                                    className="btn-notif-try-test"
                                    onClick={triggerTestNotification}
                                >
                                    <Sparkles size={14} /> Send a Test Notification
                                </button>
                            </div>
                        ) : (
                            notifications.map(notif => {
                                const isLive = notif.type === 'stream_live'
                                const senderName = notif.sender?.name || notif.metadata?.streamerName || notif.sender?.username || 'Channel'
                                const senderUsername = notif.sender?.username || notif.metadata?.streamerUsername || 'streamer'
                                const avatarColor = getRandomColor(senderUsername)

                                return (
                                    <div 
                                        key={notif._id}
                                        className={`notif-item ${notif.read ? 'read' : 'unread'}`}
                                        onClick={() => handleItemClick(notif)}
                                    >
                                        <div className="notif-avatar-wrapper">
                                            <div 
                                                className="notif-avatar"
                                                style={{ background: avatarColor }}
                                            >
                                                {senderUsername.charAt(0).toUpperCase()}
                                            </div>
                                            <span className={`notif-type-icon ${isLive ? 'live' : 'follow'}`}>
                                                {isLive ? <Radio size={10} /> : <Heart size={10} />}
                                            </span>
                                        </div>

                                        <div className="notif-content">
                                            <div className="notif-title-row">
                                                <span className="notif-title">{notif.title}</span>
                                                {!notif.read && <span className="notif-unread-dot"></span>}
                                            </div>
                                            <p className="notif-message">{notif.message}</p>
                                            <div className="notif-meta">
                                                <span className="notif-time">{formatTimeAgo(notif.createdAt)}</span>
                                                {isLive && <span className="notif-live-tag">LIVE</span>}
                                            </div>
                                        </div>

                                        <button 
                                            className="btn-notif-delete"
                                            onClick={(e) => {
                                                e.stopPropagation()
                                                deleteNotification(notif._id)
                                            }}
                                            title="Delete notification"
                                        >
                                            <Trash2 size={13} />
                                        </button>
                                    </div>
                                )
                            })
                        )}
                    </div>
                </div>
            )}
        </div>
    )
}

export default NotificationDropdown
