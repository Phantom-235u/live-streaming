// ─────────────────────────────────────────────────────────────────
// SuperChatModal.jsx — Super Chat & Stream Highlights Modal
//
// Features:
//   1. Predefined Super Chat Tiers (₹20, ₹50, ₹100, ₹200, ₹500)
//   2. Custom Amount Input
//   3. Live Card & Banner Preview
//   4. Vibrantly styled tier themes
// ─────────────────────────────────────────────────────────────────

import { useState } from 'react'
import { X, Sparkles, Heart, DollarSign, Clock } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

const TIERS = [
    { amount: 20, color: '#06b6d4', label: '₹20', duration: 30, desc: '30s pin' },
    { amount: 50, color: '#10b981', label: '₹50', duration: 60, desc: '1m pin' },
    { amount: 100, color: '#f59e0b', label: '₹100', duration: 120, desc: '2m pin' },
    { amount: 200, color: '#8b5cf6', label: '₹200', duration: 180, desc: '3m pin' },
    { amount: 500, color: '#ec4899', label: '₹500', duration: 300, desc: '5m pin' },
]

export default function SuperChatModal({ isOpen, onClose, onSendSuperChat }) {
    const { user } = useAuth()
    const [selectedTier, setSelectedTier] = useState(TIERS[1])
    const [customAmount, setCustomAmount] = useState('')
    const [message, setMessage] = useState('')

    if (!isOpen) return null

    const activeAmount = customAmount ? Math.max(10, parseInt(customAmount) || 10) : selectedTier.amount
    const activeColor = selectedTier.color
    const activeDuration = selectedTier.duration

    function handleSelectTier(tier) {
        setSelectedTier(tier)
        setCustomAmount('')
    }

    function handleCustomAmountChange(val) {
        setCustomAmount(val)
        const amt = parseInt(val) || 0
        if (amt >= 500) {
            setSelectedTier({ amount: amt, color: '#ec4899', duration: 300, label: `₹${amt}` })
        } else if (amt >= 200) {
            setSelectedTier({ amount: amt, color: '#8b5cf6', duration: 180, label: `₹${amt}` })
        } else if (amt >= 100) {
            setSelectedTier({ amount: amt, color: '#f59e0b', duration: 120, label: `₹${amt}` })
        } else if (amt >= 50) {
            setSelectedTier({ amount: amt, color: '#10b981', duration: 60, label: `₹${amt}` })
        } else {
            setSelectedTier({ amount: amt, color: '#06b6d4', duration: 30, label: `₹${amt}` })
        }
    }

    function handleSubmit(e) {
        e.preventDefault()
        if (activeAmount < 10) return

        onSendSuperChat({
            amount: activeAmount,
            message: message.trim(),
            color: activeColor,
            durationSeconds: activeDuration,
            username: user?.username || user?.name || 'Supporter'
        })

        setMessage('')
        setCustomAmount('')
        onClose()
    }

    return (
        <div className="superchat-modal-overlay" onClick={onClose}>
            <div className="superchat-modal" onClick={(e) => e.stopPropagation()}>
                {/* Header */}
                <div className="superchat-modal-header">
                    <div className="superchat-header-title">
                        <Sparkles size={20} color="#ec4899" />
                        <h3>Send a Super Chat</h3>
                    </div>
                    <button className="superchat-close-btn" onClick={onClose}>
                        <X size={18} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="superchat-form">
                    {/* Tier Pills */}
                    <div className="superchat-tiers-label">Select Amount Tier</div>
                    <div className="superchat-tiers-grid">
                        {TIERS.map((tier) => (
                            <button
                                key={tier.amount}
                                type="button"
                                className={`tier-card ${!customAmount && selectedTier.amount === tier.amount ? 'active' : ''}`}
                                style={{
                                    borderColor: !customAmount && selectedTier.amount === tier.amount ? tier.color : undefined,
                                    background: !customAmount && selectedTier.amount === tier.amount ? `${tier.color}22` : undefined
                                }}
                                onClick={() => handleSelectTier(tier)}
                            >
                                <span className="tier-amount" style={{ color: tier.color }}>{tier.label}</span>
                                <span className="tier-desc"><Clock size={11} /> {tier.desc}</span>
                            </button>
                        ))}
                    </div>

                    {/* Custom Amount Field */}
                    <div className={`superchat-custom-box ${customAmount ? 'has-value' : ''}`}>
                        <div className="superchat-custom-header">
                            <span className="superchat-custom-title">Or Enter Custom Amount</span>
                            <span className="superchat-custom-range">Min ₹10 • Max ₹50,000</span>
                        </div>
                        <div 
                            className="superchat-custom-input-wrap"
                            style={{
                                borderColor: customAmount ? activeColor : undefined,
                                boxShadow: customAmount ? `0 0 0 2px ${activeColor}33` : undefined
                            }}
                        >
                            <span className="superchat-currency-sym" style={{ color: customAmount ? activeColor : '#a855f7' }}>₹</span>
                            <input
                                type="number"
                                min="10"
                                max="50000"
                                placeholder="250"
                                value={customAmount}
                                onChange={(e) => handleCustomAmountChange(e.target.value)}
                                className="superchat-custom-input"
                            />
                            {customAmount && (
                                <button
                                    type="button"
                                    className="superchat-custom-clear"
                                    onClick={() => {
                                        setCustomAmount('')
                                        setSelectedTier(TIERS[1])
                                    }}
                                    title="Reset to default tier"
                                >
                                    <X size={13} />
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Live Preview Card */}
                    <div className="superchat-preview-wrap">
                        <div className="preview-label">Live Preview</div>
                        <div
                            className="superchat-card-preview"
                            style={{
                                borderLeftColor: activeColor,
                                background: `linear-gradient(135deg, ${activeColor}18 0%, rgba(15, 23, 42, 0.95) 100%)`
                            }}
                        >
                            <div className="sc-preview-header">
                                <div className="sc-user-row">
                                    <span className="sc-preview-author">{user?.username || 'You'}</span>
                                    <span className="sc-preview-badge" style={{ background: activeColor }}>
                                        ₹{activeAmount}
                                    </span>
                                </div>
                                <span className="sc-preview-time"><Clock size={12} /> {activeDuration}s Pin</span>
                            </div>
                            <p className="sc-preview-body">
                                {message.trim() || 'Your highlighted message will appear here in chat!'}
                            </p>
                        </div>
                    </div>

                    {/* Message Input */}
                    <div className="superchat-message-field">
                        <label>Your Message (Optional)</label>
                        <textarea
                            rows={3}
                            maxLength={200}
                            placeholder="Say something nice to the broadcaster..."
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                        />
                        <span className="char-limit">{message.length}/200</span>
                    </div>

                    {/* Submit Button */}
                    <button
                        type="submit"
                        className="btn-send-superchat"
                        style={{
                            background: `linear-gradient(135deg, ${activeColor} 0%, #4338ca 100%)`,
                            boxShadow: `0 4px 18px ${activeColor}55`
                        }}
                    >
                        <Heart size={16} fill="currentColor" /> Send Super Chat (₹{activeAmount})
                    </button>
                </form>
            </div>
        </div>
    )
}
