// Boot (plan "Boot"): mode → store → HYDRATE → render. The memory store stands in for IndexedDB until T-075, which opens the
// database for the mode, loads and validates records before HYDRATE. Test mode (ADR 0008) is a dynamic import behind
// `import.meta.env.DEV`, so the production build drops it together with `window.__rehabTest`.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import './view/styles/global.css';
import { App } from './app/App';
import { AppProvider } from './app/AppProvider';
import { appReducer, initialAppState, type Modules } from './domain/app-state';
import { log, warn } from './platform/log';
import { createMemoryStore } from './platform/storage/memory-store';
import { detectMode } from './test-mode/mode';

async function boot(): Promise<void> {
  const mode = detectMode({ dev: import.meta.env.DEV, search: window.location.search });
  log(`boot: mode ${mode}`);

  const container = document.getElementById('root');
  if (container === null) return;
  const root = createRoot(container);
  let generation = 0;

  const testMode =
    import.meta.env.DEV && mode === 'sim'
      ? (await import('./test-mode/install')).installTestMode({
          remount: () => {
            generation += 1;
            render();
          },
        })
      : null;

  const store = testMode?.store ?? createMemoryStore();
  // No game modules in 000 player mode; test mode registers the test-only check module.
  const modules: Modules = testMode?.modules ?? {};
  const frameModules = testMode?.frameModules ?? {};
  const input = testMode?.source ?? null;
  const Bridge = testMode?.Bridge ?? null;

  function render(): void {
    const base = initialAppState();
    const initialState = appReducer(
      base,
      { type: 'HYDRATE', games: {}, history: [], app: base.app },
      modules,
    );
    root.render(
      <StrictMode>
        <AppProvider
          key={generation}
          store={store}
          modules={modules}
          frameModules={frameModules}
          input={input}
          testMode={testMode !== null}
          initialState={initialState}
        >
          <App />
          {Bridge === null ? null : <Bridge />}
        </AppProvider>
      </StrictMode>,
    );
  }

  render();
}

boot().catch((error: unknown) => {
  warn(`boot failed: ${error instanceof Error ? error.message : String(error)}`);
});
