// ─────────────────────────────────────────────────────────────────
// HomePage.jsx — MAIN LANDING PAGE
//
// 2 sections hain:
//   1. Hero Section  — welcome message + CTA buttons
//   2. Live Streams  — backend se fetch karke grid mein dikhao
//
// Public page hai — koi bhi dekh sakta hai, login zaroori nahi
// ─────────────────────────────────────────────────────────────────

import { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { Eye, Radio, Globe, Calendar } from 'lucide-react'
import { API_BASE_URL, HLS_BASE_URL } from '../config/api'

// ─────────────────────────────────────────────────────────────────
// Helper: Username se consistent aur BEAUTIFUL color generate karo
// Dark mode ke hisaab se soft/pastel colors ache lagte hain (HSL use karke)
// ─────────────────────────────────────────────────────────────────
function getRandomColor(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    // HSL (Hue, Saturation, Lightness)
    // Hue: 0-360 (Koi bhi color)
    // Saturation: 65% (Kafi colorful par chubhnewala nahi)
    // Lightness: 60% (Dark mode pe bright but soft dikhega)
    const hue = Math.abs(hash) % 360;
    return `hsl(${hue}, 65%, 60%)`;
}

// ─────────────────────────────────────────────────────────────────
// Helper: Time Ago (e.g. "1 hr ago", "2 days ago")
// ─────────────────────────────────────────────────────────────────
function formatTimeAgo(dateString) {
    if (!dateString) return '';
    const diffSec = Math.floor((new Date() - new Date(dateString)) / 1000);
    const diffMin = Math.floor(diffSec / 60);
    const diffHr = Math.floor(diffMin / 60);
    const diffDays = Math.floor(diffHr / 24);

    if (diffSec < 60) return "Just now";
    if (diffMin < 60) return `${diffMin} min ago`;
    if (diffHr < 24) return `${diffHr} hr ago`;
    if (diffDays === 1) return "Yesterday";
    return `${diffDays} days ago`;
}

// ─────────────────────────────────────────────────────────────────
// StreamCard — Ek stream ka card component
// Props: stream object (backend se aaya data)
// ─────────────────────────────────────────────────────────────────
function StreamCard({ stream }) {
    const streamerUsername = stream.streamer?.username || 'Unknown'
    const color = getRandomColor(streamerUsername)
    const isLive = stream.status === 'live'
    const isScheduled = stream.status === 'scheduled'
    const streamUrl = (isLive || isScheduled) ? `/stream/${stream._id}` : `/video/${stream._id}`

    return (
        // Link → click pe live/scheduled stream ke liye /stream/:id pe aur VOD ke liye /video/:id pe jaata hai
        <Link to={streamUrl} state={{ from: 'home', fromLabel: 'Home' }} className="stream-card" style={{ textDecoration: 'none' }}>

            {/* Thumbnail — Real frame (fallback to placeholder if not found) */}
            <div className="stream-thumbnail">
                <img 
                    src={`${HLS_BASE_URL}/${stream._id}/thumbnail.jpg`} 
                    alt="Stream Thumbnail" 
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    onError={(e) => {
                        e.target.src = `https://picsum.photos/seed/${stream._id}/320/180`
                    }}
                />

                {/* Top Left Badge: LIVE, SCHEDULED, ya phir Time Ago */}
                {isLive ? (
                    <span className="live-badge">● LIVE</span>
                ) : isScheduled ? (
                    <span className="scheduled-badge" style={{
                        position: 'absolute',
                        top: '10px',
                        left: '10px',
                        background: '#3b82f6',
                        color: '#fff',
                        padding: '3px 8px',
                        borderRadius: '5px',
                        fontSize: '0.75rem',
                        fontWeight: '700',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.5)'
                    }}>
                        📅 SCHEDULED
                    </span>
                ) : (
                    <span className="time-ago-badge">{formatTimeAgo(stream.createdAt)}</span>
                )}

                {/* Viewer count ya Scheduled time */}
                {isScheduled && stream.scheduledAt ? (
                    <span className="viewer-count" style={{ background: 'rgba(0,0,0,0.75)', color: '#93c5fd' }}>
                        {new Date(stream.scheduledAt).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </span>
                ) : (
                    <span className="viewer-count">
                        <Eye size={12} style={{ marginRight: '4px' }} />
                        {(Math.max(0, stream.viewers || 0)).toLocaleString()}
                    </span>
                )}
            </div>

            {/* Stream Info — YouTube Style (Avatar + Text) */}
            <div className="stream-info" style={{ display: 'flex', gap: '12px', padding: '12px' }}>
                <div 
                    className="stream-avatar" 
                    style={{ 
                        background: color, 
                        width: '36px', 
                        height: '36px', 
                        minWidth: '36px', 
                        fontSize: '1.2rem', 
                        borderRadius: '50%',
                        boxShadow: `0 2px 8px ${color}40`
                    }}
                >
                    {streamerUsername.charAt(0).toUpperCase()}
                </div>
                
                <div className="stream-text" style={{ flex: 1, minWidth: 0 }}>
                    <p className="stream-title" style={{ margin: '0 0 4px 0', fontSize: '0.95rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {stream.title || 'Untitled Stream'}
                    </p>
                    <p className="stream-streamer" style={{ margin: 0, fontSize: '0.82rem', color: '#aaa' }}>
                        {streamerUsername}
                    </p>
                </div>
            </div>
        </Link>
    )
}

// ─────────────────────────────────────────────────────────────────
// HomePage — Main Component
// ─────────────────────────────────────────────────────────────────
function HomePage() {
    const [liveStreams, setLiveStreams] = useState([])           // Backend se aaye LIVE streams
    const [scheduledStreams, setScheduledStreams] = useState([]) // Backend se aaye SCHEDULED streams
    const [pastStreams, setPastStreams] = useState([])           // Backend se aaye ENDED streams
    const [loading, setLoading] = useState(true)                 // Data load ho raha hai?

    // ── Seamless Video Loop (Dual crossfade technique) ─────────────
    // 2 video elements — jab ek khatam hone wali ho, doosri fade-in hoti hai
    const vid1Ref = useRef(null)
    const vid2Ref = useRef(null)
    const activeRef = useRef(1) // Track kaun si video currently active hai

    useEffect(() => {
        const v1 = vid1Ref.current
        const v2 = vid2Ref.current
        if (!v1 || !v2) return

        v2.style.opacity = '0' // v2 start pe hidden
        v1.style.opacity = '0.85'

        // Crossfade logic
        const handleTimeUpdate = (activeVid, nextVid, activeNum) => {
            if (!activeVid.duration) return
            const timeLeft = activeVid.duration - activeVid.currentTime

            if (timeLeft < 1.5 && activeRef.current === activeNum) {
                activeRef.current = activeNum === 1 ? 2 : 1 // Switch
                nextVid.currentTime = 0
                nextVid.play()
                // Smooth crossfade
                nextVid.style.transition = 'opacity 1.5s ease'
                activeVid.style.transition = 'opacity 1.5s ease'
                nextVid.style.opacity = '0.85'
                activeVid.style.opacity = '0'
            }
        }

        const onUpdate1 = () => handleTimeUpdate(v1, v2, 1)
        const onUpdate2 = () => handleTimeUpdate(v2, v1, 2)

        v1.addEventListener('timeupdate', onUpdate1)
        v2.addEventListener('timeupdate', onUpdate2)

        return () => {
            v1.removeEventListener('timeupdate', onUpdate1)
            v2.removeEventListener('timeupdate', onUpdate2)
        }
    }, [])

    // ── Backend se streams fetch karo (page load pe ek baar) ──────────
    useEffect(() => {
        async function fetchStreams() {
            try {
                // Teeno endpoints ek saath fetch karo (Performance ke liye Promise.all)
                const [liveRes, scheduledRes, pastRes] = await Promise.all([
                    fetch(`${API_BASE_URL}/api/v1/streams?status=live`, { cache: 'no-store' }),
                    fetch(`${API_BASE_URL}/api/v1/streams?status=scheduled`, { cache: 'no-store' }),
                    fetch(`${API_BASE_URL}/api/v1/streams?status=ended`, { cache: 'no-store' })
                ])
                
                if (liveRes.ok) {
                    const liveData = await liveRes.json()
                    setLiveStreams(liveData.data || [])
                }

                if (scheduledRes.ok) {
                    const scheduledData = await scheduledRes.json()
                    setScheduledStreams(scheduledData.data || [])
                }
                
                if (pastRes.ok) {
                    const pastData = await pastRes.json()
                    // Sirf pichhle 24 ghante (1 day) ke broadcasts Home page pe dikhayenge
                    // 1 din se purani streams /videos (Video Library) page par milengi
                    const oneDayAgo = Date.now() - (24 * 60 * 60 * 1000)
                    const recentEnded = (pastData.data || []).filter(s => {
                        const streamTime = new Date(s.endedAt || s.createdAt).getTime()
                        return streamTime >= oneDayAgo
                    })
                    setPastStreams(recentEnded.slice(0, 8))
                }
            } catch (err) {
                console.error("Failed to fetch streams:", err)
            } finally {
                setLoading(false)
            }
        }
        fetchStreams()

        // Tab Focus & Polling: Homepage streams list ko real-time sync mein rakho
        const handleFocus = () => fetchStreams()
        window.addEventListener('focus', handleFocus)
        const intervalId = setInterval(fetchStreams, 10000)

        return () => {
            window.removeEventListener('focus', handleFocus)
            clearInterval(intervalId)
        }
    }, [])

    return (
        <div className="home-page">

            {/* ═══ HERO SECTION ═══ */}
            <section className="hero">
                
                {/* ✨ Starry Background */}
                <div className="hero-stars"></div>

                {/* 🎬 Seamless Dual-Video Crossfade Background */}
                <video ref={vid1Ref} className="hero-bg-video" autoPlay muted playsInline src="/hero-bg.mp4"></video>
                <video ref={vid2Ref} className="hero-bg-video" muted playsInline src="/hero-bg.mp4"></video>
                <div className="hero-bg-overlay"></div>

                <div className="hero-content">
                    <p className="hero-eyebrow">
                        <Radio size={14} style={{ marginRight: '6px' }} />
                        Live Streaming Platform
                    </p>
                    <h1 className="hero-heading">
                        To Be Popular,<br />
                        <span className="gradient-text">Be a Streamer</span>
                        {/* gradient-text → CSS se purple gradient text effect */}
                    </h1>
                    <p className="hero-tagline">
                        Join thousands of streamers on StreamVault. Go live in seconds,
                        build your audience, and make your mark.
                    </p>
                    <div className="hero-buttons">
                        <Link to="/go-live" className="btn-primary">
                            <Radio size={16} /> Start Streaming
                        </Link>
                        <Link to="/browse" className="btn-secondary">Browse Streams</Link>
                    </div>
                </div>
                <div className="hero-glow"></div>
                {/* hero-glow → CSS se background glow effect */}
            </section>

            {/* ═══ LIVE STREAMS SECTION ═══ */}
            <section className="streams-section">
                <div className="section-header">
                    <h2>Live Now</h2>
                    <Link to="/browse" className="see-all-link">See All →</Link>
                </div>

                {/* 3 possible states: loading, empty, ya streams list */}
                {loading ? (
                    // Loading spinner
                    <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem 0' }}>
                        <span className="spinner" style={{ width: '30px', height: '30px', borderTopColor: '#7c3aed' }}></span>
                    </div>
                ) : liveStreams.length === 0 ? (
                    // Koi stream nahi → user ko encourage karo
                    <div style={{ textAlign: 'center', padding: '3rem 0', color: '#888' }}>
                        <p>No streams are currently live.</p>
                        <Link to="/go-live" className="btn-primary" style={{ display: 'inline-flex', marginTop: '1rem', padding: '8px 16px' }}>
                            Be the first to go live!
                        </Link>
                    </div>
                ) : (
                    // Streams grid — har stream ke liye ek StreamCard
                    <div className="streams-grid">
                        {liveStreams.map(stream => (
                            <StreamCard key={stream._id} stream={stream} />
                        ))}
                    </div>
                )}
            </section>

            {/* ═══ UPCOMING / SCHEDULED STREAMS SECTION ═══ */}
            {!loading && scheduledStreams.length > 0 && (
                <section className="streams-section" style={{ marginTop: '2.5rem' }}>
                    <div className="section-header">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                            <Calendar size={22} color="#3b82f6" />
                            <h2 style={{ margin: 0 }}>Upcoming Broadcasts</h2>
                        </div>
                        <Link to="/browse" className="see-all-link">Browse All →</Link>
                    </div>
                    <div className="streams-grid">
                        {scheduledStreams.map(stream => (
                            <StreamCard key={stream._id} stream={stream} />
                        ))}
                    </div>
                </section>
            )}

            {/* ═══ RECENT / PAST STREAMS SECTION ═══ */}
            {!loading && pastStreams.length > 0 && (
                <section className="streams-section" style={{ marginTop: '2.5rem' }}>
                    <div className="section-header">
                        <h2>Recent Broadcasts</h2>
                        <Link to="/videos" className="see-all-link">All Videos →</Link>
                    </div>
                    <div className="streams-grid">
                        {pastStreams.map(stream => (
                            <StreamCard key={stream._id} stream={stream} />
                        ))}
                    </div>
                </section>
            )}

        </div>
    )
}

export default HomePage
