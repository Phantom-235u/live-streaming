// ─────────────────────────────────────────────────────────────────
// ProtectedRoute.jsx — ROUTE GUARD
//
// Kaam kya karta hai:
//   Kisi bhi page ke liye "darwaaza" ka kaam karta hai
//   Agar user logged in nahi hai → /login pe bhej do
//   Agar logged in hai → page dikhao (children render karo)
//
// Use kahan hota hai: App.jsx mein /dashboard, /go-live routes pe
// ─────────────────────────────────────────────────────────────────

import { Navigate } from 'react-router-dom'
// Navigate → redirect component — <Navigate to="/login" /> matlam redirect karo

import { useAuth } from '../context/AuthContext'
// AuthContext se user aur loading state lete hain

function ProtectedRoute({ children }) {
    // children → wo page component hai jo protect karna hai
    // Example: <ProtectedRoute><DashboardPage /></ProtectedRoute>
    // Yahan children = <DashboardPage />

    const { user, loading } = useAuth()

    // ── Case 1: Abhi check ho raha hai (pehli baar app open hua) ──────
    if (loading) {
        // loading = true matlab AuthContext abhi localStorage mein token check kar raha hai
        // Jaldi se /login redirect nahi karni — ho sakta hai token valid ho
        // Spinner dikhao jab tak check complete na ho
        return (
            <div className="page-loader">
                <span className="spinner"></span>
            </div>
        )
    }

    // ── Case 2: Check complete, user logged in nahi hai ───────────────
    if (!user) {
        // user = null → logged out → /login pe bhejo
        // replace={true} → browser history mein ye page save nahi hoga
        // matlab back button press karne pe wapas protected route nahi aayega
        return <Navigate to="/login" replace />
    }

    // ── Case 3: User logged in hai → page dikhao ──────────────────────
    return children
    // children ko directly render kar do — koi wrapper nahi chahiye
}

export default ProtectedRoute
