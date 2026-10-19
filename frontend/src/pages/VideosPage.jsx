// ─────────────────────────────────────────────────────────────────
// VideosPage.jsx — VOD (Video on Demand) Library Page
// 
// Yeh page saari ended/recorded streams ko fetch karke grid format
// mein dikhata hai. User kisi bhi card pe click karke /video/:id
// par recording play kar sakta hai.
// ─────────────────────────────────────────────────────────────────

import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Film, Eye, Clock, Radio } from 'lucide-react'
import { API_BASE_URL, HLS_BASE_URL } from '../config/api'

// Avatar ke liye dynamic consistent color generator
function getRandomColor(str) {
    let hash = 0
    for (let i = 0; i < str.length; i++) {
        hash = str.charCodeAt(i) + ((hash << 5) - hash)
    }
    const hue = Math.abs(hash) % 360
    return `hsl(${hue}, 65%, 60%)`
}

function VideosPage() {
    const [videos, setVideos] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')

    // Stream duration calculate aur format karne ka helper
    const formatDuration = (start, end) => {
        if (!start || !end) return ''
        const ms = new Date(end) - new Date(start)
        const totalMins = Math.floor(ms / 60000)
        const hrs = Math.floor(totalMins / 60)
        const mins = totalMins % 60
        return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`
    }

    // Date ko relative format ("Today", "1 day ago", "6 days ago") mein convert karne ka helper
    const timeAgo = (date) => {
        if (!date) return ''
        const diff = Date.now() - new Date(date)
        const days = Math.floor(diff / 86400000)
        if (days === 0) return 'Today'
        if (days === 1) return '1 day ago'
        return `${days} days ago`
    }

    // Backend se saari ended streams fetch karo
    useEffect(() => {
        async function fetchVideos() {
            try {
                const res = await fetch(`${API_BASE_URL}/api/v1/streams?status=ended`, { cache: 'no-store' })
                const data = await res.json()
                if (res.ok) {
                    const list = Array.isArray(data.data) ? data.data : (data.data?.streams || [])
                    setVideos(list)
                } else {
                    setError('Failed to load video library')
                }
            } catch (err) {
                console.error('Error fetching videos:', err)
                setError('Could not connect to server')
            } finally {
                setLoading(false)
            }
        }

        fetchVideos()

        // Tab Focus & Polling: Jab bhi user wapas aaye ya background mein updates aayein
        const handleFocus = () => fetchVideos()
        window.addEventListener('focus', handleFocus)
        const intervalId = setInterval(fetchVideos, 10000)

        return () => {
            window.removeEventListener('focus', handleFocus)
            clearInterval(intervalId)
        }
    }, [])

    // Loading State — Spinner dikhao
    if (loading) {
        return (
            <div className="page-loading">
                <span className="spinner"></span>
            </div>
        )
    }

    return (
        <div className="videos-page">
            {/* Page Header — Film Icon + Title */}
            <div style={{ padding: '2rem 2rem 0' }}>
                <h1 style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '1.8rem', fontWeight: 700, margin: 0 }}>
                    <Film size={32} color="#a855f7" />
                    Video Library
                </h1>
                <p style={{ color: '#888', marginTop: '6px', fontSize: '0.95rem' }}>
                    Watch past stream recordings and broadcasts
                </p>
            </div>

            {/* Error Message agar fetch fail hua */}
            {error && (
                <div style={{ textAlign: 'center', padding: '3rem 2rem', color: '#ef4444' }}>
                    <p>{error}</p>
                </div>
            )}

            {/* Videos Grid Section */}
            {!error && (
                <section className="streams-section">
                    {videos.length === 0 ? (
                        // Empty State — Jab koi recording available na ho
                        <div style={{ textAlign: 'center', padding: '4rem 2rem', color: '#888' }}>
                            <Film size={48} style={{ opacity: 0.3, marginBottom: '1rem' }} />
                            <h3 style={{ color: '#ddd', marginBottom: '0.5rem' }}>No recordings yet</h3>
                            <p style={{ marginBottom: '1.5rem', color: '#777' }}>
                                Stream recordings will automatically appear here once broadcasts conclude.
                            </p>
                            <Link to="/go-live" className="btn-primary" style={{ display: 'inline-flex', padding: '10px 20px' }}>
                                <Radio size={16} /> Go Live Now
                            </Link>
                        </div>
                    ) : (
                        // Grid of VOD cards
                        <div className="streams-grid">
                            {videos.map((stream) => {
                                const streamerUsername = stream.streamer?.username || 'Unknown'
                                const color = getRandomColor(streamerUsername)
                                const duration = formatDuration(stream.startedAt, stream.endedAt)

                                return (
                                    <Link 
                                        key={stream._id} 
                                        to={`/video/${stream._id}`} 
                                        state={{ from: 'videos', fromLabel: 'Videos' }}
                                        className="stream-card" 
                                        style={{ textDecoration: 'none' }}
                                    >
                                        {/* Thumbnail Container */}
                                        <div className="stream-thumbnail">
                                            <img 
                                                src={`${HLS_BASE_URL}/${stream._id}/thumbnail.jpg`} 
                                                alt={stream.title || 'Video Recording'} 
                                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                                onError={(e) => {
                                                    // Agar real FFmpeg thumbnail na mile toh fallback picsum seed image
                                                    e.target.src = `https://picsum.photos/seed/${stream._id}/320/180`
                                                }}
                                            />

                                            {/* Date / Time Ago Badge (Top Left) */}
                                            {stream.createdAt && (
                                                <span className="time-ago-badge">
                                                    {timeAgo(stream.createdAt)}
                                                </span>
                                            )}

                                            {/* Duration Badge (Bottom Right) agar duration calculate ho sake */}
                                            {duration && (
                                                <span 
                                                    style={{
                                                        position: 'absolute',
                                                        bottom: '10px',
                                                        right: '10px',
                                                        background: 'rgba(0, 0, 0, 0.85)',
                                                        color: '#fff',
                                                        fontSize: '0.75rem',
                                                        fontWeight: 600,
                                                        padding: '3px 8px',
                                                        borderRadius: '4px',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: '4px'
                                                    }}
                                                >
                                                    <Clock size={12} />
                                                    {duration}
                                                </span>
                                            )}

                                            {/* Views Count Badge (Bottom Left) */}
                                            <span className="viewer-count">
                                                <Eye size={12} style={{ marginRight: '4px' }} />
                                                {(Math.max(0, stream.viewers || 0)).toLocaleString()}
                                            </span>
                                        </div>

                                        {/* Stream Info (Avatar + Title + Streamer Name) */}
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
                                                <p 
                                                    className="stream-title" 
                                                    style={{ 
                                                        margin: '0 0 4px 0', 
                                                        fontSize: '0.95rem', 
                                                        whiteSpace: 'nowrap', 
                                                        overflow: 'hidden', 
                                                        textOverflow: 'ellipsis' 
                                                    }}
                                                >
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
                    )}
                </section>
            )}
        </div>
    )
}

export default VideosPage
