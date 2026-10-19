// ─────────────────────────────────────────────────────────────────
// GoLivePage.jsx — STREAM SETUP & SCHEDULING PAGE (Protected)
//
// Features:
//   1. Mode Switcher:
//      - 🔴 Go Live Now (Immediate Broadcast)
//      - 📅 Schedule for Later (Set future broadcast time)
//   2. Stream Details: Title, Category, Optional Description
//   3. Date/Time Picker for Scheduled streams
//   4. OBS Stream Key reminder
// ─────────────────────────────────────────────────────────────────

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Radio, Calendar, AlertTriangle, Clock, Layers, Sparkles, Monitor, Copy, Check, Eye, EyeOff } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { API_BASE_URL } from '../config/api'

const CATEGORIES = [
    'Just Chatting',
    'Gaming',
    'Software & Coding',
    'Music & Performing',
    'Tech & Science',
    'Creative & Art'
]

function GoLivePage() {
    const [mode, setMode] = useState('now')                         // 'now' ya 'schedule'
    const [broadcastMethod, setBroadcastMethod] = useState('web')   // 'web' (In-Browser Studio) ya 'obs' (Streaming Software)
    const [createdStreamId, setCreatedStreamId] = useState(null)
    const [showKey, setShowKey] = useState(false)
    const [keyCopied, setKeyCopied] = useState(false)
    const [title, setTitle] = useState('')                          // Stream ka title
    const [category, setCategory] = useState('Just Chatting')
    const [description, setDescription] = useState('')              // Optional description
    const [scheduledAt, setScheduledAt] = useState('')              // Future date & time
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')
    const navigate = useNavigate()
    const { user } = useAuth()

    // Current local datetime string datetime-local input ke min attribute ke liye
    const minDateTime = new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16)

    // ── Stream Create / Schedule karo ──────────────────────────────────
    async function handleSubmit(e) {
        e.preventDefault()
        if (!title.trim()) return

        if (mode === 'schedule') {
            if (!scheduledAt) {
                setError('Please select a date and time for your scheduled stream.')
                return
            }
            if (new Date(scheduledAt) <= new Date()) {
                setError('Scheduled time must be in the future.')
                return
            }
        }

        setLoading(true)
        setError('')

        try {
            const token = localStorage.getItem('token')
            const payload = {
                title: title.trim(),
                category,
                description: description.trim()
            }

            if (mode === 'schedule') {
                payload.scheduledAt = new Date(scheduledAt).toISOString()
            }

            const response = await fetch(`${API_BASE_URL}/api/v1/streams`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify(payload)
            })

            const data = await response.json()

            if (!response.ok) {
                setError(data.message || 'Failed to create stream')
                return
            }

            const streamId = data.data._id
            setCreatedStreamId(streamId)

            if (broadcastMethod === 'web') {
                // Navigate immediately to the stream page with startWebcam=true!
                navigate(`/stream/${streamId}?startWebcam=true`, { replace: true })
            } else {
                // OBS mode: navigate to stream page where OBS connection is handled
                navigate(`/stream/${streamId}`, { replace: true })
            }

        } catch (err) {
            setError('Unable to connect to server.')
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="golive-page">
            <div className="golive-card">

                {/* Header */}
                <div className="golive-header">
                    <div className="golive-icon-badge">
                        {mode === 'now' ? <Radio size={26} color="#ef4444" /> : <Calendar size={26} color="#3b82f6" />}
                    </div>
                    <h2>{mode === 'now' ? 'Start a Live Stream' : 'Schedule a Broadcast'}</h2>
                    <p>{mode === 'now' ? 'Setup your stream details and connect OBS to broadcast.' : 'Pick a future time and let your followers know in advance.'}</p>
                </div>

                {/* Mode Switcher Tabs */}
                <div className="golive-mode-tabs">
                    <button
                        type="button"
                        className={`mode-tab ${mode === 'now' ? 'active live-active' : ''}`}
                        onClick={() => { setMode('now'); setError('') }}
                    >
                        <Radio size={15} />
                        Go Live Now
                    </button>
                    <button
                        type="button"
                        className={`mode-tab ${mode === 'schedule' ? 'active schedule-active' : ''}`}
                        onClick={() => { setMode('schedule'); setError('') }}
                    >
                        <Calendar size={15} />
                        Schedule for Later
                    </button>
                </div>

                {/* Error */}
                {error && (
                    <div className="auth-error" style={{ marginBottom: '1.2rem' }}>
                        <span className="auth-error-icon"><AlertTriangle size={16} /></span> {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="golive-form">

                    {/* Title Input */}
                    <div className="form-group">
                        <label htmlFor="title">Stream Title <span style={{ color: '#ef4444' }}>*</span></label>
                        <input
                            id="title"
                            type="text"
                            placeholder="e.g. Late night coding and chill ☕"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            maxLength={60}
                            required
                        />
                        <span className="char-count">{title.length}/60</span>
                    </div>

                    {/* Category Selection */}
                    <div className="form-group">
                        <label htmlFor="category">Category</label>
                        <div className="golive-select-wrapper">
                            <select
                                id="category"
                                value={category}
                                onChange={(e) => setCategory(e.target.value)}
                                className="golive-select"
                            >
                                {CATEGORIES.map(cat => (
                                    <option key={cat} value={cat}>{cat}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {/* Date & Time Picker (Sirf Schedule Mode mein) */}
                    {mode === 'schedule' && (
                        <div className="form-group form-group-scheduled">
                            <label htmlFor="scheduledAt">
                                Broadcast Date & Time <span style={{ color: '#ef4444' }}>*</span>
                            </label>
                            <div className="datetime-input-wrapper">
                                <input
                                    id="scheduledAt"
                                    type="datetime-local"
                                    value={scheduledAt}
                                    min={minDateTime}
                                    onChange={(e) => setScheduledAt(e.target.value)}
                                    className="golive-datetime"
                                    required={mode === 'schedule'}
                                />
                            </div>
                            <span className="form-hint">
                                Viewers will see a countdown on your stream page until this time.
                            </span>
                        </div>
                    )}

                    {/* Optional Description */}
                    <div className="form-group">
                        <label htmlFor="description">Description <span style={{ color: '#666', fontWeight: 400 }}>(Optional)</span></label>
                        <textarea
                            id="description"
                            rows={3}
                            placeholder="Tell viewers what this stream is about..."
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            maxLength={250}
                            className="golive-textarea"
                        />
                    </div>

                    {/* ── Live Streaming Tool / Method Selection ── */}
                    <div className="form-group">
                        <label className="method-label-title">Choose How You Want to Stream Live</label>
                        <div className="broadcast-method-grid">
                            {/* Option 1: In-Browser Live Studio */}
                            <div
                                className={`broadcast-method-card ${broadcastMethod === 'web' ? 'active active-web' : ''}`}
                                onClick={() => setBroadcastMethod('web')}
                            >
                                <div className="method-radio-indicator">
                                    <span className="radio-dot"></span>
                                </div>
                                <div className="method-card-content">
                                    <div className="method-card-title-row">
                                        <Sparkles size={18} color="#a855f7" />
                                        <strong>In-Browser Live Studio</strong>
                                        <span className="method-pill-badge badge-web">Direct WebCam</span>
                                    </div>
                                    <p>Go live right from this browser tab using your WebCam, Mic & Screen Share. No software install needed.</p>
                                </div>
                            </div>

                            {/* Option 2: External Software (OBS, Streamlabs, etc.) */}
                            <div
                                className={`broadcast-method-card ${broadcastMethod === 'obs' ? 'active active-obs' : ''}`}
                                onClick={() => setBroadcastMethod('obs')}
                            >
                                <div className="method-radio-indicator">
                                    <span className="radio-dot"></span>
                                </div>
                                <div className="method-card-content">
                                    <div className="method-card-title-row">
                                        <Monitor size={18} color="#3b82f6" />
                                        <strong>Streaming Software (OBS, Streamlabs, vMix)</strong>
                                        <span className="method-pill-badge badge-obs">RTMP Pro</span>
                                    </div>
                                    <p>Broadcast high-performance streams using OBS Studio or external software with your stream key.</p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Method Specific Details Box */}
                    {broadcastMethod === 'obs' ? (
                        <div className="stream-key-reminder animated-fadeIn">
                            <div className="obs-meta-header">
                                <strong>📡 OBS / Streaming Software Settings</strong>
                                <span className="obs-meta-subtitle">Enter these into OBS Studio → Settings → Stream</span>
                            </div>

                            <div className="obs-meta-grid">
                                <div className="obs-meta-field">
                                    <span className="obs-meta-label">Server / RTMP URL:</span>
                                    <code>rtmp://localhost/live</code>
                                </div>

                                <div className="obs-meta-field">
                                    <span className="obs-meta-label">Stream Key:</span>
                                    <div className="obs-key-input-row">
                                        <code>{showKey ? (user?.streamKey || '—') : '••••••••••••••••••••'}</code>
                                        <button
                                            type="button"
                                            className="btn-key-action"
                                            onClick={() => setShowKey(!showKey)}
                                        >
                                            {showKey ? <EyeOff size={13} /> : <Eye size={13} />}
                                            <span>{showKey ? 'Hide' : 'Show'}</span>
                                        </button>
                                        <button
                                            type="button"
                                            className={`btn-key-action ${keyCopied ? 'btn-copied' : ''}`}
                                            onClick={() => {
                                                if (user?.streamKey) {
                                                    navigator.clipboard.writeText(user.streamKey)
                                                    setKeyCopied(true)
                                                    setTimeout(() => setKeyCopied(false), 2000)
                                                }
                                            }}
                                        >
                                            {keyCopied ? <Check size={13} color="#4ade80" /> : <Copy size={13} />}
                                            <span>{keyCopied ? 'Copied' : 'Copy'}</span>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="web-method-info-box animated-fadeIn">
                            <Sparkles size={18} color="#a855f7" />
                            <div className="web-info-text">
                                <strong>Instant Browser Live Streaming</strong>
                                <p>Clicking below will create your stream and open the Live Studio with your camera and microphone ready to stream.</p>
                            </div>
                        </div>
                    )}

                    {/* Submit Button */}
                    <button
                        type="submit"
                        className={`btn-golive-submit ${broadcastMethod === 'web' ? 'btn-web-submit' : mode === 'schedule' ? 'btn-schedule-submit' : ''}`}
                        disabled={loading || !title.trim() || (mode === 'schedule' && !scheduledAt)}
                    >
                        {loading ? (
                            <span className="btn-loading">
                                <span className="spinner"></span> {mode === 'schedule' ? 'Scheduling...' : 'Setting up stream...'}
                            </span>
                        ) : (
                            <>
                                {broadcastMethod === 'web' ? (
                                    <><Sparkles size={17} /> {mode === 'schedule' ? 'Schedule Live Stream' : 'Go Live Now'}</>
                                ) : mode === 'schedule' ? (
                                    <><Calendar size={17} /> Schedule Stream for OBS</>
                                ) : (
                                    <><Radio size={17} /> Go Live via OBS Studio</>
                                )}
                            </>
                        )}
                    </button>
                </form>
            </div>
        </div>
    )
}

export default GoLivePage
