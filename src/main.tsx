// Boot (plan "Boot"): mode → open the mode's IndexedDB (or memory) → load + validate records (safe recovery) → HYDRATE → render.
// Player mode uses `kosmichna-maisternia`, test mode `kosmichna-maisternia-sim` (data-model.md "Databases"). Test mode (ADR 0008)
// is a dynamic import behind `import.meta.env.DEV`, so the production build drops it together with `window.__rehabTest`.
// Write journal (T-905, data-model.md "Write journal"): each mode's database has its own `localStorage` journal of kept puts; it is
// used only on IndexedDB (a memory store does not outlive the page, and replaying into it would lose the journal). A test-mode
// `reset()` clears the sim journal with the sim database, and a repository of an earlier mount no longer writes to it.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import './view/styles/global.css';
import { App } from './app/App';
import { AppProvider, createNoticePort, type NoticePort } from './app/AppProvider';
import { appReducer, initialAppState, type AppState, type Modules } from './domain/app-state';
import type { RestoreModules } from './domain/validation';
import { t } from './i18n/t';
import { log, warn } from './platform/log';
import { createNavHistory } from './platform/nav-history';
import { newSeed } from './platform/seed';
import {
  browserStorage,
  createWriteJournal,
  journalKey,
  type WriteJournal,
} from './platform/storage/journal';
import {
  createRepository,
  openRecordStore,
  type OpenedStore,
  type Repository,
} from './platform/storage/repository';
import { dbNameFor, detectMode } from './test-mode/mode';

function idbFactory(): IDBFactory | undefined {
  try {
    return typeof indexedDB === 'undefined' ? undefined : indexedDB;
  } catch {
    return undefined;
  }
}

async function boot(): Promise<void> {
  // The tab title comes from the shared dictionary like every other interface text (AC-1); index.html carries none.
  document.title = t('app.title');
  const mode = detectMode({ dev: import.meta.env.DEV, search: window.location.search });
  log(`boot: mode ${mode}`);

  const container = document.getElementById('root');
  if (container === null) return;
  const root = createRoot(container);
  let generation = 0;
  const journal = createWriteJournal(journalKey(dbNameFor(mode)), browserStorage);

  const testMode =
    import.meta.env.DEV && mode === 'sim'
      ? await (
          await import('./test-mode/install')
        ).installTestMode({
          remount: () => {
            generation += 1;
            journal.save([]);
            void mount();
          },
        })
      : null;

  // The player database is opened only outside test mode; test mode opens just the sim database.
  const opened: OpenedStore | null =
    testMode === null ? await openRecordStore(dbNameFor(mode), idbFactory()) : null;
  const store = testMode?.store ?? opened?.store;
  if (store === undefined) return;
  // No game modules in 000 player mode; test mode registers the test-only check module.
  const modules: Modules = testMode?.modules ?? {};
  const restoreModules: RestoreModules = testMode?.restoreModules ?? {};
  const frameModules = testMode?.frameModules ?? {};
  const input = testMode?.source ?? null;
  const Bridge = testMode?.Bridge ?? null;
  // One controller for the page: it survives test-mode remounts, so the base entry stays the station (ADR 0009).
  const nav = createNavHistory({ history: window.history, target: window });

  /** Restores the saved records into the state after `HYDRATE`; an unreadable store starts empty with a notice. */
  async function hydrate(repository: Repository, notices: NoticePort): Promise<AppState> {
    const base = initialAppState();
    try {
      // Recovery notices arrive once the quarantine has committed; the port holds them until the provider connects.
      const restored = await repository.restore({
        modules: restoreModules,
        newSeed,
        notify: (kind) => notices.notify(kind),
      });
      return appReducer(
        base,
        { type: 'HYDRATE', games: restored.games, history: restored.history, app: restored.app ?? base.app },
        modules,
      );
    } catch (error) {
      warn(`boot: saved data could not be read: ${error instanceof Error ? error.message : String(error)}`);
      void notices.notify('read-failed');
      return appReducer(base, { type: 'HYDRATE', games: {}, history: [], app: base.app }, modules);
    }
  }

  /** One session: a fresh repository on the store, restored state, a new provider (test-mode `reset()` remounts). */
  async function mount(): Promise<void> {
    if (store === undefined) return;
    const mountGeneration = generation;
    const notices = createNoticePort();
    const mountJournal: WriteJournal | undefined =
      store.kind === 'indexeddb'
        ? {
            read: () => (mountGeneration === generation ? journal.read() : []),
            save: (puts) => {
              if (mountGeneration === generation) journal.save(puts);
            },
          }
        : undefined;
    const repository = createRepository(store, {
      onError: () => {
        void notices.notify('write-failed');
      },
      ...(mountJournal === undefined ? {} : { journal: mountJournal }),
    });
    const openNotice = testMode === null ? (opened?.notice ?? null) : testMode.notice;
    if (openNotice !== null) void notices.notify(openNotice);
    const initialState = await hydrate(repository, notices);
    if (mountGeneration !== generation) return;
    root.render(
      <StrictMode>
        <AppProvider
          key={generation}
          repository={repository}
          notices={notices}
          modules={modules}
          frameModules={frameModules}
          input={input}
          testMode={testMode !== null}
          nav={nav}
          initialState={initialState}
        >
          <App />
          {Bridge === null ? null : <Bridge />}
        </AppProvider>
      </StrictMode>,
    );
  }

  await mount();
}

boot().catch((error: unknown) => {
  warn(`boot failed: ${error instanceof Error ? error.message : String(error)}`);
});
