import { useNavigate } from 'react-router-dom'
import { Radio, Heart, X, ExternalLink } from 'lucide-react'
import { useNotification } from '../context/NotificationContext'

function NotificationToast() {
    const { activeToast, dismissToast, markAsRead } = useNotification()
    const navigate = useNavigate()

    if (!activeToast) return null

    const isLive = activeToast.type === 'stream_live'

    function handleAction() {
        if (activeToast._id) {
            markAsRead(activeToast._id)
        }
        dismissToast()
        if (activeToast.link) {
            navigate(activeToast.link)
        }
    }

    return (
        <div className="notification-toast-floating">
            <div className="toast-icon-wrapper">
                {isLive ? (
                    <div className="toast-live-pulse-icon">
                        <span className="live-ping"></span>
                        <Radio size={20} color="#ef4444" />
                    </div>
                ) : (
                    <div className="toast-follow-icon">
                        <Heart size={20} color="#ec4899" fill="#ec4899" />
                    </div>
                )}
            </div>

            <div className="toast-body" onClick={handleAction} style={{ cursor: 'pointer' }}>
                <div className="toast-title-row">
                    <span className="toast-title">{activeToast.title}</span>
                    {isLive && <span className="toast-live-badge">LIVE</span>}
                </div>
                <p className="toast-message">{activeToast.message}</p>
            </div>

            <div className="toast-actions">
                <button 
                    className="toast-action-btn"
                    onClick={handleAction}
                    title="Open"
                >
                    {isLive ? 'Watch' : 'View'}
                    <ExternalLink size={13} />
                </button>
                <button 
                    className="toast-close-btn"
                    onClick={dismissToast}
                    title="Dismiss"
                >
                    <X size={15} />
                </button>
            </div>
        </div>
    )
}

export default NotificationToast
