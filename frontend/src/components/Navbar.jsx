// ─────────────────────────────────────────────────────────────────
// Navbar.jsx — TOP NAVIGATION BAR
//
// 2 states hain:
//   1. Logged OUT → "Sign in" + "Get Started" buttons
//   2. Logged IN  → Avatar + "Go Live" + Logout button
//
// useAuth() se user object milta hai — iske basis pe conditionally render hota hai
// ─────────────────────────────────────────────────────────────────

import { Link, useNavigate } from 'react-router-dom'
import { Radio } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import UserDropdownMenu from './UserDropdownMenu'
import NotificationDropdown from './NotificationDropdown'
import NavbarSearch from './NavbarSearch'

function Navbar() {
    const { user } = useAuth()
    const navigate = useNavigate()

    return (
        <nav className="navbar">
            {/* Brand Name — click karne pe / pe jaata hai (HomePage) */}
            <div className="navbar-logo" onClick={() => navigate('/')} style={{ cursor: 'pointer' }}>
                <span className="navbar-logo-badge">
                    <svg viewBox="0 0 36 36" width="28" height="28" fill="none" className="navbar-logo-svg">
                        <defs>
                            <linearGradient id="nav-sv-bg" x1="0%" y1="0%" x2="100%" y2="100%">
                                <stop offset="0%" stopColor="#8b5cf6" />
                                <stop offset="50%" stopColor="#7c3aed" />
                                <stop offset="100%" stopColor="#2563eb" />
                            </linearGradient>
                        </defs>
                        <rect x="2" y="2" width="32" height="32" rx="9" fill="url(#nav-sv-bg)" />
                        <rect x="2.5" y="2.5" width="31" height="31" rx="8.5" stroke="rgba(255,255,255,0.3)" strokeWidth="1" />
                        <path d="M9 13.5 C7.8 15.5 7.8 20.5 9 22.5" stroke="rgba(255,255,255,0.75)" strokeWidth="1.8" strokeLinecap="round" />
                        <path d="M14.5 12.2 C14.5 11.4 15.4 10.9 16.1 11.3 L23.2 15.6 C23.9 16.0 23.9 17.0 23.2 17.4 L16.1 21.7 C15.4 22.1 14.5 21.6 14.5 20.8 Z" fill="#ffffff" />
                        <circle cx="27" cy="9" r="3.5" fill="#ef4444" stroke="#0f0f13" strokeWidth="1.5" />
                        <circle cx="27" cy="9" r="1.5" fill="#ffffff" />
                    </svg>
                </span>
                <span className="navbar-logo-text">StreamVault</span>
            </div>

            {/* Center Navigation Links */}
            <div className="navbar-links">
                <Link to="/" className="nav-link">Home</Link>
                <Link to="/browse" className="nav-link">Browse</Link>
                <Link to="/videos" className="nav-link">Videos</Link>
                {/* /following → logged in hone pe dashboard, logged out pe login */}
                <Link to="/following" className="nav-link">Following</Link>
            </div>

            {/* Global Navbar Instant Search Bar */}
            <NavbarSearch />

            {/* Right Side Actions — user ke status pe depend karta hai */}
            <div className="navbar-actions">
                {user ? (
                    // ── LOGGED IN STATE ──────────────────────────────
                    <>
                        {/* Go Live button → ProtectedRoute guard karega */}
                        <Link to="/go-live" className="btn-golive">
                            <Radio size={14} /> Go Live
                        </Link>

                        {/* Real-time Notification Center */}
                        <NotificationDropdown />

                        {/* Twitch-style User Profile Dropdown Menu */}
                        <UserDropdownMenu />
                    </>
                ) : (
                    // ── LOGGED OUT STATE ─────────────────────────────
                    <>
                        <Link to="/login" className="btn-login">Sign in</Link>
                        <Link to="/register" className="btn-golive">Get Started</Link>
                    </>
                )}
            </div>
        </nav>
    )
}

export default Navbar
