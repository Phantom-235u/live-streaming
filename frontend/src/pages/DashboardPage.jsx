// ─────────────────────────────────────────────────────────────────
// DashboardPage.jsx — USER DASHBOARD (Protected)
//
// Yahan 6 cheezein hain:
//   1. Profile Card       — user ka naam, username, bio, email, join date + Edit Profile modal
//   2. Stream Analytics   — aggregated metrics (Total air time, Peak viewers, Avg viewers, etc.)
//   3. Status Breakdown   — Live, VODs, Scheduled ka quick count
//   4. Stream Key Box     — OBS ke liye key reveal/copy kar sakte ho
//   5. Recent Streams     — sirf is user ke streams (filtered with duration & actions)
//   6. Edit Profile Modal — name, username, bio, gender, dob update karne ka popup
//
// Protected Route hai — sirf logged-in users dekh sakte hain
// ─────────────────────────────────────────────────────────────────

import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
    Users, Video, Film, Eye, Key, Clock,
    Radio, Pencil, Calendar, Copy, Check,
    EyeOff, ChevronRight, TrendingUp, Heart,
    Activity, Lock, X, CheckCircle, Palette,
    Tv, Globe, ExternalLink, Sparkles, User as UserIcon
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { API_BASE_URL } from '../config/api'
import BroadcastStudioModal from '../components/BroadcastStudioModal'
import {
    BANNER_THEMES,
    TwitterIcon,
    DiscordIcon,
    YoutubeIcon,
    InstagramIcon
} from '../utils/channelThemes'

// Milliseconds ko human readable duration ("2h 15m" ya "45 min") mein convert karne ka helper
function formatDuration(ms) {
    if (!ms || ms <= 0) return '0 min'
    const totalMinutes = Math.floor(ms / (1000 * 60))
    if (totalMinutes === 0) return '< 1 min'
    const hours = Math.floor(totalMinutes / 60)
    const minutes = totalMinutes % 60
    if (hours === 0) return `${minutes} min`
    return `${hours}h ${minutes}m`
}

