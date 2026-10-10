import { useEffect, useRef, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import Hls from 'hls.js'
import { Eye, Calendar } from 'lucide-react'

function VodPage() {
    const { id } = useParams()
    const videoRef = useRef(null)
    const [stream, setStream] = useState(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')

    // Fetch Stream Details
    useEffect(() => {
        async function fetchStream() {
            try {
                const res = await fetch(`http://localhost:5000/api/v1/streams/${id}`)
                const data = await res.json()
                if (res.ok) {
                    setStream(data.data)
                } else {
                    setError('Video not found')
                }
            } catch (err) {
                setError('Failed to fetch video')
            } finally {
                setLoading(false)
            }
        }
        fetchStream()
    }, [id])

    // Initialize HLS for VOD
    useEffect(() => {
        if (!stream || stream.status !== 'ended') return
        if (!videoRef.current) return

        const hlsUrl = `http://localhost:5000/hls/live/${stream._id}/index.m3u8`
        let hlsInstance;

        if (Hls.isSupported()) {
            hlsInstance = new Hls()
            hlsInstance.loadSource(hlsUrl)
            hlsInstance.attachMedia(videoRef.current)
        } else if (videoRef.current.canPlayType('application/vnd.apple.mpegurl')) {
            videoRef.current.src = hlsUrl
        }

        return () => {
            if (hlsInstance) {
                hlsInstance.destroy()
            }
        }
    }, [stream])

    if (loading) return <div className="page-loading"><span className="spinner"></span></div>
    if (error) return <div className="page-error">{error}</div>
    
    // Agar by chance stream live hai aur user yahan aa gaya
    if (stream.status === 'live') {
        return (
            <div className="vod-error-page">
                <h2>🔴 This stream is currently LIVE!</h2>
                <p>You cannot watch the recording while the stream is live.</p>
                <Link to={`/stream/${stream._id}`} className="btn-primary" style={{marginTop: '1rem', display: 'inline-block'}}>
                    Join Live Stream
                </Link>
            </div>
        )
    }

    return (
        <div className="vod-page">
            <div className="vod-container">
                <div className="vod-player-wrapper">
                    {/* native controls attribute se aage pichhe karne ka option milega */}
                    <video 
                        ref={videoRef} 
                        className="vod-video" 
                        controls 
                        autoPlay 
                        poster={`http://localhost:5000/hls/live/${stream._id}/thumbnail.jpg`}
                    ></video>
                </div>
                
                <div className="vod-info">
                    <h1 className="vod-title">{stream.title || 'Untitled Video'}</h1>
                    
                    <div className="vod-meta-bar">
                        <div className="vod-streamer">
                            <div className="vod-avatar">
                                {stream.streamer?.username?.charAt(0).toUpperCase()}
                            </div>
                            <div className="vod-streamer-details">
                                <span className="vod-streamer-name">{stream.streamer?.name}</span>
                                <span className="vod-streamer-username">@{stream.streamer?.username}</span>
                            </div>
                        </div>
                        
                        <div className="vod-stats">
                            <span className="vod-stat">
                                <Eye size={18} /> {stream.viewers || 0} Views
                            </span>
                            <span className="vod-stat">
                                <Calendar size={18} /> {new Date(stream.createdAt).toLocaleDateString()}
                            </span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}

export default VodPage
