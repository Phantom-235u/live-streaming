// ─────────────────────────────────────────────────────────────────
// App.jsx — ROUTER + LAYOUT ka backbone
// Yahan decide hota hai: kaunsa URL pe kaunsa page dikhega
// Aur AuthProvider poori app ko wrap karta hai taaki
// koi bhi component user ka login status jaanta rahe
// ─────────────────────────────────────────────────────────────────

import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
// BrowserRouter — URL tracking enable karta hai (history API use karta hai)
// Routes     — sab Route ka container
// Route      — ek specific URL ko ek specific component se map karta hai
// Navigate   — programmatically redirect karta hai (jaise <a href> ka React version)

import { AuthProvider } from './context/AuthContext'
import { PlayerProvider } from './context/PlayerContext'
import GlobalMiniplayer from './components/GlobalMiniplayer'
// AuthProvider — global login state provide karta hai
// PlayerProvider — persistent in-app floating miniplayer state manage karta hai

import ProtectedRoute from './components/ProtectedRoute'
// ProtectedRoute — guard hai, bina login ke andar nahi jaane deta

// Pages — har URL ke liye ek alag page component
import Navbar from './components/Navbar'
import HomePage from './pages/HomePage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import DashboardPage from './pages/DashboardPage'
import StreamPage from './pages/StreamPage'
import GoLivePage from './pages/GoLivePage'
import VodPage from './pages/VodPage'
import VideosPage from './pages/VideosPage'
import BrowsePage from './pages/BrowsePage'
import FollowingPage from './pages/FollowingPage'
import ChannelPage from './pages/ChannelPage'

function App() {
    return (
        // BrowserRouter — poori app ko routing context deta hai
        <BrowserRouter>
            {/* AuthProvider — poori app ko auth context deta hai */}
            <AuthProvider>
                <PlayerProvider>
                    {/* Navbar — har page pe dikhta hai (Routes ke bahar hai) */}
                    <Navbar />

                    {/* Routes — yahan sirf pehla matching route render hoga */}
                    <Routes>
                        {/* PUBLIC ROUTES — koi bhi dekh sakta hai */}
                        <Route path='/' element={<HomePage />} />
                        <Route path='/login' element={<LoginPage />} />
                        <Route path='/register' element={<RegisterPage />} />

                        {/* /channel/:username — Public Creator Channel Profile */}
                        <Route path='/channel/:username' element={<ChannelPage />} />

                        {/* /browse — dedicated BrowsePage with search & category filters */}
                        <Route path='/browse' element={<BrowsePage />} />
                        <Route path='/videos' element={<VideosPage />} />

                        {/* /following — channels user follows */}
                        <Route path='/following' element={
                            <ProtectedRoute>
                                <FollowingPage />
                            </ProtectedRoute>
                        } />

                        {/* PROTECTED ROUTES — sirf logged-in users access kar sakte hain */}
                        <Route path='/dashboard' element={
                            <ProtectedRoute>
                                <DashboardPage />
                            </ProtectedRoute>
                        } />
                        <Route path='/go-live' element={
                            <ProtectedRoute>
                                <GoLivePage />
                            </ProtectedRoute>
                        } />

                        {/* Stream Route — public */}
                        <Route path='/stream/:id' element={<StreamPage />} />

                        {/* VOD / Recording Route (Public) */}
                        <Route path='/video/:id' element={<VodPage />} />
                    </Routes>

                    {/* Global Floating Miniplayer (Persists playback across pages) */}
                    <GlobalMiniplayer />
                </PlayerProvider>
            </AuthProvider>
        </BrowserRouter>
    )
}

export default App
