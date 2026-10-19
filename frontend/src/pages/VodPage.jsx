import { useEffect, useRef, useState } from 'react'
import { useParams, Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom'
import Hls from 'hls.js'
import { Eye, ThumbsUp, ThumbsDown, Share2, Check, Gauge, MessageSquare, Trash2, Play, Pause, Volume2, VolumeX, Maximize, PictureInPicture2, Settings, ChevronRight, ArrowLeft } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { usePlayer } from '../context/PlayerContext'
import { API_BASE_URL, HLS_BASE_URL } from '../config/api'

function VodPage() {
    const { id } = useParams()
    const navigate = useNavigate()
    const location = useLocation()
    const [searchParams] = useSearchParams()
    const resumeTime = location.state?.resumeTime || (searchParams.get('t') ? Number(searchParams.get('t')) : 0)
    const currentTimeRef = useRef(resumeTime || 0)
    const { user } = useAuth()
    const { openMiniplayer, closeMiniplayer } = usePlayer()

    const fromSource = location.state?.from
    const fromLabel = location.state?.fromLabel || 
        (fromSource === 'videos' ? 'Videos' :
         fromSource === 'browse' ? 'Browse' :
         fromSource === 'home' ? 'Home' :
         'Home')

    function handleGoBack() {
        if (fromSource === 'videos') {
            navigate('/videos')
        } else if (fromSource === 'browse') {
            navigate('/browse')
        } else if (fromSource === 'home') {
            navigate('/')
        } else if (window.history.state && window.history.state.idx > 0) {
            navigate(-1)
        } else {
            navigate('/')
        }
    }

    const videoRef = useRef(null)
    const [stream, setStream] = useState(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')

    // Custom Player Controls States
    const [isPlaying, setIsPlaying] = useState(true)
    const [isMuted, setIsMuted] = useState(false)
    const [volume, setVolume] = useState(1)
    const [currentTime, setCurrentTime] = useState(0)
    const [duration, setDuration] = useState(0)
    const [bufferedEnd, setBufferedEnd] = useState(0)
    const [showControls, setShowControls] = useState(true)
    const [isPip, setIsPip] = useState(false)
    const playerWrapperRef = useRef(null)
    const timelineRef = useRef(null)
    const controlsTimerRef = useRef(null)
    const hlsRef = useRef(null)

    // Quality & Settings Menu States
    const [showSettings, setShowSettings] = useState(false)
    const [settingsTab, setSettingsTab] = useState('main') // 'main' | 'quality' | 'speed'
    const [qualityLevels, setQualityLevels] = useState([])
    const [selectedQuality, setSelectedQuality] = useState('auto')
    const [currentLevelIndex, setCurrentLevelIndex] = useState(-1)
    const settingsMenuRef = useRef(null)

    // Playback Speed State
    const [playbackSpeed, setPlaybackSpeed] = useState(1)

    // Refs for safe background unmount transfer to floating miniplayer
    const isPlayingRef = useRef(isPlaying)
    const streamRef = useRef(stream)

    useEffect(() => {
        isPlayingRef.current = isPlaying
    }, [isPlaying])

    useEffect(() => {
        streamRef.current = stream
    }, [stream])

    // Mount pe miniplayer close karo (kyunki main player open hai)
    // Aur unmount pe agar VOD playing thi, toh background miniplayer dock karo!
    useEffect(() => {
        closeMiniplayer()
        return () => {
            // Cleanly close any native PiP window so it never stays frozen on screen
            if (document.pictureInPictureElement) {
                document.exitPictureInPicture().catch(() => {})
            }
            if (isPlayingRef.current && streamRef.current?.status === 'ended') {
                const currentPos = currentTimeRef.current || videoRef.current?.currentTime || 0
                openMiniplayer({
                    id,
                    title: streamRef.current?.title || 'Video Recording',
                    streamer: streamRef.current?.streamer?.username || streamRef.current?.streamer?.name || 'Creator',
                    type: 'vod',
                    currentTime: currentPos
                })
            }
        }
    }, [id])

    // MediaSession API setup for Native PiP & OS Media Controls
    useEffect(() => {
        if (!('mediaSession' in navigator) || !stream) return

        const channel = stream.streamer?.username || stream.streamer?.name || 'Creator'
        navigator.mediaSession.metadata = new MediaMetadata({
            title: stream.title || 'Video Recording',
            artist: channel,
            artwork: [
                {
                    src: `${HLS_BASE_URL}/${id}/thumbnail.jpg`,
                    sizes: '512x512',
                    type: 'image/jpeg'
                }
            ]
        })

        navigator.mediaSession.setActionHandler('play', () => {
            if (videoRef.current) {
                videoRef.current.play().then(() => setIsPlaying(true)).catch(() => {})
            }
        })

        navigator.mediaSession.setActionHandler('pause', () => {
            if (videoRef.current) {
                videoRef.current.pause()
                setIsPlaying(false)
            }
        })

        return () => {
            try {
                navigator.mediaSession.setActionHandler('play', null)
                navigator.mediaSession.setActionHandler('pause', null)
            } catch (e) {}
        }
    }, [stream, id])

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
                const res = await fetch(`${API_BASE_URL}/api/v1/streams/${id}`)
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
                const res = await fetch(`${API_BASE_URL}/api/v1/streams/${id}/like-status`, { headers })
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
            const res = await fetch(`${API_BASE_URL}/api/v1/streams/${id}/like`, {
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
            const res = await fetch(`${API_BASE_URL}/api/v1/streams/${id}/dislike`, {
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
                const res = await fetch(`${API_BASE_URL}/api/v1/comments/stream/${id}`)
                const data = await res.json()
                if (res.ok && data.data) {
                    const commentsList = Array.isArray(data.data) ? data.data : (data.data?.comments || [])
                    setComments(commentsList)
                    localStorage.setItem(`vod_comments_${id}`, JSON.stringify(commentsList))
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
            const res = await fetch(`${API_BASE_URL}/api/v1/comments/stream/${id}`, {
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
            await fetch(`${API_BASE_URL}/api/v1/comments/${commentId}`, {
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
            await fetch(`${API_BASE_URL}/api/v1/comments/${commentId}/like`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` }
            })
        } catch (err) {
            console.error('Like comment API error:', err)
        }
    }

    // ── Player Controls & Handlers ─────────────────────────────────────
    function handlePlayerMouseMove() {
        setShowControls(true)
        if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current)
        controlsTimerRef.current = setTimeout(() => {
            if (!showSettings) {
                setShowControls(false)
            }
        }, 3500)
    }

    function togglePlay() {
        const video = videoRef.current
        if (!video) return
        if (video.paused) {
            video.play().then(() => setIsPlaying(true)).catch(() => {})
        } else {
            video.pause()
            setIsPlaying(false)
        }
    }

    function toggleMute() {
        const video = videoRef.current
        if (!video) return
        const nextMuted = !isMuted
        video.muted = nextMuted
        setIsMuted(nextMuted)
        if (nextMuted) {
            video.volume = 0
        } else {
            video.volume = volume || 1
        }
    }

    function handleVolumeChange(e) {
        const val = parseFloat(e.target.value)
        setVolume(val)
        const video = videoRef.current
        if (!video) return
        video.volume = val
        if (val === 0) {
            video.muted = true
            setIsMuted(true)
        } else {
            video.muted = false
            setIsMuted(false)
        }
    }

    function handleSeek(e) {
        if (!timelineRef.current || !videoRef.current || !duration) return
        const rect = timelineRef.current.getBoundingClientRect()
        const clickX = Math.max(0, Math.min(e.clientX - rect.left, rect.width))
        const pct = clickX / rect.width
        const targetTime = pct * duration
        videoRef.current.currentTime = targetTime
        setCurrentTime(targetTime)
    }

    function handleSelectQuality(levelIndex) {
        if (!hlsRef.current) return
        if (levelIndex === -1) {
            hlsRef.current.currentLevel = -1
            setSelectedQuality('auto')
        } else {
            hlsRef.current.currentLevel = levelIndex
            setSelectedQuality(String(levelIndex))
        }
        setShowSettings(false)
        setSettingsTab('main')
    }

    function handleSpeedChange(speed) {
        if (videoRef.current) {
            videoRef.current.playbackRate = speed
        }
        setPlaybackSpeed(speed)
        setShowSettings(false)
        setSettingsTab('main')
    }

    // ── Miniplayer Handler (YouTube/Twitch Docking) ───────────────────
    function handleToggleMiniplayer() {
        if (document.pictureInPictureElement) {
            document.exitPictureInPicture().catch(() => {})
        }
        const currentPos = currentTimeRef.current || videoRef.current?.currentTime || 0
        openMiniplayer({
            id,
            title: stream?.title || 'Video Recording',
            streamer: stream?.streamer?.username || stream?.streamer?.name || 'Creator',
            type: 'vod',
            currentTime: currentPos
        })
        navigate('/')
    }

    function toggleFullscreen() {
        const wrapper = playerWrapperRef.current
        if (!wrapper) return
        if (!document.fullscreenElement) {
            wrapper.requestFullscreen().catch(() => {})
        } else {
            document.exitFullscreen().catch(() => {})
        }
    }

    const formatPlayerTime = (sec) => {
        if (!sec || isNaN(sec)) return '0:00'
        const h = Math.floor(sec / 3600)
        const m = Math.floor((sec % 3600) / 60)
        const s = Math.floor(sec % 60)
        if (h > 0) {
            return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
        }
        return `${m}:${String(s).padStart(2, '0')}`
    }

    const getQualityLabel = () => {
        if (selectedQuality === 'auto') {
            if (qualityLevels.length > 0 && currentLevelIndex >= 0) {
                return `Auto (${qualityLevels[currentLevelIndex]?.height}p)`
            }
            return 'Auto'
        }
        const lvl = qualityLevels[Number(selectedQuality)]
        return lvl ? `${lvl.height}p` : 'Auto'
    }

    // Settings Menu Outside Click Listener
    useEffect(() => {
        function handleClickOutsideSettings(e) {
            if (settingsMenuRef.current && !settingsMenuRef.current.contains(e.target)) {
                setShowSettings(false)
                setSettingsTab('main')
            }
        }
        if (showSettings) {
            document.addEventListener('mousedown', handleClickOutsideSettings)
        }
        return () => document.removeEventListener('mousedown', handleClickOutsideSettings)
    }, [showSettings])

    // PiP Event Sync
    useEffect(() => {
        const video = videoRef.current
        if (!video) return
        const onEnter = () => setIsPip(true)
        const onLeave = () => setIsPip(false)
        video.addEventListener('enterpictureinpicture', onEnter)
        video.addEventListener('leavepictureinpicture', onLeave)
        return () => {
            video.removeEventListener('enterpictureinpicture', onEnter)
            video.removeEventListener('leavepictureinpicture', onLeave)
        }
    }, [])

    // ── Keyboard Shortcuts (Space, K, M, F, P, Arrows) with Input Guard ──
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
                    togglePlay()
                    break

                case 'KeyM':
                    e.preventDefault()
                    toggleMute()
                    break

                case 'KeyF':
                    e.preventDefault()
                    toggleFullscreen()
                    break

                case 'KeyP':
                    e.preventDefault()
                    handleToggleMiniplayer()
                    break

                case 'ArrowLeft':
                    e.preventDefault()
                    video.currentTime = Math.max(0, video.currentTime - 5)
                    setCurrentTime(video.currentTime)
                    break

                case 'ArrowRight':
                    e.preventDefault()
                    video.currentTime = Math.min(video.duration || Infinity, video.currentTime + 5)
                    setCurrentTime(video.currentTime)
                    break

                case 'ArrowUp':
                    e.preventDefault()
                    {
                        const newVol = Math.min(1, Math.round((video.volume + 0.1) * 10) / 10)
                        video.volume = newVol
                        video.muted = false
                        setVolume(newVol)
                        setIsMuted(false)
                    }
                    break

                case 'ArrowDown':
                    e.preventDefault()
                    {
                        const newVol = Math.max(0, Math.round((video.volume - 0.1) * 10) / 10)
                        video.volume = newVol
                        setVolume(newVol)
                        if (newVol === 0) {
                            video.muted = true
                            setIsMuted(true)
                        }
                    }
                    break

                default:
                    break
            }
        }

        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [isMuted, volume])

    // Initialize HLS for VOD
    useEffect(() => {
        if (!stream || stream.status !== 'ended') return
        if (!videoRef.current) return

        const hlsUrl = `${HLS_BASE_URL}/${stream._id}/index.m3u8`
        let hlsInstance;

        if (Hls.isSupported()) {
            hlsInstance = new Hls({
                enableWorker: true,
                maxBufferLength: 30,
                maxMaxBufferLength: 60,
                startPosition: resumeTime > 0 ? resumeTime : -1
            })
            hlsRef.current = hlsInstance
            hlsInstance.loadSource(hlsUrl)
            hlsInstance.attachMedia(videoRef.current)

            hlsInstance.on(Hls.Events.MANIFEST_PARSED, (event, data) => {
                if (data?.levels && data.levels.length > 0) {
                    setQualityLevels(data.levels)
                }
                if (videoRef.current) {
                    if (resumeTime > 0) {
                        videoRef.current.currentTime = resumeTime
                    }
                    videoRef.current.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false))
                }
            })

            hlsInstance.on(Hls.Events.LEVEL_SWITCHED, (event, data) => {
                setCurrentLevelIndex(data.level)
            })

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
                {/* Back Button on Top */}
                <div className="vod-top-nav">
                    <button 
                        className="btn-back-vod" 
                        onClick={handleGoBack}
                        title={`Go back to ${fromLabel}`}
                    >
                        <ArrowLeft size={16} />
                        <span>Back to {fromLabel}</span>
                    </button>
                </div>

                <div 
                    className="vod-player-wrapper"
                    ref={playerWrapperRef}
                    onMouseMove={handlePlayerMouseMove}
                    onMouseEnter={() => setShowControls(true)}
                    onMouseLeave={() => !showSettings && setShowControls(false)}
                >
                    <video 
                        ref={videoRef} 
                        className="vod-video" 
                        autoPlay 
                        playsInline
                        controls={false}
                        controlsList="nodownload nofullscreen noremoteplayback"
                        onContextMenu={(e) => e.preventDefault()}
                        poster={`${HLS_BASE_URL}/${stream._id}/thumbnail.jpg`}
                        onClick={togglePlay}
                        onPlay={() => setIsPlaying(true)}
                        onPause={() => setIsPlaying(false)}
                        onTimeUpdate={() => {
                            const v = videoRef.current
                            if (!v) return
                            setCurrentTime(v.currentTime)
                            currentTimeRef.current = v.currentTime
                            if (v.buffered.length > 0) {
                                setBufferedEnd(v.buffered.end(v.buffered.length - 1))
                            }
                        }}
                        onLoadedMetadata={() => {
                            if (videoRef.current) {
                                setDuration(videoRef.current.duration)
                                if (resumeTime > 0 && Math.abs(videoRef.current.currentTime - resumeTime) > 2) {
                                    videoRef.current.currentTime = resumeTime
                                }
                            }
                        }}
                    />

                    {/* Custom Controls Overlay */}
                    <div className={`player-controls-overlay ${showControls ? 'visible' : 'hidden'}`}>
                        {/* Seekbar / Timeline */}
                        <div 
                            className="vod-timeline-wrapper"
                            ref={timelineRef}
                            onClick={handleSeek}
                        >
                            <div className="vod-timeline-track">
                                <div 
                                    className="vod-timeline-buffered" 
                                    style={{ width: `${duration > 0 ? (bufferedEnd / duration) * 100 : 0}%` }} 
                                />
                                <div 
                                    className="vod-timeline-played" 
                                    style={{ width: `${duration > 0 ? (currentTime / duration) * 100 : 0}%` }} 
                                >
                                    <div className="vod-timeline-handle" />
                                </div>
                            </div>
                        </div>

                        <div className="player-controls-bottom">
                            <div className="player-controls-left">
                                <button className="player-btn" onClick={togglePlay} title={isPlaying ? "Pause (k)" : "Play (k)"}>
                                    {isPlaying ? <Pause size={20} /> : <Play size={20} />}
                                </button>

                                <div className="vod-volume-container">
                                    <button className="player-btn volume-btn" onClick={toggleMute} title={isMuted ? "Unmute (m)" : "Mute (m)"}>
                                        {isMuted || volume === 0 ? <VolumeX size={20} /> : <Volume2 size={20} />}
                                    </button>
                                    <input 
                                        type="range"
                                        min="0"
                                        max="1"
                                        step="0.05"
                                        value={isMuted ? 0 : volume}
                                        onChange={handleVolumeChange}
                                        className="vod-volume-slider"
                                        title="Volume"
                                    />
                                </div>

                                <span className="vod-time-display">
                                    {formatPlayerTime(currentTime)} / {formatPlayerTime(duration)}
                                </span>
                            </div>

                            <div className="player-controls-right">
                                {/* Unified YouTube-Style Settings Menu */}
                                <div className="player-settings-wrapper" ref={settingsMenuRef}>
                                    <button 
                                        className={`player-btn ${showSettings ? 'active' : ''}`}
                                        onClick={() => {
                                            setShowSettings(prev => !prev)
                                            setSettingsTab('main')
                                        }}
                                        title="Settings (Quality & Speed)"
                                    >
                                        <Settings size={20} color={showSettings ? "#c084fc" : "currentColor"} />
                                    </button>

                                    {showSettings && (
                                        <div className="player-settings-popup" style={{ minWidth: '220px' }}>
                                            {settingsTab === 'main' ? (
                                                <>
                                                    <div className="settings-popup-header">
                                                        <span>Playback Settings</span>
                                                    </div>
                                                    <div className="settings-quality-list">
                                                        <button 
                                                            className="settings-opt-item" 
                                                            onClick={() => setSettingsTab('quality')}
                                                        >
                                                            <span>Quality</span>
                                                            <div className="opt-label-group">
                                                                <span className="opt-subtext">{getQualityLabel()}</span>
                                                                <ChevronRight size={14} color="#94a3b8" />
                                                            </div>
                                                        </button>
                                                        <button 
                                                            className="settings-opt-item" 
                                                            onClick={() => setSettingsTab('speed')}
                                                        >
                                                            <span>Playback Speed</span>
                                                            <div className="opt-label-group">
                                                                <span className="opt-subtext">{playbackSpeed === 1 ? 'Normal' : `${playbackSpeed}x`}</span>
                                                                <ChevronRight size={14} color="#94a3b8" />
                                                            </div>
                                                        </button>
                                                    </div>
                                                </>
                                            ) : settingsTab === 'quality' ? (
                                                <>
                                                    <button className="settings-popup-back-btn" onClick={() => setSettingsTab('main')}>
                                                        <ArrowLeft size={14} /> Back
                                                    </button>
                                                    <div className="settings-popup-header">
                                                        <span>Select Quality</span>
                                                    </div>
                                                    <div className="settings-quality-list">
                                                        <button 
                                                            className={`settings-opt-item ${selectedQuality === 'auto' ? 'active' : ''}`}
                                                            onClick={() => handleSelectQuality(-1)}
                                                        >
                                                            <div className="opt-label-group">
                                                                <span>Auto</span>
                                                                {qualityLevels.length > 0 && currentLevelIndex >= 0 && (
                                                                    <span className="opt-subtext">
                                                                        ({qualityLevels[currentLevelIndex]?.height}p)
                                                                    </span>
                                                                )}
                                                            </div>
                                                            {selectedQuality === 'auto' && <Check size={14} color="#c084fc" />}
                                                        </button>

                                                        {qualityLevels.length > 0 ? (
                                                            [...qualityLevels]
                                                                .map((lvl, originalIndex) => ({ ...lvl, originalIndex }))
                                                                .sort((a, b) => (b.height || 0) - (a.height || 0))
                                                                .filter((lvl, i, arr) => i === arr.findIndex(l => l.height === lvl.height))
                                                                .map((lvl) => (
                                                                    <button 
                                                                        key={lvl.originalIndex}
                                                                        className={`settings-opt-item ${selectedQuality === String(lvl.originalIndex) ? 'active' : ''}`}
                                                                        onClick={() => handleSelectQuality(lvl.originalIndex)}
                                                                    >
                                                                        <span>{lvl.height}p {lvl.height >= 720 ? 'HD' : ''}</span>
                                                                        {selectedQuality === String(lvl.originalIndex) && <Check size={14} color="#c084fc" />}
                                                                    </button>
                                                                ))
                                                        ) : (
                                                            <button 
                                                                className={`settings-opt-item ${selectedQuality === 'source' ? 'active' : ''}`}
                                                                onClick={() => {
                                                                    setSelectedQuality('source')
                                                                    setShowSettings(false)
                                                                }}
                                                            >
                                                                <span>1080p HD (Source)</span>
                                                                {selectedQuality === 'source' && <Check size={14} color="#c084fc" />}
                                                            </button>
                                                        )}
                                                    </div>
                                                </>
                                            ) : (
                                                <>
                                                    <button className="settings-popup-back-btn" onClick={() => setSettingsTab('main')}>
                                                        <ArrowLeft size={14} /> Back
                                                    </button>
                                                    <div className="settings-popup-header">
                                                        <span>Playback Speed</span>
                                                    </div>
                                                    <div className="settings-quality-list">
                                                        {[0.5, 0.75, 1, 1.25, 1.5, 2].map((s) => (
                                                            <button 
                                                                key={s}
                                                                className={`settings-opt-item ${playbackSpeed === s ? 'active' : ''}`}
                                                                onClick={() => handleSpeedChange(s)}
                                                            >
                                                                <span>{s === 1 ? 'Normal' : `${s}x`}</span>
                                                                {playbackSpeed === s && <Check size={14} color="#c084fc" />}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {/* Miniplayer (Picture-in-Picture) */}
                                <button 
                                    className="player-btn"
                                    onClick={handleToggleMiniplayer}
                                    title="Miniplayer (p)"
                                >
                                    <PictureInPicture2 size={20} />
                                </button>

                                {/* Fullscreen */}
                                <button 
                                    className="player-btn"
                                    onClick={toggleFullscreen}
                                    title="Fullscreen (f)"
                                >
                                    <Maximize size={20} />
                                </button>
                            </div>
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
                                <span>{(Math.max(0, stream.viewers || 0)).toLocaleString()}</span>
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
