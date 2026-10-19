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
                <div className="auth-brand">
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
