// ─────────────────────────────────────────────────────────────────
// HomePage.jsx — MAIN LANDING PAGE
//
// 2 sections hain:
//   1. Hero Section  — welcome message + CTA buttons
//   2. Live Streams  — backend se fetch karke grid mein dikhao
//
// Public page hai — koi bhi dekh sakta hai, login zaroori nahi
// ─────────────────────────────────────────────────────────────────

import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Eye, Radio } from 'lucide-react'

// ─────────────────────────────────────────────────────────────────
// Helper: Username se consistent color generate karo (avatar ke liye)
// Same username → hamesha same color
// ─────────────────────────────────────────────────────────────────
function getRandomColor(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    const color = `#${(hash & 0x00FFFFFF).toString(16).toUpperCase().padStart(6, '0')}`;
    return color;
}

// ─────────────────────────────────────────────────────────────────
// StreamCard — Ek stream ka card component
// Props: stream object (backend se aaya data)
// ─────────────────────────────────────────────────────────────────
function StreamCard({ stream }) {
    const streamerUsername = stream.streamer?.username || 'Unknown'
    // ?. → optional chaining: agar streamer null ho toh crash nahi hoga

    const color = getRandomColor(streamerUsername)

    return (
        // Link → click pe /stream/:id pe jaata hai
        // stream._id → MongoDB ka unique ID
        <Link to={`/stream/${stream._id}`} className="stream-card" style={{ textDecoration: 'none' }}>

            {/* Thumbnail — gradient background with streamer's color */}
            <div className="stream-thumbnail" style={{ background: `linear-gradient(135deg, ${color}55, ${color}22)` }}>
                {/* Avatar — username ka pehla letter */}
                <div className="stream-avatar" style={{ background: color }}>
                    {streamerUsername.charAt(0).toUpperCase()}
                </div>

                {/* LIVE badge — sirf tab dikhega jab stream.status === 'live' */}
                {stream.status === 'live' && <span className="live-badge">● LIVE</span>}

                {/* Viewer count — bottom right */}
                <span className="viewer-count">
                    <Eye size={12} style={{ marginRight: '4px' }} />
                    {(stream.viewers || 0).toLocaleString()}
                    {/* toLocaleString → 1234 ko "1,234" format mein dikhata hai */}
                </span>
            </div>

            {/* Stream Info — title, streamer name, category */}
            <div className="stream-info">
                <p className="stream-title">{stream.title || 'Untitled Stream'}</p>
                <p className="stream-streamer">{streamerUsername}</p>
                <span className="stream-category">Just Chatting</span>
                {/* Category abhi hardcoded hai — future mein stream model mein add hoga */}
            </div>
        </Link>
    )
}

// ─────────────────────────────────────────────────────────────────
// HomePage — Main Component
// ─────────────────────────────────────────────────────────────────
function HomePage() {
    const [streams, setStreams] = useState([])      // Backend se aaye streams
    const [loading, setLoading] = useState(true)    // Data load ho raha hai?

    // ── Backend se streams fetch karo (page load pe ek baar) ──────────
    useEffect(() => {
        async function fetchStreams() {
            try {
                // Public route — koi token nahi chahiye
                const res = await fetch('http://localhost:5000/api/v1/streams')
                const data = await res.json()
                if (res.ok) {
                    setStreams(data.data || [])
                    // data.data → ApiResponse wrapper ke andar actual array hota hai
                }
            } catch (err) {
                console.error("Failed to fetch streams:", err)
                // Error dikhane ki zaroorat nahi — empty state handle ho jaata hai
            } finally {
                setLoading(false) // Chahe error ho ya success — loading band karo
            }
        }
        fetchStreams()
    }, [])
    // [] → sirf ek baar run karo (mount pe)

    return (
        <div className="home-page">

            {/* ═══ HERO SECTION ═══ */}
            <section className="hero">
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
                ) : streams.length === 0 ? (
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
                        {streams.map(stream => (
                            // key prop → React ko list mein items identify karne ke liye zaroori
                            <StreamCard key={stream._id} stream={stream} />
                        ))}
                    </div>
                )}
            </section>

        </div>
    )
}

export default HomePage
