// ─────────────────────────────────────────────────────────────────
// InPageBroadcaster.jsx — In-Page Live WebCam & Screen Broadcaster
//
// Directly embedded into StreamPage's video player area so the streamer
// stays on the main live page, chats in the real live chat, and streams
// without any popup modal blocking the screen.
// ─────────────────────────────────────────────────────────────────

import { useState, useEffect, useRef } from 'react'
import { io } from 'socket.io-client'
import { SOCKET_URL } from '../config/api'
import {
    Camera,
    CameraOff,
    Mic,
    MicOff,
    Monitor,
    MonitorOff,
    AlertCircle,
    CheckCircle,
    Sparkles,
    Radio
} from 'lucide-react'

export default function InPageBroadcaster({
    streamId,
    streamKey,
    streamTitle,
    category,
    onStreamEnded,
    user
}) {
    const [layout, setLayout] = useState('camera') // 'camera' | 'screen'
    const [isCamEnabled, setIsCamEnabled] = useState(true)
    const [isMicEnabled, setIsMicEnabled] = useState(true)
    const [isScreenSharing, setIsScreenSharing] = useState(false)
    const [isBroadcasting, setIsBroadcasting] = useState(false)
    const [broadcastDuration, setBroadcastDuration] = useState(0)
    const [errorMsg, setErrorMsg] = useState('')
    const [successMsg, setSuccessMsg] = useState('')
    const [vuLevel, setVuLevel] = useState(0)

    // Hardware refs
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

    // Master Hardware Cleanup
    function cleanupAllStreams() {
        console.log('[InPageBroadcaster] Cleaning up all hardware and stopping stream...')

        if (camStreamRef.current) {
            camStreamRef.current.getTracks().forEach(t => {
                try { t.stop() } catch (e) {}
            })
            camStreamRef.current = null
        }
        if (camVideoRef.current) {
            camVideoRef.current.srcObject = null
        }

        if (screenStreamRef.current) {
            screenStreamRef.current.getTracks().forEach(t => {
                try { t.stop() } catch (e) {}
            })
            screenStreamRef.current = null
        }
        if (screenVideoRef.current) {
            screenVideoRef.current.srcObject = null
        }

        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            try { mediaRecorderRef.current.stop() } catch (e) {}
            mediaRecorderRef.current = null
        }

        if (audioContextRef.current) {
            try { audioContextRef.current.close().catch(() => {}) } catch (e) {}
            audioContextRef.current = null
        }

        if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current)
        if (vuIntervalRef.current) clearInterval(vuIntervalRef.current)
        if (timerIntervalRef.current) clearInterval(timerIntervalRef.current)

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

    // Unmount & page unload cleanup
    useEffect(() => {
        const handleUnload = () => cleanupAllStreams()
        window.addEventListener('beforeunload', handleUnload)
        return () => {
            window.removeEventListener('beforeunload', handleUnload)
            cleanupAllStreams()
        }
    }, [])

    // Initialize Camera & Start Broadcasting Immediately (No double-click needed!)
    useEffect(() => {
        let active = true

        async function initAndStart() {
            try {
                setErrorMsg('')
                setSuccessMsg('Connecting camera and microphone...')

                const stream = await navigator.mediaDevices.getUserMedia({
                    video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
                    audio: true
                })

                if (!active) {
                    stream.getTracks().forEach(t => t.stop())
                    return
                }

                camStreamRef.current = stream

                if (camVideoRef.current) {
                    camVideoRef.current.srcObject = stream
                    camVideoRef.current.play().catch(() => {})
                }

                setupAudioAnalyser(stream)
                setIsCamEnabled(true)

                // Start Socket relay immediately
                startRelay(stream)
            } catch (err) {
                console.error('[InPageBroadcaster] Camera error:', err)
                setErrorMsg('Could not access camera/microphone. Please allow browser permissions.')
            }
        }

        initAndStart()

        return () => {
            active = false
        }
    }, [streamId])

    // Audio analyser for VU meter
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
                for (let i = 0; i < dataArray.length; i++) sum += dataArray[i]
                const avg = sum / dataArray.length
                setVuLevel(Math.min(100, Math.round((avg / 128) * 100)))
            }, 60)
        } catch (e) {
            console.warn('[InPageBroadcaster] Audio analyser error:', e)
        }
    }

    // Toggle Camera Track
    async function toggleCamera() {
        const nextState = !isCamEnabled

        if (nextState) {
            try {
                const newStream = await navigator.mediaDevices.getUserMedia({
                    video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }
                })
                const newTrack = newStream.getVideoTracks()[0]
                if (newTrack) {
                    if (!camStreamRef.current) camStreamRef.current = new MediaStream()
                    camStreamRef.current.getVideoTracks().forEach(t => {
                        try { t.stop() } catch (e) {}
                        camStreamRef.current.removeTrack(t)
                    })
                    camStreamRef.current.addTrack(newTrack)
                    if (camVideoRef.current) {
                        camVideoRef.current.srcObject = camStreamRef.current
                        camVideoRef.current.play().catch(() => {})
                    }
                    setIsCamEnabled(true)
                }
            } catch (err) {
                setErrorMsg('Could not activate camera.')
            }
        } else {
            if (camStreamRef.current) {
                camStreamRef.current.getVideoTracks().forEach(t => {
                    try { t.stop() } catch (e) {}
                    camStreamRef.current.removeTrack(t)
                })
            }
            if (camVideoRef.current) {
                camVideoRef.current.srcObject = null
            }
            setIsCamEnabled(false)
        }
    }

    // Toggle Mic
    function toggleMic() {
        if (!camStreamRef.current) return
        const audioTracks = camStreamRef.current.getAudioTracks()
        const newState = !isMicEnabled
        audioTracks.forEach(t => { t.enabled = newState })
        setIsMicEnabled(newState)
        if (!newState) setVuLevel(0)
    }

    // Screen Share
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
            setLayout('screen')

            if (screenVideoRef.current) {
                screenVideoRef.current.srcObject = screenStream
                screenVideoRef.current.play().catch(() => {})
            }

            screenStream.getVideoTracks()[0].onended = () => {
                stopScreenShare()
            }
        } catch (err) {
            console.warn('[InPageBroadcaster] Screen share canceled:', err)
        }
    }

    function stopScreenShare() {
        if (screenStreamRef.current) {
            screenStreamRef.current.getTracks().forEach(t => t.stop())
            screenStreamRef.current = null
        }
        setIsScreenSharing(false)
        setLayout('camera')
    }

    // Canvas Compositor Render Loop
    useEffect(() => {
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
            ctx.fillStyle = '#0f172a'
            ctx.fillRect(0, 0, W, H)

            const camVid = camVideoRef.current
            const scrVid = screenVideoRef.current

            if (layout === 'camera') {
                if (isCamEnabled && camVid && camVid.readyState >= 2) {
                    ctx.drawImage(camVid, 0, 0, W, H)
                } else {
                    ctx.fillStyle = '#111827'
                    ctx.fillRect(0, 0, W, H)
                    ctx.fillStyle = '#94a3b8'
                    ctx.font = '600 24px Inter, sans-serif'
                    ctx.textAlign = 'center'
                    ctx.fillText('📷 Camera is Paused', W / 2, H / 2)
                }
            } else if (layout === 'screen') {
                if (isScreenSharing && scrVid && scrVid.readyState >= 2) {
                    ctx.drawImage(scrVid, 0, 0, W, H)
                } else {
                    ctx.fillStyle = '#0f172a'
                    ctx.fillRect(0, 0, W, H)
                    ctx.fillStyle = '#94a3b8'
                    ctx.font = '600 24px Inter, sans-serif'
                    ctx.textAlign = 'center'
                    ctx.fillText('🖥️ Screen Share Active', W / 2, H / 2)
                }
            }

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
    }, [layout, isCamEnabled, isScreenSharing])

    // Start Socket Relay to backend
    async function startRelay(cameraStream) {
        if (!streamKey && !user?.streamKey) {
            setErrorMsg('Stream key not found. Please log in.')
            return
        }

        const activeKey = streamKey || user?.streamKey
        const canvas = canvasRef.current
        if (!canvas) return

        try {
            const socket = io(SOCKET_URL)
            socketRef.current = socket

            const canvasStream = canvas.captureStream(30)
            const audioCtx = new (window.AudioContext || window.webkitAudioContext)()
            const audioDest = audioCtx.createMediaStreamDestination()

            if (cameraStream && cameraStream.getAudioTracks().length > 0) {
                const micSource = audioCtx.createMediaStreamSource(new MediaStream([cameraStream.getAudioTracks()[0]]))
                micSource.connect(audioDest)
            }

            // Silent keep-alive track
            const osc = audioCtx.createOscillator()
            const gain = audioCtx.createGain()
            gain.gain.value = 0.00001
            osc.connect(gain)
            gain.connect(audioDest)
            osc.start()

            const mixedAudioTrack = audioDest.stream.getAudioTracks()[0]
            if (mixedAudioTrack) {
                canvasStream.addTrack(mixedAudioTrack)
            }

            socket.emit('browser-stream:start', {
                streamKey: activeKey,
                streamId,
                title: streamTitle || 'Live Stream',
                category: category || 'Just Chatting'
            }, (res) => {
                if (!res || !res.success) {
                    setErrorMsg(res?.message || 'Failed to start stream on server')
                    return
                }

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

                recorder.start(1000)
                mediaRecorderRef.current = recorder

                setIsBroadcasting(true)
                setSuccessMsg('You are LIVE! Streaming directly from your browser.')

                setBroadcastDuration(0)
                if (timerIntervalRef.current) clearInterval(timerIntervalRef.current)
                timerIntervalRef.current = setInterval(() => {
                    setBroadcastDuration(d => d + 1)
                }, 1000)
            })
        } catch (err) {
            console.error('[InPageBroadcaster] Start error:', err)
            setErrorMsg('Failed to start stream relay.')
        }
    }



    function formatDuration(sec) {
        const hrs = Math.floor(sec / 3600)
        const mins = Math.floor((sec % 3600) / 60)
        const s = sec % 60
        if (hrs > 0) return `${hrs}:${String(mins).padStart(2, '0')}:${String(s).padStart(2, '0')}`
        return `${String(mins).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    }

    return (
        <div className="inpage-broadcaster-container">
            {/* Offscreen rendering elements */}
            <video ref={camVideoRef} playsInline muted style={{ display: 'none' }} />
            <video ref={screenVideoRef} playsInline muted style={{ display: 'none' }} />
            <canvas ref={canvasRef} width={1280} height={720} style={{ display: 'none' }} />

            {/* Main Preview Monitor */}
            <div className="inpage-monitor-wrap">
                <canvas
                    ref={previewCanvasRef}
                    width={1280}
                    height={720}
                    className="inpage-preview-canvas"
                />

                {/* Overlay Top Bar */}
                <div className="inpage-overlay-top">
                    <div className="inpage-badge-group">
                        <span className="inpage-live-pill">
                            <span className="inpage-pulse-dot"></span> LIVE {formatDuration(broadcastDuration)}
                        </span>
                        <span className="inpage-badge">
                            {layout === 'camera' ? '📷 WebCam' : '🖥️ Screen Share'}
                        </span>
                    </div>

                    <div className="inpage-badge-group">
                        <button
                            type="button"
                            className={`inpage-cam-badge ${isCamEnabled ? 'cam-on' : 'cam-off'}`}
                            onClick={toggleCamera}
                        >
                            {isCamEnabled ? <Camera size={13} /> : <CameraOff size={13} />}
                            <span>{isCamEnabled ? 'Camera Active' : 'Camera Off'}</span>
                        </button>
                        <span className="inpage-badge inpage-badge-stats">
                            720p 30fps • 2.5 Mbps
                        </span>
                    </div>
                </div>

                {/* VU Audio Meter Bar */}
                <div className="inpage-vu-bar-wrap" title={`Mic Level: ${vuLevel}%`}>
                    <div
                        className="inpage-vu-bar-fill"
                        style={{
                            width: `${vuLevel}%`,
                            background: vuLevel > 80 ? '#ef4444' : vuLevel > 45 ? '#eab308' : '#22c55e'
                        }}
                    />
                </div>
            </div>

            {/* Error / Alert banner */}
            {errorMsg && (
                <div className="inpage-alert-bar inpage-alert-error">
                    <AlertCircle size={15} /> <span>{errorMsg}</span>
                </div>
            )}

            {/* Broadcaster Controls Toolbar */}
            <div className="inpage-controls-toolbar">
                <div className="inpage-toolbar-left">
                    {/* Layout switcher */}
                    <div className="inpage-tool-group">
                        <span className="inpage-tool-label">Layout:</span>
                        <div className="inpage-btn-toggle-group">
                            <button
                                type="button"
                                className={`inpage-btn-toggle ${layout === 'camera' ? 'active' : ''}`}
                                onClick={() => setLayout('camera')}
                                title="Camera Only"
                            >
                                <Camera size={15} /> Cam
                            </button>
                            <button
                                type="button"
                                className={`inpage-btn-toggle ${layout === 'screen' ? 'active' : ''}`}
                                onClick={() => {
                                    if (!isScreenSharing) toggleScreenShare()
                                    else setLayout('screen')
                                }}
                                title="Screen Share Only"
                            >
                                <Monitor size={15} /> Screen
                            </button>
                        </div>
                    </div>

                    {/* Hardware toggles */}
                    <div className="inpage-tool-group">
                        <button
                            type="button"
                            className={`inpage-tool-btn ${isCamEnabled ? 'active' : 'off'}`}
                            onClick={toggleCamera}
                            title={isCamEnabled ? 'Turn Off Camera' : 'Turn On Camera'}
                        >
                            {isCamEnabled ? <Camera size={15} /> : <CameraOff size={15} />}
                            <span>{isCamEnabled ? 'Cam ON' : 'Cam OFF'}</span>
                        </button>

                        <button
                            type="button"
                            className={`inpage-tool-btn ${isMicEnabled ? 'active' : 'off'}`}
                            onClick={toggleMic}
                            title={isMicEnabled ? 'Mute Mic' : 'Unmute Mic'}
                        >
                            {isMicEnabled ? <Mic size={15} /> : <MicOff size={15} />}
                            <span>{isMicEnabled ? 'Mic ON' : 'Muted'}</span>
                        </button>

                        <button
                            type="button"
                            className={`inpage-tool-btn ${isScreenSharing ? 'sharing' : ''}`}
                            onClick={toggleScreenShare}
                            title={isScreenSharing ? 'Stop Screen Share' : 'Share Screen'}
                        >
                            {isScreenSharing ? <MonitorOff size={15} /> : <Monitor size={15} />}
                            <span>{isScreenSharing ? 'Stop Share' : 'Share Screen'}</span>
                        </button>
                    </div>
                </div>


            </div>
        </div>
    )
}
