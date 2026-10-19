// ─────────────────────────────────────────────────────────────────
// LoginPage.jsx — LOGIN FORM PAGE
//
// Flow:
//   1. User email + password fill karta hai
//   2. Submit → POST /api/v1/auth/login
//   3. Success → AuthContext ka login() call karo → / pe redirect
//   4. Failure → Error message dikhao
//
// Controlled Component pattern use kiya hai:
//   Input ki value React state mein hoti hai (formData)
//   Har keystroke pe state update hoti hai (handleChange)
// ─────────────────────────────────────────────────────────────────

import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, AlertTriangle } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { API_BASE_URL } from '../config/api'

function LoginPage() {
    // ── Form State ─────────────────────────────────────────────────────
    const [formData, setFormData] = useState({ email: '', password: '' })
    // formData → ek object mein dono fields ka value
    // Aise isliye kiya taaki ek hi handleChange function use ho sake

    const [showPassword, setShowPassword] = useState(false)
    // showPassword toggle → true = text dikhao, false = dots dikhao

    const [loading, setLoading] = useState(false)
    // true → button disabled karo, spinner dikhao (API call chal rahi hai)

    const [error, setError] = useState('')
    // Error message — empty string = koi error nahi

    const navigate = useNavigate()
    const { login } = useAuth()
    // login() → AuthContext ka function — token save karta hai + user state set karta hai

    // ── Generic Change Handler (ek handler sab inputs ke liye) ────────
    function handleChange(e) {
        setFormData({ ...formData, [e.target.name]: e.target.value })
        // ...formData   → spread: pehle wale values copy karo
        // [e.target.name] → computed property: 'email' ya 'password'
        // e.target.value  → naya typed value
        //
        // Example: email field mein "a" type kiya
        // → { ...{ email: '', password: '' }, email: 'a' }
        // → { email: 'a', password: '' }
    }

    // ── Form Submit ────────────────────────────────────────────────────
    async function handleSubmit(e) {
        e.preventDefault()
        // e.preventDefault() → browser ka default form submit rokta hai
        // Default behavior = page reload — hum nahi chahte woh

        setLoading(true)
        setError('') // Pehle ki error saaf karo

        try {
            const response = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                // Content-Type → server ko batao ki body mein JSON aa raha hai
                body: JSON.stringify(formData)
                // JSON.stringify → JS object ko JSON string mein convert karo
            })

            const data = await response.json()
            // response.json() → response body ko JS object mein convert karo

            if (!response.ok) {
                // response.ok → true agar status 200-299 ho
                // agar false (400, 401, etc.) → error dikhao
                setError(data.message || 'Invalid email or password.')
                return
            }

            // ✅ Login successful!
            // data.data.user  → user object (backend ka ApiResponse format)
            // data.data.token → JWT token
            login(data.data.user, data.data.token)
            navigate('/')
            // navigate('/') → HomePage pe redirect karo

        } catch (err) {
            // Network error (backend band hai, internet nahi, etc.)
            setError('Unable to connect to server. Please try again.')
        } finally {
            setLoading(false) // Chahe success ho ya fail — loading band karo
        }
    }

    return (
        <div className="auth-page">
            <div className="auth-glow"></div>
            {/* auth-glow → CSS background glow effect */}

            <div className="auth-card">
                {/* Brand */}
                <div className="auth-brand">
                    <span className="auth-brand-name">StreamVault</span>
                </div>

                {/* Header */}
                <div className="auth-header">
                    <h1 className="auth-title">Sign in to your account</h1>
                    <p className="auth-subtitle">
                        Don't have an account?{' '}
                        {/* {' '} → JSX mein space add karne ka tarika */}
                        <Link to="/register" className="auth-link">Create one for free</Link>
                    </p>
                </div>

                {/* Error Box — sirf tab dikhega jab error truthy ho */}
                {error && (
                    <div className="auth-error">
                        <span className="auth-error-icon"><AlertTriangle size={16} /></span> {error}
                    </div>
                )}

                {/* Login Form */}
                <form onSubmit={handleSubmit} className="auth-form">

                    {/* Email Field */}
                    <div className="form-group">
                        <label htmlFor="email">Email address</label>
                        {/* htmlFor → HTML ka for attribute (label + input link karta hai) */}
                        <input
                            id="email"
                            type="email"         // Browser automatically email validate karta hai
                            name="email"         // handleChange mein [e.target.name] yahi use hota hai
                            placeholder="you@example.com"
                            value={formData.email}             // Controlled: React state se value
                            onChange={handleChange}            // Har keystroke pe state update
                            autoComplete="email"
                            required                          // Browser-level required validation
                        />
                    </div>

                    {/* Password Field with toggle */}
                    <div className="form-group">
                        <div className="form-label-row">
                            <label htmlFor="password">Password</label>
                            <a href="#" className="auth-link forgot-link">Forgot password?</a>
                        </div>
                        <div className="input-wrapper">
                            <input
                                id="password"
                                type={showPassword ? 'text' : 'password'}
                                // type toggle → 'text' = characters dikhao, 'password' = dots
                                name="password"
                                placeholder="Enter your password"
                                value={formData.password}
                                onChange={handleChange}
                                autoComplete="current-password"
                                required
                            />
                            {/* Eye icon button — password show/hide toggle */}
                            <button
                                type="button"    // IMPORTANT: type="button" warna form submit ho jaata
                                className="password-toggle"
                                onClick={() => setShowPassword(!showPassword)}
                                aria-label="Toggle password visibility"
                                // aria-label → accessibility ke liye (screen readers)
                            >
                                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                {/* Ternary: agar show → EyeOff icon, warna Eye icon */}
                            </button>
                        </div>
                    </div>

                    {/* Submit Button */}
                    <button
                        type="submit"
                        className="btn-auth"
                        disabled={loading}
                        // disabled → API call chal rahi ho toh double submit rokta hai
                    >
                        {loading ? (
                            <span className="btn-loading">
                                <span className="spinner"></span> Signing in...
                            </span>
                        ) : 'Sign in'}
                        {/* Ternary: loading ho toh spinner + text, warna normal text */}
                    </button>
                </form>

                <p className="auth-terms">
                    By signing in, you agree to our{' '}
                    <a href="#" className="auth-link">Terms of Service</a> and{' '}
                    <a href="#" className="auth-link">Privacy Policy</a>.
                </p>
            </div>
        </div>
    )
}

export default LoginPage
