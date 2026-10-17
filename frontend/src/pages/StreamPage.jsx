// ─────────────────────────────────────────────────────────────────
// StreamPage.jsx — LIVE STREAM WATCHING PAGE
//
// Yahan 3 cheezein hain:
//   1. Stream data fetch (backend REST API se — ek baar)
//   2. Socket.io connection (real-time — connected rehta hai jab tak page open hai)
//   3. Chat UI (messages send/receive)
//
// URL: /stream/:id  →  :id = MongoDB stream ka _id
// ─────────────────────────────────────────────────────────────────


import Hls from 'hls.js'


import { useState, useEffect, useRef } from 'react'
// useState  → reactive variables (change hone pe re-render hota hai)
// useEffect → side effects ke liye (API calls, socket connect, event listeners)
// useRef    → DOM elements ya mutable values store karne ke liye (re-render nahi karta)

import { useParams, useNavigate, Link, useSearchParams, useLocation } from 'react-router-dom'
// useParams → URL se :id nikalta hai
// Example: URL = /stream/64abc123 → const { id } = useParams() → id = "64abc123"

import { Eye, Users, Shield, Heart, ThumbsUp, ThumbsDown, Share2, Check, Send, Smile, Play, Pause, VolumeX, Volume2, Maximize, ArrowLeft, Calendar, Bell, BellRing, Tv, PanelRightClose, PanelRightOpen, Pin, X, Settings, PictureInPicture2, Trash2, Clock, SlidersHorizontal, Sparkles } from 'lucide-react'
import { io } from 'socket.io-client'
// io → Socket.io client function — server se connect karne ke liye

import EmojiPicker from 'emoji-picker-react'
// Emoji picker component — click pe floating panel dikhata hai

import { useAuth } from '../context/AuthContext'
import { usePlayer } from '../context/PlayerContext'
import InPageBroadcaster from '../components/InPageBroadcaster'
import SuperChatModal from '../components/SuperChatModal'
import confetti from 'canvas-confetti'

// ─────────────────────────────────────────────────────────────────
// Helper: Username se consistent color generate karo
// Same username → hamesha same color (random nahi, deterministic hai)
// Yeh hash function hai — string ko number mein convert karta hai
// ─────────────────────────────────────────────────────────────────

function getRandomColor(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    return `#${(hash & 0x00FFFFFF).toString(16).toUpperCase().padStart(6, '0')}`;
}

