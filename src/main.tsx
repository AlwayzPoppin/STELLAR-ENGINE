/// <reference types="vite/client" />
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import ToastContainer from './components/ToastContainer';
import { initConsoleInterceptor } from './store/useLogStore';

initConsoleInterceptor();

// Guard against unhandled rejections from expired/revoked Blob URLs across browser sessions
if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const msg = reason?.message || String(reason || '');
    if (msg.includes('Could not load blob:') || (msg.includes('Failed to fetch') && msg.includes('blob:'))) {
      console.warn('[Session Recovery] Suppressed unhandled rejection for expired Blob URL:', msg);
      event.preventDefault();
    }
  });
}

// Validate required environment variables
const REQUIRED_ENV_VARS = ['VITE_API_URL']; // Example fallback for API routes
REQUIRED_ENV_VARS.forEach((key) => {
  if (!import.meta.env[key]) {
    console.warn(`[Security Audit] Missing environment variable: ${key}`);
  }
});

const rootElement = document.getElementById('root');
if (rootElement) {
  createRoot(rootElement).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
        <ToastContainer />
      </ErrorBoundary>
    </StrictMode>,
  );
}
