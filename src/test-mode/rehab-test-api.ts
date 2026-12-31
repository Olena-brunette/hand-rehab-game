// `window.__rehabTest` version 1 (contracts/rehab-test-api.md, ADR 0008, AC-14). Exists only in the dev build with `?input=sim`:
// this module is reachable only through the DEV-guarded dynamic import of `install.ts` in `main.tsx`.
// The API drives the app through the same paths as the player: input goes through the SimInputSource, navigation through
// app events. Unavailable states are reported with a `[rehab] test: …` log line, never thrown.
// `simulateStorageFailure` and `corruptSavedData` act on the sim database `kosmichna-maisternia-sim` only: the name comes from
// `dbNameFor('sim')`, the player database is never opened here (contracts/rehab-test-api.md "Guarantees").
import { flushSync } from 'react-dom';

import type { AppContextValue } from '../app/AppProvider';
import type { AppEvent, AppState, Modules, NoticeKind, ScreenName } from '../domain/app-state';
import type { InputEvent } from '../domain/game-module';
import { GAME_IDS, type GameId, type LifecycleState, type ModuleId } from '../domain/ids';
import { repairOf } from '../domain/progress';
import { t } from '../i18n/t';
import type { SimInputSource } from '../platform/input/input-source';
import { newSeed } from '../platform/seed';
import { newTaskId } from '../platform/ids';
import { log } from '../platform/log';
import { dbNameFor } from './mode';

export interface RehabTestState {
  readonly version: 1;
  readonly mode: 'sim';
  readonly screen: { readonly name: ScreenName; readonly gameId: GameId | null };
  readonly dialog: null | { readonly kind: 'reset-confirm' | 'repeat-confirm'; readonly gameId: GameId };
  readonly reminderOpen: boolean;
  readonly task: null | {
    readonly gameId: GameId;
    readonly moduleId: ModuleId;
    readonly taskId: string;
    readonly lifecycle: LifecycleState;
    readonly level: number;
    readonly seed: number;
    readonly generatorVersion: number;
    readonly progress: { readonly done: number; readonly total: number };
  };
  readonly games: Readonly<
    Record<
      GameId,
      {
        readonly level: number;
        readonly lifecycle: LifecycleState | null;
        readonly historyCount: number;
        readonly underRepair: boolean;
      }
    >
  >;
  readonly repair: { readonly points: number; readonly text: string };
  readonly notices: { readonly visible: NoticeKind[]; readonly dismissed: NoticeKind[] };
  readonly storage: {
    readonly db: string;
    readonly backend: 'indexeddb' | 'memory';
    readonly pendingWrites: number;
    readonly quarantined: number;
  };
  readonly reducedMotion: { readonly effective: boolean; readonly override: boolean | null };
  readonly focus: { readonly role: string | null; readonly name: string | null };
  readonly nav: { readonly depth: 0 | 1 };
}

export interface RehabTestApi {
  readonly version: 1;
  getState(): RehabTestState;
  whenIdle(): Promise<void>;
  reset(): Promise<void>;
  openCheckTask(gameId?: GameId): void;
  input(e: InputEvent): void;
  completeTask(): void;
  loseTracking(): void;
  restoreTracking(): void;
  /** `'write'`: every following store transaction fails until `'none'`. */
  simulateStorageFailure(kind: 'write' | 'none'): void;
  /** Writes directly into the sim DB; takes effect after a page reload. */
  corruptSavedData(kind: CorruptKind, gameId?: GameId): Promise<void>;
}

export type CorruptKind = 'invalid-record' | 'future-record-version' | 'future-db-version';

declare global {
  interface Window {
    __rehabTest?: RehabTestApi;
  }
}

/** The live app as seen by the test API; set by the bridge component after every commit. */
export interface AppConnection {
  current: AppContextValue | null;
}

export interface RehabTestApiDeps {
  readonly connection: AppConnection;
  readonly source: SimInputSource;
  readonly modules: Modules;
  /** The sim store's failure switch and connection, plus the IndexedDB factory for direct writes. */
  readonly storage: {
    readonly factory: () => IDBFactory | undefined;
    readonly setFailWrites: (on: boolean) => void;
    /** Closes the app's connection to the sim DB (needed before a version upgrade). */
    readonly closeConnection: () => void;
  };
  /** Deletes the sim data and remounts the app with fresh session state; resolves once the station is shown again. */
  readonly resetApp: () => Promise<void>;
}

const DIALOG_KINDS = { reset: 'reset-confirm', repeat: 'repeat-confirm' } as const;