function DashboardPage() {
    const { user, updateUser } = useAuth()
    const navigate = useNavigate()
    const [showStudio, setShowStudio] = useState(false)
    // user → logged in user ka full object (name, username, email, streamKey, etc.)

    // ── State ──────────────────────────────────────────────────────────
    const [streams, setStreams] = useState([])
    // Sirf is user ke streams (filter karke rakhte hain — neeche dekho)

    const [analytics, setAnalytics] = useState({
        totalStreams: 0,
        peakViewers: 0,
        avgViewers: 0,
        totalLikes: 0,
        totalDurationMs: 0,
        liveStreams: 0,
        endedStreams: 0,
        scheduledStreams: 0
    })
    const [loadingAnalytics, setLoadingAnalytics] = useState(true)

    const [streamKeyVisible, setStreamKeyVisible] = useState(false)
    // true → stream key dikhao, false → dots dikhao (security ke liye)

    const [copied, setCopied] = useState(false)
    // true → "Copied!" feedback dikhao (2 seconds ke baad false ho jaata hai)

    const [loadingStreams, setLoadingStreams] = useState(true)
    const [endingStreamId, setEndingStreamId] = useState(null) // Jis stream ko delete kar rahe hain uska ID

    // ── Edit Profile & Customize Modal State ───────────────────────────
    const [showEditModal, setShowEditModal] = useState(false)
    const [modalTab, setModalTab] = useState('profile') // 'profile' | 'banner' | 'social'
    const [editName, setEditName] = useState('')
    const [editUsername, setEditUsername] = useState('')
    const [editBio, setEditBio] = useState('')
    const [editGender, setEditGender] = useState('others')
    const [editDob, setEditDob] = useState('')
    const [editBannerTheme, setEditBannerTheme] = useState('purple-nebula')
    const [editSocialTwitter, setEditSocialTwitter] = useState('')
    const [editSocialDiscord, setEditSocialDiscord] = useState('')
    const [editSocialYoutube, setEditSocialYoutube] = useState('')
    const [editSocialInstagram, setEditSocialInstagram] = useState('')
    const [savingProfile, setSavingProfile] = useState(false)
    const [profileError, setProfileError] = useState('')
    const [profileSuccess, setProfileSuccess] = useState('')

    function openEditModal(tab = 'profile') {
        setModalTab(tab)
        setEditName(user?.name || '')
        setEditUsername(user?.username || '')
        setEditBio(user?.bio || '')
        setEditGender(user?.gender || 'others')
        let initialDob = ''
        if (user?.dob) {
            const parsed = new Date(user.dob)
            if (!isNaN(parsed.getTime())) {
                initialDob = parsed.toISOString().split('T')[0]
            }
        }
        setEditDob(initialDob)
        setEditBannerTheme(user?.bannerTheme || 'purple-nebula')
        setEditSocialTwitter(user?.socialLinks?.twitter || '')
        setEditSocialDiscord(user?.socialLinks?.discord || '')
        setEditSocialYoutube(user?.socialLinks?.youtube || '')
        setEditSocialInstagram(user?.socialLinks?.instagram || '')
        setProfileError('')
        setProfileSuccess('')
        setShowEditModal(true)
    }

    async function handleSaveProfile(e) {
        if (e) e.preventDefault()
        if (!editName.trim()) {
            setProfileError('Full Name cannot be empty')
            setModalTab('profile')
            return
        }
        if (!editUsername.trim()) {
            setProfileError('Username cannot be empty')
            setModalTab('profile')
            return
        }

        setSavingProfile(true)
        setProfileError('')
        setProfileSuccess('')

        try {
            const token = localStorage.getItem('token')
            const res = await fetch(`${API_BASE_URL}/api/v1/users/profile`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    name: editName.trim(),
                    username: editUsername.trim(),
                    bio: editBio.trim(),
                    gender: editGender,
                    dob: editDob || undefined,
                    bannerTheme: editBannerTheme,
                    socialLinks: {
                        twitter: editSocialTwitter.trim(),
                        discord: editSocialDiscord.trim(),
                        youtube: editSocialYoutube.trim(),
                        instagram: editSocialInstagram.trim()
                    }
                })
            })

            const data = await res.json()
            if (!res.ok) {
                setProfileError(data.message || 'Failed to update profile')
                return
            }

            if (updateUser) {
                updateUser(data.data)
            }
            setProfileSuccess('Profile & Channel updated successfully!')
            setTimeout(() => {
                setShowEditModal(false)
            }, 750)
        } catch (err) {
            setProfileError('Network error while updating profile')
        } finally {
            setSavingProfile(false)
        }
    }

    // ── User ke apne streams & analytics fetch karo ───────────────────────
    useEffect(() => {
        const token = localStorage.getItem('token')

        // 1. Streams fetch karo
        async function fetchStreams() {
            try {
                // ?status nahi → sare streams (live + scheduled + ended)
                // Kyunki dashboard pe apne SARE streams dikhane hain
                const res = await fetch(`${API_BASE_URL}/api/v1/streams`, {
                    headers: { Authorization: `Bearer ${token}` }
                })
                const data = await res.json()
                if (res.ok) {
                    // Backend sab streamers ke streams deta hai — sirf apne filter karo
                    const allStreams = data.data || []
                    const myStreams = allStreams.filter(s => {
                        // streamer populated object hoga (backend mein .populate() kiya hai)
                        const streamerId = s.streamer?._id?.toString() || s.streamer?.toString()
                        return streamerId === user?._id?.toString()
                    })
                    setStreams(myStreams)
                }
            } catch {
                // streams nahi mile — empty state handle ho jaata hai
            } finally {
                setLoadingStreams(false)
            }
        }

        // 2. Aggregated Analytics fetch karo (MongoDB Aggregation API)
        async function fetchAnalytics() {
            try {
                const res = await fetch(`${API_BASE_URL}/api/v1/streams/analytics`, {
                    headers: { Authorization: `Bearer ${token}` }
                })
                const data = await res.json()
                if (res.ok && data.data) {
                    setAnalytics(data.data)
                }
            } catch (err) {
                console.error('Failed to fetch analytics:', err)
            } finally {
                setLoadingAnalytics(false)
            }
        }

        fetchStreams()
        fetchAnalytics()
    }, [user?._id])

    // ── Stream End / Cancel karo ────────────────────────────────────────
    async function handleEndStream(stream) {
        setEndingStreamId(stream._id)
        try {
            const token = localStorage.getItem('token')
            // Scheduled ya ended streams seedha permanently delete hongi, live stream pehle end hogi
            const url = (stream.status === 'ended' || stream.status === 'scheduled')
                ? `${API_BASE_URL}/api/v1/streams/${stream._id}?permanent=true`
                : `${API_BASE_URL}/api/v1/streams/${stream._id}`

            const res = await fetch(url, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${token}` }
            })
            if (res.ok) {
                const data = await res.json()
                if (data.data === null) {
                    // Permanently deleted
                    setStreams(prev => prev.filter(s => s._id !== stream._id))
                    setAnalytics(prev => ({
                        ...prev,
                        totalStreams: Math.max(0, prev.totalStreams - 1),
                        endedStreams: stream.status === 'ended' ? Math.max(0, prev.endedStreams - 1) : prev.endedStreams,
                        scheduledStreams: stream.status === 'scheduled' ? Math.max(0, prev.scheduledStreams - 1) : prev.scheduledStreams
                    }))
                } else {
                    // Status changed to ended
                    setStreams(prev => prev.map(s => s._id === stream._id ? { ...s, status: 'ended' } : s))
                    setAnalytics(prev => ({
                        ...prev,
                        liveStreams: Math.max(0, prev.liveStreams - 1),
                        endedStreams: prev.endedStreams + 1
                    }))
                }
            } else {
                const errData = await res.json()
                alert("Dashboard Error: " + (errData.message || JSON.stringify(errData)))
            }
        } catch (err) {
            console.error('Failed to end stream:', err)
            alert("Dashboard Network Error: " + err.message)
        } finally {
            setEndingStreamId(null)
        }
    }

    // ── Stream Key Copy to Clipboard ───────────────────────────────────
    async function copyStreamKey() {
        try {
            await navigator.clipboard.writeText(user?.streamKey || '')
            // navigator.clipboard → browser ka clipboard API
            setCopied(true)
            setTimeout(() => setCopied(false), 2000)
            // 2 seconds baad "Copied!" badge hatao
        } catch {}
    }

    // ── Relative Time Helper (YouTube style) ───────────────────────────
    const formatTimeAgo = (dateString) => {
        if (!dateString) return ''
        const date = new Date(dateString)
        const now = new Date()
        const diffInSeconds = Math.floor((now - date) / 1000)

        if (diffInSeconds < 60) return 'just now'
        const diffInMinutes = Math.floor(diffInSeconds / 60)
        if (diffInMinutes < 60) return diffInMinutes === 1 ? '1 min ago' : `${diffInMinutes} mins ago`
        const diffInHours = Math.floor(diffInMinutes / 60)
        if (diffInHours < 24) return diffInHours === 1 ? '1 hour ago' : `${diffInHours} hours ago`
        const diffInDays = Math.floor(diffInHours / 24)
        if (diffInDays < 7) return diffInDays === 1 ? '1 day ago' : `${diffInDays} days ago`
        const diffInWeeks = Math.floor(diffInDays / 7)
        if (diffInWeeks < 4) return diffInWeeks === 1 ? '1 week ago' : `${diffInWeeks} weeks ago`
        const diffInMonths = Math.floor(diffInDays / 30)
        if (diffInMonths < 12) return diffInMonths === 1 ? '1 month ago' : `${diffInMonths} months ago`
        const diffInYears = Math.floor(diffInDays / 365)
        return diffInYears === 1 ? '1 year ago' : `${diffInYears} years ago`
    }

    // ── Join Date format karo ─────────────────────────────────────────
    const joinedDate = user?.createdAt
        ? new Date(user.createdAt).toLocaleDateString('en-US', {
            year: 'numeric', month: 'long', day: 'numeric'
          })
        : 'N/A'

    // ── Stats Array — Analytics Cards data ────────────────────────────
    const stats = [
        { label: 'Followers',        value: (user?.followers?.length || 0).toLocaleString(), icon: <Users size={20} />,       subtext: 'Audience base' },
        { label: 'Total Broadcasts', value: (analytics.totalStreams || streams.length).toLocaleString(), icon: <Video size={20} />, subtext: 'Lifetime streams' },
        { label: 'Total Air Time',   value: formatDuration(analytics.totalDurationMs),      icon: <Clock size={20} />,       subtext: 'Broadcast duration' },
        { label: 'Peak Viewers',     value: (analytics.peakViewers || 0).toLocaleString(),  icon: <TrendingUp size={20} />,  subtext: 'Highest concurrent' },
        { label: 'Avg Viewers',      value: (analytics.avgViewers || 0).toLocaleString(),   icon: <Eye size={20} />,         subtext: 'Per stream average' },
        { label: 'Total Likes',      value: (analytics.totalLikes || 0).toLocaleString(),   icon: <Heart size={20} />,       subtext: 'Viewer reactions' },
    ]

    return (
        <div className="dashboard-page">
            <div className="dashboard-container">

                {/* ══════════════════════════════════════════
                    1. PROFILE CARD
                ══════════════════════════════════════════ */}
                <div className="dash-profile-card">
                    {/* Avatar — username ka pehla letter capital */}
                    <div className="dash-avatar-large">
                        {user?.username?.charAt(0).toUpperCase()}
                    </div>

                    {/* User Info */}
                    <div className="dash-profile-info">
                        <h1 className="dash-name">{user?.name}</h1>
                        <p className="dash-username">@{user?.username}</p>
                        {user?.bio && <p className="dash-bio">{user.bio}</p>}
                        <p className="dash-email">{user?.email}</p>
                        <p className="dash-joined">
                            <Calendar size={13} strokeWidth={1.8} />
                            Joined {joinedDate}
                        </p>
                    </div>

                    {/* Quick Actions */}
                    <div className="dash-quick-actions">
                        <button className="btn-secondary dash-btn btn-studio-accent" onClick={() => setShowStudio(true)}>
                            <Sparkles size={15} color="#c084fc" /> In-Browser Studio
                        </button>
                        <Link to="/go-live" className="btn-primary dash-btn">
                            <Radio size={15} /> Go Live
                        </Link>
                        <Link to={`/channel/${user?.username}`} className="btn-secondary dash-btn">
                            <Tv size={15} /> View Channel
                        </Link>
                        <button className="btn-secondary dash-btn" onClick={() => openEditModal('profile')}>
                            <Palette size={15} /> Customize Channel
                        </button>
                    </div>
                </div>

                {/* ══════════════════════════════════════════
                    2. BROADCAST BREAKDOWN BAR
                ══════════════════════════════════════════ */}
                <div className="dash-breakdown-bar">
                    <div className="breakdown-item live">
                        <span className="breakdown-indicator live-dot"></span>
                        <span className="breakdown-label">Live Now</span>
                        <span className="breakdown-count">{analytics.liveStreams}</span>
                    </div>
                    <div className="breakdown-divider"></div>
                    <div className="breakdown-item ended">
                        <span className="breakdown-indicator ended-dot"></span>
                        <span className="breakdown-label">Recorded VODs</span>
                        <span className="breakdown-count">{analytics.endedStreams}</span>
                    </div>
                    <div className="breakdown-divider"></div>
                    <div className="breakdown-item scheduled">
                        <span className="breakdown-indicator scheduled-dot"></span>
                        <span className="breakdown-label">Scheduled</span>
                        <span className="breakdown-count">{analytics.scheduledStreams}</span>
                    </div>
                </div>

                {/* ══════════════════════════════════════════
                    3. STATS & ANALYTICS GRID (6 Metrics Cards)
                ══════════════════════════════════════════ */}
                <div className="dash-stats-grid">
                    {stats.map((stat) => (
                        <div className="dash-stat-card" key={stat.label}>
                            <div className="dash-stat-top">
                                <span className="dash-stat-icon">{stat.icon}</span>
                                <span className="dash-stat-label">{stat.label}</span>
                            </div>
                            <span className="dash-stat-value">{stat.value}</span>
                            <span className="dash-stat-subtext">{stat.subtext}</span>
                        </div>
                    ))}
                </div>

                {/* ══════════════════════════════════════════
                    4. STREAM KEY
                ══════════════════════════════════════════ */}
                <div className="dash-section">
                    <div className="dash-section-header">
                        <Key size={18} strokeWidth={2} />
                        <h2 className="dash-section-title">Stream Key</h2>
                    </div>
                    <p className="dash-section-desc">
                        Use this key in OBS or any streaming software. <strong>Never share it publicly.</strong>
                    </p>

                    <div className="stream-key-box">
                        <span className="stream-key-value">
                            {streamKeyVisible
                                ? user?.streamKey
                                : '••••••••••••••••••••••••••••••••'
                            }
                        </span>

                        <div className="stream-key-actions">
                            <button className="key-btn" onClick={() => setStreamKeyVisible(!streamKeyVisible)}>
                                {streamKeyVisible
                                    ? <><EyeOff size={14} /> Hide</>
                                    : <><Eye size={14} /> Reveal</>
                                }
                            </button>

                            <button className="key-btn key-btn-copy" onClick={copyStreamKey}>
                                {copied
                                    ? <><Check size={14} /> Copied</>
                                    : <><Copy size={14} /> Copy</>
                                }
                            </button>
                        </div>
                    </div>
                </div>

                {/* ══════════════════════════════════════════
                    5. RECENT STREAMS
                ══════════════════════════════════════════ */}
                <div className="dash-section">
                    <div className="dash-section-header">
                        <Clock size={18} strokeWidth={2} />
                        <h2 className="dash-section-title">Recent Broadcasts</h2>
                    </div>

                    {loadingStreams ? (
                        <div className="dash-loading"><span className="spinner"></span></div>
                    ) : streams.length === 0 ? (
                        <div className="dash-empty">
                            <p>No streams yet.</p>
                            <Link to="/go-live" className="btn-primary" style={{ marginTop: '1rem', display: 'inline-flex', gap: '0.4rem', alignItems: 'center' }}>
                                <Radio size={15} /> Start Your First Stream
                            </Link>
                        </div>
                    ) : (
                        <div className="dash-streams-list">
                            {streams.map((stream) => {
                                const streamDurationMs = stream.startedAt && stream.endedAt
                                    ? new Date(stream.endedAt) - new Date(stream.startedAt)
                                    : null

                                const streamUrl = (stream.status === 'live' || stream.status === 'scheduled')
                                    ? `/stream/${stream._id}`
                                    : `/video/${stream._id}`

                                return (
                                    <div className="dash-stream-item" key={stream._id}>
                                        <Link to={streamUrl} style={{ textDecoration: 'none', display: 'flex', flex: 1, flexDirection: 'column', minWidth: 0 }}>
                                            <div className="dash-stream-info">
                                                <span className="dash-stream-title" style={{ color: '#fff' }}>{stream.title || 'Untitled Stream'}</span>
                                                <div className="dash-stream-subinfo">
                                                    <span className="dash-stream-date">
                                                        {stream.status === 'scheduled' && stream.scheduledAt
                                                            ? `📅 Scheduled: ${new Date(stream.scheduledAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`
                                                            : formatTimeAgo(stream.createdAt)}
                                                    </span>
                                                    {streamDurationMs && (
                                                        <span className="dash-stream-duration">
                                                            • ⏱️ {formatDuration(streamDurationMs)}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </Link>
                                        
                                        <div className="dash-stream-meta">
                                            <span className={`dash-stream-status ${stream.status}`}>
                                                {stream.status === 'live' ? 'Live' : stream.status}
                                            </span>
                                            <span className="dash-stream-viewers">
                                                <Eye size={13} /> {Math.max(0, stream.viewers || 0)}
                                            </span>
                                            <button
                                                className="btn-end-stream"
                                                disabled={endingStreamId === stream._id}
                                                onClick={(e) => {
                                                    e.preventDefault()
                                                    handleEndStream(stream)
                                                }}
                                            >
                                                {endingStreamId === stream._id ? '⏳' : (stream.status === 'live' ? '⏹ End' : stream.status === 'scheduled' ? '🗑 Cancel' : '🗑 Delete')}
                                            </button>
                                            
                                            <Link to={streamUrl}>
                                                <ChevronRight size={16} color="#444" />
                                            </Link>
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    )}
                </div>

            </div>

            {/* ══════════════════════════════════════════
                6. CUSTOMIZE CHANNEL & PROFILE MODAL
            ══════════════════════════════════════════ */}
            {showEditModal && (
                <div className="modal-backdrop" onClick={() => setShowEditModal(false)}>
                    <div className="edit-profile-modal customize-channel-modal" onClick={e => e.stopPropagation()}>
                        {/* Modal Header */}
                        <div className="modal-header">
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                                <div className="modal-header-icon-box">
                                    <Palette size={19} color="#a855f7" />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700, color: '#fff' }}>
                                        Customize Channel
                                    </h3>
                                    <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: '#9ca3af' }}>
                                        Personalize your channel theme, profile details, and social links
                                    </p>
                                </div>
                            </div>
                            <button className="modal-close-btn" onClick={() => setShowEditModal(false)}>
                                <X size={18} />
                            </button>
                        </div>

                        {/* Modal Sub-Tabs */}
                        <div className="modal-subtabs">
                            <button
                                type="button"
                                className={`modal-subtab-btn ${modalTab === 'profile' ? 'active' : ''}`}
                                onClick={() => setModalTab('profile')}
                            >
                                <UserIcon size={14} />
                                <span>Profile Info</span>
                            </button>
                            <button
                                type="button"
                                className={`modal-subtab-btn ${modalTab === 'banner' ? 'active' : ''}`}
                                onClick={() => setModalTab('banner')}
                            >
                                <Palette size={14} />
                                <span>Banner Theme</span>
                            </button>
                            <button
                                type="button"
                                className={`modal-subtab-btn ${modalTab === 'social' ? 'active' : ''}`}
                                onClick={() => setModalTab('social')}
                            >
                                <Globe size={14} />
                                <span>Social Links</span>
                            </button>
                        </div>

                        {profileError && (
                            <div className="modal-error">
                                {profileError}
                            </div>
                        )}

                        {profileSuccess && (
                            <div className="modal-success">
                                <CheckCircle size={15} /> {profileSuccess}
                            </div>
                        )}

                        <form onSubmit={handleSaveProfile} className="edit-profile-form">
                            {/* ── TAB 1: PROFILE INFO ── */}
                            {modalTab === 'profile' && (
                                <div className="modal-tab-content">
                                    {/* Full Name */}
                                    <div className="form-group">
                                        <label>Full Name <span style={{ color: '#ef4444' }}>*</span></label>
                                        <input
                                            type="text"
                                            value={editName}
                                            onChange={e => setEditName(e.target.value)}
                                            placeholder="Your full name"
                                            required
                                            maxLength={50}
                                        />
                                    </div>

                                    {/* Username */}
                                    <div className="form-group">
                                        <label>Username <span style={{ color: '#ef4444' }}>*</span></label>
                                        <input
                                            type="text"
                                            value={editUsername}
                                            onChange={e => setEditUsername(e.target.value)}
                                            placeholder="username"
                                            required
                                            maxLength={30}
                                        />
                                    </div>

                                    {/* Email (Read Only - Locked) */}
                                    <div className="form-group">
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <label>Email Address</label>
                                            <span style={{ fontSize: '0.75rem', color: '#888', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                <Lock size={11} /> Read-only
                                            </span>
                                        </div>
                                        <input
                                            type="email"
                                            value={user?.email || ''}
                                            disabled
                                            className="input-disabled"
                                            title="Email cannot be changed without OTP verification"
                                        />
                                    </div>

                                    {/* Bio */}
                                    <div className="form-group">
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <label>Channel Bio</label>
                                            <span style={{ fontSize: '0.75rem', color: '#777' }}>
                                                {editBio.length}/200
                                            </span>
                                        </div>
                                        <textarea
                                            rows={3}
                                            value={editBio}
                                            onChange={e => setEditBio(e.target.value)}
                                            placeholder="Tell viewers about yourself and what you stream..."
                                            maxLength={200}
                                            className="modal-textarea"
                                        />
                                    </div>

                                    {/* Gender & DOB Row */}
                                    <div className="form-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                        <div className="form-group">
                                            <label>Gender</label>
                                            <select
                                                value={editGender}
                                                onChange={e => setEditGender(e.target.value)}
                                                className="modal-select"
                                            >
                                                <option value="male">Male</option>
                                                <option value="female">Female</option>
                                                <option value="others">Others / Prefer not to say</option>
                                            </select>
                                        </div>

                                        <div className="form-group">
                                            <label>Date of Birth</label>
                                            <input
                                                type="date"
                                                value={editDob}
                                                onChange={e => setEditDob(e.target.value)}
                                                className="modal-date-input"
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* ── TAB 2: BANNER THEME (with Live Preview) ── */}
                            {modalTab === 'banner' && (
                                <div className="modal-tab-content">
                                    <div className="banner-preview-box-label">
                                        <span>Live Channel Banner Preview</span>
                                        <span className="banner-active-pill" style={{ color: BANNER_THEMES[editBannerTheme]?.accent || '#a855f7' }}>
                                            {BANNER_THEMES[editBannerTheme]?.name || 'Purple Nebula'}
                                        </span>
                                    </div>

                                    {/* Mini Live Banner Preview */}
                                    <div
                                        className="banner-mini-preview"
                                        style={{ background: BANNER_THEMES[editBannerTheme]?.gradient || BANNER_THEMES['purple-nebula'].gradient }}
                                    >
                                        <div className="banner-preview-overlay" />
                                        <div className="banner-preview-content">
                                            <div className="banner-preview-avatar">
                                                {(editUsername || user?.username || 'U').charAt(0).toUpperCase()}
                                            </div>
                                            <div>
                                                <span className="banner-preview-name">{editName || user?.name || 'Creator Name'}</span>
                                                <span className="banner-preview-handle">@{editUsername || user?.username || 'username'}</span>
                                            </div>
                                        </div>
                                        <div className="banner-preview-watermark">
                                            {editUsername || user?.username || 'STREAMVAULT'}
                                        </div>
                                    </div>

                                    {/* Preset Swatches Grid */}
                                    <div className="theme-swatches-section">
                                        <label className="theme-grid-label">Select Banner Theme</label>
                                        <div className="theme-swatches-grid">
                                            {Object.values(BANNER_THEMES).map((theme) => {
                                                const isSelected = editBannerTheme === theme.id
                                                return (
                                                    <button
                                                        key={theme.id}
                                                        type="button"
                                                        className={`theme-swatch-card ${isSelected ? 'selected' : ''}`}
                                                        onClick={() => setEditBannerTheme(theme.id)}
                                                        style={{
                                                            '--theme-accent': theme.accent
                                                        }}
                                                    >
                                                        <div
                                                            className="swatch-gradient-bar"
                                                            style={{ background: theme.gradient }}
                                                        />
                                                        <div className="swatch-card-info">
                                                            <span className="swatch-name">{theme.name}</span>
                                                            {isSelected && (
                                                                <span className="swatch-check">
                                                                    <Check size={14} />
                                                                </span>
                                                            )}
                                                        </div>
                                                    </button>
                                                )
                                            })}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* ── TAB 3: SOCIAL LINKS ── */}
                            {modalTab === 'social' && (
                                <div className="modal-tab-content">
                                    <p className="social-tab-intro">
                                        Add your social handles or profiles. Active links will display as clickable badges on your public channel header and About section.
                                    </p>

                                    {/* Twitter / X */}
                                    <div className="form-group social-input-group">
                                        <label>
                                            <span className="social-label-icon twitter-color"><TwitterIcon size={15} /></span>
                                            Twitter / X
                                        </label>
                                        <div className="input-with-icon">
                                            <span className="input-prefix">x.com/</span>
                                            <input
                                                type="text"
                                                value={editSocialTwitter}
                                                onChange={e => setEditSocialTwitter(e.target.value)}
                                                placeholder="handle or profile link"
                                                maxLength={100}
                                            />
                                        </div>
                                    </div>

                                    {/* Discord */}
                                    <div className="form-group social-input-group">
                                        <label>
                                            <span className="social-label-icon discord-color"><DiscordIcon size={15} /></span>
                                            Discord Community
                                        </label>
                                        <div className="input-with-icon">
                                            <span className="input-prefix">discord.gg/</span>
                                            <input
                                                type="text"
                                                value={editSocialDiscord}
                                                onChange={e => setEditSocialDiscord(e.target.value)}
                                                placeholder="invite code or server invite"
                                                maxLength={100}
                                            />
                                        </div>
                                    </div>

                                    {/* YouTube */}
                                    <div className="form-group social-input-group">
                                        <label>
                                            <span className="social-label-icon youtube-color"><YoutubeIcon size={15} /></span>
                                            YouTube Channel
                                        </label>
                                        <div className="input-with-icon">
                                            <span className="input-prefix">youtube.com/@</span>
                                            <input
                                                type="text"
                                                value={editSocialYoutube}
                                                onChange={e => setEditSocialYoutube(e.target.value)}
                                                placeholder="channel handle or full URL"
                                                maxLength={120}
                                            />
                                        </div>
                                    </div>

                                    {/* Instagram */}
                                    <div className="form-group social-input-group">
                                        <label>
                                            <span className="social-label-icon instagram-color"><InstagramIcon size={15} /></span>
                                            Instagram
                                        </label>
                                        <div className="input-with-icon">
                                            <span className="input-prefix">instagram.com/</span>
                                            <input
                                                type="text"
                                                value={editSocialInstagram}
                                                onChange={e => setEditSocialInstagram(e.target.value)}
                                                placeholder="username or profile link"
                                                maxLength={100}
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Action Buttons */}
                            <div className="modal-actions">
                                <button
                                    type="button"
                                    className="btn-secondary"
                                    onClick={() => setShowEditModal(false)}
                                    disabled={savingProfile}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="btn-primary"
                                    disabled={savingProfile}
                                >
                                    {savingProfile ? 'Saving...' : 'Save Changes'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ═══ IN-BROWSER BROADCAST STUDIO MODAL ═══ */}
            {showStudio && (
                <BroadcastStudioModal
                    isOpen={showStudio}
                    onClose={() => setShowStudio(false)}
                    onStreamStarted={(id) => {
                        setShowStudio(false)
                        navigate(`/stream/${id}`)
                    }}
                />
            )}
        </div>
    )
}

export default DashboardPage
