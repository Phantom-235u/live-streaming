// ─────────────────────────────────────────────────────────────────
// AuthContext.jsx — GLOBAL AUTH STATE MANAGER
//
// Problem jo solve karta hai:
//   Agar user logged in hai, toh Navbar ko pata hona chahiye,
//   Dashboard ko pata hona chahiye, ProtectedRoute ko pata hona chahiye —
//   SABKO same user data chahiye.
//
// Solution: React Context
//   Ek jagah state rakho (AuthProvider), baaki sab wahan se lo (useAuth)
//   Bina prop drilling ke — directly kisi bhi component mein useAuth() call karo
// ─────────────────────────────────────────────────────────────────

import { createContext, useContext, useState, useEffect } from 'react'
import { API_BASE_URL } from '../config/api'

// Step 1: Context object banao — yeh ek "global store" ki tarah hai
// null default value hai — agar Provider ke bahar use karo toh null milega
const AuthContext = createContext(null)

// ─────────────────────────────────────────────────────────────────
// AuthProvider — poori App ko wrap karta hai (App.jsx mein dekho)
// Yeh component:
//   - user state rakhta hai (logged in hai ya nahi)
//   - login() function expose karta hai
//   - logout() function expose karta hai
//   - loading state rakhta hai (pehli baar token check hone tak)
// ─────────────────────────────────────────────────────────────────
export function AuthProvider({ children }) {
    const [user, setUser] = useState(null)
    // user = null         → logged out
    // user = { _id, username, email, ... } → logged in

    const [loading, setLoading] = useState(true)
    // loading = true  → abhi check ho raha hai localStorage mein token hai ya nahi
    // loading = false → check complete, ab render safe hai
    // Yeh zaroori hai taaki ProtectedRoute galat redirect na kare

    // ── App open hone pe: kya pehle se login hai? ────────────────────
    // useEffect([]) → sirf ek baar run hoga jab component mount ho
    useEffect(() => {
        async function checkLoggedIn() {
            // localStorage → browser ka permanent storage
            // Token pehle login pe save kiya tha
            const token = localStorage.getItem('token')

            if (!token) {
                // Token nahi hai → definitely logged out
                setLoading(false)
                return
            }

            // Token hai → backend se verify karo (expire toh nahi hua?)
            try {
                const res = await fetch(`${API_BASE_URL}/api/v1/auth/me`, {
                    headers: { Authorization: `Bearer ${token}` }
                    // Bearer token → HTTP Authorization header ka standard format
                })
                const data = await res.json()

                if (res.ok) {
                    setUser(data.data) // ✅ Valid token → user set karo
                } else if (res.status === 401) {
                    // ❌ Sirf tab clean karo jab server explicitly bole ki token expired/invalid hai
                    localStorage.removeItem('token')
                } else {
                    // 500 ya server error pe token mat udao (taaki restart hone pe session bacha rahe)
                    console.warn("Server error during auth check, preserving token")
                }
            } catch {
                // Network error (server is down/restarting) → token mat hatao
                // Agli baar server on hoga toh auto-login ho jayega
                console.error("Auth verify failed: Network error")
            } finally {
                // Chahe success ho ya fail — loading false karo
                // 'finally' matlab: yeh HAMESHA chalega
                setLoading(false)
            }
        }

        checkLoggedIn()
    }, []) // [] → dependency array empty = sirf mount pe run karo

    // ── Login function — LoginPage yeh call karega ────────────────────
    // userData → backend se aaya user object
    // token    → JWT token jo localStorage mein save karenge
    function login(userData, token) {
        localStorage.setItem('token', token) // browser mein save
        setUser(userData)                    // global state update
    }

    // ── Logout function — Navbar ka button yeh call karega ────────────
    async function logout() {
        const token = localStorage.getItem('token')
        try {
            // Backend ko bhi batao (server-side session cleanup ke liye)
            await fetch(`${API_BASE_URL}/api/v1/auth/logout`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` }
            })
        } catch {
            // Backend se connect na ho → koi baat nahi, local logout toh karo
        }
        localStorage.removeItem('token') // browser se token hata do
        setUser(null)                    // state null karo → app logged out ho jaayega
    }

    // ── Update User function — Profile update hone pe instant UI sync ──
    function updateUser(updatedUserData) {
        setUser(updatedUserData)
    }

    // ── Context Provider — value pass karo children ko ───────────────
    // value mein jo bhi do → koi bhi component useAuth() se access kar sakta hai
    return (
        <AuthContext.Provider value={{ user, login, logout, loading, updateUser }}>
            {children}
            {/* children → wo sab components jo AuthProvider ke andar wrap hain
                yani poori app — App.jsx dekho */}
        </AuthContext.Provider>
    )
}

// ─────────────────────────────────────────────────────────────────
// useAuth — Custom Hook
// Kisi bhi component mein sirf yeh likhna hai:
//   const { user, login, logout, loading } = useAuth()
// Aur pura auth state mil jaayega!
// ─────────────────────────────────────────────────────────────────
export function useAuth() {
    return useContext(AuthContext)
    // useContext → Context ka current value return karta hai
    // Jo AuthProvider ne value prop mein diya tha woh milega
}
