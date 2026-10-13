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
import { Radio, Calendar, AlertTriangle, Clock, Layers } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

const CATEGORIES = [
    'Just Chatting',
    'Gaming',
    'Software & Coding',
    'Music & Performing',
    'Tech & Science',
    'Creative & Art'
]

function GoLivePage() {
    const [mode, setMode] = useState('now')             // 'now' ya 'schedule'
    const [title, setTitle] = useState('')               // Stream ka title
    const [category, setCategory] = useState('Just Chatting')
    const [description, setDescription] = useState('')   // Optional description
    const [scheduledAt, setScheduledAt] = useState('')   // Future date & time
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

            const response = await fetch('http://localhost:5000/api/v1/streams', {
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

            // ✅ Stream ban gayi / schedule ho gayi!
            // StreamPage pe redirect karo taaki streamer waiting room / OBS settings dekh sake
            navigate(`/stream/${data.data._id}`, { replace: true })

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

                    {/* Stream Key Reminder */}
                    <div className="stream-key-reminder">
                        <p><strong>OBS Stream Key:</strong> Use this in your broadcast software</p>
                        <code>{user?.streamKey || '••••••••••••'}</code>
                    </div>

                    {/* Submit Button */}
                    <button
                        type="submit"
                        className={`btn-golive-submit ${mode === 'schedule' ? 'btn-schedule-submit' : ''}`}
                        disabled={loading || !title.trim() || (mode === 'schedule' && !scheduledAt)}
                    >
                        {loading ? (
                            <span className="btn-loading">
                                <span className="spinner"></span> {mode === 'schedule' ? 'Scheduling...' : 'Starting...'}
                            </span>
                        ) : (
                            <>
                                {mode === 'schedule' ? (
                                    <><Calendar size={16} /> Schedule Broadcast</>
                                ) : (
                                    <><Radio size={16} /> Go Live Now</>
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
