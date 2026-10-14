// ─────────────────────────────────────────────────────────────────
// channelThemes.jsx — CHANNEL BANNER THEMES & SOCIAL ICONS
// ─────────────────────────────────────────────────────────────────

export const BANNER_THEMES = {
    'purple-nebula': {
        id: 'purple-nebula',
        name: 'Purple Nebula',
        gradient: 'linear-gradient(135deg, #180d2d 0%, #2e1065 50%, #15092a 100%)',
        accent: '#9146ff',
        preview: '#7c3aed'
    },
    'midnight-cyber': {
        id: 'midnight-cyber',
        name: 'Midnight Cyber',
        gradient: 'linear-gradient(135deg, #06152b 0%, #1e3a8a 50%, #030712 100%)',
        accent: '#38bdf8',
        preview: '#2563eb'
    },
    'crimson-sunset': {
        id: 'crimson-sunset',
        name: 'Crimson Sunset',
        gradient: 'linear-gradient(135deg, #370617 0%, #991b1b 50%, #140207 100%)',
        accent: '#f43f5e',
        preview: '#dc2626'
    },
    'emerald-matrix': {
        id: 'emerald-matrix',
        name: 'Emerald Matrix',
        gradient: 'linear-gradient(135deg, #022019 0%, #065f46 50%, #010f0b 100%)',
        accent: '#34d399',
        preview: '#059669'
    },
    'golden-amber': {
        id: 'golden-amber',
        name: 'Golden Amber',
        gradient: 'linear-gradient(135deg, #2a1b04 0%, #854d0e 50%, #130a01 100%)',
        accent: '#fbbf24',
        preview: '#d97706'
    },
    'neon-synthwave': {
        id: 'neon-synthwave',
        name: 'Neon Synthwave',
        gradient: 'linear-gradient(135deg, #370624 0%, #831843 50%, #190310 100%)',
        accent: '#f472b6',
        preview: '#db2777'
    }
}

// ── Lightweight Pixel-Perfect Social SVGs ──────────────────────────
export function TwitterIcon({ size = 16, color = 'currentColor' }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
    )
}

export function DiscordIcon({ size = 16, color = 'currentColor' }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
            <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.929 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.894.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
        </svg>
    )
}

export function YoutubeIcon({ size = 16, color = 'currentColor' }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
            <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
        </svg>
    )
}

export function InstagramIcon({ size = 16, color = 'currentColor' }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
            <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
            <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
        </svg>
    )
}

// ── Social Link URL & Display Normalizers ──────────────────────────
export function getSocialUrl(type, raw) {
    if (!raw) return ''
    const val = raw.trim()
    if (!val) return ''
    if (val.startsWith('http://') || val.startsWith('https://')) return val

    switch (type) {
        case 'twitter':
            return `https://x.com/${val.replace(/^@/, '')}`
        case 'discord':
            if (val.startsWith('discord.gg/') || val.includes('discord.com/')) {
                return `https://${val.replace(/^https?:\/\//, '')}`
            }
            return `https://discord.gg/${val}`
        case 'youtube':
            return val.startsWith('@') ? `https://youtube.com/${val}` : `https://youtube.com/@${val}`
        case 'instagram':
            return `https://instagram.com/${val.replace(/^@/, '')}`
        default:
            return val
    }
}

export function getSocialDisplay(type, raw) {
    if (!raw) return ''
    const val = raw.trim()
    if (!val) return ''
    try {
        if (val.startsWith('http://') || val.startsWith('https://')) {
            const url = new URL(val)
            const pathname = url.pathname.replace(/^\//, '').replace(/\/$/, '')
            if (pathname) return `@${pathname.replace(/^@/, '')}`
            return url.hostname
        }
    } catch {}
    return val.startsWith('@') ? val : `@${val}`
}
