import React from 'react';
import ReactDOM from 'react-dom/client';
import '@/index.css';
import SeforimJourney from '@/pages/SeforimJourney';

ReactDOM.createRoot(document.getElementById('root')).render(<SeforimJourney appMode />);

// Offline support: cache the game after the first visit.
if ('serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('service worker not registered', e));
  });
}
