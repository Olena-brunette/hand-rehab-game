// Test-mode install (ADR 0008, contracts/rehab-test-api.md "Activation", AC-14). Loaded only by `main.tsx` through a dynamic
// import guarded by `import.meta.env.DEV` and `?input=sim`, so none of this is in the production bundle.
// It supplies the sim-mode wiring: the SimInputSource, the test-only check module, the sim data store and `window.__rehabTest`.
// The sim store is the IndexedDB `kosmichna-maisternia-sim` (data-model.md "Databases"); `reset()` deletes that database and opens
// it again empty. The player database is never opened here. `simulateStorageFailure('write')` makes every store write fail until
// `'none'`; `corruptSavedData` may close the app's sim connection first (contracts/rehab-test-api.md).
import { useLayoutEffect } from 'react';

import { useApp, type FrameModules } from '../app/AppProvider';
import { lifecycleStep, type Modules } from '../domain/app-state';
import { checkModule } from '../games/check';
import type { SimInputSource } from '../platform/input/input-source';
import { createSimInputSource } from '../platform/input/sim-source';
import { log } from '../platform/log';
import type { RestoreModules } from '../domain/validation';
import { createMemoryStore } from '../platform/storage/memory-store';
import { openRecordStore, type OpenedStore, type RecordStore } from '../platform/storage/repository';
import { toFrameModule } from '../view/frame/GameFrame';
import { dbNameFor } from './mode';
import { createRehabTestApi, type AppConnection } from './rehab-test-api';

export interface TestModeOptions {
  /** Remounts the app tree with fresh session state (new provider, repository and initial state). */
  readonly remount: () => void;
}

export interface TestMode {
  readonly store: RecordStore;
  /** An empty memory store for a mount whose saved data cannot be read (T-909); `simulateStorageFailure` works on it too. */
  readonly createFallbackStore: () => RecordStore;
  /** The notice from the latest open of the sim database (memory fallback), if any. */
  readonly notice: OpenedStore['notice'];
  readonly modules: Modules;
  /** Restore guards of the registered modules (repository `restore`). */
  readonly restoreModules: RestoreModules;
  readonly frameModules: FrameModules;
  readonly source: SimInputSource;
  /** Rendered inside `AppProvider`: connects the live app to `window.__rehabTest`. Renders nothing. */
  readonly Bridge: () => null;
}

function idbFactory(): IDBFactory | undefined {
  try {
    return typeof indexedDB === 'undefined' ? undefined : indexedDB;
  } catch {
    return undefined;
  }
}

/** Deletes the database `name`; settles on success, error or block (our own connection is closed first). */
function deleteDb(factory: IDBFactory, name: string): Promise<void> {
  return new Promise((resolve) => {
    const request = factory.deleteDatabase(name);
    request.onsuccess = () => {
      resolve();
    };
    request.onerror = () => {
      resolve();
    };
    request.onblocked = () => {
      log('test: sim database delete is blocked by another connection');
    };
  });
}

/** A store that forwards to a replaceable backend, so `reset()` can drop the sim database without changing the store object. */
async function createResettableStore(): Promise<{
  store: RecordStore;
  createFallbackStore: () => RecordStore;
  notice: () => OpenedStore['notice'];
  clear: () => Promise<void>;
  setFailWrites: (on: boolean) => void;
  closeConnection: () => void;
}> {
  const name = dbNameFor('sim');
  let inner = await openRecordStore(name, idbFactory());
  let failWrites = false;
  const switchable = (target: () => RecordStore): RecordStore => ({
    get kind() {
      return target().kind;
    },
    write: (puts) =>
      failWrites
        ? Promise.reject(new Error('simulated storage failure: transaction aborted'))
        : target().write(puts),
    getAll: (store) => target().getAll(store),
  });
  return {
    store: switchable(() => inner.store),
    createFallbackStore: () => {
      const memory = createMemoryStore();
      return switchable(() => memory);
    },
    notice: () => inner.notice,
    setFailWrites: (on) => {
      failWrites = on;
    },
    closeConnection: () => {
      inner.close();
    },
    clear: async () => {
      inner.close();
      const factory = idbFactory();
      if (factory !== undefined) await deleteDb(factory, name);
      inner = await openRecordStore(name, factory);
    },
  };
}

export async function installTestMode({ remount }: TestModeOptions): Promise<TestMode> {
  const { store, createFallbackStore, notice, clear, setFailWrites, closeConnection } =
    await createResettableStore();
  const source = createSimInputSource();
  const modules: Modules = { check: lifecycleStep(checkModule) };
  const frameModules: FrameModules = { check: toFrameModule(checkModule) };
  const connection: AppConnection = { current: null };
  let mounted: (() => void) | null = null;

  const api = createRehabTestApi({
    connection,
    source,
    modules,
    storage: { factory: idbFactory, setFailWrites, closeConnection },
    resetApp: async () => {
      await clear();
      await new Promise<void>((resolve) => {
        connection.current = null;
        mounted = resolve;
        remount();
      });
    },
  });

  function Bridge(): null {
    const app = useApp();
    useLayoutEffect(() => {
      connection.current = app;
      if (window.__rehabTest === undefined) {
        window.__rehabTest = api;
        log('test: window.__rehabTest v1 installed');
      }
      const done = mounted;
      mounted = null;
      done?.();
    }, [app]);
    return null;
  }

  log('test: sim mode');
  return {
    store,
    createFallbackStore,
    get notice() {
      return notice();
    },
    modules,
    restoreModules: { check: checkModule },
    frameModules,
    source,
    Bridge,
  };
}
