// ─────────────────────────────────────────────────────────────────
// main.jsx — React app ka ENTRY POINT
// Yahi woh pehli file hai jo browser run karta hai
// index.html mein <div id="root"> hota hai — React usi mein inject hota hai
// ─────────────────────────────────────────────────────────────────

import { StrictMode } from "react";
// StrictMode — development mein extra warnings deta hai, production pe koi effect nahi

import { createRoot } from 'react-dom/client'
// createRoot — React 18 ka naya way app mount karne ka (purana tha ReactDOM.render)

import './index.css'
// Poori app ki CSS ek hi jagah — global styles

import App from "./App";
// App component — sab routes aur layout yahan se start hota hai

createRoot(document.getElementById('root')).render(
    <StrictMode>
        <App />
    </StrictMode>
)
// getElementById('root') → index.html ka <div id="root"> dhundta hai
// .render() → App component usi div mein inject karta hai