import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './index.css';
import { applyAccent, applyTheme, storedAccent, storedTheme } from './shared/theme';

applyTheme(storedTheme());
applyAccent(storedAccent());

// Solo compilada: en desarrollo guardaría archivos que cambian a cada momento.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    // Sin él la web funciona igual.
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
