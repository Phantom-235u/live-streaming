// ─────────────────────────────────────────────────────────────────
// FollowingPage.jsx — CHANNELS & CREATORS YOU FOLLOW
//
// Yeh page sirf un creators ka content dikhata hai jinhe user follow karta hai:
//   1. Live Now — followed channels jo currently live stream kar rahe hain
//   2. Recent Broadcasts — followed channels ke past VOD recordings
//   3. Followed Channels — full list with quick unfollow action
// ─────────────────────────────────────────────────────────────────

import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Users, Radio, Film, Eye, Heart, Compass } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { API_BASE_URL, HLS_BASE_URL } from '../config/api'

function getRandomColor(str) {
    let hash = 0
    for (let i = 0; i < str.length; i++) {
        hash = str.charCodeAt(i) + ((hash << 5) - hash)
    }
    const hue = Math.abs(hash) % 360
    return `hsl(${hue}, 65%, 60%)`
}

function formatTimeAgo(dateString) {
    if (!dateString) return ''
    const diffSec = Math.floor((new Date() - new Date(dateString)) / 1000)
    const diffMin = Math.floor(diffSec / 60)
    const diffHr = Math.floor(diffMin / 60)
    const diffDays = Math.floor(diffHr / 24)

    if (diffSec < 60) return "Just now"
    if (diffMin < 60) return `${diffMin}m ago`
    if (diffHr < 24) return `${diffHr}h ago`
    if (diffDays === 1) return "Yesterday"
    return `${diffDays}d ago`
}

