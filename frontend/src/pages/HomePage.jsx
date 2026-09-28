import { Link } from 'react-router-dom'

const mockStreams = [
    { id: 1, title: "Late Night Gaming Session", streamer: "ProGamer99", category: "Valorant", viewers: 1234, color: "#7c3aed" },
    { id: 2, title: "Chill Coding Stream", streamer: "DevDude", category: "Just Chatting", viewers: 892, color: "#2563eb" },
    { id: 3, title: "Road to Diamond!", streamer: "EsportsKing", category: "League of Legends", viewers: 3421, color: "#dc2626" },
    { id: 4, title: "Building a Full Stack App", streamer: "CodeWithMe", category: "Software Dev", viewers: 567, color: "#059669" },
    { id: 5, title: "Epic Minecraft Build", streamer: "CraftMaster", category: "Minecraft", viewers: 2109, color: "#d97706" },
    { id: 6, title: "Music Production Live", streamer: "BeatMaker", category: "Music", viewers: 445, color: "#db2777" },
]

function StreamCard({ stream }) {
    return (
        <div className="stream-card">
            <div className="stream-thumbnail" style={{ background: `linear-gradient(135deg, ${stream.color}55, ${stream.color}22)` }}>
                <div className="stream-avatar" style={{ background: stream.color }}>
                    {stream.streamer[0]}
                </div>
                <span className="live-badge">● LIVE</span>
                <span className="viewer-count">👁 {stream.viewers.toLocaleString()}</span>
            </div>
            <div className="stream-info">
                <p className="stream-title">{stream.title}</p>
                <p className="stream-streamer">{stream.streamer}</p>
                <span className="stream-category">{stream.category}</span>
            </div>
        </div>
    )
}

function HomePage() {
    return (
        <div className="home-page">

            {/* Hero Section */}
            <section className="hero">
                <div className="hero-content">
                    <p className="hero-eyebrow">⚡ Live Streaming Platform</p>
                    <h1 className="hero-heading">
                        To Be Popular,<br />
                        <span className="gradient-text">Be a Streamer</span>
                    </h1>
                    <p className="hero-tagline">
                        Join thousands of streamers on StreamX. Go live in seconds,
                        build your audience, and make your mark.
                    </p>
                    <div className="hero-buttons">
                        <Link to="/register" className="btn-primary">🎥 Start Streaming</Link>
                        <Link to="/browse" className="btn-secondary">Browse Streams</Link>
                    </div>
                </div>
                <div className="hero-glow"></div>
            </section>

            {/* Live Streams Section */}
            <section className="streams-section">
                <div className="section-header">
                    <h2>🔴 Live Now</h2>
                    <Link to="/browse" className="see-all-link">See All →</Link>
                </div>
                <div className="streams-grid">
                    {mockStreams.map(stream => (
                        <StreamCard key={stream.id} stream={stream} />
                    ))}
                </div>
            </section>

        </div>
    )
}

export default HomePage
