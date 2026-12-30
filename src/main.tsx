import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { initPwa } from './services/pwa/pwa';
import { initDesktop } from './services/desktop/desktop';
import './styles/index.css';
import { useReaderStore } from './store/readerStore';
import { useSettingsStore } from './store/settingsStore';
import { useThemeStore } from './store/themeStore';
import { useBookStore } from './store/bookStore';
import { useReadingModeStore } from './store/readingModeStore';
import { useEnvironmentStore } from './store/environmentStore';
import { useAudioStore } from './store/audioStore';

// Development-only handle for debugging and browser automation (removed from production builds).
if (import.meta.env.DEV) {
  (window as unknown as { __stores: unknown }).__stores = { reader: useReaderStore, settings: useSettingsStore, theme: useThemeStore, books: useBookStore, readingMode: useReadingModeStore, environment: useEnvironmentStore, audio: useAudioStore };
}

window.addEventListener('unhandledrejection', (e) => {
  console.error('[Bookscape] Unhandled error', e.reason);
});

initPwa();
initDesktop();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
