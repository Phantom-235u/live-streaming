import { useEffect, useRef, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import Hls from 'hls.js'
import { Play, Pause, Volume2, VolumeX, Maximize2, X, Radio } from 'lucide-react'
import { usePlayer } from '../context/PlayerContext'
import { HLS_BASE_URL } from '../config/api'

export default function GlobalMiniplayer() {
    const { miniplayer, closeMiniplayer, dismissMiniplayerForSession } = usePlayer()
    const navigate = useNavigate()
    const location = useLocation()
    
    const videoRef = useRef(null)
    const hlsRef = useRef(null)
    const [isPlaying, setIsPlaying] = useState(true)
    const [isMuted, setIsMuted] = useState(false)

    // Agar user usi page par hai jiska stream chal raha hai, toh floating miniplayer hide rakho
    const isCurrentPage = miniplayer && (
        location.pathname === `/stream/${miniplayer.id}` || 
        location.pathname === `/video/${miniplayer.id}`
    )

    const currentTimeRef = useRef(miniplayer?.currentTime || 0)

    useEffect(() => {
        if (miniplayer?.currentTime) {
            currentTimeRef.current = miniplayer.currentTime
        }
    }, [miniplayer?.currentTime])

    // Initialize HLS for Miniplayer
    useEffect(() => {
        if (!miniplayer || isCurrentPage) return
        const video = videoRef.current
        if (!video) return

        const hlsUrl = `${HLS_BASE_URL}/${miniplayer.id}/index.m3u8`
        let hlsInstance = null
        const isVod = miniplayer.type === 'vod'
        const initialPos = miniplayer.currentTime || 0

        if (Hls.isSupported()) {
            hlsInstance = new Hls({
                enableWorker: true,
                liveSyncDurationCount: 2,
                liveMaxLatencyDurationCount: 3,
                backBufferLength: 0,
                startPosition: (isVod && initialPos > 0) ? initialPos : -1
            })
            hlsRef.current = hlsInstance
            hlsInstance.loadSource(hlsUrl)
            hlsInstance.attachMedia(video)

            hlsInstance.on(Hls.Events.MANIFEST_PARSED, () => {
                if (isVod && initialPos > 0) {
                    video.currentTime = initialPos
                }
                video.play()
                    .then(() => setIsPlaying(true))
                    .catch(() => {
                        // Browser autoplay policy might require muted initially
                        video.muted = true
                        setIsMuted(true)
                        video.play().then(() => setIsPlaying(true)).catch(() => {})
                    })
            })
        } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
            video.src = hlsUrl
            if (isVod && initialPos > 0) {
                video.currentTime = initialPos
            }
            video.play()
                .then(() => setIsPlaying(true))
                .catch(() => {
                    video.muted = true
                    setIsMuted(true)
                    video.play().catch(() => {})
                })
        }

        return () => {
            if (hlsInstance) {
                hlsInstance.destroy()
            }
        }
    }, [miniplayer?.id, isCurrentPage])

    // MediaSession API setup for OS & Native Controls
    useEffect(() => {
        if (!miniplayer || !('mediaSession' in navigator)) return

        navigator.mediaSession.metadata = new MediaMetadata({
            title: miniplayer.title || 'Live Broadcast',
            artist: miniplayer.streamer || 'Streamer Channel',
            artwork: [
                {
                    src: `${HLS_BASE_URL}/${miniplayer.id}/thumbnail.jpg`,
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
    }, [miniplayer])

    if (!miniplayer || isCurrentPage) return null

    // Handlers
    const togglePlay = (e) => {
        e.stopPropagation()
        const video = videoRef.current
        if (!video) return
        if (video.paused) {
            video.play().then(() => setIsPlaying(true)).catch(() => {})
        } else {
            video.pause()
            setIsPlaying(false)
        }
    }

    const toggleMute = (e) => {
        e.stopPropagation()
        const video = videoRef.current
        if (!video) return
        const nextMuted = !isMuted
        video.muted = nextMuted
        setIsMuted(nextMuted)
    }

    const handleRestore = () => {
        const resumeTime = currentTimeRef.current || videoRef.current?.currentTime || miniplayer.currentTime || 0
        closeMiniplayer()
        if (miniplayer.type === 'vod') {
            navigate(`/video/${miniplayer.id}?t=${Math.floor(resumeTime)}`, {
                state: { resumeTime }
            })
        } else {
            navigate(`/stream/${miniplayer.id}`)
        }
    }

    const handleClose = (e) => {
        e.stopPropagation()
        dismissMiniplayerForSession()
    }

    return (
        <div 
            className="global-miniplayer-wrapper" 
            onClick={handleRestore}
            title="Click to return to broadcast"
        >
            <video 
                ref={videoRef}
                className="miniplayer-video"
                autoPlay
                playsInline
                muted={isMuted}
                onTimeUpdate={(e) => {
                    if (miniplayer.type === 'vod') {
                        currentTimeRef.current = e.target.currentTime
                    }
                }}
            />

            {/* Glassmorphic Overlay on Hover */}
            <div className="miniplayer-overlay">
                {/* Top bar with Channel Info & Close */}
                <div className="miniplayer-top-bar">
                    <div className="miniplayer-badge-wrap">
                        {miniplayer.type === 'live' ? (
                            <span className="miniplayer-live-badge">
                                <span className="miniplayer-live-dot"></span> LIVE
                            </span>
                        ) : (
                            <span className="miniplayer-vod-badge">REC</span>
                        )}
                        <span className="miniplayer-streamer" title={miniplayer.streamer}>
                            @{miniplayer.streamer}
                        </span>
                    </div>

                    <button 
                        type="button"
                        className="miniplayer-icon-btn close-btn"
                        onClick={handleClose}
                        title="Close Miniplayer"
                    >
                        <X size={15} />
                    </button>
                </div>

                {/* Stream Title */}
                <div className="miniplayer-title-row">
                    <p className="miniplayer-title">{miniplayer.title || 'Broadcast'}</p>
                </div>

                {/* Bottom Control Bar */}
                <div className="miniplayer-bottom-bar">
                    <div className="miniplayer-left-actions">
                        <button 
                            type="button" 
                            className="miniplayer-icon-btn action-play-btn" 
                            onClick={togglePlay}
                            title={isPlaying ? "Pause" : "Play"}
                        >
                            {isPlaying ? <Pause size={17} /> : <Play size={17} />}
                        </button>

                        <button 
                            type="button" 
                            className="miniplayer-icon-btn" 
                            onClick={toggleMute}
                            title={isMuted ? "Unmute" : "Mute"}
                        >
                            {isMuted ? <VolumeX size={17} /> : <Volume2 size={17} />}
                        </button>
                    </div>

                    <div className="miniplayer-right-actions">
                        <button 
                            type="button" 
                            className="miniplayer-icon-btn expand-btn" 
                            onClick={(e) => {
                                e.stopPropagation()
                                handleRestore()
                            }}
                            title="Expand to Full Player"
                        >
                            <Maximize2 size={16} />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    )
}
