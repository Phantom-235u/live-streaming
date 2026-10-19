import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, X, Radio, User, Film, Eye, ArrowRight, Loader2 } from 'lucide-react'
import { API_BASE_URL } from '../config/api'

function getRandomColor(str) {
    let hash = 0
    for (let i = 0; i < (str || '').length; i++) {
        hash = str.charCodeAt(i) + ((hash << 5) - hash)
    }
    const hue = Math.abs(hash) % 360
    return `hsl(${hue}, 65%, 60%)`
}

function NavbarSearch() {
    const [query, setQuery] = useState('')
    const [results, setResults] = useState(null)
    const [loading, setLoading] = useState(false)
    const [isOpen, setIsOpen] = useState(false)
    const searchRef = useRef(null)
    const inputRef = useRef(null)
    const navigate = useNavigate()

    // ── Keyboard shortcut: '/' to focus search ────────────────────────
    useEffect(() => {
        function handleGlobalKeyDown(e) {
            if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
                e.preventDefault()
                inputRef.current?.focus()
            }
            if (e.key === 'Escape') {
                setIsOpen(false)
                inputRef.current?.blur()
            }
        }
        window.addEventListener('keydown', handleGlobalKeyDown)
        return () => window.removeEventListener('keydown', handleGlobalKeyDown)
    }, [])

    // ── Click outside to close dropdown ───────────────────────────────
    useEffect(() => {
        function handleClickOutside(e) {
            if (searchRef.current && !searchRef.current.contains(e.target)) {
                setIsOpen(false)
            }
        }
        document.addEventListener('mousedown', handleClickOutside)
        return () => document.removeEventListener('mousedown', handleClickOutside)
    }, [])

    // ── Debounced Search API Call ─────────────────────────────────────
    useEffect(() => {
        if (!query.trim()) {
            setResults(null)
            setLoading(false)
            return
        }

        const timer = setTimeout(async () => {
            try {
                setLoading(true)
                const res = await fetch(`${API_BASE_URL}/api/v1/streams/search?q=${encodeURIComponent(query.trim())}`)
                const data = await res.json()
                if (res.ok && data.data) {
                    setResults(data.data)
                    setIsOpen(true)
                }
            } catch (err) {
                console.error('Search error:', err)
            } finally {
                setLoading(false)
            }
        }, 250)

        return () => clearTimeout(timer)
    }, [query])

    function handleSubmit(e) {
        e.preventDefault()
        if (!query.trim()) return
        setIsOpen(false)
        navigate(`/browse?q=${encodeURIComponent(query.trim())}`)
    }

    function handleNavigate(url) {
        setIsOpen(false)
        setQuery('')
        navigate(url)
    }

    const hasResults = results && (
        (results.streams && results.streams.length > 0) ||
        (results.channels && results.channels.length > 0) ||
        (results.videos && results.videos.length > 0)
    )

    return (
        <div className="navbar-search-container" ref={searchRef}>
            <form className="navbar-search-bar" onSubmit={handleSubmit}>
                <Search size={16} className="search-icon" />
                <input
                    ref={inputRef}
                    type="text"
                    placeholder="Search streams, creators, games... (Press /)"
                    value={query}
                    onChange={(e) => {
                        setQuery(e.target.value)
                        if (e.target.value.trim()) setIsOpen(true)
                    }}
                    onFocus={() => {
                        if (query.trim()) setIsOpen(true)
                    }}
                />
                {loading && <Loader2 size={15} className="search-spinner" />}
                {query && !loading && (
                    <button 
                        type="button" 
                        className="btn-search-clear"
                        onClick={() => {
                            setQuery('')
                            setResults(null)
                            setIsOpen(false)
                            inputRef.current?.focus()
                        }}
                    >
                        <X size={14} />
                    </button>
                )}
            </form>

            {/* Live Dropdown Results Panel */}
            {isOpen && query.trim().length > 0 && (
                <div className="search-dropdown-panel">
                    {!hasResults && !loading ? (
                        <div className="search-no-results">
                            <p>No results found for "<strong>{query}</strong>"</p>
                            <span className="search-hint">Try searching for a creator name, game, or stream title.</span>
                        </div>
                    ) : (
                        <div className="search-results-content">
                            {/* ── 1. Live & Scheduled Streams ── */}
                            {results?.streams && results.streams.length > 0 && (
                                <div className="search-section">
                                    <div className="search-section-header">
                                        <Radio size={13} color="#ef4444" />
                                        <span>Live & Upcoming Streams</span>
                                    </div>
                                    <div className="search-section-list">
                                        {results.streams.map(stream => {
                                            const isLive = stream.status === 'live'
                                            return (
                                                <div 
                                                    key={stream._id}
                                                    className="search-result-item"
                                                    onClick={() => handleNavigate(`/stream/${stream._id}`)}
                                                >
                                                    <div className="search-result-badge-col">
                                                        {isLive ? (
                                                            <span className="search-live-pill">
                                                                <span className="search-live-dot"></span> LIVE
                                                            </span>
                                                        ) : (
                                                            <span className="search-scheduled-pill">UPCOMING</span>
                                                        )}
                                                    </div>

                                                    <div className="search-result-info">
                                                        <span className="search-result-title">{stream.title}</span>
                                                        <div className="search-result-sub">
                                                            <span className="search-streamer-name">{stream.streamer?.name || stream.streamer?.username}</span>
                                                            <span className="search-dot">•</span>
                                                            <span className="search-category">{stream.category || 'Just Chatting'}</span>
                                                        </div>
                                                    </div>

                                                    {isLive && stream.viewers !== undefined && (
                                                        <div className="search-viewers-count">
                                                            <Eye size={12} />
                                                            <span>{stream.viewers.toLocaleString()}</span>
                                                        </div>
                                                    )}
                                                </div>
                                            )
                                        })}
                                    </div>
                                </div>
                            )}

                            {/* ── 2. Channels / Creators ── */}
                            {results?.channels && results.channels.length > 0 && (
                                <div className="search-section">
                                    <div className="search-section-header">
                                        <User size={13} color="#a855f7" />
                                        <span>Creators & Channels</span>
                                    </div>
                                    <div className="search-section-list">
                                        {results.channels.map(channel => {
                                            const avatarColor = getRandomColor(channel.username)
                                            return (
                                                <div 
                                                    key={channel._id}
                                                    className="search-result-item channel-item"
                                                    onClick={() => handleNavigate(`/channel/${channel.username}`)}
                                                >
                                                    <div className="search-channel-avatar" style={{ background: avatarColor }}>
                                                        {channel.username.charAt(0).toUpperCase()}
                                                    </div>
                                                    <div className="search-result-info">
                                                        <span className="search-result-title">{channel.name || channel.username}</span>
                                                        <span className="search-channel-handle">@{channel.username}</span>
                                                    </div>
                                                    <div className="search-followers-tag">
                                                        <span>{channel.followersCount} followers</span>
                                                    </div>
                                                </div>
                                            )
                                        })}
                                    </div>
                                </div>
                            )}

                            {/* ── 3. Recorded Videos / VODs ── */}
                            {results?.videos && results.videos.length > 0 && (
                                <div className="search-section">
                                    <div className="search-section-header">
                                        <Film size={13} color="#3b82f6" />
                                        <span>Past Broadcasts & Videos</span>
                                    </div>
                                    <div className="search-section-list">
                                        {results.videos.map(video => (
                                            <div 
                                                key={video._id}
                                                className="search-result-item"
                                                onClick={() => handleNavigate(`/video/${video._id}`)}
                                            >
                                                <div className="search-vod-icon">
                                                    <Film size={15} />
                                                </div>
                                                <div className="search-result-info">
                                                    <span className="search-result-title">{video.title}</span>
                                                    <div className="search-result-sub">
                                                        <span className="search-streamer-name">{video.streamer?.name || video.streamer?.username}</span>
                                                        <span className="search-dot">•</span>
                                                        <span className="search-category">{video.category}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* View All Footer */}
                            <div 
                                className="search-dropdown-footer"
                                onClick={handleSubmit}
                            >
                                <span>See all results for "<strong>{query}</strong>"</span>
                                <ArrowRight size={14} />
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}

export default NavbarSearch
