import { useState, useEffect } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import {
    User,
    Radio,
    Eye,
    Calendar,
    Share2,
    Heart,
    Check,
    Video,
    Tv,
    Sparkles,
    Play,
    Clock,
    LayoutDashboard,
    AlertCircle,
    ExternalLink
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { API_BASE_URL, HLS_BASE_URL } from '../config/api'
import {
    BANNER_THEMES,
    TwitterIcon,
    DiscordIcon,
    YoutubeIcon,
    InstagramIcon,
    getSocialUrl,
    getSocialDisplay
} from '../utils/channelThemes'

export default function ChannelPage() {
    const { username } = useParams()
    const { user: currentUser } = useAuth()
    const navigate = useNavigate()

    const [channelData, setChannelData] = useState(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [activeTab, setActiveTab] = useState('home') // 'home' | 'videos' | 'about'
    const [isFollowing, setIsFollowing] = useState(false)
    const [followersCount, setFollowersCount] = useState(0)
    const [followLoading, setFollowLoading] = useState(false)
    const [shareToast, setShareToast] = useState(false)

    // Fetch Channel Data
    useEffect(() => {
        let isMounted = true
        setLoading(true)
        setError('')

        async function fetchChannel() {
            try {
                const token = localStorage.getItem('token')
                const headers = {}
                if (token) {
                    headers['Authorization'] = `Bearer ${token}`
                }

                const res = await fetch(`${API_BASE_URL}/api/v1/users/channel/${username}`, {
                    headers
                })
                const json = await res.json()

                if (!res.ok) {
                    throw new Error(json.message || 'Channel not found')
                }

                if (isMounted) {
                    setChannelData(json.data)
                    setIsFollowing(json.data.user.isFollowing || false)
                    setFollowersCount(json.data.user.followersCount || 0)
                }
            } catch (err) {
                if (isMounted) {
                    setError(err.message)
                }
            } finally {
                if (isMounted) {
                    setLoading(false)
                }
            }
        }

        if (username) {
            fetchChannel()
        }

        return () => {
            isMounted = false
        }
    }, [username])

    // Toggle Follow
    const handleToggleFollow = async () => {
        if (!currentUser) {
            navigate('/login')
            return
        }

        if (channelData?.user?.isOwner) return
        if (followLoading) return

        setFollowLoading(true)
        try {
            const token = localStorage.getItem('token')
            const targetId = channelData.user._id

            const res = await fetch(`${API_BASE_URL}/api/v1/users/${targetId}/follow`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            })
            const json = await res.json()

            if (res.ok && json.data) {
                setIsFollowing(json.data.isFollowing)
                setFollowersCount(json.data.followersCount)
            }
        } catch (err) {
            console.error('Follow error:', err)
        } finally {
            setFollowLoading(false)
        }
    }

    // Share Channel Link
    const handleShare = () => {
        const url = window.location.href
        navigator.clipboard.writeText(url)
        setShareToast(true)
        setTimeout(() => setShareToast(false), 2400)
    }

    // Format Date Helper
    const formatDate = (dateString) => {
        if (!dateString) return 'Recently'
        const date = new Date(dateString)
        return date.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric'
        })
    }

    // Format Time Ago
    const formatTimeAgo = (dateString) => {
        if (!dateString) return ''
        const diffMs = Date.now() - new Date(dateString).getTime()
        const diffMins = Math.floor(diffMs / 60000)
        if (diffMins < 60) return `${Math.max(1, diffMins)}m ago`
        const diffHours = Math.floor(diffMins / 60)
        if (diffHours < 24) return `${diffHours}h ago`
        const diffDays = Math.floor(diffHours / 24)
        return `${diffDays}d ago`
    }

    // ── LOADING STATE ─────────────────────────────────────────────────
    if (loading) {
        return (
            <div className="channel-loading-container">
                <div className="channel-spinner" />
                <p>Loading channel @{username}...</p>
            </div>
        )
    }

    // ── ERROR / NOT FOUND STATE ───────────────────────────────────────
    if (error || !channelData) {
        return (
            <div className="channel-not-found-container">
                <div className="channel-nf-card">
                    <AlertCircle size={48} className="channel-nf-icon" />
                    <h2>Channel Not Found</h2>
                    <p>The channel <strong>@{username}</strong> does not exist or has been removed.</p>
                    <Link to="/browse" className="btn-purple-primary" style={{ marginTop: '16px', display: 'inline-block' }}>
                        Browse Live Channels
                    </Link>
                </div>
            </div>
        )
    }

    // Random avatar color based on username hash
    const getRandomColor = (name) => {
        const colors = [
            '#7c3aed', '#ec4899', '#3b82f6', '#10b981', 
            '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'
        ]
        if (!name) return colors[0]
        let hash = 0
        for (let i = 0; i < name.length; i++) {
            hash = name.charCodeAt(i) + ((hash << 5) - hash)
        }
        return colors[Math.abs(hash) % colors.length]
    }

    const { user, liveStream, scheduledStream, pastStreams, stats } = channelData
    const isLive = !!liveStream
    const isOwner = currentUser && (currentUser.id === user._id || currentUser._id === user._id)
    const avatarColor = getRandomColor(user?.username)

    const socialEntries = [
        { type: 'twitter', icon: <TwitterIcon size={14} />, raw: user.socialLinks?.twitter, name: 'Twitter / X' },
        { type: 'discord', icon: <DiscordIcon size={14} />, raw: user.socialLinks?.discord, name: 'Discord' },
        { type: 'youtube', icon: <YoutubeIcon size={14} />, raw: user.socialLinks?.youtube, name: 'YouTube' },
        { type: 'instagram', icon: <InstagramIcon size={14} />, raw: user.socialLinks?.instagram, name: 'Instagram' }
    ].filter(item => Boolean(item.raw && item.raw.trim()))

    return (
        <div className="channel-page-layout">
            {/* ── 1. CHANNEL COVER BANNER ── */}
            <div
                className="channel-cover-banner"
                style={{
                    background: BANNER_THEMES[user.bannerTheme]?.gradient || BANNER_THEMES['purple-nebula'].gradient
                }}
            >
                <div className="channel-cover-gradient" />
                <div className="channel-cover-watermark">
                    <span>{user.username}</span>
                </div>
                {isLive && (
                    <div className="channel-cover-live-tag">
                        <span className="live-pulsing-dot" />
                        <span>LIVE NOW</span>
                    </div>
                )}
            </div>

            {/* ── 2. CHANNEL PROFILE HEADER BAR ── */}
            <div className="channel-header-wrapper">
                <div className="channel-header-container">
                    {/* Left: Avatar & Info */}
                    <div className="channel-profile-left">
                        <div className={`channel-avatar-wrapper ${isLive ? 'live-ring' : ''}`}>
                            <div className="channel-avatar-circle">
                                <User size={48} strokeWidth={2.4} color="#ffffff" />
                            </div>
                            {isLive && <span className="avatar-live-indicator">LIVE</span>}
                        </div>

                        <div className="channel-names-block">
                            <div className="channel-title-row">
                                <h1 className="channel-display-name">{user.name}</h1>
                                <span className="channel-handle">@{user.username}</span>
                            </div>
                            <div className="channel-quick-meta">
                                <span className="channel-followers-stat">
                                    <strong>{followersCount.toLocaleString()}</strong> followers
                                </span>
                                <span className="channel-meta-dot">•</span>
                                <span className="channel-streams-stat">
                                    <strong>{stats.totalStreams || 0}</strong> broadcasts
                                </span>
                                <span className="channel-meta-dot">•</span>
                                <span className="channel-join-date">
                                    <Calendar size={13} style={{ display: 'inline', marginRight: '4px' }} />
                                    Joined {formatDate(user.createdAt)}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Right: Actions */}
                    <div className="channel-actions-right">
                        {isOwner ? (
                            <>
                                <Link to="/dashboard" className="btn-channel-secondary">
                                    <LayoutDashboard size={15} />
                                    <span>Creator Dashboard</span>
                                </Link>
                                <Link to="/go-live" className="btn-channel-primary">
                                    <Radio size={15} />
                                    <span>Go Live</span>
                                </Link>
                            </>
                        ) : (
                            <button
                                className={`btn-channel-follow ${isFollowing ? 'following' : ''}`}
                                onClick={handleToggleFollow}
                                disabled={followLoading}
                            >
                                {isFollowing ? (
                                    <>
                                        <Check size={16} />
                                        <span>Following</span>
                                    </>
                                ) : (
                                    <>
                                        <Heart size={16} />
                                        <span>Follow</span>
                                    </>
                                )}
                            </button>
                        )}

                        <button
                            className="btn-channel-share"
                            onClick={handleShare}
                            title="Share Channel"
                        >
                            <Share2 size={16} />
                        </button>
                    </div>
                </div>

                {/* Bio text & Social Pills */}
                {(user.bio || socialEntries.length > 0) && (
                    <div className="channel-bio-bar">
                        {user.bio && <p className="channel-bio-text">{user.bio}</p>}
                        {socialEntries.length > 0 && (
                            <div className="channel-social-pills-row">
                                {socialEntries.map(s => {
                                    const url = getSocialUrl(s.type, s.raw)
                                    const label = getSocialDisplay(s.type, s.raw)
                                    return (
                                        <a
                                            key={s.type}
                                            href={url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className={`channel-social-pill ${s.type}`}
                                            title={`${s.name}: ${s.raw}`}
                                        >
                                            <span className="pill-icon">{s.icon}</span>
                                            <span className="pill-label">{label}</span>
                                            <ExternalLink size={11} className="pill-external" />
                                        </a>
                                    )
                                })}
                            </div>
                        )}
                    </div>
                )}

                {/* ── 3. CHANNEL TABS NAVIGATION ── */}
                <div className="channel-tabs-bar">
                    <button
                        className={`channel-tab-btn ${activeTab === 'home' ? 'active' : ''}`}
                        onClick={() => setActiveTab('home')}
                    >
                        <Tv size={15} />
                        <span>Home</span>
                    </button>
                    <button
                        className={`channel-tab-btn ${activeTab === 'videos' ? 'active' : ''}`}
                        onClick={() => setActiveTab('videos')}
                    >
                        <Video size={15} />
                        <span>Past Broadcasts ({pastStreams.length})</span>
                    </button>
                    <button
                        className={`channel-tab-btn ${activeTab === 'about' ? 'active' : ''}`}
                        onClick={() => setActiveTab('about')}
                    >
                        <Sparkles size={15} />
                        <span>About</span>
                    </button>
                </div>
            </div>

            {/* ── 4. MAIN TAB CONTENT AREA ── */}
            <div className="channel-content-container">
                {/* ── TAB 1: HOME ── */}
                {activeTab === 'home' && (
                    <div className="channel-tab-pane">
                        {/* A. If currently LIVE: Spotlight Hero Card */}
                        {isLive && (
                            <div className="channel-live-spotlight">
                                <div className="spotlight-header">
                                    <span className="spotlight-live-badge">
                                        <span className="live-pulsing-dot" /> LIVE NOW
                                    </span>
                                    <span className="spotlight-viewers">
                                        <Eye size={14} /> {liveStream.viewers || 0} watching
                                    </span>
                                </div>
                                <div className="spotlight-card">
                                    <div className="spotlight-thumb-wrap">
                                        <img
                                            src={`${HLS_BASE_URL}/${liveStream._id}/thumbnail.jpg`}
                                            alt={liveStream.title}
                                            className="spotlight-thumbnail"
                                            onError={(e) => {
                                                e.target.src = `https://picsum.photos/seed/${liveStream._id}/800/450`
                                            }}
                                        />
                                        <Link to={`/stream/${liveStream._id}`} className="spotlight-play-overlay">
                                            <div className="play-circle-btn">
                                                <Play size={24} fill="#ffffff" />
                                            </div>
                                        </Link>
                                    </div>
                                    <div className="spotlight-info">
                                        <span className="spotlight-category">
                                            {liveStream.category || 'Just Chatting'}
                                        </span>
                                        <h2 className="spotlight-title">{liveStream.title}</h2>
                                        {liveStream.description && (
                                            <p className="spotlight-desc">{liveStream.description}</p>
                                        )}
                                        <div className="spotlight-bottom-actions">
                                            <Link to={`/stream/${liveStream._id}`} className="btn-watch-stream-now">
                                                <Play size={16} fill="#ffffff" />
                                                <span>Watch Live Stream</span>
                                            </Link>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* B. Scheduled Stream Notice (if not live but scheduled exists) */}
                        {!isLive && scheduledStream && (
                            <div className="channel-scheduled-banner">
                                <div className="scheduled-banner-left">
                                    <Clock size={20} className="scheduled-clock-icon" />
                                    <div>
                                        <strong>Upcoming Stream: {scheduledStream.title}</strong>
                                        <span>Scheduled for {formatDate(scheduledStream.scheduledAt)}</span>
                                    </div>
                                </div>
                                <Link to={`/stream/${scheduledStream._id}`} className="btn-channel-secondary">
                                    View Stream Details
                                </Link>
                            </div>
                        )}

                        {/* C. Recent Broadcasts Grid (Featured on Home) */}
                        <div className="channel-section-heading">
                            <h3>Recent Broadcasts</h3>
                            {pastStreams.length > 4 && (
                                <button className="channel-see-all-link" onClick={() => setActiveTab('videos')}>
                                    See all ({pastStreams.length})
                                </button>
                            )}
                        </div>

                        {pastStreams.length === 0 ? (
                            <div className="channel-empty-section">
                                <Video size={36} color="#71717a" />
                                <h4>No broadcasts yet</h4>
                                <p>@{user.username} has not streamed any videos yet. Follow them to be notified when they go live!</p>
                            </div>
                        ) : (
                            <div className="streams-grid">
                                {pastStreams.slice(0, 4).map((s) => (
                                    <Link key={s._id} to={`/video/${s._id}`} className="stream-card" style={{ textDecoration: 'none' }}>
                                        <div className="stream-thumbnail">
                                            <img
                                                src={`${HLS_BASE_URL}/${s._id}/thumbnail.jpg`}
                                                alt={s.title || 'Video Recording'}
                                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                                onError={(e) => {
                                                    e.target.src = `https://picsum.photos/seed/${s._id}/320/180`
                                                }}
                                            />
                                            {s.createdAt && (
                                                <span className="time-ago-badge">
                                                    {formatTimeAgo(s.createdAt)}
                                                </span>
                                            )}
                                            <span className="viewer-count">
                                                <Eye size={12} style={{ marginRight: '4px' }} />
                                                {(Math.max(0, s.viewers || 0)).toLocaleString()}
                                            </span>
                                        </div>

                                        <div className="stream-info" style={{ display: 'flex', gap: '12px', padding: '12px' }}>
                                            <div
                                                className="stream-avatar"
                                                style={{
                                                    background: avatarColor,
                                                    width: '36px',
                                                    height: '36px',
                                                    minWidth: '36px',
                                                    fontSize: '1.1rem',
                                                    borderRadius: '50%',
                                                    boxShadow: `0 2px 8px ${avatarColor}40`,
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    color: '#fff',
                                                    fontWeight: 700
                                                }}
                                            >
                                                {user.username.charAt(0).toUpperCase()}
                                            </div>

                                            <div className="stream-text" style={{ flex: 1, minWidth: 0 }}>
                                                <p className="stream-title" style={{ margin: '0 0 4px 0', fontSize: '0.95rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                    {s.title || 'Untitled Stream'}
                                                </p>
                                                <p className="stream-streamer" style={{ margin: 0, fontSize: '0.82rem', color: '#9146ff' }}>
                                                    {s.category || 'Just Chatting'}
                                                </p>
                                            </div>
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* ── TAB 2: VIDEOS / PAST BROADCASTS ── */}
                {activeTab === 'videos' && (
                    <div className="channel-tab-pane">
                        <div className="channel-section-heading">
                            <h3>All Past Broadcasts ({pastStreams.length})</h3>
                        </div>

                        {pastStreams.length === 0 ? (
                            <div className="channel-empty-section">
                                <Video size={36} color="#71717a" />
                                <h4>No past broadcasts available</h4>
                                <p>Recorded VODs will appear here once @{user.username} ends a live stream.</p>
                            </div>
                        ) : (
                            <div className="streams-grid">
                                {pastStreams.map((s) => (
                                    <Link key={s._id} to={`/video/${s._id}`} className="stream-card" style={{ textDecoration: 'none' }}>
                                        <div className="stream-thumbnail">
                                            <img
                                                src={`${HLS_BASE_URL}/${s._id}/thumbnail.jpg`}
                                                alt={s.title || 'Video Recording'}
                                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                                onError={(e) => {
                                                    e.target.src = `https://picsum.photos/seed/${s._id}/320/180`
                                                }}
                                            />
                                            {s.createdAt && (
                                                <span className="time-ago-badge">
                                                    {formatTimeAgo(s.createdAt)}
                                                </span>
                                            )}
                                            <span className="viewer-count">
                                                <Eye size={12} style={{ marginRight: '4px' }} />
                                                {(Math.max(0, s.viewers || 0)).toLocaleString()}
                                            </span>
                                        </div>

                                        <div className="stream-info" style={{ display: 'flex', gap: '12px', padding: '12px' }}>
                                            <div
                                                className="stream-avatar"
                                                style={{
                                                    background: avatarColor,
                                                    width: '36px',
                                                    height: '36px',
                                                    minWidth: '36px',
                                                    fontSize: '1.1rem',
                                                    borderRadius: '50%',
                                                    boxShadow: `0 2px 8px ${avatarColor}40`,
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    color: '#fff',
                                                    fontWeight: 700
                                                }}
                                            >
                                                {user.username.charAt(0).toUpperCase()}
                                            </div>

                                            <div className="stream-text" style={{ flex: 1, minWidth: 0 }}>
                                                <p className="stream-title" style={{ margin: '0 0 4px 0', fontSize: '0.95rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                    {s.title || 'Untitled Stream'}
                                                </p>
                                                <p className="stream-streamer" style={{ margin: 0, fontSize: '0.82rem', color: '#9146ff' }}>
                                                    {s.category || 'Just Chatting'}
                                                </p>
                                            </div>
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* ── TAB 3: ABOUT ── */}
                {activeTab === 'about' && (
                    <div className="channel-tab-pane">
                        <div className="channel-about-grid">
                            <div className="channel-about-card">
                                <h3>About @{user.username}</h3>
                                <p className="about-bio-text">
                                    {user.bio || 'This creator hasn’t written a bio yet.'}
                                </p>

                                <div className="about-details-list">
                                    <div className="about-detail-item">
                                        <span className="about-label">Display Name</span>
                                        <span className="about-val">{user.name}</span>
                                    </div>
                                    <div className="about-detail-item">
                                        <span className="about-label">Username</span>
                                        <span className="about-val">@{user.username}</span>
                                    </div>
                                    <div className="about-detail-item">
                                        <span className="about-label">Joined</span>
                                        <span className="about-val">{formatDate(user.createdAt)}</span>
                                    </div>
                                </div>
                            </div>

                            <div className="channel-stats-card">
                                <h3>Channel Statistics</h3>
                                <div className="stats-metric-row">
                                    <div className="stat-metric-box">
                                        <span className="metric-val">{followersCount.toLocaleString()}</span>
                                        <span className="metric-label">Followers</span>
                                    </div>
                                    <div className="stat-metric-box">
                                        <span className="metric-val">{user.followingCount || 0}</span>
                                        <span className="metric-label">Following</span>
                                    </div>
                                    <div className="stat-metric-box">
                                        <span className="metric-val">{stats.totalStreams || 0}</span>
                                        <span className="metric-label">Broadcasts</span>
                                    </div>
                                    <div className="stat-metric-box">
                                        <span className="metric-val">{stats.totalViews?.toLocaleString() || 0}</span>
                                        <span className="metric-label">Total Views</span>
                                    </div>
                                </div>
                            </div>

                            {/* Social Links Card */}
                            <div className="channel-about-card channel-social-card">
                                <h3>Social Links & Community</h3>
                                {socialEntries.length === 0 ? (
                                    <div className="about-no-socials">
                                        <p className="about-bio-text">No external social links added yet.</p>
                                        {isOwner && (
                                            <Link to="/dashboard" className="btn-add-socials-link">
                                                Add social links from Dashboard
                                            </Link>
                                        )}
                                    </div>
                                ) : (
                                    <div className="about-social-links-list">
                                        {socialEntries.map(s => {
                                            const url = getSocialUrl(s.type, s.raw)
                                            const label = getSocialDisplay(s.type, s.raw)
                                            return (
                                                <a
                                                    key={s.type}
                                                    href={url}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className={`about-social-row-link ${s.type}`}
                                                >
                                                    <div className="about-social-icon-box">
                                                        {s.icon}
                                                    </div>
                                                    <div className="about-social-row-text">
                                                        <span className="about-social-platform">{s.name}</span>
                                                        <span className="about-social-handle">{label}</span>
                                                    </div>
                                                    <ExternalLink size={13} className="about-social-arrow" />
                                                </a>
                                            )
                                        })}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* ── TOAST NOTIFICATION ── */}
            {shareToast && (
                <div className="channel-share-toast">
                    <Check size={16} color="#10b981" />
                    <span>Channel link copied to clipboard!</span>
                </div>
            )}
        </div>
    )
}
