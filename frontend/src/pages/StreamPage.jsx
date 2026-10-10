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

import { useParams, useNavigate } from 'react-router-dom'
// useParams → URL se :id nikalta hai
// Example: URL = /stream/64abc123 → const { id } = useParams() → id = "64abc123"

import { Eye, Users, Shield, Heart, Send, Smile, Play, Pause, VolumeX, Volume2, Maximize, ArrowLeft } from 'lucide-react'
import { io } from 'socket.io-client'
// io → Socket.io client function — server se connect karne ke liye

import EmojiPicker from 'emoji-picker-react'
// Emoji picker component — click pe floating panel dikhata hai

import { useAuth } from '../context/AuthContext'
// Logged in user ka data chahiye (username for chat, disable input if not logged in)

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
    const [showControls, setShowControls] = useState(false)
    const [showEndConfirm, setShowEndConfirm] = useState(false) // Popup state
    const [isEnding, setIsEnding] = useState(false) // API call state rokne ke liye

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
            hlsInstance.on(Hls.Events.MANIFEST_PARSED, () => {
                console.log('[HLS.js] Manifest parsed — attempting autoplay')
                if (videoRef.current) {
                    // React 'muted' attribute is sometimes ignored by the DOM, forcing it here ensures autoplay works
                    videoRef.current.muted = true
                    videoRef.current.play().catch(err => {
                        console.log('[HLS.js] Autoplay blocked by browser:', err.message)
                    })
                }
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
            setViewerCount(count)
            // on → event sunna (receive karna)
        })

        // Server se chat messages sunna shuru karo
        socket.on('chat-message', (payload) => {
            // payload = { username, message, timestamp }
            setMessages(prev => [...prev, payload])
            // prev → pehle wale messages
            // [...prev, payload] → spread operator — naya message add karo end mein
        })

        // Cleanup function — React yeh run karta hai jab:
        //   1. Component unmount ho (page se chale jaao)
        //   2. id dependency change ho
        return () => {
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
        // e.preventDefault() → form submit ka default behavior rokta hai (page reload)

        if (!chatInput.trim() || !socketRef.current) return
        // .trim() → spaces-only message nahi bhejna
        // socketRef.current check → socket connected hai ya nahi

        // Server ko message bhejo — socket.js mein 'chat-message' event handle hoga
        socketRef.current.emit('chat-message', {
            streamId: id,                       // Kaun sa room
            message: chatInput,                 // Message text
            username: user?.username || 'Guest' // Kaun bhej raha hai
        })

        setChatInput('')             // Input box saaf karo
        setShowEmojiPicker(false)   // Emoji picker band karo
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
                // TURANT local state update karo taaki 'End Stream' button gayab ho jaye
                // (Polling ka 5 second wait na karna pade)
                setStream(prev => ({ ...prev, status: 'ended' }))
            } else {
                const errData = await res.json()
                alert("Server returned error: " + (errData.message || JSON.stringify(errData)))
            }
        } catch (err) {
            console.error("Failed to end stream:", err)
            alert("Network error: " + err.message)
        } finally {
            setIsEnding(false)
        }
    }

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

    // ── Helper values ─────────────────────────────────────────────────
    const streamerUsername = stream.streamer?.username || 'Unknown'
    // stream.streamer → populated object (backend mein .populate() se aata hai)
    // ?.username → optional chaining — agar streamer null ho toh crash nahi

    const streamerName = stream.streamer?.name || streamerUsername
    const avatarColor = getRandomColor(streamerUsername)

    // ── Render ────────────────────────────────────────────────────────
    return (
        <div className="stream-layout">
            {/* Layout: 2 columns — Left (video + info) | Right (chat) */}

            {/* ═══ LEFT SIDE ═══ */}
            <div className="stream-main">

                {/* Back Button (Top Left) */}
                <div style={{ marginBottom: '10px' }}>
                    <button 
                        className="btn-back-stream" 
                        onClick={() => navigate('/')}
                    >
                        <ArrowLeft size={16} />
                        Back to Home
                    </button>
                </div>

                {/* Video Player — abhi placeholder hai
                    Step 3 (RTMP) mein yahan actual video player lagega (HLS.js/Video.js) */}
                <div 
                    className="video-container"
                    onMouseEnter={() => setShowControls(true)}
                    onMouseLeave={() => setShowControls(false)}
                >
                    {stream.status === 'live' ? (
                        <div className="custom-player-wrapper">
                            {/* HLS.js yahan <video> element se attach hoga */}
                            <video
                                ref={videoRef}
                                autoPlay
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
                                style={{ width: '100%', height: '100%', background: '#000', cursor: 'pointer' }}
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
                                        <button 
                                            className="player-btn"
                                            onClick={() => {
                                                if (videoRef.current.requestFullscreen) {
                                                    videoRef.current.requestFullscreen();
                                                }
                                            }}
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
                                <>
                                    <span className="video-status">⏳ SCHEDULED</span>
                                    <h3>Stream is ready — connect OBS to go live!</h3>
                                    <p>RTMP URL: <code>rtmp://localhost/live</code></p>
                                    <p>Stream Key: <code>{stream.streamer?.streamKey || '—'}</code></p>
                                </>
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
                    {/* Streamer Avatar — initials + color from username hash */}
                    <div className="streamer-avatar-large" style={{ background: avatarColor }}>
                        {streamerUsername.charAt(0).toUpperCase()}
                    </div>

                    <div className="stream-details">
                        <h1 className="stream-page-title">{stream.title || 'Untitled Stream'}</h1>
                        <div className="streamer-name-row">
                            <span className="streamer-name">{streamerName}</span>
                            <span className="stream-category-tag">Just Chatting</span>
                        </div>
                    </div>

                    <div className="stream-actions">
                        {/* Real-time viewer count — Socket.io se update hota hai */}
                        <div className="viewers-pill">
                            <Eye size={16} />
                            <span>{viewerCount.toLocaleString()}</span>
                            {/* toLocaleString → 1000 ko "1,000" format mein dikhata hai */}
                        </div>
                        
                        {isOwner && stream.status !== 'ended' ? (
                            <button className="btn-end-stream" onClick={() => setShowEndConfirm(true)} style={{ marginLeft: '10px' }}>
                                ⏹ End Stream
                            </button>
                        ) : (
                            <button className="btn-follow">
                                <Heart size={16} /> Follow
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
                    <p>Welcome to my channel! Enjoy the stream.</p>
                </div>

            </div>

            {/* ═══ RIGHT SIDE — LIVE CHAT ═══ */}
            <div className="stream-chat-sidebar">

                {/* Chat Header */}
                <div className="chat-header">
                    <h3>Stream Chat</h3>
                    <Users size={18} color="#888" />
                </div>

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
                            // Logic: Kya pichla message bhi ishi user ne bheja tha?
                            const isSameUser = index > 0 && messages[index - 1].username === msg.username
                            
                            const timeString = msg.timestamp 
                                ? new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) 
                                : ''
                            const userColor = getRandomColor(msg.username)
                            
                            return (
                                <div key={index} className={`chat-message-item ${isSameUser ? 'same-user' : ''}`}>
                                    {/* Agar same user hai, toh avatar nahi dikhayenge, sirf ek empty spacer denge */}
                                    {isSameUser ? (
                                        <div className="chat-avatar-spacer"></div>
                                    ) : (
                                        <div className="chat-avatar" style={{ background: userColor }}>
                                            {msg.username.charAt(0).toUpperCase()}
                                        </div>
                                    )}

                                    <div className="chat-message-content">
                                        {/* Same user pe naam aur time bhi hide karenge */}
                                        {!isSameUser && (
                                            <div className="chat-message-header">
                                                <span className="chat-username" style={{ color: userColor }}>
                                                    {msg.username}
                                                </span>
                                                <span className="chat-timestamp">{timeString}</span>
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

                    {/* Chat Input Form */}
                    <form className="chat-input-box" onSubmit={sendMessage}>
                        {/* 😊 Button — emoji picker toggle */}
                        <button
                            type="button"  // type="button" zaroori hai — warna form submit ho jaata
                            className={`btn-emoji ${showEmojiPicker ? 'active' : ''}`}
                            // Template literal + ternary → active class add/remove
                            onClick={() => setShowEmojiPicker(prev => !prev)}
                            // prev => !prev → toggle: true→false, false→true
                            disabled={!user}
                            title="Emoji picker"
                        >
                            <Smile size={18} />
                        </button>

                        {/* Text Input */}
                        <input
                            type="text"
                            placeholder={user ? 'Send a message...' : 'Login to chat'}
                            // Ternary → logged out hone pe hint dikhao
                            value={chatInput}                          // Controlled input
                            onChange={(e) => setChatInput(e.target.value)}
                            disabled={!user}   // Logged out → type nahi kar sakte
                            maxLength={200}    // Max 200 characters
                        />

                        {/* Send Button */}
                        <button
                            type="submit"
                            className="btn-chat"
                            disabled={!user || !chatInput.trim()}
                        // Disabled: logged out hai ya empty message hai
                        >
                            <Send size={15} />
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

        </div>
    )
}

export default StreamPage
