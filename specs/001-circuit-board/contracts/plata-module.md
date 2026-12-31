# Contract: Плата game module (`src/games/plata/`), generator and input actions (v4, generatorVersion 1)

Implements `GameModuleV11<PlataBoard, PlataTaskState, PlataSettings>` (contracts/game-module-ext.md). Types: data-model.md.
Decisions: docs/adr/0010, 0011, 0012. `generatorVersion` stays 1: nothing has been built or stored yet.

## Pure domain API (`src/games/plata/domain/`, no React/DOM)
```ts
export const PLATA_GENERATOR_VERSION = 1;

/** Constitution V signature. Deterministic, total, bounded: ≤ 24 attempts, each O(cells²) with cells ≤ 20, then fallback. */
export function generate(gameId: 'plata', level: number, seed: Seed, settings: PlataSettings, generatorVersion: 1): PlataBoard;

export function bandFor(level: number): Band;                                     // 1–5 / 6–11 / 12–20 / ≥ 21
// module.levelBand(board) = MessageRef plata.band.<band> of bandFor(board.level) (title row); module.taskDetails(board) = [mechanics line]
export function mechanicsFor(level: number, settings: PlataSettings): Mechanic[]; // presence from paramsFor; monotone in level
export function paramsFor(level: number, settings: PlataSettings): BoardParams;   // raw step table → fit-reduce → suffix min → smoothing (plan.md)
export function fits(params: BoardParams, grid: { cols: number; rows: number }): boolean; // both budgets (below)
export function smallestGrid(params: BoardParams): { cols: number; rows: number } | null;  // by area, then wider; template-feasible + fits
export function feasible(params: BoardParams): boolean;                          // smallestGrid(params) !== null
export function buildFromParams(params: BoardParams, meta: { level: number; seed: Seed; eased: PlataBoard['eased'] }): PlataBoard;
export function fallbackTemplate(params: BoardParams, meta: …): PlataBoard;      // valid for every feasible params (exhaustive test)
export function validateBoard(board: PlataBoard, settings: PlataSettings): ValidationResult; // invariants 1–10, data-model.md
export function easeOnce(p: BoardParams, settings: PlataSettings): BoardParams;  // one ladder step + fit-reduce (plan.md "Easing ladder")
export function easeAt(p: BoardParams, k: 0 | 1 | 2 | 3 | 4, settings: PlataSettings): BoardParams;
export function floorParams(settings: PlataSettings): BoardParams;               // 3 parts, sim 0, 72/16, no mechanics, hintsForced
export function profile(board: PlataBoard): DifficultyProfile;                   // game-module-ext.md
export function arrangementKey(board: PlataBoard): string;                       // distinctFrom = keys differ
export function route(board: PlataBoard, from: Cell, to: Cell): Cell[] | null;   // BFS, neighbour order up, right, down, left
export function initialTaskState(board: PlataBoard): PlataTaskState;
export function reduce(board: PlataBoard, s: PlataTaskState, e: InputEvent): PlataTaskState; // returns `s` itself when ignored
export function progress(board, s): Progress;  export function isComplete(board, s): boolean;
export function parkingCell(board, s, slotId: SlotId): Cell | 'tray';            // see "Parking"
export function resolvePoint(layout: FieldLayout, x: number, y: number): TargetRef | null; // see "Point resolution"
export function computeFieldLayout(board: PlataBoard, box: { w: number; h: number }): FieldLayout; // 'portrait' | 'landscape' + rects
export function focusTargetAfter(board, before: PlataTaskState, after: PlataTaskState, action: InputEvent): TargetRef | null;
export function wireDrawing(board, s, layout): WirePath[];                       // lanes, hops (see "Wires")
```
RNG: the 000 `domain/rng.ts` (seeded PRNG); attempt *k* uses the stream `rng(seed, k)`. No `Math.random`, `Date`, I/O.
`movementsOf(board) = []`, `disabledMovements(settings) = new Set()` (G1 defines no movement ids).

