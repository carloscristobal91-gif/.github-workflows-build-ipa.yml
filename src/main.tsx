import React from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { AppProvider } from './store';
import ErrorBoundary from './components/ErrorBoundary';

clearTimeout((window as any).__avsBoot);
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary name="AI Video Studio" full>
      <AppProvider>
        <App />
      </AppProvider>
    </ErrorBoundary>
  </React.StrictMode>
);

// Sin Service Worker: el WebView nunca debe cachear bundles viejos. Limpia restos de versiones anteriores.
try {
  navigator.serviceWorker?.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
  (window as any).caches?.keys().then((ks: string[]) => ks.forEach((k) => (window as any).caches.delete(k))).catch(() => {});
} catch { /* WebView sin soporte */ }
