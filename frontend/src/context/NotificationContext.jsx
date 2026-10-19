import { createContext, useContext, useState, useEffect, useRef } from 'react'
import { io } from 'socket.io-client'
import { useAuth } from './AuthContext'
import { API_BASE_URL, SOCKET_URL } from '../config/api'

const NotificationContext = createContext(null)

// ── Web Audio API Chime ──────────────────────────────────────────────
// Browser native audio synthesis — koi external mp3 load karne ki zaroorat nahi
function playNotificationChime() {
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext
        if (!AudioContext) return
        const ctx = new AudioContext()

        const now = ctx.currentTime
        // Note 1: E5 (659.25 Hz)
        const osc1 = ctx.createOscillator()
        const gain1 = ctx.createGain()
        osc1.type = 'sine'
        osc1.frequency.setValueAtTime(659.25, now)
        gain1.gain.setValueAtTime(0.12, now)
        gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35)
        osc1.connect(gain1)
        gain1.connect(ctx.destination)
        osc1.start(now)
        osc1.stop(now + 0.35)

        // Note 2: B5 (987.77 Hz) — slightly higher bright chime
        const osc2 = ctx.createOscillator()
        const gain2 = ctx.createGain()
        osc2.type = 'sine'
        osc2.frequency.setValueAtTime(987.77, now + 0.1)
        gain2.gain.setValueAtTime(0.15, now + 0.1)
        gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.5)
        osc2.connect(gain2)
        gain2.connect(ctx.destination)
        osc2.start(now + 0.1)
        osc2.stop(now + 0.5)
    } catch (e) {
        // Audio policy or blocked by browser
    }
}

export function NotificationProvider({ children }) {
    const { user } = useAuth()
    const [notifications, setNotifications] = useState([])
    const [unreadCount, setUnreadCount] = useState(0)
    const [activeToast, setActiveToast] = useState(null)
    const [loading, setLoading] = useState(false)
    const socketRef = useRef(null)
    const toastTimerRef = useRef(null)

    // ── Fetch notifications from REST API ──────────────────────────────
    async function fetchNotifications() {
        if (!user) {
            setNotifications([])
            setUnreadCount(0)
            return
        }

        try {
            setLoading(true)
            const token = localStorage.getItem('token')
            const res = await fetch(`${API_BASE_URL}/api/v1/notifications`, {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            })
            const data = await res.json()
            if (res.ok && data.data) {
                setNotifications(data.data.notifications || [])
                setUnreadCount(data.data.unreadCount || 0)
            }
        } catch (err) {
            console.error('Error fetching notifications:', err)
        } finally {
            setLoading(false)
        }
    }

    // ── Socket.io Setup for Real-time Notifications ──────────────────
    useEffect(() => {
        if (!user) {
            if (socketRef.current) {
                socketRef.current.disconnect()
                socketRef.current = null
            }
            return
        }

        fetchNotifications()

        // Single socket connection for user-level events
        const socket = io(SOCKET_URL)
        socketRef.current = socket

        socket.on('connect', () => {
            // Join user's personal notification room
            socket.emit('user-connected', { userId: user._id })
        })

        socket.on('notification:new', (newNotif) => {
            // Play notification chime
            playNotificationChime()

            // Update notifications state
            setNotifications(prev => [newNotif, ...prev])
            setUnreadCount(prev => prev + 1)

            // Trigger floating toast alert
            setActiveToast(newNotif)
            if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
            toastTimerRef.current = setTimeout(() => {
                setActiveToast(null)
            }, 6500)
        })

        return () => {
            if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
            socket.disconnect()
            socketRef.current = null
        }
    }, [user?._id])

    // ── Mark All As Read ──────────────────────────────────────────────
    async function markAllAsRead() {
        if (!user) return
        try {
            const token = localStorage.getItem('token')
            await fetch(`${API_BASE_URL}/api/v1/notifications/read-all`, {
                method: 'PUT',
                headers: {
                    Authorization: `Bearer ${token}`
                }
            })
            setNotifications(prev => prev.map(n => ({ ...n, read: true })))
            setUnreadCount(0)
        } catch (err) {
            console.error('Error marking all notifications read:', err)
        }
    }

    // ── Mark Single As Read ───────────────────────────────────────────
    async function markAsRead(id) {
        if (!user || !id) return
        try {
            const token = localStorage.getItem('token')
            await fetch(`${API_BASE_URL}/api/v1/notifications/${id}/read`, {
                method: 'PUT',
                headers: {
                    Authorization: `Bearer ${token}`
                }
            })
            setNotifications(prev => prev.map(n => n._id === id ? { ...n, read: true } : n))
            setUnreadCount(prev => Math.max(0, prev - 1))
        } catch (err) {
            console.error('Error marking notification read:', err)
        }
    }

    // ── Delete Notification ───────────────────────────────────────────
    async function deleteNotification(id) {
        if (!user || !id) return
        try {
            const token = localStorage.getItem('token')
            await fetch(`${API_BASE_URL}/api/v1/notifications/${id}`, {
                method: 'DELETE',
                headers: {
                    Authorization: `Bearer ${token}`
                }
            })
            setNotifications(prev => {
                const item = prev.find(n => n._id === id)
                if (item && !item.read) {
                    setUnreadCount(c => Math.max(0, c - 1))
                }
                return prev.filter(n => n._id !== id)
            })
        } catch (err) {
            console.error('Error deleting notification:', err)
        }
    }

    // ── Trigger Test Notification ─────────────────────────────────────
    async function triggerTestNotification() {
        if (!user) return
        try {
            const token = localStorage.getItem('token')
            const res = await fetch(`${API_BASE_URL}/api/v1/notifications/test`, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${token}`
                }
            })
            const data = await res.json()
            return data
        } catch (err) {
            console.error('Error triggering test notification:', err)
        }
    }

    function dismissToast() {
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
        setActiveToast(null)
    }

    return (
        <NotificationContext.Provider value={{
            notifications,
            unreadCount,
            activeToast,
            loading,
            fetchNotifications,
            markAllAsRead,
            markAsRead,
            deleteNotification,
            dismissToast,
            triggerTestNotification
        }}>
            {children}
        </NotificationContext.Provider>
    )
}

export function useNotification() {
    const context = useContext(NotificationContext)
    if (!context) {
        throw new Error('useNotification must be used within a NotificationProvider')
    }
    return context
}