function StreamPage() {
    const { id } = useParams()          // URL se stream ID nikalo
    const navigate = useNavigate()      // Navigate karne ke liye
    const { user } = useAuth()          // Logged in user (ya null)
    const { openMiniplayer, closeMiniplayer } = usePlayer()
    const location = useLocation()
    const fromSource = location.state?.from
    const fromLabel = location.state?.fromLabel || (fromSource === 'browse' ? 'Browse' : fromSource === 'videos' ? 'Videos' : 'Home')

    // ── State variables ───────────────────────────────────────────────
    const [stream, setStream] = useState(null)       // Stream ka data (title, status, etc.)
    const [loading, setLoading] = useState(true)     // API call chal rahi hai?
    const [error, setError] = useState('')           // Koi error aaya?

    // Socket.io related state
    const [messages, setMessages] = useState([])     // Chat messages ki list
    const [chatInput, setChatInput] = useState('')   // Input box mein kya likha hai
    const [viewerCount, setViewerCount] = useState(0) // Real-time viewer count
    const [showEmojiPicker, setShowEmojiPicker] = useState(false) // Picker open hai ya band?
    
    // Custom Video Player State
    const [isPlaying, setIsPlaying] = useState(true)
    const [isMuted, setIsMuted] = useState(true)
    const [showControls, setShowControls] = useState(true)
    const controlsTimerRef = useRef(null)
    const [showEndConfirm, setShowEndConfirm] = useState(false) // In-app confirmation modal
    const [isEnding, setIsEnding] = useState(false) // API call state rokne ke liye
    const [isPip, setIsPip] = useState(false) // PiP status
    const [searchParams] = useSearchParams()
    const [isBroadcastingWebcam, setIsBroadcastingWebcam] = useState(
        () => searchParams.get('startWebcam') === 'true' || searchParams.get('broadcast') === 'web'
    )

    // Super Chat State
    const [showSuperChatModal, setShowSuperChatModal] = useState(false)
    const [activePinnedSuperChat, setActivePinnedSuperChat] = useState(null)
    const [superChatCountdown, setSuperChatCountdown] = useState(0)
    const superChatTimerRef = useRef(null)

    function playSuperChatChime() {
        try {
            const audioCtx = new (window.AudioContext || window.webkitAudioContext)()
            const osc = audioCtx.createOscillator()
            const gain = audioCtx.createGain()
            osc.type = 'triangle'
            osc.frequency.setValueAtTime(587.33, audioCtx.currentTime)
            osc.frequency.setValueAtTime(880, audioCtx.currentTime + 0.12)
            osc.frequency.setValueAtTime(1174.66, audioCtx.currentTime + 0.24)
            gain.gain.setValueAtTime(0.18, audioCtx.currentTime)
            gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.6)
            osc.connect(gain)
            gain.connect(audioCtx.destination)
            osc.start()
            osc.stop(audioCtx.currentTime + 0.6)
        } catch (e) {}
    }

    function triggerPinnedSuperChat(sc) {
        setActivePinnedSuperChat(sc)
        setSuperChatCountdown(sc.durationSeconds || 60)

        if (superChatTimerRef.current) clearInterval(superChatTimerRef.current)
        superChatTimerRef.current = setInterval(() => {
            setSuperChatCountdown((prev) => {
                if (prev <= 1) {
                    clearInterval(superChatTimerRef.current)
                    setActivePinnedSuperChat(null)
                    return 0
                }
                return prev - 1
            })
        }, 1000)
    }

    function handleSendSuperChat(scData) {
        if (!socketRef.current || !id) return
        socketRef.current.emit('super-chat', {
            streamId: id,
            ...scData
        })
    }

    // Helper values
    const streamerUsername = stream?.streamer?.username || 'Unknown'
    const streamerName = stream?.streamer?.name || streamerUsername
    const avatarColor = getRandomColor(streamerUsername)

    // Refs for safe background unmount transfer to floating miniplayer
    const isPlayingRef = useRef(isPlaying)
    const streamRef = useRef(stream)
    const streamerUsernameRef = useRef('')

    useEffect(() => {
        isPlayingRef.current = isPlaying
    }, [isPlaying])

    useEffect(() => {
        streamRef.current = stream
        if (stream?.streamer?.username) {
            streamerUsernameRef.current = stream.streamer.username
        }
    }, [stream])

    // Mount pe miniplayer close karo (kyunki main player open hai)
    // Aur unmount pe agar stream live thi aur playing thi, toh background miniplayer dock karo!
    useEffect(() => {
        closeMiniplayer()
        return () => {
            // Cleanly close any native PiP window so it never stays frozen on screen
            if (document.pictureInPictureElement) {
                document.exitPictureInPicture().catch(() => {})
            }
            if (isPlayingRef.current && streamRef.current?.status === 'live') {
                openMiniplayer({
                    id,
                    title: streamRef.current?.title || 'Live Stream',
                    streamer: streamerUsernameRef.current || streamRef.current?.streamer?.username || 'Streamer',
                    type: 'live'
                })
            }
        }
    }, [id])

    // MediaSession API setup for Native PiP & OS Media Controls
    useEffect(() => {
        if (!('mediaSession' in navigator) || !stream || stream.status !== 'live') return

        const channel = stream.streamer?.username || streamerUsernameRef.current || 'Live Stream'
        navigator.mediaSession.metadata = new MediaMetadata({
            title: stream.title || 'Live Broadcast',
            artist: channel,
            artwork: [
                {
                    src: `http://localhost:5000/hls/live/${id}/thumbnail.jpg`,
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

    function handlePlayerMouseMove() {
        setShowControls(true)
        if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current)
        controlsTimerRef.current = setTimeout(() => {
            if (!showSettings) {
                setShowControls(false)
            }
        }, 3500)
    }

    // Follower State
    const [isFollowing, setIsFollowing] = useState(false)
    const [followersCount, setFollowersCount] = useState(0)
    const [followLoading, setFollowLoading] = useState(false)

    // Reaction (Like & Dislike) State
    const [isLiked, setIsLiked] = useState(false)
    const [isDisliked, setIsDisliked] = useState(false)
    const [likesCount, setLikesCount] = useState(0)
    const [likeLoading, setLikeLoading] = useState(false)
    const [dislikeLoading, setDislikeLoading] = useState(false)

    // Scheduled Stream Countdown & Reminder States
    const [timeLeft, setTimeLeft] = useState(null)
    const [hasReminder, setHasReminder] = useState(false)
    const [reminderToast, setReminderToast] = useState(null)

    // ── Theater Mode & Collapsible Chat States ────────────────────────
    const [isTheaterMode, setIsTheaterMode] = useState(() => localStorage.getItem('stream_theater_mode') === 'true')
    const [isChatCollapsed, setIsChatCollapsed] = useState(false)

    const toggleTheaterMode = () => {
        setIsTheaterMode(prev => {
            const next = !prev
            localStorage.setItem('stream_theater_mode', String(next))
            return next
        })
    }

    // ── Pinned Chat Announcement States ───────────────────────────────
    const [pinnedMessage, setPinnedMessage] = useState(null)
    const [showPinInput, setShowPinInput] = useState(false)
    const [pinText, setPinText] = useState('')

    function handlePinMessage(text) {
        if (!text?.trim() || !socketRef.current) return
        socketRef.current.emit('pin-message', {
            streamId: id,
            message: text.trim(),
            username: user?.username || streamerUsername
        })
        setShowPinInput(false)
        setPinText('')
    }

    function handleUnpinMessage() {
        if (!socketRef.current) return
        socketRef.current.emit('unpin-message', { streamId: id })
    }

    // ── Chat Moderation States & Handlers ─────────────────────────────
    const [slowModeSeconds, setSlowModeSeconds] = useState(0)
    const [slowModeCooldown, setSlowModeCooldown] = useState(0)
    const [isTimedOut, setIsTimedOut] = useState(false)
    const [timeoutSecondsRemaining, setTimeoutSecondsRemaining] = useState(0)
    const [showModMenu, setShowModMenu] = useState(false)
    const modMenuRef = useRef(null)

    function handleClearChat() {
        if (!socketRef.current || !id) return
        socketRef.current.emit('clear-chat', {
            streamId: id,
            username: user?.username || streamerUsername
        })
        setShowModMenu(false)
    }

    function handleSetSlowMode(seconds) {
        if (!socketRef.current || !id) return
        socketRef.current.emit('slow-mode-change', {
            streamId: id,
            seconds
        })
        setShowModMenu(false)
    }

    function handleDeleteMessage(messageId) {
        if (!socketRef.current || !id || !messageId) return
        socketRef.current.emit('delete-message', {
            streamId: id,
            messageId
        })
    }

    function handleTimeoutUser(targetUsername) {
        if (!socketRef.current || !id || !targetUsername) return
        socketRef.current.emit('timeout-user', {
            streamId: id,
            username: targetUsername,
            durationSeconds: 60
        })
    }

    // Click outside moderation menu
    useEffect(() => {
        function handleClickOutsideMod(e) {
            if (modMenuRef.current && !modMenuRef.current.contains(e.target)) {
                setShowModMenu(false)
            }
        }
        if (showModMenu) {
            document.addEventListener('mousedown', handleClickOutsideMod)
        }
        return () => document.removeEventListener('mousedown', handleClickOutsideMod)
    }, [showModMenu])

    // ── Video Quality & Settings States ───────────────────────────────
    const [qualityLevels, setQualityLevels] = useState([])
    const [selectedQuality, setSelectedQuality] = useState('auto')
    const [currentLevelIndex, setCurrentLevelIndex] = useState(-1)
    const [showSettings, setShowSettings] = useState(false)
    const settingsMenuRef = useRef(null)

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
    }

    // ── Miniplayer Handler (YouTube/Twitch Docking) ───────────────────
    function handleToggleMiniplayer() {
        if (document.pictureInPictureElement) {
            document.exitPictureInPicture().catch(() => {})
        }
        openMiniplayer({
            id,
            title: streamRef.current?.title || stream?.title || 'Live Stream',
            streamer: streamerUsernameRef.current || streamerUsername || 'Streamer',
            type: 'live'
        })
        navigate('/')
    }

    // ── Refs — re-render nahi karte, but value yaad rakhte hain ──────
    const socketRef = useRef(null)
    // socketRef.current = socket object
    // Ref use kiya hai kyunki agar state use karte toh har re-render pe naya socket banta

    const messagesEndRef = useRef(null)
    // Yeh ek invisible div hai chat ke end mein
    // scrollIntoView() call karke chat auto-scroll karte hain neeche

    const emojiPickerRef = useRef(null)
    // Emoji picker wrapper ka ref — click outside detect karne ke liye

    const videoRef = useRef(null)   // HLS player attach hoga isme
    const hlsRef = useRef(null)      // HLS instance ref — polling se directly destroy karne ke liye
    // NOTE: hlsRef isliye hai kyunki polling effect aur HLS effect alag closures hain
    // Agar sirf local variable hota toh polling usse access nahi kar sakti thi

    // ── HLS Player Initialize ─────────────────────────────────────────
    // stream.status === 'live' hone pe HLS.js initialize karo
    // stream.status === 'ended' hone pe (polling se detect hoga) React video element
    // hatayega → useEffect cleanup chalega → HLS.js destroy hoga
    useEffect(() => {
        if (!stream || stream.status !== 'live') return
        if (!videoRef.current) return

        // HLS URL — Express static server (port 5000) se serve hoti hai
        const hlsUrl = `http://localhost:5000/hls/live/${stream._id}/index.m3u8`

        let hlsInstance = null

        if (Hls.isSupported()) {
            hlsInstance = new Hls({
                enableWorker: true,

                // ── KEY FIX: Live edge sync ────────────────────────────────────────
                // PEHLE: HLS.js oldest segment se start karta tha → fixed duration (0:26)
                //        → video loop hoti thi → VOD jaisa behave karta tha
                // AB:    liveSyncDurationCount = live edge se 3 segments peeche sync karo
                //        startPosition = -1 → live edge se hi shuru karo (0:00 se nahi)
                //        backBufferLength = 0 → purana buffer mat rakho (memory + loop fix)
                liveSyncDurationCount: 2,           // Live edge ke 2 segments peeche rehna
                liveMaxLatencyDurationCount: 3,     // Agar 3 segments peeche gaye toh skip to live
                backBufferLength: 0,                // Back buffer disable — loop bug fix
                startPosition: -1,                  // Live edge se start
                
                // Segment retry kam kiya taaki deleted chunks block na karein
                manifestLoadingMaxRetry: 5,
                manifestLoadingRetryDelay: 1000,

                // ── Segment retry settings ────────────────────────────────────────
                // delete_segments flag se purane .ts delete ho jaate hain
                // Agar HLS.js deleted segment fetch kare toh crash na ho, retry kare
                levelLoadingMaxRetry: 4,
                fragLoadingMaxRetry: 6,
                fragLoadingRetryDelay: 500
            })
            hlsRef.current = hlsInstance  // Ref mein save karo — polling use karega
            hlsInstance.loadSource(hlsUrl)
            hlsInstance.attachMedia(videoRef.current)

            // MANIFEST_PARSED — m3u8 load ho gayi, ab play karo
            hlsInstance.on(Hls.Events.MANIFEST_PARSED, (event, data) => {
                console.log('[HLS.js] Manifest parsed — attempting autoplay')
                if (data?.levels && data.levels.length > 0) {
                    setQualityLevels(data.levels)
                }
                if (videoRef.current) {
                    // React 'muted' attribute is sometimes ignored by the DOM, forcing it here ensures autoplay works
                    videoRef.current.muted = true
                    videoRef.current.play().catch(err => {
                        console.log('[HLS.js] Autoplay blocked by browser:', err.message)
                    })
                }
            })

            // LEVEL_SWITCHED — active quality level change listener
            hlsInstance.on(Hls.Events.LEVEL_SWITCHED, (event, data) => {
                setCurrentLevelIndex(data.level)
            })

            // LEVEL_LOADED — playlist reload hone pe check karo: live hai ya VOD?
            hlsInstance.on(Hls.Events.LEVEL_LOADED, (event, data) => {
                const isLive = data.details.live
                const duration = data.details.totalduration
                console.log(`[HLS.js] Level loaded — live: ${isLive}, duration: ${duration}s`)
                if (!isLive) {
                    console.warn('[HLS.js] WARNING: #EXT-X-ENDLIST detected in m3u8 — stream ended')
                }
            })

            hlsInstance.on(Hls.Events.ERROR, (event, data) => {
                console.error('[HLS.js] Error:', data.type, data.details)
                if (data.fatal) {
                    console.log('[HLS.js] Fatal error encountered, attempting recovery...')
                    switch (data.type) {
                        case Hls.ErrorTypes.NETWORK_ERROR:
                            console.log('[HLS.js] Recovering from network error...')
                            // Agar pehli m3u8 file hi nahi mili (404), toh dobara URL load karni padegi
                            if (data.details === Hls.ErrorDetails.MANIFEST_LOAD_ERROR) {
                                setTimeout(() => {
                                    hlsInstance.loadSource(hlsUrl)
                                }, 2000)
                            } else {
                                // Beech mein koi chunk fail hua toh usko retry karega
                                setTimeout(() => {
                                    hlsInstance.startLoad()
                                }, 2000)
                            }
                            break
                        case Hls.ErrorTypes.MEDIA_ERROR:
                            // Segment parsing error hone par recover karo
                            console.log('[HLS.js] Recovering from media error...')
                            hlsInstance.recoverMediaError()
                            break
                        default:
                            // Unrecoverable error
                            console.error('[HLS.js] Unrecoverable error, destroying player')
                            hlsInstance.destroy()
                            break
                    }
                }
            })

        } else if (videoRef.current.canPlayType('application/vnd.apple.mpegurl')) {
            videoRef.current.src = hlsUrl
        }

        // Cleanup — HLS.js destroy karo warna memory leak hoga
        return () => {
            if (hlsInstance) {
                hlsInstance.destroy()
                hlsRef.current = null  // Ref bhi clear karo
            }
        }
    }, [stream?.status]) // stream.status change hone pe re-initialize karo

    // ── 1. Stream data fetch (ek baar, page load pe) ──────────────────
    useEffect(() => {
        async function fetchStream() {
            try {
                const res = await fetch(`http://localhost:5000/api/v1/streams/${id}`)
                const data = await res.json()

                if (res.ok) {
                    setStream(data.data)
                    setViewerCount(Math.max(0, parseInt(data.data?.viewers) || 0))
                } else {
                    setError('Stream not found or has ended.')
                }
            } catch (err) {
                setError('Failed to connect to the server.')
            } finally {
                setLoading(false)               // Loading khatam — chahe success ho ya fail
            }
        }
        fetchStream()
    }, [id])

    // ── 1b. Stream status polling — har 5 seconds pe check karo ───────────────
    // Jab polling 'ended' detect kare:
    //   1. HLS.js TURANT destroy (hlsRef.current se — React re-render ka wait nahi)
    //   2. Video element pause + src clear
    //   3. setStream → React re-render → offline UI dikhega
    // Yeh approach isliye better hai:
    //   React ke state update → re-render → useEffect cleanup chain mein delay hota hai
    //   hlsRef se direct destroy = instant, bina delay ke
    useEffect(() => {
        if (!id) return

        const interval = setInterval(async () => {
            try {
                const res = await fetch(`http://localhost:5000/api/v1/streams/${id}`, {
                    cache: 'no-store'
                })
                const data = await res.json()
                if (res.ok && data.data) {
                    setStream(prev => {
                        if (prev?.status !== data.data.status) {
                            console.log(`[Stream] Status changed: ${prev?.status} → ${data.data.status}`)

                            // ── Stream 'ended' detect hua → TURANT HLS destroy karo ─────────
                            if (data.data.status === 'ended') {
                                setIsBroadcastingWebcam(false)
                                // HLS instance directly destroy karo — ref se access
                                if (hlsRef.current) {
                                    console.log('[Polling] Destroying HLS instance immediately')
                                    hlsRef.current.destroy()
                                    hlsRef.current = null
                                }
                                // Video element bhi clear karo — freeze/black screen hatao
                                if (videoRef.current) {
                                    videoRef.current.pause()
                                    videoRef.current.removeAttribute('src')
                                    videoRef.current.load()
                                }
                            }

                            return data.data  // React state update → offline UI dikhega
                        }
                        return prev
                    })
                }
            } catch (err) {
                // Network error — polling band mat karo, silently skip karo
            }
        }, 5000)

        return () => clearInterval(interval)
    }, [id])

    // ── 2. Socket.io connect + stream room join ────────────────────────
    useEffect(() => {
        if (!id) return

        // Backend se WebSocket connection banao
        const socket = io('http://localhost:5000')
        socketRef.current = socket  // Ref mein save karo taaki sendMessage function use kar sake

        // Server ko batao: "main is stream ka room join karna chahta hoon"
        // Server socket.js mein 'join-stream' event handle karta hai
        socket.emit('join-stream', { 
            streamId: id, 
            userId: user?._id 
        })
        // emit → event bhejte hain server ko

        // Server se viewer count sunna shuru karo
        socket.on('viewer-count', ({ count }) => {
            setViewerCount(Math.max(0, parseInt(count) || 0))
            // on → event sunna (receive karna)
        })

        // Server se chat messages sunna shuru karo
        socket.on('chat-message', (payload) => {
            // payload = { username, message, timestamp }
            setMessages(prev => [...prev, payload])
            // prev → pehle wale messages
            // [...prev, payload] → spread operator — naya message add karo end mein
        })

        // Server se real-time like updates suno
        socket.on('stream-liked', ({ likesCount: newLikesCount }) => {
            setLikesCount(newLikesCount)
        })

        // Server se pinned announcement suno
        socket.on('pinned-message', (data) => {
            setPinnedMessage(data)
        })

        // Chat Moderation listeners
        socket.on('slow-mode-updated', ({ seconds }) => {
            setSlowModeSeconds(seconds || 0)
        })

        socket.on('chat-cleared', ({ clearedBy }) => {
            setMessages([{
                id: 'sys-' + Date.now(),
                system: true,
                message: `🧹 Chat was cleared by ${clearedBy}.`,
                timestamp: new Date().toISOString()
            }])
        })

        socket.on('message-deleted', ({ messageId }) => {
            setMessages(prev => prev.filter(m => m.id !== messageId))
        })

        socket.on('user-timed-out', ({ username, durationSeconds }) => {
            if (user?.username && user.username.toLowerCase() === username.toLowerCase()) {
                setIsTimedOut(true)
                setTimeoutSecondsRemaining(durationSeconds)
                const timer = setInterval(() => {
                    setTimeoutSecondsRemaining(prev => {
                        if (prev <= 1) {
                            clearInterval(timer)
                            setIsTimedOut(false)
                            return 0
                        }
                        return prev - 1
                    })
                }, 1000)
            }
        })

        // Super Chat listeners
        socket.on('super-chat-received', (sc) => {
            // 1. Confetti burst!
            confetti({
                particleCount: 85,
                spread: 75,
                origin: { y: 0.6 }
            })

            // 2. Audio chime!
            playSuperChatChime()

            // 3. Append to messages list
            setMessages(prev => [...prev, { ...sc, isSuperChat: true }])

            // 4. Pin at top banner with countdown
            triggerPinnedSuperChat(sc)
        })

        socket.on('super-chat-active', (sc) => {
            if (sc) {
                triggerPinnedSuperChat(sc)
            }
        })

        // Stream ended by owner (instant sync across all tabs/viewers)
        socket.on('stream-ended', () => {
            console.log('[Socket] stream-ended event received')
            if (hlsRef.current) {
                hlsRef.current.destroy()
                hlsRef.current = null
            }
            if (videoRef.current) {
                videoRef.current.pause()
                videoRef.current.removeAttribute('src')
                videoRef.current.load()
            }
            setStream(prev => ({ ...prev, status: 'ended' }))
            setIsBroadcastingWebcam(false)
        })

        // Cleanup function — React yeh run karta hai jab:
        //   1. Component unmount ho (page se chale jaao)
        //   2. id dependency change ho
        return () => {
            if (superChatTimerRef.current) clearInterval(superChatTimerRef.current)
            socket.emit('leave-stream', { streamId: id }) // Server ko batao ki ja rahe hain
            socket.disconnect()                            // Connection tod do
        }
    }, [id])

    // ── 3. Auto-scroll — naya message aaye toh neeche scroll karo ─────
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
        // ?. → optional chaining — agar ref null ho toh crash nahi hoga
    }, [messages])
    // [messages] dependency → jab bhi messages list change ho (naya message aaye)

    // ── 4. Message send karo ──────────────────────────────────────────
    function sendMessage(e) {
        e.preventDefault()
        if (isTimedOut) return
        if (!isOwner && slowModeCooldown > 0) return
        if (!chatInput.trim() || !socketRef.current) return

        socketRef.current.emit('chat-message', {
            streamId: id,
            message: chatInput,
            username: user?.username || 'Guest'
        })

        setChatInput('')
        setShowEmojiPicker(false)

        // Slow mode cooldown trigger for non-broadcasters
        if (!isOwner && slowModeSeconds > 0) {
            setSlowModeCooldown(slowModeSeconds)
            const cdTimer = setInterval(() => {
                setSlowModeCooldown(prev => {
                    if (prev <= 1) {
                        clearInterval(cdTimer)
                        return 0
                    }
                    return prev - 1
                })
            }, 1000)
        }
    }

    // ── 5. Emoji select karna ─────────────────────────────────────────
    function onEmojiClick(emojiData) {
        // emojiData.emoji → selected emoji character (e.g., "😊")
        setChatInput(prev => prev + emojiData.emoji)
        // prev → jo pehle likha tha + new emoji append karo
    }

    // ── 6. Emoji picker band karo jab bahar click karo ────────────────
    useEffect(() => {
        function handleClickOutside(e) {
            // emojiPickerRef.current.contains(e.target)
            // → check karo: jo element click hua woh emoji picker ke andar hai?
            if (emojiPickerRef.current && !emojiPickerRef.current.contains(e.target)) {
                setShowEmojiPicker(false)
            }
        }
        // mousedown event sunta hai document pe
        document.addEventListener('mousedown', handleClickOutside)

        // Cleanup → event listener remove karo (memory leak rokne ke liye)
        return () => document.removeEventListener('mousedown', handleClickOutside)
    }, [])

    // ── Click outside Settings menu to close ──────────────────────────
    useEffect(() => {
        function handleClickOutsideSettings(e) {
            if (settingsMenuRef.current && !settingsMenuRef.current.contains(e.target)) {
                setShowSettings(false)
            }
        }
        if (showSettings) {
            document.addEventListener('mousedown', handleClickOutsideSettings)
        }
        return () => document.removeEventListener('mousedown', handleClickOutsideSettings)
    }, [showSettings])

    // ── PiP video event sync ──────────────────────────────────────────
    useEffect(() => {
        const video = videoRef.current
        if (!video) return
        const onEnterPip = () => setIsPip(true)
        const onLeavePip = () => setIsPip(false)
        video.addEventListener('enterpictureinpicture', onEnterPip)
        video.addEventListener('leavepictureinpicture', onLeavePip)
        return () => {
            video.removeEventListener('enterpictureinpicture', onEnterPip)
            video.removeEventListener('leavepictureinpicture', onLeavePip)
        }
    }, [])

    // ── 7. Handle Stream End by Owner ─────────────────────────────────
    async function handleEndStream() {
        if (isEnding) return // Double-click prevention
        setIsEnding(true)
        try {
            const token = localStorage.getItem('token')
            const res = await fetch(`http://localhost:5000/api/v1/streams/${id}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${token}` }
            })
            if (res.ok) {
                setShowEndConfirm(false)
                // TURANT local state update karo taaki webcam stream aur player turant offline ho jaye
                setIsBroadcastingWebcam(false)
                setStream(prev => ({ ...prev, status: 'ended' }))
                if (socketRef.current) {
                    try {
                        socketRef.current.emit('end-stream', { streamId: id })
                    } catch (e) {}
                }
            } else {
                const errData = await res.json().catch(() => ({}))
                console.error("Server returned error when ending stream:", errData)
            }
        } catch (err) {
            console.error("Failed to end stream:", err)
        } finally {
            setIsEnding(false)
        }
    }

    // ── Follow / Unfollow logic ──────────────────────────────────────
    useEffect(() => {
        const streamerId = stream?.streamer?._id || stream?.streamer
        if (!streamerId) return
        async function fetchFollowStatus() {
            try {
                const token = localStorage.getItem('token')
                const headers = token ? { Authorization: `Bearer ${token}` } : {}
                const res = await fetch(`http://localhost:5000/api/v1/users/${streamerId}/follow-status`, { headers })
                const data = await res.json()
                if (res.ok) {
                    setIsFollowing(data.data.isFollowing)
                    setFollowersCount(data.data.followersCount)
                }
            } catch {}
        }
        fetchFollowStatus()
    }, [stream?.streamer])

    async function handleToggleFollow() {
        if (!user) {
            navigate('/login')
            return
        }
        const streamerId = stream?.streamer?._id || stream?.streamer
        if (!streamerId || followLoading) return

        setFollowLoading(true)
        try {
            const token = localStorage.getItem('token')
            const res = await fetch(`http://localhost:5000/api/v1/users/${streamerId}/follow`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` }
            })
            const data = await res.json()
            if (res.ok) {
                setIsFollowing(data.data.isFollowing)
                setFollowersCount(data.data.followersCount)
            }
        } catch (err) {
            console.error("Follow error:", err)
        } finally {
            setFollowLoading(false)
        }
    }

    // ── Stream Like & Dislike Status Fetch ────────────────────────────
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
                        const savedDislike = localStorage.getItem(`stream_dislike_${id}_${user?._id || 'guest'}`)
                        setIsDisliked(savedDislike === 'true')
                    }
                    setLikesCount(data.data.likesCount || 0)
                }
            } catch (err) {
                console.error("Like status fetch error:", err)
                const savedDislike = localStorage.getItem(`stream_dislike_${id}_${user?._id || 'guest'}`)
                setIsDisliked(savedDislike === 'true')
            }
        }
        fetchLikeStatus()
    }, [id, user?._id])

    // ── Toggle Like Handler ───────────────────────────────────────────
    async function handleToggleLike() {
        if (!user) {
            navigate('/login')
            return
        }
        if (likeLoading) return

        setLikeLoading(true)
        if (isDisliked) {
            setIsDisliked(false)
            localStorage.removeItem(`stream_dislike_${id}_${user?._id || 'guest'}`)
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

                // Real-time Socket broadcast room ke sab viewers ke liye
                socketRef.current?.emit('like-stream', {
                    streamId: id,
                    likesCount: data.data.likesCount
                })
            }
        } catch (err) {
            console.error("Toggle like error:", err)
        } finally {
            setLikeLoading(false)
        }
    }

    // ── Toggle Dislike Handler (YouTube Style) ─────────────────────────
    async function handleToggleDislike() {
        if (!user) {
            navigate('/login')
            return
        }
        if (dislikeLoading) return

        setDislikeLoading(true)
        const nextDisliked = !isDisliked
        setIsDisliked(nextDisliked)

        if (nextDisliked && isLiked) {
            setIsLiked(false)
            setLikesCount(prev => Math.max(0, prev - 1))
        }

        if (nextDisliked) {
            localStorage.setItem(`stream_dislike_${id}_${user?._id || 'guest'}`, 'true')
        } else {
            localStorage.removeItem(`stream_dislike_${id}_${user?._id || 'guest'}`)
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
            console.log("Dislike saved locally:", err.message)
        } finally {
            setDislikeLoading(false)
        }
    }

    // ── Share Stream Link Handler ──────────────────────────────────────
    const [shareToast, setShareToast] = useState(false)

    async function handleShare() {
        try {
            await navigator.clipboard.writeText(window.location.href)
            setShareToast(true)
            setTimeout(() => setShareToast(false), 2500)
        } catch {
            setShareToast(true)
            setTimeout(() => setShareToast(false), 2500)
        }
    }

    // ── Scheduled Stream Countdown Helper ──────────────────────────────
    function getTimeRemaining(targetDate) {
        if (!targetDate) return null
        const total = Math.max(0, new Date(targetDate).getTime() - Date.now())
        const seconds = Math.floor((total / 1000) % 60)
        const minutes = Math.floor((total / 1000 / 60) % 60)
        const hours = Math.floor((total / (1000 * 60 * 60)) % 24)
        const days = Math.floor(total / (1000 * 60 * 60 * 24))
        return { total, days, hours, minutes, seconds }
    }

    // ── Countdown Timer Effect for Scheduled Streams ───────────────────
    useEffect(() => {
        if (stream?.status !== 'scheduled' || !stream?.scheduledAt) return

        setTimeLeft(getTimeRemaining(stream.scheduledAt))

        const savedReminder = localStorage.getItem(`stream_reminder_${id}`)
        setHasReminder(savedReminder === 'true')

        const timer = setInterval(() => {
            const remaining = getTimeRemaining(stream.scheduledAt)
            setTimeLeft(remaining)
        }, 1000)

        return () => clearInterval(timer)
    }, [stream?.status, stream?.scheduledAt, id])

    // ── Toggle Reminder Notification ───────────────────────────────────
    function handleToggleReminder() {
        const next = !hasReminder
        setHasReminder(next)
        if (next) {
            localStorage.setItem(`stream_reminder_${id}`, 'true')
            setReminderToast('🔔 Reminder set! You will be notified when this stream starts.')
        } else {
            localStorage.removeItem(`stream_reminder_${id}`)
            setReminderToast('Reminder removed.')
        }
        setTimeout(() => setReminderToast(null), 2500)
    }

    // ── Keyboard Shortcuts (Space, K, M, F) with Input Guard ──────────
    useEffect(() => {
        function handleKeyDown(e) {
            // Guard: Chat input ya search field mein type karte waqt shortcuts trigger na hon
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
                        video.play().then(() => setIsPlaying(true)).catch(() => {})
                    } else {
                        video.pause()
                        setIsPlaying(false)
                    }
                    break

                case 'KeyM':
                    e.preventDefault()
                    video.muted = !video.muted
                    setIsMuted(video.muted)
                    break

                case 'KeyF':
                    e.preventDefault()
                    if (!document.fullscreenElement) {
                        video.parentElement?.requestFullscreen().catch(() => {})
                    } else {
                        document.exitFullscreen().catch(() => {})
                    }
                    break

                case 'KeyT':
                    e.preventDefault()
                    toggleTheaterMode()
                    break

                case 'KeyP':
                    e.preventDefault()
                    handleToggleMiniplayer()
                    break

                default:
                    break
            }
        }

        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [])

    const isOwner = user && stream && (user._id === stream.streamer?._id || user._id === stream.streamer)

    // ── Loading state ─────────────────────────────────────────────────
    if (loading) {
        return (
            <div className="page-loader">
                <span className="spinner"></span>
            </div>
        )
    }

    // ── Error state ───────────────────────────────────────────────────
    if (error || !stream) {
        return (
            <div className="stream-error-page">
                <h2>{error || 'Stream not found'}</h2>
            </div>
        )
    }

    // ── Render ────────────────────────────────────────────────────────
    return (
        <div className={`stream-layout ${isTheaterMode ? 'theater-mode' : ''} ${isChatCollapsed ? 'chat-collapsed' : ''}`}>
            {/* Floating Expand Chat Button (visible only when chat is collapsed) */}
            {isChatCollapsed && (
                <button 
                    className="btn-expand-chat"
                    onClick={() => setIsChatCollapsed(false)}
                    title="Expand chat"
                >
                    <PanelRightOpen size={16} />
                    <span>Chat</span>
                </button>
            )}

            {/* Layout: 2 columns — Left (video + info) | Right (chat) */}

            {/* ═══ LEFT SIDE ═══ */}
            <div className="stream-main">

                {/* Back Button (Top Left) */}
                <div style={{ marginBottom: '10px' }}>
                    <button 
                        className="btn-back-stream" 
                        onClick={() => {
                            if (fromSource === 'browse') navigate('/browse')
                            else if (fromSource === 'videos') navigate('/videos')
                            else if (fromSource === 'home') navigate('/')
                            else if (window.history.state && window.history.state.idx > 0) navigate(-1)
                            else navigate('/')
                        }}
                        title={`Back to ${fromLabel}`}
                    >
                        <ArrowLeft size={16} />
                        Back to {fromLabel}
                    </button>
                </div>

                {/* Video Player — abhi placeholder hai
                    Step 3 (RTMP) mein yahan actual video player lagega (HLS.js/Video.js) */}
                <div 
                    className="video-container"
                    onMouseEnter={() => setShowControls(true)}
                    onMouseMove={handlePlayerMouseMove}
                    onMouseLeave={() => !showSettings && setShowControls(false)}
                >
                    {isOwner && isBroadcastingWebcam && stream.status !== 'ended' ? (
                        <InPageBroadcaster
                            streamId={id}
                            streamKey={user?.streamKey}
                            streamTitle={stream.title}
                            category={stream.category}
                            onStreamEnded={() => {
                                setIsBroadcastingWebcam(false)
                                setStream(prev => ({ ...prev, status: 'ended' }))
                            }}
                            user={user}
                        />
                    ) : stream.status === 'live' ? (
                        <div className="custom-player-wrapper">
                            {/* HLS.js yahan <video> element se attach hoga */}
                            <video
                                ref={videoRef}
                                autoPlay
                                playsInline
                                controls={false}
                                controlsList="nodownload nofullscreen noremoteplayback"
                                onContextMenu={(e) => e.preventDefault()}
                                muted={isMuted}
                                onClick={() => {
                                    if (videoRef.current.paused) {
                                        videoRef.current.play()
                                        setIsPlaying(true)
                                    } else {
                                        videoRef.current.pause()
                                        setIsPlaying(false)
                                    }
                                }}
                                style={{ width: '100%', height: '100%', background: '#000', cursor: 'pointer', objectFit: 'contain' }}
                            />
                            
                            {/* Custom Controls Overlay */}
                            <div className={`player-controls-overlay ${showControls ? 'visible' : 'hidden'}`}>
                                <div className="player-controls-bottom">
                                    <div className="player-controls-left">
                                        <button 
                                            className="player-btn"
                                            onClick={() => {
                                                if (videoRef.current.paused) {
                                                    videoRef.current.play()
                                                    setIsPlaying(true)
                                                } else {
                                                    videoRef.current.pause()
                                                    setIsPlaying(false)
                                                }
                                            }}
                                        >
                                            {isPlaying ? <Pause size={20} /> : <Play size={20} />}
                                        </button>

                                        <button 
                                            className="player-btn volume-btn"
                                            onClick={() => setIsMuted(!isMuted)}
                                        >
                                            {isMuted ? <VolumeX size={20} /> : <Volume2 size={20} />}
                                        </button>
                                        
                                        <span className="live-indicator">
                                            <span className="live-dot"></span> LIVE
                                        </span>
                                    </div>
                                    
                                    <div className="player-controls-right">
                                        {/* Settings & Quality Selector */}
                                        <div className="player-settings-wrapper" ref={settingsMenuRef}>
                                            <button 
                                                className={`player-btn ${showSettings ? 'active' : ''}`}
                                                onClick={() => setShowSettings(prev => !prev)}
                                                title="Settings (Quality)"
                                            >
                                                <Settings size={20} color={showSettings ? "#c084fc" : "currentColor"} />
                                            </button>

                                            {/* Quality Settings Popup */}
                                            {showSettings && (
                                                <div className="player-settings-popup">
                                                    <div className="settings-popup-header">
                                                        <span>Quality</span>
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
                                                </div>
                                            )}
                                        </div>

                                        {/* Miniplayer (Picture-in-Picture) Button */}
                                        <button 
                                            className="player-btn"
                                            onClick={handleToggleMiniplayer}
                                            title="Miniplayer (p)"
                                        >
                                            <PictureInPicture2 size={20} />
                                        </button>

                                        {/* Theater Mode Button */}
                                        <button 
                                            className={`player-btn ${isTheaterMode ? 'active' : ''}`}
                                            onClick={toggleTheaterMode}
                                            title={isTheaterMode ? "Default view (t)" : "Theater mode (t)"}
                                        >
                                            <Tv size={20} color={isTheaterMode ? "#c084fc" : "currentColor"} />
                                        </button>

                                        {/* Fullscreen Button */}
                                        <button 
                                            className="player-btn"
                                            onClick={() => {
                                                if (videoRef.current.requestFullscreen) {
                                                    videoRef.current.requestFullscreen();
                                                }
                                            }}
                                            title="Fullscreen (f)"
                                        >
                                            <Maximize size={20} />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="video-placeholder offline">
                            {stream.status === 'scheduled' ? (
                                <div className="stream-waiting-room">
                                    <div className="waiting-room-badge">
                                        <span className="waiting-badge-dot"></span>
                                        <span>PREMIERE WAITING ROOM</span>
                                    </div>

                                    {timeLeft && timeLeft.total > 0 ? (
                                        <div className="countdown-container">
                                            <p className="countdown-subheading">BROADCAST BEGINS IN</p>
                                            <div className="countdown-grid">
                                                {timeLeft.days > 0 && (
                                                    <>
                                                        <div className="countdown-col">
                                                            <div className="countdown-box">
                                                                <span className="countdown-number">{String(timeLeft.days).padStart(2, '0')}</span>
                                                            </div>
                                                            <span className="countdown-label">DAYS</span>
                                                        </div>
                                                        {/* BUG FIX: DAYS ke baad separator add kiya — pehle missing tha */}
                                                        <div className="countdown-separator">:</div>
                                                    </>
                                                )}
                                                <div className="countdown-col">
                                                    <div className="countdown-box">
                                                        <span className="countdown-number">{String(timeLeft.hours).padStart(2, '0')}</span>
                                                    </div>
                                                    <span className="countdown-label">HOURS</span>
                                                </div>
                                                <div className="countdown-separator">:</div>
                                                <div className="countdown-col">
                                                    <div className="countdown-box">
                                                        <span className="countdown-number">{String(timeLeft.minutes).padStart(2, '0')}</span>
                                                    </div>
                                                    <span className="countdown-label">MINUTES</span>
                                                </div>
                                                <div className="countdown-separator">:</div>
                                                <div className="countdown-col">
                                                    <div className="countdown-box">
                                                        <span className="countdown-number">{String(timeLeft.seconds).padStart(2, '0')}</span>
                                                    </div>
                                                    <span className="countdown-label">SECONDS</span>
                                                </div>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="countdown-ready-state">
                                            <div className="pulse-ready-pill">
                                                <span className="pulse-ready-dot"></span>
                                                <span>STARTING SHORTLY</span>
                                            </div>
                                            <h3>The scheduled time has arrived!</h3>
                                            <p>Waiting for the host to start broadcasting with OBS...</p>
                                        </div>
                                    )}

                                    {stream.scheduledAt && (
                                        <div className="waiting-scheduled-row">
                                            <Calendar size={15} color="#94a3b8" />
                                            <span>
                                                Scheduled for {new Date(stream.scheduledAt).toLocaleString(undefined, { 
                                                    month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' 
                                                })}
                                            </span>
                                        </div>
                                    )}

                                    {!isOwner && (
                                        <button 
                                            type="button"
                                            className={`btn-waiting-reminder ${hasReminder ? 'active' : ''}`}
                                            onClick={handleToggleReminder}
                                        >
                                            {hasReminder ? <BellRing size={16} color="#22c55e" /> : <Bell size={16} />}
                                            <span>{hasReminder ? 'Reminder Set' : 'Notify Me'}</span>
                                        </button>
                                    )}

                                    {isOwner && (
                                        <div className="waiting-obs-credentials">
                                            <div className="obs-header">
                                                <span>📡 Streamer Controls</span>
                                            </div>

                                            <button
                                                type="button"
                                                className="btn-launch-browser-studio"
                                                onClick={() => setIsBroadcastingWebcam(true)}
                                            >
                                                <Sparkles size={16} /> Start In-Browser Live Stream (WebCam / Screen)
                                            </button>

                                            <div className="waiting-obs-divider">
                                                <span>— OR CONNECT VIA OBS STUDIO —</span>
                                            </div>

                                            <div className="obs-credentials-row">
                                                <div>
                                                    <span className="obs-label">RTMP URL:</span>
                                                    <code>rtmp://localhost/live</code>
                                                </div>
                                                <div>
                                                    <span className="obs-label">Stream Key:</span>
                                                    <code>{stream.streamer?.streamKey || '—'}</code>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <>
                                    <span className="video-status">OFFLINE</span>
                                    <h3>This stream has ended.</h3>
                                </>
                            )}
                        </div>
                    )}
                </div>

                {/* Stream Info Banner — title, streamer name, viewer count */}
                <div className="stream-info-banner">
                    {/* Streamer Avatar — clickable to their Public Channel */}
                    <Link to={`/channel/${streamerUsername}`} style={{ textDecoration: 'none' }} title={`Visit ${streamerName}'s channel`}>
                        <div className="streamer-avatar-large" style={{ background: avatarColor, cursor: 'pointer' }}>
                            {streamerUsername.charAt(0).toUpperCase()}
                        </div>
                    </Link>

                    <div className="stream-details">
                        <h1 className="stream-page-title">{stream.title || 'Untitled Stream'}</h1>
                        <div className="streamer-name-row">
                            <Link to={`/channel/${streamerUsername}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                                <span className="streamer-name" style={{ cursor: 'pointer' }}>{streamerName}</span>
                            </Link>
                            <span className="stream-category-tag">{stream.category || 'Just Chatting'}</span>
                        </div>
                    </div>

                    <div className="stream-actions">
                        {/* Real-time viewer count — Socket.io se update hota hai */}
                        <div className="viewers-pill">
                            <Eye size={16} />
                            <span>{Math.max(0, viewerCount || 0).toLocaleString()}</span>
                            {/* toLocaleString → 1000 ko "1,000" format mein dikhata hai */}
                        </div>

                        {/* YouTube Segmented Like & Dislike pill */}
                        <div className="stream-reaction-group">
                            <button 
                                className={`btn-like ${isLiked ? 'liked' : ''}`}
                                onClick={handleToggleLike}
                                disabled={likeLoading}
                                title={isLiked ? "Unlike broadcast" : "Like broadcast"}
                            >
                                <ThumbsUp size={16} fill={isLiked ? "#3b82f6" : "none"} color={isLiked ? "#60a5fa" : "currentColor"} />
                                <span>{likesCount.toLocaleString()}</span>
                            </button>
                            <div className="reaction-divider"></div>
                            <button 
                                className={`btn-dislike ${isDisliked ? 'disliked' : ''}`}
                                onClick={handleToggleDislike}
                                disabled={dislikeLoading}
                                title={isDisliked ? "Remove dislike" : "Dislike broadcast"}
                            >
                                <ThumbsDown size={16} fill={isDisliked ? "#ef4444" : "none"} color={isDisliked ? "#f87171" : "currentColor"} />
                            </button>
                        </div>

                        {/* Share button */}
                        <button 
                            className="btn-share"
                            onClick={handleShare}
                            title="Share stream link"
                        >
                            <Share2 size={16} />
                        </button>
                        
                        {isOwner && stream.status !== 'ended' ? (
                            <button 
                                className="btn-end-stream" 
                                onClick={() => setShowEndConfirm(true)} 
                                disabled={isEnding}
                                style={{ marginLeft: '10px' }}
                                title="End live stream"
                            >
                                ⏹ End Stream
                            </button>
                        ) : !isOwner && (
                            <button 
                                className={`btn-follow ${isFollowing ? 'following' : ''}`}
                                onClick={handleToggleFollow}
                                disabled={followLoading}
                            >
                                <Heart size={16} fill={isFollowing ? '#ec4899' : 'none'} color={isFollowing ? '#ec4899' : 'currentColor'} />
                                {isFollowing ? 'Following' : 'Follow'}
                            </button>
                        )}
                        
                        <button className="btn-icon">
                            <Shield size={18} />
                        </button>
                    </div>
                </div>

                {/* About Section */}
                <div className="stream-about">
                    <h3>About {streamerUsername}</h3>
                    <p>{stream.description || 'Welcome to my channel! Enjoy the stream.'}</p>
                </div>

            </div>

            {/* ═══ RIGHT SIDE — LIVE CHAT ═══ */}
            <div className={`stream-chat-sidebar ${isChatCollapsed ? 'collapsed' : ''}`}>

                {/* Chat Header */}
                <div className="chat-header">
                    <div className="chat-header-title-wrap">
                        <button 
                            className="btn-chat-toggle"
                            onClick={() => setIsChatCollapsed(true)}
                            title="Collapse chat"
                        >
                            <PanelRightClose size={16} />
                        </button>
                        <h3>Stream Chat</h3>
                    </div>

                    <div className="chat-header-right">
                        {isOwner && (
                            <>
                                {/* Chat Moderation Controls Menu */}
                                <div className="chat-mod-wrapper" ref={modMenuRef}>
                                    <button
                                        className={`btn-chat-mod-toggle ${showModMenu ? 'active' : ''}`}
                                        onClick={() => setShowModMenu(prev => !prev)}
                                        title="Chat Moderation Controls"
                                    >
                                        <SlidersHorizontal size={15} />
                                    </button>

                                    {showModMenu && (
                                        <div className="chat-mod-popup">
                                            <div className="chat-mod-popup-header">
                                                <span>Chat Moderation</span>
                                            </div>

                                            {/* Slow Mode Selector */}
                                            <div className="chat-mod-section">
                                                <span className="chat-mod-label">Slow Mode</span>
                                                <div className="chat-mod-pills">
                                                    {[0, 5, 10, 30].map(sec => (
                                                        <button
                                                            key={sec}
                                                            type="button"
                                                            className={`mod-pill ${slowModeSeconds === sec ? 'active' : ''}`}
                                                            onClick={() => handleSetSlowMode(sec)}
                                                        >
                                                            {sec === 0 ? 'Off' : `${sec}s`}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>

                                            {/* Clear Chat Button */}
                                            <button
                                                type="button"
                                                className="btn-chat-clear-all"
                                                onClick={handleClearChat}
                                            >
                                                <Trash2 size={13} /> Clear Entire Chat
                                            </button>
                                        </div>
                                    )}
                                </div>

                                <button
                                    className={`btn-chat-pin-toggle ${showPinInput ? 'active' : ''}`}
                                    onClick={() => setShowPinInput(prev => !prev)}
                                    title={pinnedMessage ? "Change pinned announcement" : "Pin an announcement"}
                                >
                                    <Pin size={16} />
                                </button>
                            </>
                        )}
                        <Users size={18} color="#888" />
                    </div>
                </div>

                {/* Streamer Pin Input Box */}
                {showPinInput && isOwner && (
                    <div className="pinned-input-box">
                        <input
                            type="text"
                            placeholder="Write an announcement to pin..."
                            value={pinText}
                            onChange={(e) => setPinText(e.target.value)}
                            maxLength={150}
                            autoFocus
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault()
                                    handlePinMessage(pinText)
                                }
                            }}
                        />
                        <div className="pinned-input-actions">
                            <button 
                                className="btn-pin-submit" 
                                onClick={() => handlePinMessage(pinText)}
                                disabled={!pinText.trim()}
                            >
                                Pin
                            </button>
                            <button 
                                className="btn-pin-cancel" 
                                onClick={() => {
                                    setShowPinInput(false)
                                    setPinText('')
                                }}
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                )}

                {/* Pinned Announcement Banner */}
                {pinnedMessage && (
                    <div className="pinned-chat-banner">
                        <div className="pinned-icon-badge">
                            <Pin size={14} />
                        </div>
                        <div className="pinned-content">
                            <div className="pinned-meta">
                                <span className="pinned-by">Pinned by {pinnedMessage.pinnedBy}</span>
                                {pinnedMessage.pinnedAt && (
                                    <span className="pinned-time">
                                        • {new Date(pinnedMessage.pinnedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                )}
                            </div>
                            <p className="pinned-text">{pinnedMessage.message}</p>
                        </div>
                        {isOwner && (
                            <button 
                                className="btn-unpin-banner"
                                onClick={handleUnpinMessage}
                                title="Unpin announcement"
                            >
                                <X size={15} />
                            </button>
                        )}
                    </div>
                )}

                {/* Active Pinned Super Chat Banner */}
                {activePinnedSuperChat && (
                    <div className="chat-superchat-pinned-banner" style={{ borderBottomColor: activePinnedSuperChat.color }}>
                        <div className="sc-pinned-left">
                            <span className="sc-pinned-badge" style={{ background: activePinnedSuperChat.color }}>
                                ₹{activePinnedSuperChat.amount}
                            </span>
                            <span className="sc-pinned-author">{activePinnedSuperChat.username}:</span>
                            {activePinnedSuperChat.message && (
                                <span className="sc-pinned-msg">{activePinnedSuperChat.message}</span>
                            )}
                        </div>
                        <div className="sc-pinned-timer">
                            <Clock size={11} /> {superChatCountdown}s
                        </div>
                    </div>
                )}

                {/* Messages Area — overflow-y: auto se scroll hota hai */}
                <div className="chat-messages">
                    {messages.length === 0 ? (
                        // Koi message nahi → placeholder dikhao
                        <div className="chat-messages-empty">
                            <p>No messages yet.</p>
                            <span>Be the first to chat! 👋</span>
                        </div>
                    ) : (
                        // Messages list — index key use kar rahe hain
                        // (ideal hota message ID use karna, future improvement)
                        messages.map((msg, index) => {
                            if (msg.system) {
                                return (
                                    <div key={msg.id || index} className="chat-system-message-row">
                                        <span>{msg.message}</span>
                                    </div>
                                )
                            }

                            if (msg.isSuperChat) {
                                return (
                                    <div key={msg.id || index} className="chat-superchat-item" style={{ borderLeft: `4px solid ${msg.color}` }}>
                                        <div className="sc-item-header" style={{ background: `linear-gradient(90deg, ${msg.color} 0%, #1e1b4b 100%)` }}>
                                            <span className="sc-item-author">{msg.username}</span>
                                            <span className="sc-item-badge">₹{msg.amount} Super Chat</span>
                                        </div>
                                        {msg.message && (
                                            <div className="sc-item-body">
                                                {msg.message}
                                            </div>
                                        )}
                                    </div>
                                )
                            }

                            // Logic: Kya pichla message bhi ishi user ne bheja tha?
                            const isSameUser = index > 0 && !messages[index - 1].system && messages[index - 1].username === msg.username
                            
                            const timeString = msg.timestamp 
                                ? new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) 
                                : ''
                            const userColor = getRandomColor(msg.username)
                            
                            return (
                                <div key={msg.id || index} className={`chat-message-item ${isSameUser ? 'same-user' : ''}`}>
                                    {isSameUser ? (
                                        <div className="chat-avatar-spacer"></div>
                                    ) : (
                                        <div className="chat-avatar" style={{ background: userColor }}>
                                            {msg.username.charAt(0).toUpperCase()}
                                        </div>
                                    )}

                                    <div className="chat-message-content">
                                        {!isSameUser && (
                                            <div className="chat-message-header">
                                                <span className="chat-username" style={{ color: userColor }}>
                                                    {msg.username}
                                                </span>
                                                <span className="chat-timestamp">{timeString}</span>
                                                {isOwner && (
                                                    <div className="chat-msg-actions">
                                                        <button
                                                            className="btn-msg-mod-action"
                                                            onClick={() => handlePinMessage(msg.message)}
                                                            title="Pin message"
                                                        >
                                                            <Pin size={11} />
                                                        </button>
                                                        {msg.id && (
                                                            <button
                                                                className="btn-msg-mod-action delete"
                                                                onClick={() => handleDeleteMessage(msg.id)}
                                                                title="Delete message"
                                                            >
                                                                <Trash2 size={11} />
                                                            </button>
                                                        )}
                                                        <button
                                                            className="btn-msg-mod-action timeout"
                                                            onClick={() => handleTimeoutUser(msg.username)}
                                                            title={`Timeout ${msg.username} for 60s`}
                                                        >
                                                            <Clock size={11} />
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                        <span className="chat-text">{msg.message}</span>
                                    </div>
                                </div>
                            )
                        })
                    )}
                    {/* Invisible div — scrollIntoView() isko target karta hai */}
                    <div ref={messagesEndRef} />
                </div>

                {/* Emoji Picker + Chat Input — ref se click outside detect karte hain */}
                <div className="emoji-picker-wrapper" ref={emojiPickerRef}>

                    {/* Emoji picker popup — showEmojiPicker true hone pe dikhta hai */}
                    {showEmojiPicker && (
                        <div className="emoji-picker-popup">
                            <EmojiPicker
                                onEmojiClick={onEmojiClick}  // Emoji select pe call hoga
                                theme="dark"
                                width={300}
                                height={380}
                                skinTonesDisabled
                                previewConfig={{ showPreview: false }}
                            />
                        </div>
                    )}

                    {/* Slow Mode Indicator Pill */}
                    {slowModeSeconds > 0 && (
                        <div className="chat-slow-mode-bar">
                            <Clock size={12} />
                            <span>Slow mode is active ({slowModeSeconds}s)</span>
                        </div>
                    )}

                    {/* Chat Input Form */}
                    <form className="chat-input-box" onSubmit={sendMessage}>
                        {/* 😊 Button — emoji picker toggle */}
                        <button
                            type="button"
                            className={`btn-emoji ${showEmojiPicker ? 'active' : ''}`}
                            onClick={() => setShowEmojiPicker(prev => !prev)}
                            disabled={!user || isTimedOut || slowModeCooldown > 0}
                            title="Emoji picker"
                        >
                            <Smile size={18} />
                        </button>

                        {/* 💎 Button — Super Chat */}
                        <button
                            type="button"
                            className="btn-chat-superchat"
                            onClick={() => setShowSuperChatModal(true)}
                            disabled={!user}
                            title="Send Super Chat (₹)"
                        >
                            <Sparkles size={17} />
                        </button>

                        {/* Text Input */}
                        <input
                            type="text"
                            placeholder={
                                isTimedOut 
                                    ? `You are timed out (${timeoutSecondsRemaining}s)` 
                                    : slowModeCooldown > 0 
                                        ? `Slow mode active (${slowModeCooldown}s)...` 
                                        : user 
                                            ? 'Send a message...' 
                                            : 'Login to chat'
                            }
                            value={chatInput}
                            onChange={(e) => setChatInput(e.target.value)}
                            disabled={!user || isTimedOut || (!isOwner && slowModeCooldown > 0)}
                            maxLength={200}
                        />

                        {/* Send Button */}
                        <button
                            type="submit"
                            className="btn-chat"
                            title="Send message"
                            disabled={!user || !chatInput.trim() || isTimedOut || (!isOwner && slowModeCooldown > 0)}
                        >
                            {slowModeCooldown > 0 && !isOwner ? (
                                <span style={{ fontSize: '0.75rem', fontWeight: 700 }}>{slowModeCooldown}s</span>
                            ) : (
                                <Send size={16} />
                            )}
                        </button>
                    </form>
                </div>
            </div>

            {/* ═══ END STREAM CONFIRMATION POPUP ═══ */}
            {showEndConfirm && (
                <div className="stream-modal-overlay">
                    <div className="stream-modal">
                        <h3>Are you sure?</h3>
                        <p>Do you really want to end this stream? This action cannot be undone.</p>
                        <div style={{ background: '#ef444415', border: '1px solid #ef444450', padding: '10px', borderRadius: '8px', marginBottom: '20px' }}>
                            <p style={{ margin: 0, color: '#ef4444', fontSize: '0.85rem' }}>
                                ⚠️ <strong>Reminder:</strong> Please also stop your streaming software (OBS) to completely disconnect.
                            </p>
                        </div>
                        <div className="stream-modal-actions">
                            <button className="btn-modal-cancel" onClick={() => setShowEndConfirm(false)} disabled={isEnding}>Cancel</button>
                            <button className="btn-modal-danger" onClick={handleEndStream} disabled={isEnding}>
                                {isEnding ? 'Ending...' : 'Yes, End Stream'}
                            </button>
                        </div>
                    </div>
                </div>
            )}



            {/* ═══ SHARE TOAST NOTIFICATION ═══ */}
            {shareToast && (
                <div className="toast-notification top-right">
                    <Check size={16} color="#22c55e" />
                    <span>Stream link copied to clipboard!</span>
                </div>
            )}

            {/* ═══ REMINDER TOAST NOTIFICATION ═══ */}
            {reminderToast && (
                <div className="toast-notification top-right">
                    <BellRing size={16} color="#22c55e" />
                    <span>{reminderToast}</span>
                </div>
            )}

            {/* ═══ SUPER CHAT MODAL ═══ */}
            <SuperChatModal
                isOpen={showSuperChatModal}
                onClose={() => setShowSuperChatModal(false)}
                onSendSuperChat={handleSendSuperChat}
            />

        </div>
    )
}

export default StreamPage
