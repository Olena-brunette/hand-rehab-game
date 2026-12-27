// Test-mode install (ADR 0008, contracts/rehab-test-api.md "Activation", AC-14). Loaded only by `main.tsx` through a dynamic
// import guarded by `import.meta.env.DEV` and `?input=sim`, so none of this is in the production bundle.
// It supplies the sim-mode wiring: the SimInputSource, the test-only check module, the sim data store and `window.__rehabTest`.
// Until IndexedDB arrives (T-071/T-075) the sim "database" is a memory store that `reset()` replaces with an empty one.
import { useLayoutEffect } from 'react';

import { useApp, type FrameModules } from '../app/AppProvider';
import { lifecycleStep, type Modules } from '../domain/app-state';
import { checkModule } from '../games/check';
import type { SimInputSource } from '../platform/input/input-source';
import { createSimInputSource } from '../platform/input/sim-source';
import { log } from '../platform/log';
import { createMemoryStore } from '../platform/storage/memory-store';
import type { RecordStore } from '../platform/storage/repository';
import { toFrameModule } from '../view/frame/GameFrame';
import { createRehabTestApi, type AppConnection } from './rehab-test-api';

export interface TestModeOptions {
  /** Remounts the app tree with fresh session state (new provider, repository and initial state). */
  readonly remount: () => void;
}

export interface TestMode {
  readonly store: RecordStore;
  readonly modules: Modules;
  readonly frameModules: FrameModules;
  readonly source: SimInputSource;
  /** Rendered inside `AppProvider`: connects the live app to `window.__rehabTest`. Renders nothing. */
  readonly Bridge: () => null;
}

/** A store that forwards to a replaceable backend, so `reset()` can drop the sim data without remounting the repository's store. */
function createResettableStore(): { store: RecordStore; clear: () => void } {
  let inner = createMemoryStore();
  return {
    store: {
      kind: inner.kind,
      write: (puts) => inner.write(puts),
      getAll: (name) => inner.getAll(name),
    },
    clear: () => {
      inner = createMemoryStore();
    },
  };
}

export function installTestMode({ remount }: TestModeOptions): TestMode {
  const { store, clear } = createResettableStore();
  const source = createSimInputSource();
  const modules: Modules = { check: lifecycleStep(checkModule) };
  const frameModules: FrameModules = { check: toFrameModule(checkModule) };
  const connection: AppConnection = { current: null };
  let mounted: (() => void) | null = null;

  const api = createRehabTestApi({
    connection,
    source,
    modules,
    resetApp: () =>
      new Promise<void>((resolve) => {
        clear();
        connection.current = null;
        mounted = resolve;
        remount();
      }),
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
  return { store, modules, frameModules, source, Bridge };
}
