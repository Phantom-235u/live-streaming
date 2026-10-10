// ─────────────────────────────────────────────────────────────────
// DashboardPage.jsx — USER DASHBOARD (Protected)
//
// Yahan 4 cheezein hain:
//   1. Profile Card    — user ka naam, username, email, join date
//   2. Stats Grid      — followers, total streams, videos, views
//   3. Stream Key Box  — OBS ke liye key reveal/copy kar sakte ho
//   4. Recent Streams  — sirf is user ke streams (filtered)
//
// Protected Route hai — sirf logged-in users dekh sakte hain
// ─────────────────────────────────────────────────────────────────

import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
    Users, Video, Film, Eye, Key, Clock,
    Radio, Pencil, Calendar, Copy, Check,
    EyeOff, ChevronRight
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'

function DashboardPage() {
    const { user } = useAuth()
    // user → logged in user ka full object (name, username, email, streamKey, etc.)

    // ── State ──────────────────────────────────────────────────────────
    const [streams, setStreams] = useState([])
    // Sirf is user ke streams (filter karke rakhte hain — neeche dekho)

    const [streamKeyVisible, setStreamKeyVisible] = useState(false)
    // true → stream key dikhao, false → dots dikhao (security ke liye)

    const [copied, setCopied] = useState(false)
    // true → "Copied!" feedback dikhao (2 seconds ke baad false ho jaata hai)

    const [loadingStreams, setLoadingStreams] = useState(true)
    const [endingStreamId, setEndingStreamId] = useState(null) // Jis stream ko delete kar rahe hain uska ID

    // ── User ke apne streams fetch karo ───────────────────────────────
    useEffect(() => {
        async function fetchStreams() {
            try {
                const token = localStorage.getItem('token')
                // ?status nahi → sare streams (live + scheduled + ended)
                // Kyunki dashboard pe apne SARE streams dikhane hain
                const res = await fetch('http://localhost:5000/api/v1/streams', {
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
        fetchStreams()
    }, [])
    // [] → sirf ek baar (mount pe) — user login ke baad dashboard khulta hai

    // ── Stream End / Cancel karo ────────────────────────────────────────
    async function handleEndStream(stream) {
        setEndingStreamId(stream._id)
        try {
            const token = localStorage.getItem('token')
            // Agar pehle se ended hai toh delete hogi, warna sirf end hogi
            const url = stream.status === 'ended' 
                ? `http://localhost:5000/api/v1/streams/${stream._id}?permanent=true`
                : `http://localhost:5000/api/v1/streams/${stream._id}`

            const res = await fetch(url, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${token}` }
            })
            if (res.ok) {
                const data = await res.json()
                if (data.data === null) {
                    // Permanently deleted
                    setStreams(prev => prev.filter(s => s._id !== stream._id))
                } else {
                    // Status changed to ended
                    setStreams(prev => prev.map(s => s._id === stream._id ? { ...s, status: 'ended' } : s))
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

    // ── Join Date format karo ─────────────────────────────────────────
    const joinedDate = user?.createdAt
        ? new Date(user.createdAt).toLocaleDateString('en-US', {
            year: 'numeric', month: 'long', day: 'numeric'
          })
        : 'N/A'
    // new Date() → ISO string ko Date object mein convert karo
    // toLocaleDateString() → "September 28, 2026" format mein dikhao

    // ── Stats Array — cards ki data ───────────────────────────────────
    const stats = [
        { label: 'Followers',     value: 0,                         icon: <Users size={20} /> },
        { label: 'Total Streams', value: streams.length,            icon: <Video size={20} /> },
        // streams.length → is user ke kitne streams hain
        { label: 'Videos',        value: user?.videos?.length || 0, icon: <Film size={20} />  },
        { label: 'Total Views',   value: user?.livewatches || 0,    icon: <Eye size={20} />   },
        // || 0 → agar undefined ho toh 0 dikhao (crash nahi hoga)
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
                        <p className="dash-email">{user?.email}</p>
                        <p className="dash-joined">
                            <Calendar size={13} strokeWidth={1.8} />
                            Joined {joinedDate}
                        </p>
                    </div>

                    {/* Quick Actions */}
                    <div className="dash-quick-actions">
                        <Link to="/go-live" className="btn-primary dash-btn">
                            <Radio size={15} /> Go Live
                        </Link>
                        <button className="btn-secondary dash-btn">
                            <Pencil size={15} /> Edit Profile
                            {/* Edit Profile — future feature, abhi placeholder hai */}
                        </button>
                    </div>
                </div>

                {/* ══════════════════════════════════════════
                    2. STATS GRID
                ══════════════════════════════════════════ */}
                <div className="dash-stats-grid">
                    {stats.map((stat) => (
                        // stats array map karke cards banao
                        <div className="dash-stat-card" key={stat.label}>
                            <span className="dash-stat-icon">{stat.icon}</span>
                            <span className="dash-stat-value">{stat.value.toLocaleString()}</span>
                            <span className="dash-stat-label">{stat.label}</span>
                        </div>
                    ))}
                </div>

                {/* ══════════════════════════════════════════
                    3. STREAM KEY
                    OBS mein yahi key paste karni hoti hai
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
                        {/* Key value — masking ya actual value */}
                        <span className="stream-key-value">
                            {streamKeyVisible
                                ? user?.streamKey                             // Show: actual key
                                : '••••••••••••••••••••••••••••••••'          // Hide: dots
                            }
                        </span>

                        {/* Action Buttons */}
                        <div className="stream-key-actions">
                            {/* Reveal/Hide toggle */}
                            <button className="key-btn" onClick={() => setStreamKeyVisible(!streamKeyVisible)}>
                                {streamKeyVisible
                                    ? <><EyeOff size={14} /> Hide</>
                                    : <><Eye size={14} /> Reveal</>
                                }
                            </button>

                            {/* Copy button — clipboard mein copy karo */}
                            <button className="key-btn key-btn-copy" onClick={copyStreamKey}>
                                {copied
                                    ? <><Check size={14} /> Copied</>   // ✅ Feedback
                                    : <><Copy size={14} /> Copy</>      // Default state
                                }
                            </button>
                        </div>
                    </div>
                </div>

                {/* ══════════════════════════════════════════
                    4. RECENT STREAMS
                    Sirf is user ke streams (filtered)
                ══════════════════════════════════════════ */}
                <div className="dash-section">
                    <div className="dash-section-header">
                        <Clock size={18} strokeWidth={2} />
                        <h2 className="dash-section-title">Recent Streams</h2>
                    </div>

                    {loadingStreams ? (
                        // Loading state
                        <div className="dash-loading"><span className="spinner"></span></div>
                    ) : streams.length === 0 ? (
                        // Empty state — pehli stream banana encourage karo
                        <div className="dash-empty">
                            <p>No streams yet.</p>
                            <Link to="/go-live" className="btn-primary" style={{ marginTop: '1rem', display: 'inline-flex', gap: '0.4rem', alignItems: 'center' }}>
                                <Radio size={15} /> Start Your First Stream
                            </Link>
                        </div>
                    ) : (
                        // Streams list — saare dikhao
                        <div className="dash-streams-list">
                            {streams.map((stream) => (
                                <div className="dash-stream-item" key={stream._id}>
                                    {/* Link add kar diya taaki user click karke StreamPage/VodPage pe jaa sake */}
                                    <Link to={stream.status === 'live' ? `/stream/${stream._id}` : `/video/${stream._id}`} style={{ textDecoration: 'none', display: 'flex', flex: 1, flexDirection: 'column' }}>
                                        <div className="dash-stream-info">
                                            <span className="dash-stream-title" style={{ color: '#fff' }}>{stream.title || 'Untitled Stream'}</span>
                                            <span className="dash-stream-date">
                                                {new Date(stream.createdAt).toLocaleDateString()}
                                            </span>
                                        </div>
                                    </Link>
                                    
                                    <div className="dash-stream-meta">
                                        <span className={`dash-stream-status ${stream.status}`}>
                                            {stream.status === 'live' ? 'Live' : stream.status}
                                        </span>
                                        <span className="dash-stream-viewers">
                                            <Eye size={13} /> {stream.viewers || 0}
                                        </span>
                                        <button
                                            className="btn-end-stream"
                                            disabled={endingStreamId === stream._id}
                                            onClick={(e) => {
                                                e.preventDefault() // Link click na ho isliye rokna zaroori hai
                                                handleEndStream(stream)
                                            }}
                                        >
                                            {endingStreamId === stream._id ? '⏳' : (stream.status === 'live' ? '⏹ End' : stream.status === 'scheduled' ? '🗑 Cancel' : '🗑 Delete')}
                                        </button>
                                        
                                        <Link to={stream.status === 'live' ? `/stream/${stream._id}` : `/video/${stream._id}`}>
                                            <ChevronRight size={16} color="#444" />
                                        </Link>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

            </div>
        </div>
    )
}

export default DashboardPage
