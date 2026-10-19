// ─────────────────────────────────────────────────────────────────
// BroadcastStudioModal.jsx — In-Browser Live Streaming Studio
//
// Features:
//   1. Direct In-Browser Live Broadcasting (No OBS Studio needed!)
//   2. WebCam & Screen Share with 3 Layouts:
//      - 📷 Camera Only
//      - 🖥️ Screen Share Only
//      - 👥 Screen Share + Camera PiP (Corner Overlay)
//   3. Live Web Audio VU Level Meter (reacts to microphone voice)
//   4. Device Selectors: Choose Camera and Microphone devices
//   5. Live Canvas Compositor (steady 720p 30fps output)
//   6. MediaRecorder -> WebSocket chunks -> FFmpeg RTMP relay
//   7. Real-time broadcasting metrics (Time live, FPS, Bitrate)
//   8. Embedded Live Chat for real-time viewer interaction
// ─────────────────────────────────────────────────────────────────

import { useState, useEffect, useRef } from 'react'
import { io } from 'socket.io-client'
import { API_BASE_URL, SOCKET_URL } from '../config/api'
import {
    Camera,
    CameraOff,
    Mic,
    MicOff,
    Monitor,
    MonitorOff,
    Radio,
    Square,
    X,
    Settings,
    Layers,
    MessageSquare,
    AlertCircle,
    CheckCircle,
    Volume2,
    Sparkles,
    ExternalLink
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'

const CATEGORIES = [
    'Just Chatting',
    'Gaming',
    'Software & Coding',
    'Music & Performing',
    'Tech & Science',
    'Creative & Art'
]

export default function BroadcastStudioModal({
    isOpen,
    onClose,
    initialStreamId,
    streamTitle: propStreamTitle,
    streamCategory: propCategory,
    onStreamStarted,
    onStreamEnded
}) {
    const { user } = useAuth()

    // ── Studio State ──
    const [layout, setLayout] = useState('camera') // 'camera' | 'screen'
    const [isCamEnabled, setIsCamEnabled] = useState(true)
    const [isMicEnabled, setIsMicEnabled] = useState(true)
    const [isScreenSharing, setIsScreenSharing] = useState(false)
    const [videoDevices, setVideoDevices] = useState([])
    const [audioDevices, setAudioDevices] = useState([])
    const [selectedVideoDevice, setSelectedVideoDevice] = useState('')
    const [selectedAudioDevice, setSelectedAudioDevice] = useState('')

    // Stream metadata (passed from Go Live page or parent)
    const streamTitle = propStreamTitle?.trim() || `${user?.name || user?.username || 'Creator'}'s Live Stream`
    const category = propCategory || 'Just Chatting'

    // Stream Status
    const [isBroadcasting, setIsBroadcasting] = useState(false)
    const [broadcastDuration, setBroadcastDuration] = useState(0)
    const [activeStreamId, setActiveStreamId] = useState(initialStreamId || null)
    const [errorMsg, setErrorMsg] = useState('')
    const [successMsg, setSuccessMsg] = useState('')
    const [vuLevel, setVuLevel] = useState(0) // 0 to 100 for mic volume bar

    // Live Chat in Studio
    const [chatMessages, setChatMessages] = useState([])
    const [chatInput, setChatInput] = useState('')

    // ── Internal Refs ──
    const camStreamRef = useRef(null)
    const screenStreamRef = useRef(null)
    const camVideoRef = useRef(null)
    const screenVideoRef = useRef(null)
    const canvasRef = useRef(null)
    const previewCanvasRef = useRef(null)
    const audioContextRef = useRef(null)
    const mediaRecorderRef = useRef(null)
    const socketRef = useRef(null)
    const animFrameRef = useRef(null)
    const vuIntervalRef = useRef(null)
    const timerIntervalRef = useRef(null)

    // Load available media devices
    useEffect(() => {
        if (!isOpen) return

        async function getDevices() {
            try {
                // Request initial permissions so labels appear in enumerateDevices
                const initialStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true }).catch(() => null)
                const devices = await navigator.mediaDevices.enumerateDevices()

                const videoInputs = devices.filter(d => d.kind === 'videoinput')
                const audioInputs = devices.filter(d => d.kind === 'audioinput')

                setVideoDevices(videoInputs)
                setAudioDevices(audioInputs)

                if (videoInputs.length > 0 && !selectedVideoDevice) {
                    setSelectedVideoDevice(videoInputs[0].deviceId)
                }
                if (audioInputs.length > 0 && !selectedAudioDevice) {
                    setSelectedAudioDevice(audioInputs[0].deviceId)
                }

                // Stop initial probe stream
                if (initialStream) {
                    initialStream.getTracks().forEach(t => t.stop())
                }
            } catch (err) {
                console.warn('Could not enumerate devices:', err)
            }
        }

        getDevices()
    }, [isOpen])

    // ── Master Hardware Cleanup (Stops camera, mic, screen share, recorder, timers) ──
    function cleanupAllStreams() {
        console.log('[Studio] Stopping all hardware devices and cleaning up streams...')

        // 1. Explicitly stop all camera and microphone tracks so the camera flash/LED turns OFF
        if (camStreamRef.current) {
            camStreamRef.current.getTracks().forEach(t => {
                try {
                    t.stop()
                } catch (e) {}
            })
            camStreamRef.current = null
        }
        if (camVideoRef.current) {
            camVideoRef.current.srcObject = null
        }

        // 2. Explicitly stop all screen share tracks
        if (screenStreamRef.current) {
            screenStreamRef.current.getTracks().forEach(t => {
                try {
                    t.stop()
                } catch (e) {}
            })
            screenStreamRef.current = null
        }
        if (screenVideoRef.current) {
            screenVideoRef.current.srcObject = null
        }

        // 3. Stop MediaRecorder if running
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            try {
                mediaRecorderRef.current.stop()
            } catch (e) {}
            mediaRecorderRef.current = null
        }

        // 4. Close Web Audio Context
        if (audioContextRef.current) {
            try {
                audioContextRef.current.close().catch(() => {})
            } catch (e) {}
            audioContextRef.current = null
        }

        // 5. Clear all timers and animation frames
        if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current)
        if (vuIntervalRef.current) clearInterval(vuIntervalRef.current)
        if (timerIntervalRef.current) clearInterval(timerIntervalRef.current)

        // 6. Stop Socket broadcast relay
        if (socketRef.current) {
            try {
                socketRef.current.emit('browser-stream:stop', {})
                socketRef.current.disconnect()
            } catch (e) {}
            socketRef.current = null
        }

        setIsBroadcasting(false)
        setIsScreenSharing(false)
        setIsCamEnabled(false)
        setVuLevel(0)
    }

    // ── Global Cleanup on Close, Navigation, or Unmount ──
    useEffect(() => {
        if (!isOpen) {
            cleanupAllStreams()
        }
        return () => {
            cleanupAllStreams()
        }
    }, [isOpen])

    // Cleanup on browser tab close / refresh
    useEffect(() => {
        const handleUnload = () => {
            cleanupAllStreams()
        }
        window.addEventListener('beforeunload', handleUnload)
        return () => {
            window.removeEventListener('beforeunload', handleUnload)
        }
    }, [])

    // ── Start / Switch Camera & Mic ──
    useEffect(() => {
        if (!isOpen) return

        let active = true

        async function initCamera() {
            try {
                // Stop existing camera stream before opening new one
                if (camStreamRef.current) {
                    camStreamRef.current.getTracks().forEach(t => {
                        try { t.stop() } catch (e) {}
                    })
                    camStreamRef.current = null
                }

                if (selectedVideoDevice === 'none') {
                    // Audio-only mode requested
                    const audioStream = await navigator.mediaDevices.getUserMedia({
                        audio: selectedAudioDevice ? { deviceId: { exact: selectedAudioDevice } } : true,
                        video: false
                    })
                    if (!active) {
                        audioStream.getTracks().forEach(t => t.stop())
                        return
                    }
                    camStreamRef.current = audioStream
                    setupAudioAnalyser(audioStream)
                    setIsCamEnabled(false)
                    setErrorMsg('')
                    return
                }

                const constraints = {
                    video: selectedVideoDevice
                        ? { deviceId: { exact: selectedVideoDevice }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }
                        : { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
                    audio: selectedAudioDevice
                        ? { deviceId: { exact: selectedAudioDevice } }
                        : true
                }

                const stream = await navigator.mediaDevices.getUserMedia(constraints)
                if (!active) {
                    stream.getTracks().forEach(t => t.stop())
                    return
                }

                camStreamRef.current = stream

                if (camVideoRef.current) {
                    camVideoRef.current.srcObject = stream
                    camVideoRef.current.play().catch(() => {})
                }

                // Setup VU meter for microphone
                setupAudioAnalyser(stream)
                setIsCamEnabled(true)
                setErrorMsg('')
            } catch (err) {
                console.error('Camera/Mic access error:', err)
                // Fallback: try audio only if camera is unavailable or denied
                try {
                    const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true })
                    if (!active) {
                        audioOnly.getTracks().forEach(t => t.stop())
                        return
                    }
                    camStreamRef.current = audioOnly
                    setupAudioAnalyser(audioOnly)
                    setIsCamEnabled(false)
                    setErrorMsg('Camera unavailable — audio microphone is active.')
                } catch (audioErr) {
                    setErrorMsg('Could not access Camera or Microphone. Please check browser permissions.')
                }
            }
        }

        initCamera()

        return () => {
            active = false
            // Shut off camera hardware immediately when effect unmounts or device changes
            if (camStreamRef.current) {
                camStreamRef.current.getTracks().forEach(t => {
                    try { t.stop() } catch (e) {}
                })
                camStreamRef.current = null
            }
            if (camVideoRef.current) {
                camVideoRef.current.srcObject = null
            }
        }
    }, [isOpen, selectedVideoDevice, selectedAudioDevice])

    // ── Web Audio Analyser (VU Meter) ──
    function setupAudioAnalyser(stream) {
        try {
            if (audioContextRef.current) {
                audioContextRef.current.close().catch(() => {})
            }

            const audioCtx = new (window.AudioContext || window.webkitAudioContext)()
            audioContextRef.current = audioCtx

            const audioTrack = stream.getAudioTracks()[0]
            if (!audioTrack) return

            const source = audioCtx.createMediaStreamSource(new MediaStream([audioTrack]))
            const analyser = audioCtx.createAnalyser()
            analyser.fftSize = 64
            source.connect(analyser)

            const dataArray = new Uint8Array(analyser.frequencyBinCount)

            if (vuIntervalRef.current) clearInterval(vuIntervalRef.current)

            vuIntervalRef.current = setInterval(() => {
                if (!isMicEnabled) {
                    setVuLevel(0)
                    return
                }
                analyser.getByteFrequencyData(dataArray)
                let sum = 0
                for (let i = 0; i < dataArray.length; i++) {
                    sum += dataArray[i]
                }
                const avg = sum / dataArray.length
                const level = Math.min(100, Math.round((avg / 128) * 100))
                setVuLevel(level)
            }, 60)
        } catch (e) {
            console.warn('Audio analyser error:', e)
        }
    }

    // ── Toggle Microphone Mute ──
    function toggleMic() {
        if (!camStreamRef.current) return
        const audioTracks = camStreamRef.current.getAudioTracks()
        const newState = !isMicEnabled
        audioTracks.forEach(t => {
            t.enabled = newState
        })
        setIsMicEnabled(newState)
        if (!newState) setVuLevel(0)
    }

    // ── Toggle Camera On/Off (Releases hardware and turns off flash/LED) ──
    async function toggleCamera() {
        const nextState = !isCamEnabled

        if (nextState) {
            // Turning ON: Request camera stream & attach track
            try {
                setErrorMsg('')
                const constraints = {
                    video: selectedVideoDevice && selectedVideoDevice !== 'none'
                        ? { deviceId: { exact: selectedVideoDevice }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }
                        : { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }
                }
                const newVideoStream = await navigator.mediaDevices.getUserMedia(constraints)
                const newVideoTrack = newVideoStream.getVideoTracks()[0]
                if (newVideoTrack) {
                    if (!camStreamRef.current) {
                        camStreamRef.current = new MediaStream()
                    }
                    // Remove any old dead video tracks
                    camStreamRef.current.getVideoTracks().forEach(t => {
                        try { t.stop() } catch (e) {}
                        camStreamRef.current.removeTrack(t)
                    })
                    camStreamRef.current.addTrack(newVideoTrack)

                    if (camVideoRef.current) {
                        camVideoRef.current.srcObject = camStreamRef.current
                        camVideoRef.current.play().catch(() => {})
                    }
                    setIsCamEnabled(true)
                }
            } catch (err) {
                console.error('Camera turn-on error:', err)
                setErrorMsg('Could not activate camera. Please check device connection or permissions.')
            }
        } else {
            // Turning OFF: Explicitly stop video tracks so webcam sensor & flash/LED light turn OFF completely
            if (camStreamRef.current) {
                const videoTracks = camStreamRef.current.getVideoTracks()
                videoTracks.forEach(t => {
                    try {
                        t.stop()
                    } catch (e) {}
                    camStreamRef.current.removeTrack(t)
                })
            }
            if (camVideoRef.current) {
                camVideoRef.current.srcObject = null
            }
            setIsCamEnabled(false)
        }
    }

    // ── Start / Stop Screen Share ──
    async function toggleScreenShare() {
        if (isScreenSharing) {
            stopScreenShare()
            return
        }

        try {
            const screenStream = await navigator.mediaDevices.getDisplayMedia({
                video: { frameRate: { ideal: 30 } },
                audio: true
            })

            screenStreamRef.current = screenStream
            setIsScreenSharing(true)
            if (layout === 'camera') {
                setLayout('screen')
            }

            if (screenVideoRef.current) {
                screenVideoRef.current.srcObject = screenStream
                screenVideoRef.current.play().catch(() => {})
            }

            // Screen share stop hone pe (browser "Stop Sharing" floating bar se)
            screenStream.getVideoTracks()[0].onended = () => {
                stopScreenShare()
            }
        } catch (err) {
            console.warn('Screen share canceled or denied:', err)
        }
    }

    function stopScreenShare() {
        if (screenStreamRef.current) {
            screenStreamRef.current.getTracks().forEach(t => t.stop())
            screenStreamRef.current = null
        }
        setIsScreenSharing(false)
        if (layout === 'screen') {
            setLayout('camera')
        }
    }

    // ── Canvas Compositor Render Loop (1280x720 30FPS) ──
    useEffect(() => {
        if (!isOpen) return

        const canvas = canvasRef.current
        const previewCanvas = previewCanvasRef.current
        if (!canvas) return

        const ctx = canvas.getContext('2d')
        const pCtx = previewCanvas ? previewCanvas.getContext('2d') : null

        let running = true

        function drawFrame() {
            if (!running) return

            const W = 1280
            const H = 720

            // 1. Clear background
            ctx.fillStyle = '#0f172a'
            ctx.fillRect(0, 0, W, H)

            const camVid = camVideoRef.current
            const scrVid = screenVideoRef.current

            // 2. Draw based on active layout
            if (layout === 'camera') {
                if (isCamEnabled && camVid && camVid.readyState >= 2) {
                    ctx.drawImage(camVid, 0, 0, W, H)
                } else {
                    drawCameraOffPlaceholder(ctx, W, H)
                }
            } else if (layout === 'screen') {
                if (isScreenSharing && scrVid && scrVid.readyState >= 2) {
                    ctx.drawImage(scrVid, 0, 0, W, H)
                } else {
                    drawScreenOffPlaceholder(ctx, W, H)
                }
            }

            // Copy to visible preview canvas
            if (pCtx && previewCanvas) {
                pCtx.drawImage(canvas, 0, 0, previewCanvas.width, previewCanvas.height)
            }

            animFrameRef.current = requestAnimationFrame(drawFrame)
        }

        drawFrame()

        return () => {
            running = false
            if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current)
        }
    }, [isOpen, layout, isCamEnabled, isScreenSharing])

    function drawCameraOffPlaceholder(ctx, w, h, x = 0, y = 0) {
        ctx.fillStyle = '#111827'
        ctx.fillRect(x, y, w, h)
        ctx.fillStyle = '#94a3b8'
        ctx.font = '600 24px Inter, sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText('📷 Camera is Off', x + w / 2, y + h / 2)
    }

    function drawScreenOffPlaceholder(ctx, w, h, x = 0, y = 0) {
        ctx.fillStyle = '#0f172a'
        ctx.fillRect(x, y, w, h)
        ctx.fillStyle = '#94a3b8'
        ctx.font = '600 24px Inter, sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText('🖥️ Click "Share Screen" to broadcast display', x + w / 2, y + h / 2)
    }

    // ── Start In-Browser Broadcast ──
    async function startBroadcasting() {
        if (!user?.streamKey) {
            setErrorMsg('User stream key not found. Please log in.')
            return
        }

        const canvas = canvasRef.current
        if (!canvas) return

        setErrorMsg('')
        setSuccessMsg('Connecting to live stream server...')

        try {
            // 1. Establish dedicated live streaming socket connection
            const socket = io(SOCKET_URL)
            socketRef.current = socket

            socket.on('connect', () => {
                console.log('[Studio] Connected to streaming server')
            })

            socket.on('disconnect', () => {
                console.log('[Studio] Disconnected from server')
            })

            // 2. Prepare composite stream from canvas + mixed audio
            const canvasStream = canvas.captureStream(30)

            // Setup mixed audio destination
            const audioCtx = new (window.AudioContext || window.webkitAudioContext)()
            const audioDest = audioCtx.createMediaStreamDestination()

            // Connect Mic track if present
            if (camStreamRef.current && camStreamRef.current.getAudioTracks().length > 0) {
                const micSource = audioCtx.createMediaStreamSource(new MediaStream([camStreamRef.current.getAudioTracks()[0]]))
                micSource.connect(audioDest)
            }

            // Connect Screen audio track if shared
            if (screenStreamRef.current && screenStreamRef.current.getAudioTracks().length > 0) {
                const scrSource = audioCtx.createMediaStreamSource(new MediaStream([screenStreamRef.current.getAudioTracks()[0]]))
                scrSource.connect(audioDest)
            }

            // Add fallback silent track if no audio available to keep FLV container valid
            const osc = audioCtx.createOscillator()
            const gain = audioCtx.createGain()
            gain.gain.value = 0.00001 // Near silent
            osc.connect(gain)
            gain.connect(audioDest)
            osc.start()

            // Attach mixed audio to output stream
            const mixedAudioTrack = audioDest.stream.getAudioTracks()[0]
            if (mixedAudioTrack) {
                canvasStream.addTrack(mixedAudioTrack)
            }

            // 3. Negotiate start with backend relay
            socket.emit('browser-stream:start', {
                streamKey: user.streamKey,
                streamId: activeStreamId,
                title: streamTitle.trim(),
                category
            }, (res) => {
                if (!res || !res.success) {
                    setErrorMsg(res?.message || 'Failed to start live stream on server')
                    socket.disconnect()
                    return
                }

                setActiveStreamId(res.streamId)
                if (onStreamStarted) onStreamStarted(res.streamId)

                // Join stream room for live chat in studio
                socket.emit('join-stream', { streamId: res.streamId, userId: user._id })

                // Setup chat listener
                socket.on('chat-message', (msg) => {
                    setChatMessages(prev => [...prev.slice(-40), msg])
                })

                // Listen if stream was ended by user elsewhere (e.g. from Stream Page)
                socket.on('stream-ended', () => {
                    console.log('[Studio] stream-ended event received from server')
                    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
                        try { mediaRecorderRef.current.stop() } catch (e) {}
                    }
                    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current)
                    setIsBroadcasting(false)
                    setSuccessMsg('This live stream has ended.')
                    if (onStreamEnded && res.streamId) {
                        onStreamEnded(res.streamId)
                    }
                })

                // 4. Start MediaRecorder
                const mimeTypes = [
                    'video/webm;codecs=vp8,opus',
                    'video/webm;codecs=h264,opus',
                    'video/webm;codecs=vp9,opus',
                    'video/webm'
                ]
                const selectedMime = mimeTypes.find(t => MediaRecorder.isTypeSupported(t)) || 'video/webm'

                const recorder = new MediaRecorder(canvasStream, {
                    mimeType: selectedMime,
                    videoBitsPerSecond: 2500000,
                    audioBitsPerSecond: 128000
                })

                recorder.ondataavailable = async (e) => {
                    if (e.data && e.data.size > 0 && socket.connected) {
                        const buffer = await e.data.arrayBuffer()
                        socket.emit('browser-stream:chunk', buffer)
                    }
                }

                recorder.onerror = (recErr) => {
                    console.error('[MediaRecorder Error]:', recErr)
                }

                recorder.start(1000) // Emit a chunk every second
                mediaRecorderRef.current = recorder

                setIsBroadcasting(true)
                setSuccessMsg('You are LIVE! Streaming directly from your browser.')

                // Start duration counter
                setBroadcastDuration(0)
                if (timerIntervalRef.current) clearInterval(timerIntervalRef.current)
                timerIntervalRef.current = setInterval(() => {
                    setBroadcastDuration(d => d + 1)
                }, 1000)
            })
        } catch (err) {
            console.error('Live stream start failed:', err)
            setErrorMsg(err.message || 'Failed to start in-browser live stream')
        }
    }

    // ── Stop In-Browser Live Stream & End Stream Completely ──
    async function stopBroadcasting() {
        setErrorMsg('')
        setSuccessMsg('Ending live stream and finalizing video...')

        // 1. Stop local MediaRecorder
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            try {
                mediaRecorderRef.current.stop()
            } catch (e) {}
        }

        // 2. Clear duration timer
        if (timerIntervalRef.current) clearInterval(timerIntervalRef.current)

        const targetId = activeStreamId || initialStreamId

        // 3. Mark stream as 'ended' in MongoDB backend database
        if (targetId) {
            try {
                const token = localStorage.getItem('token')
                await fetch(`${API_BASE_URL}/api/v1/streams/${targetId}`, {
                    method: 'DELETE',
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                })
                console.log(`[Studio] Stream ${targetId} officially ended in database.`)
            } catch (err) {
                console.error('Failed to end stream in backend:', err)
            }
        }

        // 4. Signal relay and broadcast room via Socket
        if (socketRef.current) {
            socketRef.current.emit('browser-stream:stop', {})
            if (targetId) {
                socketRef.current.emit('end-stream', { streamId: targetId })
            }
            setTimeout(() => {
                if (socketRef.current) socketRef.current.disconnect()
            }, 500)
        }

        setIsBroadcasting(false)
        setSuccessMsg('Live stream ended successfully! Stream is now saved as VOD.')

        // 5. Invoke onStreamEnded callback so parent page updates immediately
        if (onStreamEnded && targetId) {
            onStreamEnded(targetId)
        }
    }

    // Send chat message inside Studio
    function handleSendChat(e) {
        e.preventDefault()
        if (!chatInput.trim() || !socketRef.current || !activeStreamId) return

        socketRef.current.emit('chat-message', {
            streamId: activeStreamId,
            message: chatInput.trim(),
            username: user?.username || user?.name || 'Streamer'
        })
        setChatInput('')
    }

    // Cleanup when closing studio
    async function handleClose() {
        if (isBroadcasting) {
            await stopBroadcasting()
        }

        cleanupAllStreams()
        onClose()
    }

    function formatDuration(sec) {
        const hrs = Math.floor(sec / 3600)
        const mins = Math.floor((sec % 3600) / 60)
        const s = sec % 60
        if (hrs > 0) {
            return `${hrs}:${String(mins).padStart(2, '0')}:${String(s).padStart(2, '0')}`
        }
        return `${String(mins).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    }

    if (!isOpen) return null

    return (
        <div className="studio-overlay">
            {/* Hidden Offscreen Video & Canvas Elements */}
            <video ref={camVideoRef} playsInline muted style={{ display: 'none' }} />
            <video ref={screenVideoRef} playsInline muted style={{ display: 'none' }} />
            <canvas ref={canvasRef} width={1280} height={720} style={{ display: 'none' }} />

            <div className="studio-container">
                {/* ── 1. Top Header ── */}
                <div className="studio-header">
                    <div className="studio-title-group">
                        <div className="studio-live-pill">
                            {isBroadcasting ? (
                                <span className="pill-live"><span className="pulse-dot"></span> LIVE {formatDuration(broadcastDuration)}</span>
                            ) : (
                                <span className="pill-ready"><Radio size={14} /> Ready to Stream</span>
                            )}
                        </div>
                        <h2 className="studio-app-heading">In-Browser Live Studio</h2>
                    </div>

                    <div className="studio-header-actions">
                        {activeStreamId && isBroadcasting && (
                            <a
                                href={`/stream/${activeStreamId}`}
                                target="_blank"
                                rel="noreferrer"
                                className="studio-view-link"
                            >
                                <ExternalLink size={14} /> View Live Page
                            </a>
                        )}
                        <button className="studio-close-btn" onClick={handleClose} title="Exit Studio">
                            <X size={20} />
                        </button>
                    </div>
                </div>

                {/* ── 2. Alerts ── */}
                {errorMsg && (
                    <div className="studio-banner studio-banner-error">
                        <AlertCircle size={16} /> <span>{errorMsg}</span>
                    </div>
                )}
                {successMsg && (
                    <div className="studio-banner studio-banner-success">
                        <CheckCircle size={16} /> <span>{successMsg}</span>
                    </div>
                )}

                {/* ── 3. Main Workspace Grid ── */}
                <div className="studio-workspace">
                    {/* Left: Monitor & Controls */}
                    <div className="studio-main-col">
                        {/* Video Monitor */}
                        <div className="studio-monitor-wrap">
                            <canvas
                                ref={previewCanvasRef}
                                width={1280}
                                height={720}
                                className="studio-preview-canvas"
                            />

                            {/* Overlay Badges on Monitor */}
                            <div className="monitor-overlay-top">
                                <span className="overlay-badge layout-badge">
                                    {layout === 'camera' && '📷 WebCam'}
                                    {layout === 'screen' && '🖥️ Screen Share'}
                                </span>

                                {/* Quick Camera Toggle Badge on Monitor */}
                                <button
                                    type="button"
                                    className={`overlay-badge cam-status-badge ${isCamEnabled ? 'cam-on' : 'cam-off'}`}
                                    onClick={toggleCamera}
                                    title={isCamEnabled ? 'Click to Turn Off Camera' : 'Click to Turn On Camera'}
                                >
                                    {isCamEnabled ? <Camera size={13} /> : <CameraOff size={13} />}
                                    <span>{isCamEnabled ? 'Camera Active' : 'Camera Disabled'}</span>
                                </button>

                                {isBroadcasting && (
                                    <span className="overlay-badge stats-badge">
                                        720p 30fps • 2.5 Mbps
                                    </span>
                                )}
                            </div>

                            {/* Interactive Turn-On Overlay when Camera is Off in Camera Layout */}
                            {!isCamEnabled && layout === 'camera' && (
                                <div className="monitor-cam-off-overlay">
                                    <div className="cam-off-card">
                                        <div className="cam-off-icon-wrap">
                                            <CameraOff size={28} />
                                        </div>
                                        <h4>Camera is Turned Off</h4>
                                        <p>Your video feed is paused. Viewers will see a dark slate background.</p>
                                        <button
                                            type="button"
                                            className="btn-enable-cam-quick"
                                            onClick={toggleCamera}
                                        >
                                            <Camera size={16} /> Turn On Camera
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* VU Audio Level Meter (Bottom of canvas) */}
                            <div className="monitor-vu-bar-wrap" title={`Mic Level: ${vuLevel}%`}>
                                <div
                                    className="monitor-vu-bar-fill"
                                    style={{
                                        width: `${vuLevel}%`,
                                        background: vuLevel > 80 ? '#ef4444' : vuLevel > 45 ? '#eab308' : '#22c55e'
                                    }}
                                />
                            </div>
                        </div>

                        {/* Controls Toolbar */}
                        <div className="studio-toolbar">
                            {/* Layout Selection */}
                            <div className="toolbar-group">
                                <span className="toolbar-label">Layout:</span>
                                <div className="layout-btn-group">
                                    <button
                                        type="button"
                                        className={`tool-btn ${layout === 'camera' ? 'active' : ''}`}
                                        onClick={() => setLayout('camera')}
                                        title="Camera Only"
                                    >
                                        <Camera size={16} /> Cam
                                    </button>
                                    <button
                                        type="button"
                                        className={`tool-btn ${layout === 'screen' ? 'active' : ''}`}
                                        onClick={() => {
                                            if (!isScreenSharing) toggleScreenShare()
                                            else setLayout('screen')
                                        }}
                                        title="Screen Share Only"
                                    >
                                        <Monitor size={16} /> Screen
                                    </button>
                                </div>
                            </div>

                            {/* Device Controls (Camera, Mic, Screen Share) */}
                            <div className="toolbar-group">
                                <span className="toolbar-label">Devices:</span>
                                <div className="studio-device-btn-group">
                                    {/* Camera Toggle Button */}
                                    <button
                                        type="button"
                                        className={`studio-device-pill-btn ${isCamEnabled ? 'active' : 'off'}`}
                                        onClick={toggleCamera}
                                        title={isCamEnabled ? 'Click to Turn Off Camera' : 'Click to Turn On Camera'}
                                    >
                                        {isCamEnabled ? <Camera size={16} /> : <CameraOff size={16} />}
                                        <span>{isCamEnabled ? 'Camera ON' : 'Camera OFF'}</span>
                                    </button>

                                    {/* Microphone Toggle Button */}
                                    <button
                                        type="button"
                                        className={`studio-device-pill-btn ${isMicEnabled ? 'active' : 'off'}`}
                                        onClick={toggleMic}
                                        title={isMicEnabled ? 'Mute Microphone' : 'Unmute Microphone'}
                                    >
                                        {isMicEnabled ? <Mic size={16} /> : <MicOff size={16} />}
                                        <span>{isMicEnabled ? 'Mic ON' : 'Muted'}</span>
                                    </button>

                                    {/* Screen Share Button */}
                                    <button
                                        type="button"
                                        className={`studio-device-pill-btn ${isScreenSharing ? 'sharing' : ''}`}
                                        onClick={toggleScreenShare}
                                        title={isScreenSharing ? 'Stop Screen Share' : 'Start Screen Share'}
                                    >
                                        {isScreenSharing ? <MonitorOff size={16} /> : <Monitor size={16} />}
                                        <span>{isScreenSharing ? 'Stop Share' : 'Share Screen'}</span>
                                    </button>
                                </div>
                            </div>

                            {/* Main Broadcast Trigger */}
                            <div className="toolbar-action">
                                {isBroadcasting ? (
                                    <button
                                        type="button"
                                        className="btn-studio-end"
                                        onClick={stopBroadcasting}
                                    >
                                        <Square size={16} fill="currentColor" /> END LIVE STREAM
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        className="btn-studio-golive"
                                        onClick={startBroadcasting}
                                    >
                                        <Radio size={18} /> START LIVE STREAM
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Stream Details & Hardware Device Selectors */}
                        <div className="studio-setup-card">
                            <div className="studio-stream-meta-bar">
                                <div className="studio-meta-item">
                                    <span className="studio-meta-label">Live Stream:</span>
                                    <strong className="studio-meta-value">{streamTitle}</strong>
                                </div>
                                <div className="studio-meta-item">
                                    <span className="studio-meta-label">Category:</span>
                                    <span className="studio-meta-badge">{category}</span>
                                </div>
                            </div>

                            {/* Hardware Device Selectors */}
                            <div className="studio-devices-row">
                                <div className="studio-select-device">
                                    <div className="device-label-row">
                                        <label><Camera size={14} /> Camera Device</label>
                                        <button
                                            type="button"
                                            className={`device-toggle-pill ${isCamEnabled ? 'active' : 'muted'}`}
                                            onClick={toggleCamera}
                                        >
                                            {isCamEnabled ? 'Turn Off' : 'Turn On'}
                                        </button>
                                    </div>
                                    <select
                                        value={isCamEnabled ? selectedVideoDevice : 'none'}
                                        onChange={(e) => {
                                            if (e.target.value === 'none') {
                                                if (isCamEnabled) toggleCamera()
                                            } else {
                                                setSelectedVideoDevice(e.target.value)
                                                if (!isCamEnabled) toggleCamera()
                                            }
                                        }}
                                    >
                                        <option value="none">❌ Disabled (Turn Off Camera)</option>
                                        {videoDevices.map(d => (
                                            <option key={d.deviceId} value={d.deviceId}>{d.label || `Camera ${d.deviceId.slice(0, 5)}`}</option>
                                        ))}
                                    </select>
                                </div>

                                <div className="studio-select-device">
                                    <label><Mic size={14} /> Microphone Device</label>
                                    <select
                                        value={selectedAudioDevice}
                                        onChange={(e) => setSelectedAudioDevice(e.target.value)}
                                    >
                                        {audioDevices.map(d => (
                                            <option key={d.deviceId} value={d.deviceId}>{d.label || `Microphone ${d.deviceId.slice(0, 5)}`}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Right: Studio Live Chat */}
                    <div className="studio-sidebar-chat">
                        <div className="studio-chat-header">
                            <MessageSquare size={16} />
                            <h3>Live Chat</h3>
                            <span className="chat-badge">{chatMessages.length}</span>
                        </div>

                        <div className="studio-chat-messages">
                            {chatMessages.length === 0 ? (
                                <div className="studio-chat-empty">
                                    <Sparkles size={24} color="#6366f1" />
                                    <p>Messages from your viewers will appear here in real time!</p>
                                </div>
                            ) : (
                                chatMessages.map((m) => (
                                    <div className="studio-chat-msg" key={m.id || Math.random()}>
                                        <span className="msg-author">{m.username}:</span>
                                        <span className="msg-text">{m.message}</span>
                                    </div>
                                ))
                            )}
                        </div>

                        <form onSubmit={handleSendChat} className="studio-chat-form">
                            <input
                                type="text"
                                placeholder="Chat as streamer..."
                                value={chatInput}
                                onChange={(e) => setChatInput(e.target.value)}
                                disabled={!isBroadcasting}
                            />
                            <button type="submit" disabled={!chatInput.trim() || !isBroadcasting}>
                                Send
                            </button>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    )
}
