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
// Link      → <a> tag ka React version (page reload nahi karta)
// useNavigate → programmatic navigation ke liye (button click pe redirect)

import { Radio, LogOut } from 'lucide-react'
// lucide-react → icon library, SVG icons provide karta hai

import { useAuth } from '../context/AuthContext'
// user aur logout function lenge

function Navbar() {
    const { user, logout } = useAuth()
    // user = null        → logged out hai
    // user = { username, ... } → logged in hai

    const navigate = useNavigate()
    // navigate('/login') → programmatically kisi route pe jaane ke liye

    async function handleLogout() {
        await logout()      // AuthContext ka logout: localStorage clear + state null
        navigate('/login')  // Logout ke baad login page pe bhejo
    }

    return (
        <nav className="navbar">
            {/* Brand Name — click karne pe / pe jaata hai (HomePage) */}
            <div className="navbar-logo">StreamVault</div>

            {/* Center Navigation Links */}
            <div className="navbar-links">
                <Link to="/" className="nav-link">Home</Link>
                <Link to="/browse" className="nav-link">Browse</Link>
                <Link to="/videos" className="nav-link">Videos</Link>
                {/* /following → logged in hone pe dashboard, logged out pe login */}
                <Link to="/following" className="nav-link">Following</Link>
            </div>

            {/* Right Side Actions — user ke status pe depend karta hai */}
            <div className="navbar-actions">
                {user ? (
                    // ── LOGGED IN STATE ──────────────────────────────
                    <>
                        {/* Go Live button → ProtectedRoute guard karega */}
                        <Link to="/go-live" className="btn-golive">
                            <Radio size={14} /> Go Live
                        </Link>

                        {/* Avatar → click pe dashboard khulega
                            user.username ka pehla letter capital karke dikhate hain */}
                        <Link to="/dashboard" className="nav-user">
                            <div className="nav-avatar">
                                {user?.username?.charAt(0).toUpperCase()}
                                {/* ?. = optional chaining → agar user null ho toh crash nahi hoga */}
                            </div>
                        </Link>

                        {/* Logout button */}
                        <button className="btn-logout" onClick={handleLogout}>
                            <LogOut size={15} />
                        </button>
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
