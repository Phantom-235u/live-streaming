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

import { useState, useEffect, useRef } from 'react'
// useState  → reactive variables (change hone pe re-render hota hai)
// useEffect → side effects ke liye (API calls, socket connect, event listeners)
// useRef    → DOM elements ya mutable values store karne ke liye (re-render nahi karta)

import { useParams } from 'react-router-dom'
// useParams → URL se :id nikalta hai
// Example: URL = /stream/64abc123 → const { id } = useParams() → id = "64abc123"

import { Eye, Users, Shield, Heart, Send, Smile } from 'lucide-react'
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

    // ── Refs — re-render nahi karte, but value yaad rakhte hain ──────
    const socketRef = useRef(null)
    // socketRef.current = socket object
    // Ref use kiya hai kyunki agar state use karte toh har re-render pe naya socket banta

    const messagesEndRef = useRef(null)
    // Yeh ek invisible div hai chat ke end mein
    // scrollIntoView() call karke chat auto-scroll karte hain neeche

    const emojiPickerRef = useRef(null)
    // Emoji picker wrapper ka ref — click outside detect karne ke liye

    // ── 1. Stream data fetch (ek baar, page load pe) ──────────────────
    useEffect(() => {
        async function fetchStream() {
            try {
                // Public route hai — koi token nahi chahiye
                const res = await fetch(`http://localhost:5000/api/v1/streams/${id}`)
                const data = await res.json()

                if (res.ok) {
                    setStream(data.data)         // Stream object state mein save karo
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
    // [id] dependency → agar URL ka :id change ho toh dobara fetch karo

    // ── 2. Socket.io connect + stream room join ────────────────────────
    useEffect(() => {
        if (!id) return

        // Backend se WebSocket connection banao
        const socket = io('http://localhost:5000')
        socketRef.current = socket  // Ref mein save karo taaki sendMessage function use kar sake

        // Server ko batao: "main is stream ka room join karna chahta hoon"
        // Server socket.js mein 'join-stream' event handle karta hai
        socket.emit('join-stream', { streamId: id })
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

                {/* Video Player — abhi placeholder hai
                    Step 3 (RTMP) mein yahan actual video player lagega (HLS.js/Video.js) */}
                <div className="video-container">
                    {stream.status === 'live' ? (
                        <div className="video-placeholder live">
                            <span className="video-status">🔴 LIVE</span>
                            <h3>Waiting for video signal...</h3>
                            <p>(RTMP integration pending)</p>
                        </div>
                    ) : (
                        <div className="video-placeholder offline">
                            <span className="video-status">OFFLINE</span>
                            <h3>This stream has ended.</h3>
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
                        <button className="btn-follow">
                            <Heart size={16} /> Follow
                        </button>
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
                        messages.map((msg, index) => (
                            <div key={index} className="chat-message-item">
                                {/* Username — unique color har user ke liye */}
                                <span
                                    className="chat-username"
                                    style={{ color: getRandomColor(msg.username) }}
                                >
                                    {msg.username}
                                </span>
                                <span className="chat-text">{msg.message}</span>
                            </div>
                        ))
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

        </div>
    )
}

export default StreamPage