function FollowingPage() {
    const { user } = useAuth()
    const navigate = useNavigate()

    const [liveStreams, setLiveStreams] = useState([])
    const [recentStreams, setRecentStreams] = useState([])
    const [followedCreators, setFollowedCreators] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')

    // Following feed fetch karo
    useEffect(() => {
        if (!user) {
            navigate('/login')
            return
        }

        async function fetchFollowingFeed() {
            try {
                const token = localStorage.getItem('token')
                const res = await fetch(`${API_BASE_URL}/api/v1/users/following/feed`, {
                    headers: { Authorization: `Bearer ${token}` }
                })
                const data = await res.json()
                if (res.ok) {
                    setLiveStreams(data.data.liveStreams || [])
                    setRecentStreams(data.data.recentStreams || [])
                    setFollowedCreators(data.data.followedCreators || [])
                } else {
                    setError('Failed to load following feed')
                }
            } catch (err) {
                console.error("Following feed error:", err)
                setError('Could not connect to server')
            } finally {
                setLoading(false)
            }
        }

        fetchFollowingFeed()

        // Tab Focus & Polling: Followed streams aur channels ko sync mein rakho
        const handleFocus = () => fetchFollowingFeed()
        window.addEventListener('focus', handleFocus)
        const intervalId = setInterval(fetchFollowingFeed, 10000)

        return () => {
            window.removeEventListener('focus', handleFocus)
            clearInterval(intervalId)
        }
    }, [user, navigate])

    // Quick unfollow action
    async function handleUnfollow(creatorId) {
        try {
            const token = localStorage.getItem('token')
            const res = await fetch(`${API_BASE_URL}/api/v1/users/${creatorId}/follow`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` }
            })
            if (res.ok) {
                // Local state se creator aur uske streams hata do
                setFollowedCreators(prev => prev.filter(c => c._id !== creatorId))
                setLiveStreams(prev => prev.filter(s => (s.streamer?._id || s.streamer) !== creatorId))
                setRecentStreams(prev => prev.filter(s => (s.streamer?._id || s.streamer) !== creatorId))
            }
        } catch (err) {
            console.error("Unfollow error:", err)
        }
    }

    if (loading) {
        return (
            <div className="page-loading">
                <span className="spinner"></span>
            </div>
        )
    }

    const hasFollowing = followedCreators.length > 0

    return (
        <div className="following-page" style={{ minHeight: 'calc(100vh - 65px)', background: '#0f0f13', padding: '2rem 2rem 4rem', maxWidth: '1300px', margin: '0 auto' }}>
            {/* Header */}
            <div style={{ marginBottom: '2.5rem' }}>
                <h1 style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '1.8rem', fontWeight: 700, margin: 0, color: '#fff' }}>
                    <Users size={32} color="#a855f7" />
                    Following
                </h1>
                <p style={{ color: '#888', marginTop: '6px', fontSize: '0.95rem' }}>
                    Live broadcasts and recent content from streamers you follow
                </p>
            </div>

            {error && (
                <div style={{ textAlign: 'center', padding: '3rem', color: '#ef4444' }}>
                    <p>{error}</p>
                </div>
            )}

            {!error && !hasFollowing && (
                // Empty State — Jab user ne kisi ko follow na kiya ho
                <div style={{ textAlign: 'center', padding: '5rem 2rem', background: '#14141c', borderRadius: '16px', border: '1px solid #222230' }}>
                    <Users size={56} style={{ color: '#7c3aed', opacity: 0.5, marginBottom: '1.2rem' }} />
                    <h2 style={{ color: '#fff', fontSize: '1.4rem', marginBottom: '0.6rem' }}>You aren't following anyone yet</h2>
                    <p style={{ color: '#888', maxWidth: '460px', margin: '0 auto 2rem', lineHeight: 1.6 }}>
                        Explore live creators and channels on the Browse page. When you follow a streamer, their live broadcasts will appear here.
                    </p>
                    <Link to="/browse" className="btn-primary" style={{ display: 'inline-flex', padding: '10px 24px' }}>
                        <Compass size={18} /> Browse Streams
                    </Link>
                </div>
            )}

            {!error && hasFollowing && (
                <>
                    {/* ═══ LIVE NOW SECTION ═══ */}
                    <section style={{ marginBottom: '3rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '1.2rem' }}>
                            <Radio size={20} color="#ef4444" />
                            <h2 style={{ fontSize: '1.3rem', fontWeight: 700, margin: 0, color: '#fff' }}>Live Channels</h2>
                            <span style={{ background: '#ef444422', color: '#ef4444', fontSize: '0.75rem', fontWeight: 700, padding: '2px 8px', borderRadius: '12px' }}>
                                {liveStreams.length}
                            </span>
                        </div>

                        {liveStreams.length === 0 ? (
                            <div style={{ background: '#14141c', padding: '2rem', borderRadius: '12px', border: '1px solid #1e1e2a', color: '#888', textAlign: 'center' }}>
                                <p style={{ margin: 0 }}>None of the channels you follow are currently broadcasting.</p>
                            </div>
                        ) : (
                            <div className="streams-grid">
                                {liveStreams.map(stream => {
                                    const streamerUsername = stream.streamer?.username || 'Unknown'
                                    const color = getRandomColor(streamerUsername)
                                    return (
                                        <Link key={stream._id} to={`/stream/${stream._id}`} className="stream-card" style={{ textDecoration: 'none' }}>
                                            <div className="stream-thumbnail">
                                                <img 
                                                    src={`${HLS_BASE_URL}/${stream._id}/thumbnail.jpg`}
                                                    alt={stream.title}
                                                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                                    onError={(e) => { e.target.src = `https://picsum.photos/seed/${stream._id}/320/180` }}
                                                />
                                                <span className="live-badge">● LIVE</span>
                                                <span className="viewer-count">
                                                    <Eye size={12} style={{ marginRight: '4px' }} />
                                                    {(Math.max(0, stream.viewers || 0)).toLocaleString()}
                                                </span>
                                            </div>
                                            <div className="stream-info" style={{ display: 'flex', gap: '12px', padding: '12px' }}>
                                                <div className="stream-avatar" style={{ background: color, width: '36px', height: '36px', minWidth: '36px', fontSize: '1.2rem', borderRadius: '50%' }}>
                                                    {streamerUsername.charAt(0).toUpperCase()}
                                                </div>
                                                <div className="stream-text" style={{ flex: 1, minWidth: 0 }}>
                                                    <p className="stream-title" style={{ margin: '0 0 4px 0', fontSize: '0.95rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                        {stream.title || 'Untitled Stream'}
                                                    </p>
                                                    <p className="stream-streamer" style={{ margin: 0, fontSize: '0.82rem', color: '#aaa' }}>
                                                        @{streamerUsername}
                                                    </p>
                                                </div>
                                            </div>
                                        </Link>
                                    )
                                })}
                            </div>
                        )}
                    </section>

                    {/* ═══ RECENT BROADCASTS SECTION ═══ */}
                    {recentStreams.length > 0 && (
                        <section style={{ marginBottom: '3rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '1.2rem' }}>
                                <Film size={20} color="#a855f7" />
                                <h2 style={{ fontSize: '1.3rem', fontWeight: 700, margin: 0, color: '#fff' }}>Recent Broadcasts</h2>
                            </div>

                            <div className="streams-grid">
                                {recentStreams.map(stream => {
                                    const streamerUsername = stream.streamer?.username || 'Unknown'
                                    const color = getRandomColor(streamerUsername)
                                    return (
                                        <Link key={stream._id} to={`/video/${stream._id}`} className="stream-card" style={{ textDecoration: 'none' }}>
                                            <div className="stream-thumbnail">
                                                <img 
                                                    src={`${HLS_BASE_URL}/${stream._id}/thumbnail.jpg`}
                                                    alt={stream.title}
                                                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                                    onError={(e) => { e.target.src = `https://picsum.photos/seed/${stream._id}/320/180` }}
                                                />
                                                <span className="time-ago-badge">{formatTimeAgo(stream.createdAt)}</span>
                                                <span className="viewer-count">
                                                    <Eye size={12} style={{ marginRight: '4px' }} />
                                                    {(Math.max(0, stream.viewers || 0)).toLocaleString()}
                                                </span>
                                            </div>
                                            <div className="stream-info" style={{ display: 'flex', gap: '12px', padding: '12px' }}>
                                                <div className="stream-avatar" style={{ background: color, width: '36px', height: '36px', minWidth: '36px', fontSize: '1.2rem', borderRadius: '50%' }}>
                                                    {streamerUsername.charAt(0).toUpperCase()}
                                                </div>
                                                <div className="stream-text" style={{ flex: 1, minWidth: 0 }}>
                                                    <p className="stream-title" style={{ margin: '0 0 4px 0', fontSize: '0.95rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                        {stream.title || 'Untitled Video'}
                                                    </p>
                                                    <p className="stream-streamer" style={{ margin: 0, fontSize: '0.82rem', color: '#aaa' }}>
                                                        @{streamerUsername}
                                                    </p>
                                                </div>
                                            </div>
                                        </Link>
                                    )
                                })}
                            </div>
                        </section>
                    )}

                    {/* ═══ FOLLOWED CREATORS LIST ═══ */}
                    <section>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '1.2rem' }}>
                            <Heart size={20} color="#ec4899" fill="#ec4899" />
                            <h2 style={{ fontSize: '1.3rem', fontWeight: 700, margin: 0, color: '#fff' }}>Followed Channels</h2>
                            <span style={{ color: '#888', fontSize: '0.9rem' }}>({followedCreators.length})</span>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '1rem' }}>
                            {followedCreators.map(creator => {
                                const color = getRandomColor(creator.username)
                                return (
                                    <div key={creator._id} style={{ background: '#14141c', border: '1px solid #222230', borderRadius: '12px', padding: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                                        <Link to={`/channel/${creator.username}`} style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, textDecoration: 'none', color: 'inherit' }}>
                                            <div style={{ width: '42px', height: '42px', minWidth: '42px', borderRadius: '50%', background: color, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '1.1rem' }}>
                                                {creator.username?.charAt(0).toUpperCase()}
                                            </div>
                                            <div style={{ minWidth: 0 }}>
                                                <p style={{ margin: 0, color: '#fff', fontWeight: 600, fontSize: '0.92rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                    {creator.name}
                                                </p>
                                                <p style={{ margin: '2px 0 0 0', color: '#888', fontSize: '0.8rem' }}>
                                                    @{creator.username}
                                                </p>
                                            </div>
                                        </Link>

                                        <button
                                            onClick={() => handleUnfollow(creator._id)}
                                            style={{ background: '#22222e', border: '1px solid #36364a', color: '#bbb', padding: '6px 12px', borderRadius: '6px', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s', whiteSpace: 'nowrap' }}
                                            onMouseEnter={(e) => { e.currentTarget.style.color = '#ef4444'; e.currentTarget.style.borderColor = '#ef444455' }}
                                            onMouseLeave={(e) => { e.currentTarget.style.color = '#bbb'; e.currentTarget.style.borderColor = '#36364a' }}
                                        >
                                            Unfollow
                                        </button>
                                    </div>
                                )
                            })}
                        </div>
                    </section>
                </>
            )}
        </div>
    )
}

export default FollowingPage
