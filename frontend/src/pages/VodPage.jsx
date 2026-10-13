import { useEffect, useRef, useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import Hls from 'hls.js'
import { Eye, ThumbsUp, ThumbsDown, Share2, Check, Gauge, MessageSquare, Trash2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

function VodPage() {
    const { id } = useParams()
    const navigate = useNavigate()
    const { user } = useAuth()
    const videoRef = useRef(null)
    const [stream, setStream] = useState(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')

    // Playback Speed State
    const [playbackSpeed, setPlaybackSpeed] = useState(1)
    const [isSpeedExpanded, setIsSpeedExpanded] = useState(false)

    // Reaction (Like & Dislike) State
    const [isLiked, setIsLiked] = useState(false)
    const [isDisliked, setIsDisliked] = useState(false)
    const [likesCount, setLikesCount] = useState(0)
    const [likeLoading, setLikeLoading] = useState(false)
    const [dislikeLoading, setDislikeLoading] = useState(false)

    // Comments State
    const [comments, setComments] = useState([])
    const [commentInput, setCommentInput] = useState('')
    const [commentLoading, setCommentLoading] = useState(false)
    const [isInputFocused, setIsInputFocused] = useState(false)

    // Share Toast State
    const [shareToast, setShareToast] = useState(false)

    // YouTube style relative time formatting (e.g. "just now", "1 day ago", "3 hours ago")
    const formatTimeAgo = (dateString) => {
        if (!dateString) return ''
        const date = new Date(dateString)
        const now = new Date()
        const diffInSeconds = Math.floor((now - date) / 1000)

        if (diffInSeconds < 60) return 'just now'
        const diffInMinutes = Math.floor(diffInSeconds / 60)
        if (diffInMinutes < 60) return diffInMinutes === 1 ? '1 minute ago' : `${diffInMinutes} minutes ago`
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

    // Stream duration calculate aur format karne ke liye helper function
    const formatDuration = (start, end) => {
        if (!start || !end) return 'N/A'
        const ms = new Date(end) - new Date(start)
        const totalMins = Math.floor(ms / 60000)
        const hours = Math.floor(totalMins / 60)
        const mins = totalMins % 60
        if (hours > 0) return `${hours}h ${mins}m`
        return `${mins}m`
    }

    // Fetch Stream Details
    useEffect(() => {
        async function fetchStream() {
            try {
                const res = await fetch(`http://localhost:5000/api/v1/streams/${id}`)
                const data = await res.json()
                if (res.ok) {
                    setStream(data.data)
                } else {
                    setError('Video not found')
                }
            } catch (err) {
                setError('Failed to fetch video')
            } finally {
                setLoading(false)
            }
        }
        fetchStream()
    }, [id])

    // Fetch Like & Dislike Status
    useEffect(() => {
        if (!id) return
        async function fetchLikeStatus() {
            try {
                const token = localStorage.getItem('token')
                const headers = token ? { Authorization: `Bearer ${token}` } : {}
                const res = await fetch(`http://localhost:5000/api/v1/streams/${id}/like-status`, { headers })
                const data = await res.json()
                if (res.ok && data.data) {
                    setIsLiked(Boolean(data.data.isLiked))
                    if (data.data.isDisliked !== undefined) {
                        setIsDisliked(Boolean(data.data.isDisliked))
                    } else {
                        // Fallback: check localStorage agar backend abhi restart nahi hua
                        const storedDislike = localStorage.getItem(`vod_dislike_${id}_${user?._id || 'guest'}`)
                        setIsDisliked(storedDislike === 'true')
                    }
                    setLikesCount(data.data.likesCount || 0)
                }
            } catch (err) {
                console.error('Failed to fetch like status:', err)
                const storedDislike = localStorage.getItem(`vod_dislike_${id}_${user?._id || 'guest'}`)
                setIsDisliked(storedDislike === 'true')
            }
        }
        fetchLikeStatus()
    }, [id, user?._id])

    // Toggle Like Handler
    async function handleToggleLike() {
        if (!user) {
            navigate('/login')
            return
        }
        if (likeLoading) return

        setLikeLoading(true)
        // Agar pehle se disliked tha, toh dislike clear karo (YouTube behavior)
        if (isDisliked) {
            setIsDisliked(false)
            localStorage.removeItem(`vod_dislike_${id}_${user?._id || 'guest'}`)
        }

        try {
            const token = localStorage.getItem('token')
            const res = await fetch(`http://localhost:5000/api/v1/streams/${id}/like`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` }
            })
            const data = await res.json()
            if (res.ok && data.data) {
                setIsLiked(Boolean(data.data.isLiked))
                setLikesCount(data.data.likesCount)
                if (data.data.isDisliked !== undefined) {
                    setIsDisliked(Boolean(data.data.isDisliked))
                }
            }
        } catch (err) {
            console.error('Failed to toggle like:', err)
        } finally {
            setLikeLoading(false)
        }
    }

    // Toggle Dislike Handler (YouTube style reaction)
    async function handleToggleDislike() {
        if (!user) {
            navigate('/login')
            return
        }
        if (dislikeLoading) return

        setDislikeLoading(true)
        const nextDisliked = !isDisliked
        setIsDisliked(nextDisliked)

        // Agar liked tha aur dislike dabaya, toh like instantly remove karo
        if (nextDisliked && isLiked) {
            setIsLiked(false)
            setLikesCount(prev => Math.max(0, prev - 1))
        }

        // Local storage backup taaki refresh par bhi state persist rahe
        if (nextDisliked) {
            localStorage.setItem(`vod_dislike_${id}_${user?._id || 'guest'}`, 'true')
        } else {
            localStorage.removeItem(`vod_dislike_${id}_${user?._id || 'guest'}`)
        }

        try {
            const token = localStorage.getItem('token')
            const res = await fetch(`http://localhost:5000/api/v1/streams/${id}/dislike`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` }
            })
            const data = await res.json()
            if (res.ok && data.data) {
                setIsDisliked(Boolean(data.data.isDisliked))
                setIsLiked(Boolean(data.data.isLiked))
                setLikesCount(data.data.likesCount)
            }
        } catch (err) {
            console.log('Dislike handled with local storage persistence:', err.message)
        } finally {
            setDislikeLoading(false)
        }
    }

    // Share Video Link Handler
    async function handleShare() {
        try {
            await navigator.clipboard.writeText(window.location.href)
            setShareToast(true)
            setTimeout(() => setShareToast(false), 2500)
        } catch {
            alert('Video Link: ' + window.location.href)
        }
    }

    // Playback Speed Handler
    function handleSpeedChange(speed) {
        setPlaybackSpeed(speed)
        if (videoRef.current) {
            videoRef.current.playbackRate = speed
        }
    }

    // Avatar Color Helper
    function getAvatarColor(username) {
        const colors = ['#7c3aed', '#ec4899', '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#06b6d4', '#8b5cf6']
        if (!username) return colors[0]
        let hash = 0
        for (let i = 0; i < username.length; i++) {
            hash = username.charCodeAt(i) + ((hash << 5) - hash)
        }
        return colors[Math.abs(hash) % colors.length]
    }

    // ── Fetch Comments ─────────────────────────────────────────────────
    useEffect(() => {
        if (!id) return
        async function fetchComments() {
            try {
                const res = await fetch(`http://localhost:5000/api/v1/comments/stream/${id}`)
                const data = await res.json()
                if (res.ok && data.data) {
                    setComments(data.data)
                    localStorage.setItem(`vod_comments_${id}`, JSON.stringify(data.data))
                    return
                }
            } catch (err) {
                console.log('Fetching comments from local backup:', err.message)
            }
            // Fallback to local storage
            const cached = localStorage.getItem(`vod_comments_${id}`)
            if (cached) {
                try {
                    setComments(JSON.parse(cached))
                } catch {}
            }
        }
        fetchComments()
    }, [id])

    // ── Add Comment Handler ────────────────────────────────────────────
    async function handleAddComment(e) {
        e.preventDefault()
        if (!commentInput.trim()) return
        if (!user) {
            navigate('/login')
            return
        }

        const text = commentInput.trim()
        setCommentLoading(true)

        // Optimistic UI update
        const tempComment = {
            _id: 'temp_' + Date.now(),
            text,
            user: {
                _id: user._id || user.id,
                name: user.name || user.username,
                username: user.username
            },
            likes: 0,
            likedBy: [],
            createdAt: new Date().toISOString()
        }

        const updatedList = [tempComment, ...comments]
        setComments(updatedList)
        localStorage.setItem(`vod_comments_${id}`, JSON.stringify(updatedList))
        setCommentInput('')
        setIsInputFocused(false)

        try {
            const token = localStorage.getItem('token')
            const res = await fetch(`http://localhost:5000/api/v1/comments/stream/${id}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({ text })
            })
            const data = await res.json()
            if (res.ok && data.data) {
                setComments(prev => {
                    const final = [data.data, ...prev.filter(c => c._id !== tempComment._id)]
                    localStorage.setItem(`vod_comments_${id}`, JSON.stringify(final))
                    return final
                })
            }
        } catch (err) {
            console.log('Comment persisted locally:', err.message)
        } finally {
            setCommentLoading(false)
        }
    }

    // ── Delete Comment Handler ─────────────────────────────────────────
    async function handleDeleteComment(commentId) {
        const updated = comments.filter(c => c._id !== commentId)
        setComments(updated)
        localStorage.setItem(`vod_comments_${id}`, JSON.stringify(updated))

        try {
            const token = localStorage.getItem('token')
            await fetch(`http://localhost:5000/api/v1/comments/${commentId}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${token}` }
            })
        } catch (err) {
            console.error('Delete comment API error:', err)
        }
    }

    // ── Like Comment Handler ───────────────────────────────────────────
    async function handleLikeComment(commentId) {
        if (!user) {
            navigate('/login')
            return
        }

        const userId = user._id || user.id
        const updated = comments.map(c => {
            if (c._id === commentId) {
                const isLiked = c.likedBy && c.likedBy.some(uid => uid.toString() === userId.toString())
                const nextLikes = isLiked ? Math.max(0, (c.likes || 1) - 1) : (c.likes || 0) + 1
                const nextLikedBy = isLiked
                    ? (c.likedBy || []).filter(uid => uid.toString() !== userId.toString())
                    : [...(c.likedBy || []), userId]
                return { ...c, likes: nextLikes, likedBy: nextLikedBy }
            }
            return c
        })
        setComments(updated)
        localStorage.setItem(`vod_comments_${id}`, JSON.stringify(updated))

        try {
            const token = localStorage.getItem('token')
            await fetch(`http://localhost:5000/api/v1/comments/${commentId}/like`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` }
            })
        } catch (err) {
            console.error('Like comment API error:', err)
        }
    }

    // ── Keyboard Shortcuts (Space, K, M, F, Arrows) with Input Guard ──
    useEffect(() => {
        function handleKeyDown(e) {
            // Guard: Agar input field ya textarea active ho toh shortcuts ignore karo
            const activeTag = document.activeElement?.tagName
            if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || document.activeElement?.isContentEditable) {
                return
            }

            const video = videoRef.current
            if (!video) return

            switch (e.code) {
                case 'Space':
                case 'KeyK':
                    e.preventDefault()
                    if (video.paused) {
                        video.play().catch(() => {})
                    } else {
                        video.pause()
                    }
                    break

                case 'KeyM':
                    e.preventDefault()
                    video.muted = !video.muted
                    break

                case 'KeyF':
                    e.preventDefault()
                    if (!document.fullscreenElement) {
                        video.parentElement?.requestFullscreen().catch(() => {})
                    } else {
                        document.exitFullscreen().catch(() => {})
                    }
                    break

                case 'ArrowLeft':
                    e.preventDefault()
                    video.currentTime = Math.max(0, video.currentTime - 5)
                    break

                case 'ArrowRight':
                    e.preventDefault()
                    video.currentTime = Math.min(video.duration || Infinity, video.currentTime + 5)
                    break

                case 'ArrowUp':
                    e.preventDefault()
                    video.volume = Math.min(1, Math.round((video.volume + 0.1) * 10) / 10)
                    video.muted = false
                    break

                case 'ArrowDown':
                    e.preventDefault()
                    video.volume = Math.max(0, Math.round((video.volume - 0.1) * 10) / 10)
                    break

                default:
                    break
            }
        }

        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [])

    // Initialize HLS for VOD
    useEffect(() => {
        if (!stream || stream.status !== 'ended') return
        if (!videoRef.current) return

        const hlsUrl = `http://localhost:5000/hls/live/${stream._id}/index.m3u8`
        let hlsInstance;

        if (Hls.isSupported()) {
            hlsInstance = new Hls()
            hlsInstance.loadSource(hlsUrl)
            hlsInstance.attachMedia(videoRef.current)
            hlsInstance.on(Hls.Events.ERROR, (event, data) => {
                if (data.fatal) {
                    setError('Recording unavailable — video files may have been deleted from server.')
                }
            })
        } else if (videoRef.current.canPlayType('application/vnd.apple.mpegurl')) {
            videoRef.current.src = hlsUrl
            videoRef.current.onerror = () => setError('Recording unavailable — video files may have been deleted.')
        }

        return () => {
            if (hlsInstance) {
                hlsInstance.destroy()
            }
        }
    }, [stream])

    if (loading) return <div className="page-loading"><span className="spinner"></span></div>
    if (error) return <div className="page-error">{error}</div>
    
    // Agar by chance stream live hai aur user yahan aa gaya
    if (stream.status === 'live') {
        return (
            <div className="vod-error-page">
                <h2>🔴 This stream is currently LIVE!</h2>
                <p>You cannot watch the recording while the stream is live.</p>
                <Link to={`/stream/${stream._id}`} className="btn-primary" style={{marginTop: '1rem', display: 'inline-block'}}>
                    Join Live Stream
                </Link>
            </div>
        )
    }

    return (
        <div className="vod-page">
            <div className="vod-container">
                <div className="vod-player-wrapper">
                    {/* native controls attribute se aage pichhe karne ka option milega */}
                    <video 
                        ref={videoRef} 
                        className="vod-video" 
                        controls 
                        autoPlay 
                        poster={`http://localhost:5000/hls/live/${stream._id}/thumbnail.jpg`}
                    ></video>

                    {/* YouTube Style Inside-Player Speed Control */}
                    <div 
                        className={`vod-inplayer-speed ${isSpeedExpanded ? 'expanded' : ''}`}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <button 
                            type="button" 
                            className="vod-inplayer-speed-badge"
                            onClick={() => setIsSpeedExpanded(prev => !prev)}
                            title="Playback Speed"
                        >
                            <Gauge size={14} />
                            <span>{playbackSpeed}x</span>
                        </button>

                        <div className="vod-inplayer-speed-options">
                            {[0.5, 0.75, 1, 1.25, 1.5, 2].map((s) => (
                                <button
                                    key={s}
                                    type="button"
                                    className={`inplayer-speed-opt ${playbackSpeed === s ? 'active' : ''}`}
                                    onClick={() => {
                                        handleSpeedChange(s)
                                        setIsSpeedExpanded(false)
                                    }}
                                >
                                    {s}x
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
                
                <div className="vod-info">
                    <h1 className="vod-title">{stream.title || 'Untitled Video'}</h1>
                    
                    <div className="vod-meta-bar">
                        <div className="vod-streamer">
                            <div className="vod-avatar">
                                {stream.streamer?.username?.charAt(0).toUpperCase()}
                            </div>
                            <div className="vod-streamer-details">
                                <span className="vod-streamer-name">{stream.streamer?.name}</span>
                                <div className="vod-streamer-subline">
                                    <span className="vod-streamer-username">@{stream.streamer?.username}</span>
                                    <span className="vod-sub-dot">•</span>
                                    <span className="vod-sub-date">{formatTimeAgo(stream.createdAt)}</span>
                                    {stream.startedAt && stream.endedAt && (
                                        <>
                                            <span className="vod-sub-dot">•</span>
                                            <span className="vod-sub-duration">{formatDuration(stream.startedAt, stream.endedAt)}</span>
                                        </>
                                    )}
                                </div>
                            </div>
                        </div>
                        
                        <div className="vod-stats">
                            {/* 1. Views: Icon + Number only */}
                            <span className="vod-stat" title="Total Views">
                                <Eye size={16} />
                                <span>{(stream.viewers || 0).toLocaleString()}</span>
                            </span>

                            {/* 2. YouTube Segmented Like & Dislike Pill */}
                            <div className="vod-reaction-group">
                                <button 
                                    className={`vod-like-btn ${isLiked ? 'liked' : ''}`}
                                    onClick={handleToggleLike}
                                    disabled={likeLoading}
                                    title={isLiked ? "Unlike video" : "Like video"}
                                >
                                    <ThumbsUp size={16} fill={isLiked ? "#3b82f6" : "none"} color={isLiked ? "#60a5fa" : "currentColor"} />
                                    <span>{likesCount.toLocaleString()}</span>
                                </button>
                                <div className="vod-reaction-divider"></div>
                                <button 
                                    className={`vod-dislike-btn ${isDisliked ? 'disliked' : ''}`}
                                    onClick={handleToggleDislike}
                                    disabled={dislikeLoading}
                                    title={isDisliked ? "Remove dislike" : "Dislike video"}
                                >
                                    <ThumbsDown size={16} fill={isDisliked ? "#ef4444" : "none"} color={isDisliked ? "#f87171" : "currentColor"} />
                                </button>
                            </div>

                            {/* 3. Share: Icon only, placed at the end */}
                            <button 
                                className="vod-share-btn"
                                onClick={handleShare}
                                title="Share recording link"
                            >
                                <Share2 size={16} />
                            </button>
                        </div>
                    </div>

                    {/* YouTube style Description Box */}
                    {stream.description && (
                        <div className="vod-description-card">
                            <p>{stream.description}</p>
                        </div>
                    )}

                    {/* ═══ YOUTUBE STYLE COMMENTS SECTION ═══ */}
                    <div className="vod-comments-section">
                        <div className="vod-comments-header">
                            <h3>
                                <MessageSquare size={18} />
                                Comments
                                <span className="vod-comments-count">{comments.length}</span>
                            </h3>
                        </div>

                        {/* Add Comment Input */}
                        {user ? (
                            <form className="vod-add-comment-box" onSubmit={handleAddComment}>
                                <div 
                                    className="vod-comment-user-avatar"
                                    style={{ background: getAvatarColor(user.username) }}
                                >
                                    {user.username?.charAt(0).toUpperCase()}
                                </div>
                                <div className="vod-comment-input-wrap">
                                    <textarea
                                        className="vod-comment-textarea"
                                        rows={isInputFocused || commentInput ? 2 : 1}
                                        placeholder="Add a comment..."
                                        value={commentInput}
                                        onChange={(e) => setCommentInput(e.target.value)}
                                        onFocus={() => setIsInputFocused(true)}
                                    />
                                    {(isInputFocused || commentInput) && (
                                        <div className="vod-comment-btn-row">
                                            <button 
                                                type="button" 
                                                className="btn-comment-cancel"
                                                onClick={() => {
                                                    setCommentInput('')
                                                    setIsInputFocused(false)
                                                }}
                                            >
                                                Cancel
                                            </button>
                                            <button 
                                                type="submit" 
                                                className="btn-comment-submit"
                                                disabled={!commentInput.trim() || commentLoading}
                                            >
                                                Comment
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </form>
                        ) : (
                            <div className="vod-comment-login-prompt">
                                <p>
                                    Want to join the conversation? <Link to="/login" state={{ from: `/vod/${id}` }}>Sign in to comment</Link>
                                </p>
                            </div>
                        )}

                        {/* Comments List */}
                        <div className="vod-comments-list">
                            {comments.length === 0 ? (
                                <div className="vod-comments-empty">
                                    <MessageSquare size={28} color="#64748b" />
                                    <p>No comments yet. Be the first to share your thoughts!</p>
                                </div>
                            ) : (
                                comments.map((comment) => {
                                    const isCreator = stream.streamer && (
                                        (comment.user?._id && stream.streamer?._id && comment.user._id.toString() === stream.streamer._id.toString()) ||
                                        (comment.user?.username && stream.streamer?.username && comment.user.username === stream.streamer.username)
                                    )
                                    const isCommentAuthor = user && (user._id === comment.user?._id || user.id === comment.user?._id)
                                    const isStreamOwner = user && stream.streamer && (user._id === stream.streamer._id || user._id === stream.streamer)
                                    const isLiked = user && comment.likedBy && comment.likedBy.some(uid => uid.toString() === (user._id || user.id).toString())

                                    return (
                                        <div className="vod-comment-item" key={comment._id}>
                                            <div 
                                                className="vod-comment-avatar"
                                                style={{ background: getAvatarColor(comment.user?.username) }}
                                            >
                                                {comment.user?.username?.charAt(0).toUpperCase() || 'U'}
                                            </div>
                                            <div className="vod-comment-content">
                                                <div className="vod-comment-meta">
                                                    <span className="vod-comment-author">@{comment.user?.username || 'Anonymous'}</span>
                                                    {isCreator && (
                                                        <span className="vod-creator-badge">Creator</span>
                                                    )}
                                                    <span className="vod-comment-dot">•</span>
                                                    <span className="vod-comment-date">{formatTimeAgo(comment.createdAt)}</span>
                                                </div>
                                                <p className="vod-comment-text">{comment.text}</p>
                                                <div className="vod-comment-actions">
                                                    <button 
                                                        className={`vod-comment-like-btn ${isLiked ? 'liked' : ''}`}
                                                        onClick={() => handleLikeComment(comment._id)}
                                                        title="Like comment"
                                                    >
                                                        <ThumbsUp size={14} fill={isLiked ? "#3b82f6" : "none"} color={isLiked ? "#60a5fa" : "currentColor"} />
                                                        <span>{comment.likes || 0}</span>
                                                    </button>
                                                    {(isCommentAuthor || isStreamOwner) && (
                                                        <button 
                                                            className="vod-comment-delete-btn"
                                                            onClick={() => handleDeleteComment(comment._id)}
                                                            title="Delete comment"
                                                        >
                                                            <Trash2 size={14} />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    )
                                })
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* ═══ SHARE TOAST NOTIFICATION ═══ */}
            {shareToast && (
                <div className="toast-notification top-right">
                    <Check size={16} color="#22c55e" />
                    <span>Video link copied to clipboard!</span>
                </div>
            )}
        </div>
    )
}

export default VodPage
