# Contract extension: `window.__rehabTest` version 2 — `plata` namespace (additive to specs/000-project-setup/contracts/rehab-test-api.md)

Contract revision 2 (plan v2): `fieldBox`, `howToOpen`, `lastAnnouncement`, strip/tray/howTo/wire geometry; `ease()` result includes the
frame's acceptance outcome.

Same activation as v1 (dev build **and** `?input=sim`); absent otherwise, and absent from the production bundle (ADR 0008). All v1 methods
keep their semantics; `version` becomes `2`. Installed by `src/test-mode/install.ts` importing `src/games/plata/test-hooks.ts`
(games never import test-mode). All drive methods go through the **same path as the UI**: either `SimInputSource.emit` with the action
events of contracts/plata-module.md, or synthetic DOM PointerEvents on the rendered field (for `drag`). No method writes state directly,
except `openLevel`, which writes only the sim database.

```ts
interface RehabTestStateV2 extends Omit<RehabTestState, 'version'> {
  version: 2;
  plata: null | {                                   // non-null when the Плата frame is shown
    level: number; band: Band; seed: number; generatorVersion: number;
    eased: null | { depth: number; atFloor: boolean }; fallback: boolean;
    progress: { done: number; total: number }; selected: PartId | null; activeWire: WireId | null;
    nextStep: StepRef | null; note: { key: string; text: string } | null;
    offerIncompatible: boolean; arrangement: 'portrait' | 'landscape';   // from computeFieldLayout(board, box), never viewport orientation
    fieldBox: { w: number; h: number }; howToOpen: boolean; lastAnnouncement: string | null;
  };
}

interface PlataBoardSnapshot {                       // JSON copy of PlataBoard + live task state + rendered geometry
  board: PlataBoard;                                 // includes grid, sizes, slots, parts, contacts, sockets, obstacles, order, mechanics
  state: PlataTaskState;
  rendered: {                                        // measured from the DOM (getBoundingClientRect), CSS px
    targets: { id: string; kind: 'part' | 'slot' | 'contact' | 'socket' | 'free' | 'obstacle'; name: string;
               visual: Rect; hit: Rect }[];
    field: Rect; tray: Rect; strip: Rect; rotateButtons: Rect[]; howTo: Rect;
    serviceControls: { name: string; rect: Rect }[];                // frame + strip controls, for overlap checks
    wires: { wireId: WireId; strokePx: number; dashed: boolean; hops: number }[];
  };
}

interface PlataTestApi {
  getBoard(): PlataBoardSnapshot | null;
  getSolution(): PlataBoard['solution'] | null;
  generate(level: number, seed: number, settings?: Partial<PlataSettings>): PlataBoard; // pure, no state change
  openLevel(level: number, seed?: number): Promise<void>; // sim DB only: set plata level (+seed), new board, open the frame (state 'ready')
  setSettings(p: Partial<PlataSettings>): Promise<void>;  // dispatches GAME_SETTINGS_CHANGED (same as the settings screen)

  select(partId: PartId, eventId?: string): void;         // plata/select  (eventId lets a checker re-deliver the same event)
  place(partId: PartId, slotId: SlotId | null, eventId?: string): void; // plata/place (tap path)
  clear(): void;
  tapCell(cell: Cell): void;                              // clicks the rendered cell button (empty / obstacle / free / slot)
  rotate(dir: 'cw' | 'ccw', eventId?: string): void;
  wireStart(wireId: WireId): void; wirePoint(cell: Cell): void; wireEnd(socketId: string, eventId?: string): void; wireUndo(): void;
  drag(what: { partId: PartId } | { wireId: WireId },
       to: { slotId: SlotId } | { socketId: string } | { cell: Cell } | { outside: true },
       opts?: { cancel?: 'pointercancel' | 'leave-window' | 'hidden' | 'pause'; steps?: number }): Promise<void>;
       // synthetic pointerdown/move/up (or the cancel cause) on the rendered elements; exercises the pointer layer
  solveStep(): void;                                      // performs the next step of getSolution() via select/rotate/place or wireStart/wireEnd
  solve(): void;                                          // all remaining steps (no shortcut path; completion via the frame)
  ease(): void; skip(): void;                             // click «Полегшити» / «Пропустити»
  lastEaseCheck(): null | { accepted: boolean; rule?: number; usedFloor: boolean }; // frame's eased-board acceptance result (read-only)
}
// window.__rehabTest.plata: PlataTestApi
```
Unavailable states are reported, not thrown: `[rehab] test: plata not open`.

## Guarantees
- `openLevel` and `setSettings` touch only `kosmichna-maisternia-sim`.
- The production preview e2e asserts `window.__rehabTest === undefined` with `?input=sim` (000) — the `plata` namespace cannot exist
  without it (AC-20).