### Budgets and `fits`
`cell = visualPx + 2·tolPx`, `len(n, c, g) = n·c + (n−1)·g`, gap 8, tray gap 16. Board `bw = len(cols, cell, 8)`, `bh = len(rows, cell, 8)`.
- Portrait (board, then tray rows): tray per row `⌊(360+8)/(visual+8)⌋`; `bw ≤ 360` and `bh + 16 + trayH ≤ 304` (v3; was 348 — never
  binding: every board with `bh ≤ 236` and the part caps has portrait height ≤ 304, see research.md, so the `paramsFor` table is unchanged).
- Landscape (board, then tray columns to its right): tray per column `⌊(236+8)/(visual+8)⌋`; `bh ≤ 236` and `bw + 16 + trayW ≤ 432`.
`fits` requires **both**. Outside these numbers and inside `minFieldBox`: portrait — strip row 52 (8 + 44) and note block 48 (4 + two
22 px lines) → 360×404; landscape — strip column 60 (16 + 44) and note line 30 (22 + 8, above the board) → 492×266.

### Generation algorithm (solution first, AC-13, SW#3 G1)
1. `params = paramsFor(level, settings)` (or eased/step-up params from `ease.ts`); `grid = smallestGrid(params)`.
2. Attempt k (0…23), with `rng(seed, k)`:
   a. wires: pick contact and socket cells (distance ≥ 2); with an obstacle, place it on a cell of the current BFS route (so the route must
      go around), keeping a route ≤ 16 cells; record `solution.routes` = final BFS routes.
   b. slots: random cells not on routes/contacts/sockets/obstacles, each with a free 8-neighbour; free cells ≥ `max(2, ⌈parts/2⌉)`.
   c. shapes by `similarity`; rotatable parts from `notched` shapes; required orientation random; initial ≠ required.
   d. `order` = random permutation of all steps if `ordered`; `solution.sequence` = order (or slots then wires).
   e. **then** shuffle: tray spots = random permutation; parts start in the tray.
   f. `validateBoard` (incl. replay through `reduce`); success → return with `gen.attempt = k`.
3. All fail → `fallbackTemplate(params)` (`gen.fallback = true`).

### Fallback template (defines `feasible`)
- Wire 0 lane = row 0: contact (0, 0), socket (0, cols−1); with an obstacle: at (0, 1). Wire 1 lane = row rows−1: contact (rows−1, cols−1),
  socket (rows−1, 0); requires rows ≥ 3. Routes = BFS (with the obstacle the route detours through row 1; length ≤ cols + 2 ≤ 8).
- Slots: row-major greedy over cells not on routes, endpoints or obstacles, taking a cell only if it keeps a free 8-neighbour and the
  free-cell minimum still holds; shapes, rotation and tray order permuted by seed.
- `feasible(params, grid)` ⇔ cols ≥ 3, rows ≥ 2 (≥ 3 with two wires), the greedy places all slots, and `fits`. The plan's tables were
  computed with this definition (cell counting: slot-eligible cells ≥ parts and free cells ≥ max(2, ⌈parts/2⌉)); `params.table.test.ts`
  checks they agree.

### Easing (AC-15, A-11) — `easeBoard` members
- `profile(board)`: level, total = parts + wires, minTargetPx = visualPx, tolerancePx = tolPx, similarity, hintsOn = `params.hintsForced`
  (true on every eased board; normal boards follow the hints setting, which the profile does not need), mechanics,
  easedDepth = `eased?.depth ?? 0`, atFloor = `eased?.atFloor ?? false`.
- `apply(board, settings, seed)`: if `board.eased?.atFloor` → `buildFromParams(floorParams(settings), { eased: { depth: 4, atFloor: true } })`
  from `seed`. Else `p = easeOnce(board.params, settings)`; `depth = min((eased?.depth ?? 0) + 1, 4)`; `atFloor = (p equals floorParams)`.
  Ladder steps: plan.md "Easing ladder" (mechanic order → obstacles → wires → rotation; parts −1 min 3; rotating −1 min 1, ≤ parts; wires −1
  min 1; similarity −1; next size rung, ≥ bound; next tolerance rung; hints forced; fit-reduce, then drop the most recent mechanic if
  needed). Max 4 presses to the floor.
