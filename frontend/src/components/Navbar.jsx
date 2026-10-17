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
            <div className="navbar-logo" onClick={() => navigate('/')} style={{ cursor: 'pointer' }}>StreamVault</div>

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