const IMPLICIT_ROLES: Readonly<Record<string, string>> = {
  BUTTON: 'button',
  H1: 'heading',
  H2: 'heading',
  H3: 'heading',
  DIALOG: 'dialog',
  MAIN: 'main',
  SELECT: 'combobox',
  TEXTAREA: 'textbox',
};

function roleOf(element: Element): string | null {
  const explicit = element.getAttribute('role');
  if (explicit !== null && explicit !== '') return explicit;
  if (element.tagName === 'A') return element.hasAttribute('href') ? 'link' : null;
  if (element instanceof HTMLInputElement)
    return element.type === 'checkbox' ? 'checkbox' : element.type === 'radio' ? 'radio' : 'textbox';
  return IMPLICIT_ROLES[element.tagName] ?? null;
}

function nameOf(element: Element): string | null {
  const label = element.getAttribute('aria-label');
  if (label !== null && label.trim() !== '') return label.trim();
  const labelledBy = element.getAttribute('aria-labelledby');
  if (labelledBy !== null) {
    const text = labelledBy
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent.trim() ?? '')
      .filter((part) => part !== '')
      .join(' ');
    if (text !== '') return text;
  }
  const text = element.textContent.replace(/\s+/g, ' ').trim();
  return text === '' ? null : text;
}

/** Accessible role and name of `document.activeElement` (approximation; the body counts as no focus). */
function focusSnapshot(): RehabTestState['focus'] {
  const active = document.activeElement;
  if (active === null || active === document.body || active === document.documentElement)
    return { role: null, name: null };
  return { role: roleOf(active), name: nameOf(active) };
}

/** A-6 via `domain/progress`: the points and the text the station shows. */
function repairFor(state: AppState): RehabTestState['repair'] {
  const { points, text } = repairOf(state);
  return { points, text: t(text.key, text.params) };
}

function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function snapshot(app: AppContextValue, modules: Modules): RehabTestState {
  const { state, repository } = app;
  const { screen } = state;
  const shown = screen.name === 'game' && screen.gameId !== null ? screen.gameId : null;
  const active = shown === null ? null : (state.games[shown]?.activeTask ?? null);

  const games = {} as Record<GameId, RehabTestState['games'][GameId]>;
  for (const gameId of GAME_IDS) {
    const record = state.games[gameId];
    games[gameId] = {
      level: record?.level ?? 1,
      lifecycle: record?.activeTask?.lifecycle ?? null,
      historyCount: state.history.filter((entry) => entry.gameId === gameId).length,
      underRepair: modules[gameId] === undefined,
    };
  }

  const override = state.app.reducedMotionOverride;
  return {
    version: 1,
    mode: 'sim',
    screen: { name: screen.name, gameId: screen.gameId },
    dialog:
      state.dialog === null ? null : { kind: DIALOG_KINDS[state.dialog.kind], gameId: state.dialog.gameId },
    reminderOpen: state.reminderOpen,
    task:
      shown === null || active === null
        ? null
        : {
            gameId: shown,
            moduleId: active.moduleId,
            taskId: active.taskId,
            lifecycle: active.lifecycle,
            level: active.level,
            seed: active.seed,
            generatorVersion: active.generatorVersion,
            progress: { done: active.progress.done, total: active.progress.total },
          },
    games,
    repair: repairFor(state),
    notices: { visible: [...state.notices.visible], dismissed: [...state.notices.dismissed] },
    storage: {
      db: dbNameFor('sim'),
      backend: repository.backend,
      pendingWrites: repository.pendingWrites,
      quarantined: repository.quarantined,
    },
    reducedMotion: { effective: override ?? prefersReducedMotion(), override },
    focus: focusSnapshot(),
    nav: { depth: screen.name === 'station' ? 0 : 1 },
  };
}

function report(message: string): void {
  log(`test: ${message}`);
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => {
      resolve(req.result);
    };
    req.onerror = () => {
      reject(req.error ?? new Error('IndexedDB request failed'));
    };
  });
}

/** Opens the sim DB as it is (no `version`: never upgrades), or at `version` with an empty upgrade. */
function openSimDb(factory: IDBFactory, version?: number): Promise<IDBDatabase> {
  const req =
    version === undefined ? factory.open(dbNameFor('sim')) : factory.open(dbNameFor('sim'), version);
  return request(req);
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => {
      resolve();
    };
    tx.onabort = () => {
      reject(tx.error ?? new Error('transaction aborted'));
    };
  });
}