- `floor(level, settings, seed)`: `buildFromParams(floorParams(settings), { level, eased: { depth: 4, atFloor: true } })` — the fallback
  template for floor params is valid (exhaustive test), so this never fails.
- `next(completed, L+1, settings, seed)`: `d = completed.eased?.depth ?? 0`; `d = 0` → null; else
  `buildFromParams(easeAt(paramsFor(L+1, settings), d−1), { level: L+1, eased: d−1 ? { depth: d−1, atFloor: … } : null })`.
- `reroll(current, settings, seed)`: `d = current.eased?.depth ?? 0` → `buildFromParams(easeAt(paramsFor(level, settings), d), …)`.
- The frame checks every result (game-module-ext.md); Плата's own tests prove the checks never trigger.

## Point resolution (ADR 0011, AC-3/AC-4)
`resolvePoint(layout, x, y)`: the target (board cell, tray spot) whose box contains the point; else the target whose box is nearest within
**4 px** (half the minimum gap; distance to the box edge); ties → row-major order (board before tray). Otherwise null. A drop/tap resolving
to a slot cell is judged on that slot; to a free cell (part drop) → tray return (AC-4 "outside any slot"); null → tray return.
Tap area = drop area for every target (AC-3).

## Parking (AC-4)
`parkingCell(board, s, slotId)`: first free, unoccupied 8-neighbour in order N, NE, E, SE, S, SW, W, NW; else the nearest free unoccupied
cell by BFS from the slot; else `'tray'` (the part's tray spot, or the nearest free tray spot). The part stays selected and the note is
the same in all three cases.

## Input actions (`InputEvent` `{ type: 'action', name, payload }`, all payloads include `eventId`)
| name | payload | Effect (when lifecycle `active`, reminder closed; otherwise ignored by the frame) |
|---|---|---|
| `plata/select` | `{ partId }` | unlocked part: select (or clear if already selected); locked: note `locked`, no change (AC-3, AC-5) |
| `plata/place` | `{ partId, slotId \| null }` | `slotId` null (resolved to no slot): part → `tray`, selection cleared. Slot given: matching + right orientation + in order → `locked`, `done += part`, selection cleared, note null; non-matching or filled → `parkingCell`, stays selected, note `wrongSlot`; matching wrong orientation → parked, selected, note `rotate` (+ `rotateHow`); matching out of order → parked, selected, note `order {n, target}` (AC-2, AC-4, AC-10, AC-12). Priority: wrongSlot > rotate > order. |
| `plata/clear` | `{}` | selection cleared, nothing moves (tap on empty field area, Esc) (AC-3) |
| `plata/rotate` | `{ dir: 'cw' \| 'ccw' }` | selected unlocked rotatable part: orientation ± 90°; otherwise ignored (AC-10) |
| `plata/wire-start` | `{ wireId }` | wire idle → `routing`, points `[contact]`, `activeWire`, note `wireActive`; wire routing → becomes active (points kept); connected → note `locked` (AC-11) |
| `plata/wire-point` | `{ cell }` | active wire, free cell, waypoints < 3, `route(last, cell)` exists, length so far + segment + `route(cell, socket)` ≤ 16 → append; else unchanged + note `noRoute` / `waypointCap` / `tooLong`. Non-free cell or no active wire → unchanged, no note (stray tap) |
| `plata/wire-end` | `{ socketId }` | active wire: matching socket and in order → `route` = concatenated BFS segments, `connected`, `done += wire`; wrong socket → unchanged + note `wrongSlot`; out of order → unchanged + note `order` (AC-11, AC-12) |
| `plata/wire-undo` | `{}` | active wire: drop last waypoint; only contact left → `idle`, `activeWire null`; no progress change |

Every accepted action pushes its `eventId` into `recentEventIds`; an action whose `eventId` is present is ignored (AC-5).
`progress` is derived; `isComplete` triggers the 000 `COMPLETE(taskId)` exactly once (AC-7).

## View (`src/games/plata/view/`)
- `PlataField` (receives `box` from the frame): `computeFieldLayout(board, box)` → **portrait** (board; tray rows; strip row with ↺ ↻ ↶;
  then the note block on **its own lines**, full field width, `min-height` two lines = 44 px so the layout never jumps) when
  `box.w < box.h`, **landscape** (note line, one line, above the board; board; tray columns; strip column at the right edge next to the
  tray) when `box.w ≥ box.h`; the other arrangement is tried if the first does not fit. Note length rule: every note with its longest
  substitution is ≤ 56 characters (dictionary unit test), which is one line at 492 px and two lines at 360 px; the e2e measures it
  (note height ≤ 22 px at 844×390, ≤ 44 px at 390×844); a longer note is shortened in the dictionary, never given more layout. **Strip
  adjacency** (any text size): the strip is a sibling of the tray inside one tray block — directly below it (portrait) or directly right of
  it (landscape) — so when the field is smaller than `minFieldBox` (e.g. 200% text) and the middle scrolls, the board may scroll out of
  view but the strip never separates from the tray; scrolling the tray into view always shows the rotate/undo buttons with it. Board =
  CSS grid of cells (`cellPx`, gap 8, inline px from the board), tray spots, SVG wire layer, roving-tabindex grid (`role="grid"`, cells
  `role="gridcell"` containing `<button>`s with dictionary names), pointer layer per ADR 0011, one visually hidden live region.
- `ControlStrip`: rotate buttons (shown when the board has rotation; `aria-disabled` + reason when the selection is not rotatable), undo
  (shown with wires); each ≥ 44×44 with glyph + visible key cap («Q», «E», «⌫»); names per plan "Strings".
- `HowTo`: `<details>` «Як грати і клавіші» below the field, open by default on boards without mechanics, toggle kept for the session;
  contains `MethodPicture` (inline SVG, no animation, `role="img"` + label, AC-1), the explanation line per mechanic on the board and the key
  legend.
- Wires (`WireLayer` + `wireDrawing`): polyline through cell centres; where both wires use one cell, wire А is offset −4 px and Б +4 px
  perpendicular to the segment; where Б crosses А, Б gets a semicircular hop of radius 6 px; stroke 4 px; А solid, Б dashed (8/4); letters
  «А»/«Б» rendered inside contact and socket; waypoints of the active wire as numbered dots; never colour alone.
- Keyboard (key map in `view/modality.ts`): Tab between tray, board and strip groups; arrows move within a group; Enter/Space = activate (select / place / waypoint /
  contact / socket); rotate ccw = `code KeyQ` or `key` ∈ {q, Q, й, Й}; rotate cw = `code KeyE` or `key` ∈ {e, E, у, У}; Backspace = undo
  segment; Escape = clear selection and deactivate the active wire (its points are kept).
- Focus (`focusTargetAfter` + `modality.ts`): applied only when the action came from the keyboard; `focus({ preventScroll: true })`, then
  `scrollIntoView({ block: 'nearest' })` only if not fully visible. Rules: parking → the moved part; lock / tray return / wire connected →
  next step (ordered: next expected step's part or contact; else next unplaced part in tray order, wrapping; else first unconnected wire's
  contact); waypoint → same cell; nothing left → the frame's completion focus (AC-18).
- Live region (`announce.ts`): polite; on every announcement the text is cleared and set again in the next animation frame (repeated notes
  are re-announced). Announces selection, lock («{part} встановлено. {done} з {total}»), connection, every note incl. `rotate` + `rotateHow`,
  eased / skipped notes.
- Animations (lock pulse, return/parking transform, wire stroke draw) ≤ 250 ms CSS transitions; `reducedMotion` → none, instant state (AC-2).
- `PlataSettingsSection`: lower-bound stepper («−»/«+» ≥ 44×44, value text, live sample square at that size; stops at 40 and 56), switches for
  gesture and hints, gesture note when on (AC-17).

## Changelog
- 2026-12-26 — v3: portrait budget 304 (non-binding, table unchanged); note block on its own lines in portrait and a note line in the field
  in landscape; note length rule; strip adjacency at any text size; `minFieldBox` 360×404 / 492×266 (UX re-review).
- 2026-12-26 — v4 (plan v4): `levelBand` (band on the frame title row) and `taskDetails` = mechanics line only; key map lives in
  `view/modality.ts`.
