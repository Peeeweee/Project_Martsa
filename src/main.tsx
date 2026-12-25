import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { checkOriginAuthorized } from './utils/securityGuard';

const rootEl = document.getElementById('root')!;
const originCheck = checkOriginAuthorized();

if (!originCheck.allowed) {
  rootEl.innerHTML = `<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif;background:#111317;color:#f8fafc;padding:24px;text-align:center;">
    <div style="max-width:420px;border:1px solid rgba(255,255,255,0.14);border-radius:20px;padding:28px;background:#181b21;">
      <div style="font-size:12px;letter-spacing:0.15em;color:#e5482b;font-weight:800;margin-bottom:8px;">MARTSA! SECURITY</div>
      <div style="font-size:18px;font-weight:700;margin-bottom:8px;">Unauthorized Host Blocked</div>
      <div style="font-size:13px;color:#94a3b8;line-height:1.5;">${originCheck.reason ?? 'This copy of Martsa! is restricted to official domains.'}</div>
    </div>
  </div>`;
} else {
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}

// Register Offline-First PWA Service Worker in production builds
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Ignore registration failures on unsupported origins
    })
  })
}
