import { Link } from 'react-router-dom'

function Navbar() {
    return (
        <nav className="navbar">
            <div className="navbar-logo">
                ⚡ StreamX
            </div>
            <div className="navbar-links">
                <Link to="/" className="nav-link">Home</Link>
                <Link to="/browse" className="nav-link">Browse</Link>
                <Link to="/following" className="nav-link">Following</Link>
            </div>
            <div className="navbar-actions">
                <Link to="/login" className="btn-login">Login</Link>
                <Link to="/register" className="btn-golive">Go Live</Link>
            </div>
        </nav>
    )
}

export default Navbar
