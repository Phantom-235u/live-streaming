// ─────────────────────────────────────────────────────────────────
// BrowsePage.jsx — BROWSE & DISCOVER STREAMS
//
// Yeh page live streams aur content ko explore karne ke liye hai:
//   1. Real-time search (by stream title ya streamer username)
//   2. Status filter ("Live Now" vs "All Streams")
//   3. Category pills (All, Gaming, Coding, Music, Just Chatting)
//   4. Sorting (Most Viewers vs Newest)
// ─────────────────────────────────────────────────────────────────

import { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Compass, Search, Eye, Radio, Sparkles, Filter } from 'lucide-react'
import { API_BASE_URL, HLS_BASE_URL } from '../config/api'

// Avatar ke liye dynamic consistent color
function getRandomColor(str) {
    let hash = 0
    for (let i = 0; i < str.length; i++) {
        hash = str.charCodeAt(i) + ((hash << 5) - hash)
    }
    const hue = Math.abs(hash) % 360
    return `hsl(${hue}, 65%, 60%)`
}

// Relative time format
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

const CATEGORIES = ['All', 'Gaming', 'Coding', 'Music', 'Just Chatting', 'Education']

function BrowsePage() {
    const [streams, setStreams] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')

    // Filters State
    const [searchQuery, setSearchQuery] = useState('')
    const [statusFilter, setStatusFilter] = useState('all') // Default 'all' taaki stream ended ho ya live, search mein sab mile
    const [selectedCategory, setSelectedCategory] = useState('All')
    const [sortBy, setSortBy] = useState('viewers') // 'viewers' ya 'newest'

    // Backend se streams fetch karo (with auto-sync & tab focus refresh)
    useEffect(() => {
        async function fetchStreams() {
            try {
                // Saari streams fetch karte hain taaki client-side smooth filtering ho sake
                const res = await fetch(`${API_BASE_URL}/api/v1/streams`, { cache: 'no-store' })
                const data = await res.json()
                if (res.ok) {
                    const streamsList = Array.isArray(data.data) ? data.data : (data.data?.streams || [])
                    setStreams(streamsList)
                } else {
                    setError('Failed to load streams')
                }
            } catch (err) {
                console.error('Error fetching streams for browse:', err)
                setError('Could not connect to server')
            } finally {
                setLoading(false)
            }
        }

        fetchStreams()

        // 1. Tab Focus: Jab bhi user is tab par switch kare, turant fresh data lo
        const handleFocus = () => fetchStreams()
        window.addEventListener('focus', handleFocus)

        // 2. Polling: Har 8 seconds mein auto-refresh taaki live/ended/deleted streams sync rahein
        const intervalId = setInterval(fetchStreams, 8000)

        return () => {
            window.removeEventListener('focus', handleFocus)
            clearInterval(intervalId)
        }
    }, [])

    // Filter & Sort Logic
    const filteredStreams = useMemo(() => {
        return streams
            .filter((stream) => {
                // 1. Search Query Filter (Title, Streamer Username, ya Streamer Name)
                if (searchQuery.trim()) {
                    const q = searchQuery.toLowerCase().trim()
                    const titleMatch = stream.title?.toLowerCase().includes(q)
                    const usernameMatch = stream.streamer?.username?.toLowerCase().includes(q)
                    const nameMatch = stream.streamer?.name?.toLowerCase().includes(q)
                    if (!titleMatch && !usernameMatch && !nameMatch) return false
                }

                // 1. Status Filter
                if (statusFilter === 'live' && stream.status !== 'live') {
                    return false
                }
                if (statusFilter === 'scheduled' && stream.status !== 'scheduled') {
                    return false
                }

                // 3. Category Filter
                if (selectedCategory !== 'All') {
                    const streamCat = stream.category?.toLowerCase() || ''
                    const selected = selectedCategory.toLowerCase()
                    const titleContains = stream.title?.toLowerCase().includes(selected)
                    if (streamCat !== selected && !titleContains) {
                        return false
                    }
                }

                return true
            })
            .sort((a, b) => {
                // Live streams sabse upar, fir Scheduled, fir Ended
                if (a.status === 'live' && b.status !== 'live') return -1
                if (b.status === 'live' && a.status !== 'live') return 1
                if (a.status === 'scheduled' && b.status === 'ended') return -1
                if (b.status === 'scheduled' && a.status === 'ended') return 1

                if (sortBy === 'viewers') {
                    return Math.max(0, b.viewers || 0) - Math.max(0, a.viewers || 0)
                }
                if (sortBy === 'newest') {
                    return new Date(b.createdAt) - new Date(a.createdAt)
                }
                return 0
            })
    }, [streams, statusFilter, searchQuery, selectedCategory, sortBy])

    // Loading State
    if (loading) {
        return (
            <div className="page-loading">
                <span className="spinner"></span>
            </div>
        )
    }

    return (
        <div className="browse-page">
            {/* Header: Title + Search Bar */}
            <div className="browse-header">
                <div className="browse-title-row">
                    <h1>
                        <Compass size={28} color="#a855f7" />
                        Browse Streams
                    </h1>

                    {/* Search Input Box */}
                    <div className="browse-search-wrapper">
                        <Search size={18} className="browse-search-icon" />
                        <input
                            type="text"
                            placeholder="Search streams or creators..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </div>
                </div>

                {/* Controls Row: Category Pills + Status Toggle + Sort */}
                <div className="browse-controls-row">
                    {/* Category Filter Pills */}
                    <div className="browse-categories">
                        {CATEGORIES.map((cat) => (
                            <button
                                key={cat}
                                className={`category-pill ${selectedCategory === cat ? 'active' : ''}`}
                                onClick={() => setSelectedCategory(cat)}
                            >
                                {cat}
                            </button>
                        ))}
                    </div>

                    {/* Right-side Controls: Live/All Toggle & Sort Dropdown */}
                    <div className="browse-filters-right">
                        {/* Status Toggle Button */}
                        <div className="browse-status-toggle">
                            <button
                                className={`status-btn ${statusFilter === 'all' ? 'active' : ''}`}
                                onClick={() => setStatusFilter('all')}
                            >
                                All Streams
                            </button>
                            <button
                                className={`status-btn ${statusFilter === 'live' ? 'active' : ''}`}
                                onClick={() => setStatusFilter('live')}
                            >
                                ● Live Now
                            </button>
                            <button
                                className={`status-btn ${statusFilter === 'scheduled' ? 'active' : ''}`}
                                onClick={() => setStatusFilter('scheduled')}
                            >
                                📅 Scheduled
                            </button>
                        </div>

                        {/* Sort Selector */}
                        <select
                            className="browse-select"
                            value={sortBy}
                            onChange={(e) => setSortBy(e.target.value)}
                        >
                            <option value="viewers">Trending (Viewers)</option>
                            <option value="newest">Recently Started</option>
                        </select>
                    </div>
                </div>
            </div>

            {/* Error Message */}
            {error && (
                <div style={{ textAlign: 'center', padding: '3rem', color: '#ef4444' }}>
                    <p>{error}</p>
                </div>
            )}

            {/* Streams Grid Section */}
            {!error && (
                <div className="streams-section" style={{ padding: 0 }}>
                    {filteredStreams.length === 0 ? (
                        // Empty State — jab filters ke mutabiq koi stream na mile
                        <div style={{ textAlign: 'center', padding: '4rem 2rem', color: '#888' }}>
                            <Filter size={48} style={{ opacity: 0.3, marginBottom: '1rem' }} />
                            <h3 style={{ color: '#ddd', marginBottom: '0.5rem' }}>No streams found</h3>
                            <p style={{ marginBottom: '1.5rem', color: '#777' }}>
                                {statusFilter === 'live'
                                    ? 'No live streams are currently broadcasting. Select "All Streams" to view past recordings.'
                                    : 'No streams match your search or filter criteria.'}
                            </p>
                            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
                                {statusFilter === 'live' && (
                                    <button
                                        className="btn-primary"
                                        onClick={() => setStatusFilter('all')}
                                        style={{ display: 'inline-flex', padding: '8px 18px', fontSize: '0.9rem' }}
                                    >
                                        Show All Streams
                                    </button>
                                )}
                                {(searchQuery || selectedCategory !== 'All' || statusFilter !== 'all') && (
                                    <button
                                        className="btn-secondary"
                                        onClick={() => {
                                            setSearchQuery('')
                                            setSelectedCategory('All')
                                            setStatusFilter('all')
                                        }}
                                        style={{ display: 'inline-flex', padding: '8px 18px', fontSize: '0.9rem' }}
                                    >
                                        Reset Filters
                                    </button>
                                )}
                            </div>
                        </div>
                    ) : (
                        // Grid of Stream Cards
                        <div className="streams-grid">
                            {filteredStreams.map((stream) => {
                                const streamerUsername = stream.streamer?.username || 'Unknown'
                                const color = getRandomColor(streamerUsername)
                                const isLive = stream.status === 'live'
                                const isScheduled = stream.status === 'scheduled'
                                const targetUrl = (isLive || isScheduled) ? `/stream/${stream._id}` : `/video/${stream._id}`

                                return (
                                    <Link
                                        key={stream._id}
                                        to={targetUrl}
                                        state={{ from: 'browse', fromLabel: 'Browse' }}
                                        className="stream-card"
                                        style={{ textDecoration: 'none' }}
                                    >
                                        {/* Thumbnail Container */}
                                        <div className="stream-thumbnail">
                                            <img
                                                src={`${HLS_BASE_URL}/${stream._id}/thumbnail.jpg`}
                                                alt={stream.title || 'Stream Thumbnail'}
                                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                                onError={(e) => {
                                                    e.target.src = `https://picsum.photos/seed/${stream._id}/320/180`
                                                }}
                                            />

                                            {/* Badge: Live, Scheduled, ya Time Ago */}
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

                                            {/* Viewer Count / Scheduled Date */}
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

                                        {/* Stream Info (Avatar + Details) */}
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
                                                    {stream.title || 'Untitled Stream'}
                                                </p>
                                                <p
                                                    className="stream-streamer"
                                                    style={{ margin: 0, fontSize: '0.82rem', color: '#aaa' }}
                                                >
                                                    @{streamerUsername}
                                                </p>
                                            </div>
                                        </div>
                                    </Link>
                                )
                            })}
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}

export default BrowsePage
