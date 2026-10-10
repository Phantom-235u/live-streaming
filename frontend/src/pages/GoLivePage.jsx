// ─────────────────────────────────────────────────────────────────
// GoLivePage.jsx — STREAM SETUP PAGE (Protected)
//
// Flow:
//   1. User stream ka title dalta hai
//   2. Submit → POST /api/v1/streams (Bearer token required)
//   3. Success → /stream/:id pe redirect (naya bana stream)
//   4. Failure → Error dikhao
//
// Protected Route hai — bina login ke nahi aaya ja sakta (App.jsx mein dekho)
// ─────────────────────────────────────────────────────────────────

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Radio, AlertTriangle } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

function GoLivePage() {
    const [title, setTitle] = useState('')       // Stream ka title
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')
    const navigate = useNavigate()
    const { user } = useAuth()
    // user → logged in user ka data (streamKey bhi isme hota hai)

    // ── Stream Create karo ─────────────────────────────────────────────
    async function handleStartStream(e) {
        e.preventDefault()
        if (!title.trim()) return
        // .trim() → sirf spaces wala title accept nahi karna

        setLoading(true)
        setError('')

        try {
            const token = localStorage.getItem('token')
            // Token localStorage se uthao — backend verify karega ki kaun stream bana raha hai

            const response = await fetch('http://localhost:5000/api/v1/streams', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`
                    // Authorization header → backend auth middleware yahi check karta hai
                },
                body: JSON.stringify({ title })
                // Sirf title bhej rahe hain — backend baaki fields (status, streamKey, etc.) set karega
            })

            const data = await response.json()

            if (!response.ok) {
                setError(data.message || 'Failed to start stream')
                return
            }

            // ✅ Stream ban gayi!
            // data.data → naya bana stream object (MongoDB se)
            // data.data._id → stream ka unique ID
            navigate(`/stream/${data.data._id}`, { replace: true })
            // { replace: true } se history replace hoti hai, taaki "Back" dabane pe wapis Setup page na khule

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
                    <Radio size={28} color="#ef4444" />
                    <h2>Setup Your Live Stream</h2>
                    <p>Enter a catchy title to attract viewers.</p>
                </div>

                {/* Error */}
                {error && (
                    <div className="auth-error" style={{ marginBottom: '1.5rem' }}>
                        <span className="auth-error-icon"><AlertTriangle size={16} /></span> {error}
                    </div>
                )}

                <form onSubmit={handleStartStream} className="golive-form">

                    {/* Title Input */}
                    <div className="form-group">
                        <label htmlFor="title">Stream Title</label>
                        <input
                            id="title"
                            type="text"
                            placeholder="e.g. Late night coding and chill ☕"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            // Direct onChange (sirf ek field hai — alag handleChange nahi chahiye)
                            maxLength={60}     // Max 60 characters
                            required
                        />
                        {/* Character counter — kitne characters use kiye */}
                        <span className="char-count">{title.length}/60</span>
                    </div>

                    {/* Stream Key Reminder — OBS mein paste karna hoga */}
                    <div className="stream-key-reminder">
                        <p><strong>Reminder:</strong> Have you pasted your stream key in OBS?</p>
                        <code>{user?.streamKey || '••••••••••••'}</code>
                        {/* user.streamKey → Dashboard mein bhi dikhta hai
                            Future mein RTMP ke saath OBS yahi use karega */}
                    </div>

                    {/* Submit Button */}
                    <button
                        type="submit"
                        className="btn-golive-submit"
                        disabled={loading || !title.trim()}
                        // Disabled: API call chal rahi ho ya title empty ho
                    >
                        {loading ? (
                            <span className="btn-loading">
                                <span className="spinner"></span> Starting...
                            </span>
                        ) : (
                            <>
                                <Radio size={16} /> Go Live Now
                            </>
                            // <> → React Fragment: multiple elements bina wrapper ke return karo
                        )}
                    </button>
                </form>
            </div>
        </div>
    )
}

export default GoLivePage
