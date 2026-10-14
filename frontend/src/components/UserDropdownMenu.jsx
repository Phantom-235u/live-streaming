import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
    User,
    UserRound,
    BarChart3,
    Star,
    Settings,
    Globe,
    LogOut,
    ChevronRight,
    ChevronLeft,
    Check
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'

export default function UserDropdownMenu() {
    const { user, logout } = useAuth()
    const navigate = useNavigate()
    const dropdownRef = useRef(null)

    const [isOpen, setIsOpen] = useState(false)
    const [menuView, setMenuView] = useState('main') // 'main' | 'language'
    const [currentLang, setCurrentLang] = useState(() => {
        return localStorage.getItem('app_language') || 'English'
    })

    // Reset to main view whenever dropdown is toggled
    const handleToggleDropdown = () => {
        if (!isOpen) {
            setMenuView('main')
        }
        setIsOpen(!isOpen)
    }

    // Close on outside click or Escape key
    useEffect(() => {
        function handleClickOutside(event) {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsOpen(false)
                setMenuView('main')
            }
        }
        function handleKeyDown(event) {
            if (event.key === 'Escape') {
                if (menuView === 'language') {
                    setMenuView('main')
                } else {
                    setIsOpen(false)
                }
            }
        }
        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside)
            document.addEventListener('keydown', handleKeyDown)
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside)
            document.removeEventListener('keydown', handleKeyDown)
        }
    }, [isOpen, menuView])

    const handleLogoutClick = async () => {
        setIsOpen(false)
        await logout()
        navigate('/login')
    }

    const handleNavigate = (route) => {
        setIsOpen(false)
        setMenuView('main')
        if (route) {
            navigate(route)
        }
    }

    const handleSelectLanguage = (lang) => {
        setCurrentLang(lang)
        localStorage.setItem('app_language', lang)
        // Transition back to main view with feedback
        setMenuView('main')
    }

    const usernameDisplay = user?.username || 'developer'

    return (
        <div className="user-menu-wrapper" ref={dropdownRef}>
            {/* ── TOP NAV PURPLE AVATAR TRIGGER ── */}
            <button
                className={`nav-avatar-purple-btn ${isOpen ? 'active' : ''}`}
                onClick={handleToggleDropdown}
                aria-label="User account menu"
                aria-expanded={isOpen}
            >
                <User size={19} strokeWidth={2.4} color="#ffffff" />
            </button>

            {/* ── DROPDOWN POPUP MENU ── */}
            {isOpen && (
                <div className="twitch-user-dropdown" role="menu">
                    {menuView === 'main' ? (
                        <>
                            {/* Header: Purple Avatar + Username */}
                            <div className="t-menu-header">
                                <div className="t-menu-avatar-purple">
                                    <User size={22} strokeWidth={2.4} color="#ffffff" />
                                </div>
                                <div className="t-menu-user-info">
                                    <span className="t-menu-username" title={usernameDisplay}>
                                        {usernameDisplay}
                                    </span>
                                </div>
                            </div>

                            <div className="t-menu-divider" />

                            {/* Section 1: Channel & Creator Dashboard */}
                            <div className="t-menu-section">
                                <div
                                    className="t-menu-item"
                                    role="menuitem"
                                    onClick={() => handleNavigate(`/channel/${user?.username || 'developer'}`)}
                                >
                                    <div className="t-item-left">
                                        <UserRound size={18} className="t-item-icon" />
                                        <span>Channel</span>
                                    </div>
                                </div>

                                <div
                                    className="t-menu-item"
                                    role="menuitem"
                                    onClick={() => handleNavigate('/dashboard')}
                                >
                                    <div className="t-item-left">
                                        <BarChart3 size={18} className="t-item-icon" />
                                        <span>Creator Dashboard</span>
                                    </div>
                                </div>
                            </div>

                            <div className="t-menu-divider" />

                            {/* Section 2: Subscriptions */}
                            <div className="t-menu-section">
                                <div
                                    className="t-menu-item"
                                    role="menuitem"
                                    onClick={() => handleNavigate('/following')}
                                >
                                    <div className="t-item-left">
                                        <Star size={18} className="t-item-icon" />
                                        <span>Subscriptions</span>
                                    </div>
                                </div>
                            </div>

                            <div className="t-menu-divider" />

                            {/* Section 3: Settings & Language */}
                            <div className="t-menu-section">
                                <div
                                    className="t-menu-item"
                                    role="menuitem"
                                    onClick={() => handleNavigate('/dashboard')}
                                >
                                    <div className="t-item-left">
                                        <Settings size={18} className="t-item-icon" />
                                        <span>Settings</span>
                                    </div>
                                </div>

                                {/* Language item - switches view inside dropdown */}
                                <div
                                    className="t-menu-item"
                                    role="menuitem"
                                    onClick={() => setMenuView('language')}
                                >
                                    <div className="t-item-left">
                                        <Globe size={18} className="t-item-icon" />
                                        <span>Language</span>
                                    </div>
                                    <div className="t-item-right-info">
                                        <span className="t-lang-current">{currentLang}</span>
                                        <ChevronRight size={16} className="t-item-arrow" />
                                    </div>
                                </div>
                            </div>

                            <div className="t-menu-divider" />

                            {/* Section 4: Log Out */}
                            <div className="t-menu-section">
                                <div
                                    className="t-menu-item t-menu-logout"
                                    role="menuitem"
                                    onClick={handleLogoutClick}
                                >
                                    <div className="t-item-left">
                                        <LogOut size={18} className="t-item-icon" />
                                        <span>Log Out</span>
                                    </div>
                                </div>
                            </div>
                        </>
                    ) : (
                        /* ── LANGUAGE SUBMENU (INLINE INSIDE DROPDOWN) ── */
                        <div className="t-submenu-container">
                            {/* Submenu Header with Back Arrow */}
                            <div
                                className="t-submenu-header"
                                onClick={() => setMenuView('main')}
                                role="button"
                                title="Back to menu"
                            >
                                <ChevronLeft size={18} className="t-submenu-back-icon" />
                                <span className="t-submenu-title">Language</span>
                            </div>

                            <div className="t-menu-divider" />

                            {/* Language options list */}
                            <div className="t-menu-section t-submenu-list">
                                {[
                                    'English',
                                    'Español',
                                    'Français',
                                    'Deutsch',
                                    'हिन्दी',
                                    '日本語'
                                ].map((lang) => {
                                    const isSelected = currentLang === lang
                                    return (
                                        <div
                                            key={lang}
                                            className={`t-menu-item t-lang-item ${isSelected ? 'selected' : ''}`}
                                            role="menuitem"
                                            onClick={() => handleSelectLanguage(lang)}
                                        >
                                            <span className="t-lang-name">{lang}</span>
                                            {isSelected && (
                                                <Check size={16} color="#9146ff" strokeWidth={2.5} />
                                            )}
                                        </div>
                                    )
                                })}
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}
