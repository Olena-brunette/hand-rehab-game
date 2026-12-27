// Boot (plan "Boot"): mode → store → HYDRATE → render. The memory store stands in for IndexedDB until T-075, which opens the
// database for the mode, loads and validates records before HYDRATE. Test mode is installed in T-033.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import './view/styles/global.css';
import { App } from './app/App';
import { AppProvider } from './app/AppProvider';
import { appReducer, initialAppState, type Modules } from './domain/app-state';
import { log } from './platform/log';
import { createMemoryStore } from './platform/storage/memory-store';
import { detectMode } from './test-mode/mode';

function boot(): void {
  const mode = detectMode({ dev: import.meta.env.DEV, search: window.location.search });
  log(`boot: mode ${mode}`);
  const store = createMemoryStore();
  // No game modules in 000 player mode; the test-only check module is registered by test mode (T-033).
  const modules: Modules = {};
  const base = initialAppState();
  const initialState = appReducer(base, { type: 'HYDRATE', games: {}, history: [], app: base.app }, modules);

  const container = document.getElementById('root');
  if (container === null) return;
  createRoot(container).render(
    <StrictMode>
      <AppProvider store={store} modules={modules} initialState={initialState}>
        <App />
      </AppProvider>
    </StrictMode>,
  );
}

boot();
