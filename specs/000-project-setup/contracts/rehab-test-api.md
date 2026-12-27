# Contract: test mode `?input=sim` and `window.__rehabTest` (version 1)

Decision: docs/adr/0008-test-mode-sim.md. Source rule: .claude/rules/code-and-tests.md. AC-14.

## Activation
- Available only when **both**: dev build (`import.meta.env.DEV`) **and** URL query `input=sim` at page load.
- Effects: database `kosmichna-maisternia-sim`; `SimInputSource`; check module registered; marker «ТЕСТОВИЙ РЕЖИМ» (visible on every
  screen, `role="status"`); station shows an extra entry «Перевірочне завдання (тестовий режим)».
- Marker placement: an **in-flow first row of the app shell** (not `position: fixed`), so the shell's `env(safe-area-inset-*)` padding
  applies and it can never overlap a service control; one 24 px line at 100% text (wraps at larger text, no fixed height). Exception
  (plan v3, contracts/game-module.md "Pinned frame metrics"): on the game frame in the two-column layout it is the in-flow first item of
  the control column instead, so the field column keeps its full height. While a modal `<dialog>` is open (top layer) the dialog
  repeats a compact «ТЕСТОВИЙ РЕЖИМ» line inside itself, inside the dialog's own safe-area margins, so the marker stays visible in every
  state. Both are covered by the AC-12 overlap/inside-viewport checks.
- Never persisted: not written to IndexedDB, localStorage, sessionStorage or cookies. Opening without `input=sim` = normal mode.
- Production build: the module is not in the bundle; `window.__rehabTest` is `undefined`; no marker, no check entry.

## API
```ts
type ScreenName = 'station' | 'room' | 'game' | 'history' | 'settings';
type NoticeKind = 'storage-unavailable' | 'write-failed' | 'read-failed' | 'unsupported-version';

interface RehabTestState {
  version: 1;
  mode: 'sim';
  screen: { name: ScreenName; gameId: GameId | null };
  dialog: null | { kind: 'reset-confirm' | 'repeat-confirm'; gameId: GameId };
  reminderOpen: boolean;
  task: null | {                      // task of the game shown in the frame (screen 'game'), else null
    gameId: GameId; moduleId: ModuleId; taskId: string; lifecycle: LifecycleState;
    level: number; seed: number; generatorVersion: number; progress: { done: number; total: number };
  };
  games: Record<GameId, { level: number; lifecycle: LifecycleState | null; historyCount: number; underRepair: boolean }>;
  repair: { points: number; text: string };   // derived per A-6; text = what the station shows
  notices: { visible: NoticeKind[]; dismissed: NoticeKind[] };
  storage: { db: string; backend: 'indexeddb' | 'memory'; pendingWrites: number; quarantined: number };
  reducedMotion: { effective: boolean; override: boolean | null };
  focus: { role: string | null; name: string | null }; // accessible role/name of document.activeElement
  nav: { depth: 0 | 1 };                                 // app history depth (ADR 0009): 0 on the station, 1 on any other screen
}

interface RehabTestApi {
  readonly version: 1;
  getState(): RehabTestState;                        // synchronous snapshot, JSON-serialisable
  whenIdle(): Promise<void>;                         // resolves after pending saves are committed (or failed)
  reset(): Promise<void>;                            // deletes ONLY the sim DB, clears session state, shows the station
  openCheckTask(gameId?: GameId): void;              // default 'plata'; opens the frame hosting the check module (state 'ready' or restored)
  input(e: InputEvent): void;                        // emits through SimInputSource (same path as a click)
  completeTask(): void;                              // emits the remaining 'step' actions of the check task (no shortcut path)
  loseTracking(): void;                              // emits { type:'tracking', status:'lost' }
  restoreTracking(): void;                           // emits { type:'tracking', status:'ok' }
  simulateStorageFailure(kind: 'write' | 'none'): void;          // 'write': every following transaction aborts until 'none'
  corruptSavedData(kind: 'invalid-record' | 'future-record-version' | 'future-db-version', gameId?: GameId): Promise<void>;
      // writes directly into the SIM DB (closing the app connection for 'future-db-version'); takes effect after page reload
}
```
Unavailable states are reported, not thrown: e.g. `completeTask()` with no active check task logs `[rehab] test: no active check task`.

## Guarantees
- `reset()` and `corruptSavedData()` never touch `kosmichna-maisternia` (asserted in e2e by reading the player DB before/after).
- Browser Back is driven with the real browser (`page.goBack()` in Playwright, the Back action in Claude in Chrome), not via the API.
- Methods are additive: later features add methods (`setPose`, `gesture`, `calibrate` …) and fields, bump `version`, never change v1 semantics.
- No `alert/confirm/prompt` anywhere; all dialogs are in-app.
- Logs use the `[rehab]` prefix.

## Typical usage (Claude in Chrome `javascript_tool` / Playwright `page.evaluate`)
```js
await __rehabTest.reset();
__rehabTest.openCheckTask('pult');
// click «Почати» by role/name, close reminder, then:
__rehabTest.completeTask(); await __rehabTest.whenIdle();
__rehabTest.getState().games.pult.historyCount === 1
```
