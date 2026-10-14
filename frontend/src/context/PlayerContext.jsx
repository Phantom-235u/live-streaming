import { createContext, useContext, useState, useRef } from 'react'

const PlayerContext = createContext(null)

export function PlayerProvider({ children }) {
    // miniplayer state: { id, title, streamer, type: 'live' | 'vod', currentTime } or null
    const [miniplayer, setMiniplayer] = useState(null)
    const suppressAutoMiniplayerRef = useRef(false)

    const closeMiniplayer = () => {
        setMiniplayer(null)
    }

    const openMiniplayer = (data) => {
        if (suppressAutoMiniplayerRef.current) return
        setMiniplayer(data)
    }

    const dismissMiniplayerForSession = () => {
        suppressAutoMiniplayerRef.current = true
        setMiniplayer(null)
        setTimeout(() => {
            suppressAutoMiniplayerRef.current = false
        }, 1200)
    }

    return (
        <PlayerContext.Provider value={{
            miniplayer,
            setMiniplayer,
            openMiniplayer,
            closeMiniplayer,
            dismissMiniplayerForSession
        }}>
            {children}
        </PlayerContext.Provider>
    )
}

export function usePlayer() {
    const context = useContext(PlayerContext)
    if (!context) {
        throw new Error('usePlayer must be used within PlayerProvider')
    }
    return context
}
