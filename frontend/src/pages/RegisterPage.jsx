// ─────────────────────────────────────────────────────────────────
// RegisterPage.jsx — REGISTRATION FORM PAGE
//
// Flow:
//   1. User name, username, email, password fill karta hai
//   2. Submit → POST /api/v1/auth/register
//   3. Success → /login pe redirect (auto login nahi, manually karna padega)
//   4. Failure → Error message dikhao
//
// LoginPage se almost same pattern hai — sirf:
//   - 4 fields hain (2 ki jagah)
//   - Success pe login nahi karte, /login pe bhejna hai
// ─────────────────────────────────────────────────────────────────

import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, AlertTriangle } from 'lucide-react'
import { API_BASE_URL } from '../config/api'

function RegisterPage() {
    // ── Form State — 4 fields ──────────────────────────────────────────
    const [formData, setFormData] = useState({ name: '', username: '', email: '', password: '' })
    // Ek object mein sab fields → ek hi handleChange function kaam karta hai

    const [showPassword, setShowPassword] = useState(false)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')
    const navigate = useNavigate()

    // ── Generic Change Handler ─────────────────────────────────────────
    function handleChange(e) {
        setFormData({ ...formData, [e.target.name]: e.target.value })
        // [e.target.name] = computed property key
        // name="username" → formData.username update hoga
        // name="email"    → formData.email update hoga
        // Same function, sab inputs ke liye!
    }

    // ── Form Submit ────────────────────────────────────────────────────
    async function handleSubmit(e) {
        e.preventDefault()
        setLoading(true)
        setError('')

        try {
            const response = await fetch(`${API_BASE_URL}/api/v1/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData)
                // Poora formData bhejo → backend { name, username, email, password } expect karta hai
            })

            const data = await response.json()

            if (!response.ok) {
                setError(data.message || 'Registration failed. Please try again.')
                return
            }

            // ✅ Registration successful!
            // Auto login nahi karte — user ko manually login karna padega
            // Reason: Best practice hai ki email verify ho pehle (future feature)
            navigate('/login')

        } catch (err) {
            setError('Unable to connect to server. Please try again.')
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="auth-page">
            <div className="auth-glow"></div>

            <div className="auth-card">
                {/* Brand */}
                <div className="auth-brand" onClick={() => navigate('/')} style={{ cursor: 'pointer' }}>
                    <span className="navbar-logo-badge">
                        <svg viewBox="0 0 36 36" width="30" height="30" fill="none">
                            <defs>
                                <linearGradient id="reg-sv-bg" x1="0%" y1="0%" x2="100%" y2="100%">
                                    <stop offset="0%" stopColor="#8b5cf6" />
                                    <stop offset="50%" stopColor="#7c3aed" />
                                    <stop offset="100%" stopColor="#2563eb" />
                                </linearGradient>
                            </defs>
                            <rect x="2" y="2" width="32" height="32" rx="9" fill="url(#reg-sv-bg)" />
                            <rect x="2.5" y="2.5" width="31" height="31" rx="8.5" stroke="rgba(255,255,255,0.3)" strokeWidth="1" />
                            <path d="M9 13.5 C7.8 15.5 7.8 20.5 9 22.5" stroke="rgba(255,255,255,0.75)" strokeWidth="1.8" strokeLinecap="round" />
                            <path d="M14.5 12.2 C14.5 11.4 15.4 10.9 16.1 11.3 L23.2 15.6 C23.9 16.0 23.9 17.0 23.2 17.4 L16.1 21.7 C15.4 22.1 14.5 21.6 14.5 20.8 Z" fill="#ffffff" />
                            <circle cx="27" cy="9" r="3.5" fill="#ef4444" stroke="#0f0f13" strokeWidth="1.5" />
                            <circle cx="27" cy="9" r="1.5" fill="#ffffff" />
                        </svg>
                    </span>
                    <span className="auth-brand-name">StreamVault</span>
                </div>

                {/* Header */}
                <div className="auth-header">
                    <h1 className="auth-title">Create your account</h1>
                    <p className="auth-subtitle">
                        Already have an account?{' '}
                        <Link to="/login" className="auth-link">Sign in</Link>
                    </p>
                </div>

                {/* Error Box */}
                {error && (
                    <div className="auth-error">
                        <span className="auth-error-icon"><AlertTriangle size={16} /></span> {error}
                    </div>
                )}

                {/* Registration Form — 4 fields */}
                <form onSubmit={handleSubmit} className="auth-form">

                    {/* Full Name */}
                    <div className="form-group">
                        <label htmlFor="name">Full Name</label>
                        <input
                            id="name"
                            type="text"
                            name="name"              // handleChange mein formData.name update hoga
                            placeholder="Your full name"
                            value={formData.name}
                            onChange={handleChange}
                            autoComplete="name"
                            required
                        />
                    </div>

                    {/* Username — unique identifier, @ wala */}
                    <div className="form-group">
                        <label htmlFor="username">Username</label>
                        <input
                            id="username"
                            type="text"
                            name="username"          // handleChange mein formData.username update hoga
                            placeholder="Choose a unique username"
                            value={formData.username}
                            onChange={handleChange}
                            autoComplete="username"
                            required
                        />
                    </div>

                    {/* Email */}
                    <div className="form-group">
                        <label htmlFor="email">Email address</label>
                        <input
                            id="email"
                            type="email"
                            name="email"
                            placeholder="you@example.com"
                            value={formData.email}
                            onChange={handleChange}
                            autoComplete="email"
                            required
                        />
                    </div>

                    {/* Password with show/hide toggle */}
                    <div className="form-group">
                        <label htmlFor="password">Password</label>
                        <div className="input-wrapper">
                            <input
                                id="password"
                                type={showPassword ? 'text' : 'password'}
                                name="password"
                                placeholder="Create a strong password"
                                value={formData.password}
                                onChange={handleChange}
                                autoComplete="new-password"
                                // new-password → browser ko batao naya password hai (autofill hint)
                                required
                            />
                            <button
                                type="button"
                                className="password-toggle"
                                onClick={() => setShowPassword(!showPassword)}
                                aria-label="Toggle password visibility"
                            >
                                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </div>
                    </div>

                    {/* Submit Button */}
                    <button
                        type="submit"
                        className="btn-auth"
                        disabled={loading}
                    >
                        {loading ? (
                            <span className="btn-loading">
                                <span className="spinner"></span> Creating account...
                            </span>
                        ) : 'Create account'}
                    </button>
                </form>

                <p className="auth-terms">
                    By creating an account, you agree to our{' '}
                    <a href="#" className="auth-link">Terms of Service</a> and{' '}
                    <a href="#" className="auth-link">Privacy Policy</a>.
                </p>
            </div>
        </div>
    )
}

export default RegisterPage