/** Rewrites one saved game record of the sim DB: an invalid level, or a newer record version. */
async function corruptRecord(
  factory: IDBFactory,
  kind: 'invalid-record' | 'future-record-version',
  gameId: GameId | undefined,
): Promise<void> {
  const db = await openSimDb(factory);
  try {
    if (!db.objectStoreNames.contains('games')) {
      report(`corruptSavedData(${kind}): the sim DB has no games store`);
      return;
    }
    const tx = db.transaction('games', 'readwrite');
    const store = tx.objectStore('games');
    const records = (await request(store.getAll())) as Record<string, unknown>[];
    const record = records.find((r) => gameId === undefined || r['gameId'] === gameId);
    if (record === undefined) {
      report(`corruptSavedData(${kind}): no saved record${gameId === undefined ? '' : ` for ${gameId}`}`);
      tx.abort();
      await done(tx).catch(() => undefined);
      return;
    }
    store.put(kind === 'invalid-record' ? { ...record, level: 'corrupt' } : { ...record, v: 2 });
    await done(tx);
  } finally {
    db.close();
  }
}

/** Raises the sim DB version by one without changing its stores or records. */
async function raiseDbVersion(factory: IDBFactory): Promise<void> {
  const current = await openSimDb(factory);
  const version = current.version;
  current.close();
  const upgraded = await openSimDb(factory, version + 1);
  upgraded.close();
}

export function createRehabTestApi({
  connection,
  source,
  modules,
  storage,
  resetApp,
}: RehabTestApiDeps): RehabTestApi {
  function app(): AppContextValue | null {
    const current = connection.current;
    if (current === null) report('app is not mounted');
    return current;
  }

  /** Dispatches synchronously so `getState()` right after a call already shows the result. */
  function dispatch(event: AppEvent): boolean {
    const current = app();
    if (current === null) return false;
    const before = current.state;
    flushSync(() => {
      current.dispatch(event);
    });
    return connection.current?.state !== before;
  }

  // The sim source feeds the shown game the same INPUT event a field button produces (contracts/input-source.md).
  /** Emits through the SimInputSource; the game frame's own subscription dispatches it as one INPUT. Flushed so
   *  `getState()` right after the call already shows the result. */
  function emit(input: InputEvent): void {
    if (connection.current?.state.screen.name !== 'game')
      report(`input ignored: no game frame (${input.type})`);
    flushSync(() => {
      source.emit(input);
    });
  }

  return {
    version: 1,
    getState() {
      const current = connection.current;
      if (current === null) throw new Error('[rehab] test: app is not mounted');
      return snapshot(current, modules);
    },
    async whenIdle() {
      // Let effects of the last dispatch enqueue their writes, then wait for the queue.
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      await connection.current?.repository.whenIdle();
    },
    async reset() {
      await connection.current?.repository.whenIdle();
      await resetApp();
    },
    openCheckTask(gameId = 'plata') {
      const current = app();
      if (current === null) return;
      const { screen } = current.state;
      if (screen.name !== 'station' && screen.name !== 'room') dispatch({ type: 'TO_STATION' });
      const opened = dispatch({
        type: 'OPEN',
        gameId,
        moduleId: 'check',
        fresh: { taskId: newTaskId(), seed: newSeed() },
      });
      if (!opened) report(`openCheckTask(${gameId}) rejected on screen ${screen.name}`);
    },
    input(e) {
      emit(e);
    },
    completeTask() {
      const current = app();
      if (current === null) return;
      const { screen } = current.state;
      const gameId = screen.name === 'game' ? screen.gameId : null;
      const task = gameId === null ? null : current.state.games[gameId]?.activeTask;
      if (task?.moduleId !== 'check') {
        report('no active check task');
        return;
      }
      if (task.lifecycle !== 'active' || current.state.reminderOpen) {
        report(
          `check task is not active (lifecycle ${task.lifecycle}, reminder ${String(current.state.reminderOpen)})`,
        );
        return;
      }
      const remaining = task.progress.total - task.progress.done;
      for (let i = 0; i < remaining; i++) emit({ type: 'action', name: 'step' });
    },
    loseTracking() {
      emit({ type: 'tracking', status: 'lost' });
    },
    restoreTracking() {
      emit({ type: 'tracking', status: 'ok' });
    },
    simulateStorageFailure(kind) {
      storage.setFailWrites(kind === 'write');
      report(`storage failure: ${kind}`);
    },
    async corruptSavedData(kind, gameId) {
      const factory = storage.factory();
      if (factory === undefined) {
        report(`corruptSavedData(${kind}): IndexedDB is unavailable`);
        return;
      }
      await connection.current?.repository.whenIdle();
      try {
        if (kind === 'future-db-version') {
          storage.closeConnection();
          await raiseDbVersion(factory);
        } else {
          await corruptRecord(factory, kind, gameId);
        }
        report(`corruptSavedData(${kind}) written; reload to apply`);
      } catch (error) {
        report(`corruptSavedData(${kind}) failed: ${error instanceof Error ? error.message : String(error)}`);
      }
    },
  };
}
