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

if ('serviceWorker' in navigator && import.meta.env.PROD && !(window as any).Capacitor?.isNativePlatform?.()) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
