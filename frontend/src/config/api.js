// ─────────────────────────────────────────────────────────────────
// api.js — CENTRALIZED FRONTEND API & STREAM CONFIGURATION
// ─────────────────────────────────────────────────────────────────
// Allows seamless switching between local development and cloud production
// via Vite environment variables (VITE_API_URL).
// ─────────────────────────────────────────────────────────────────

export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000'
export const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || API_BASE_URL
export const HLS_BASE_URL = `${API_BASE_URL}/hls/live`
