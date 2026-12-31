---
feature: 001-circuit-board
spec_version: 3
version: 4
created: 2026-12-26
---

# Plan: Mini-game G1 «Плата» — circuit board assembly (slice S1)

## Summary
Плата is a game module behind the 000 frame. A pure domain (`src/games/plata/domain/`) holds the board model on a discrete cell grid with
exact CSS-px target sizes (ADR 0010), a solution-first deterministic generator with replay validation, ≤ 24 attempts and a constructive
fallback, the level → band → parameter table (one harder step per level, fit-reduced and smoothed per lower bound), an explicit easing
ladder to the level-1 floor with a step-back-up rule after eased boards, BFS wire routing and a reducer over discrete idempotent actions.
A thin React view renders board, tray, wires and Плата's own control strip **inside the frame's field slot**, arranged by the shape of the
box the frame gives it (never by viewport orientation; the frame itself keeps the 000 rule "container ≥ 620 px → two columns").
Drags live only in the view, per pointerId, and emit one action on drop (ADR 0011). The 000 game-module contract gets additive v1.1 hooks
(ADR 0012) — including a frame-side acceptance check of every eased board with a floor-board fallback — and `__rehabTest` gets a `plata`
namespace (v2). No new dependencies, no IndexedDB schema change. **The feature has UI**: all three reviewers apply (`code-reviewer`,
`clinical-safety-reviewer`, `ux-accessibility-reviewer`).

## Technical context
- **Language, framework, libraries:** the 000 stack unchanged (TypeScript 6.0.3 strict, React 19.3.1, Vite 8.4.6; ADR 0002). No new packages.
- **Input method and abstraction:** Pointer Events (mouse, touch, pen) + keyboard in `PlataField`, translated into `InputEvent`
  `action`s `plata/*` (contracts/plata-module.md) that travel the 000 `InputSource`/`onInput` path; in test mode `SimInputSource` emits the
  same actions. No camera.
- **Data storage:** 000 IndexedDB schema v1 unchanged: board snapshot in `ActiveTask.challenge`, task state in `taskState`, settings in
  `GameRecord.settings` (data-model.md). Saved after every accepted action (000 write queue, flush on `pagehide`).
- **Testing:** Vitest (node env) for generator, validator, params table, easing ladder, step-up, frame ease acceptance, routing, reducer,
  layout function, 1000-seed property suites, exhaustive fallback suite; Playwright e2e (Chromium, WebKit, WebKit-touch) with real mouse
  drag, CDP touch drag/cancel (Chromium), taps, keyboard, five viewports with injected safe-area insets, axe; Claude in Chrome live checks
  via `?input=sim` + `__rehabTest.plata`; MANUAL owner checklist on her phone.
- **Target browsers/devices, performance:** iOS Safari (main, MANUAL), Android Chrome, desktop Chrome/Firefox/Safari; viewports 390×844,
  844×390, 768×1024, 1024×768, 1440×900. No FPS/latency target (constitution VII: none in the spec). Drag moves only a CSS transform
  through a ref (no React render per `pointermove`). Generation: structurally bounded (≤ 24 attempts × O(cells²), cells ≤ 20) and measured
  ≤ 50 ms per call in the property run (AC-13 "bounded generation time").
- **Constraints:** no `alert/confirm/prompt`; strings via `t()`; layer rules of ADR 0004 (games may not import test-mode); target sizes
  are inline CSS px from board data (game parameter), everything else rem.

## Constitution Check
| Principle | Met? | Comment |
|---|---|---|
| I. Player safety | ✅ | Difficulty only via parts, similarity, target size ≥ player's bound, button rotation, one wire then two, one obstacle, order; **one harder step per level** (table below), at most one new mechanic per step; bounded board (≤ 6 parts, ≤ 2 wires, ≤ 1 obstacle, ≤ 8 steps, ≤ 16 cells/wire, ≤ 5 taps/wire); no timers/scores/streaks/losing; neutral notes; wrong part parked next to the slot (fewer repeated movements); «Полегшити» = explicit ladder, floor in ≤ 4 presses, never a no-op; **every eased board is checked by the frame** (same level, not more steps, targets not smaller and ≥ bound, tolerance not narrower, mechanics ⊆, valid) and replaced by the floor board if it fails; after an eased board the following boards **step back up one easing depth per completed board** (no sudden jump; spec A-1 v3, clinical review Q1); «Пропустити», pause, reset always available; no twisting needed (buttons, gesture opt-in); settings change never assigns a regime — incompatible board → offer, history kept; cancelled pointer never credits. |
| II. Honest grounding | ✅ | All numbers are labelled game parameters, none medical (A-5, A-8); G1 described as an assembly/precision task (AC-19); no movement claims; gesture note has no comfort claim; Плата declares no movements (`movementsOf` = `[]`). |
| III. Privacy | ✅ | Board, state and settings stay in local IndexedDB; no network; no personal data; sim data in the sim DB. |
| IV. Accessibility | ✅ | Service controls ≥ 44×44; game targets ≥ lower bound (default 48, level 1 and floor = 72); tap hit area = drop tolerance area ≥ visual; 8 px gap between hit areas, a point in the gap resolves to the nearest target within 4 px (never "back to tray" for a near miss); tap-to-place with no drag/long-press/double-tap; full keyboard with keys named on the controls (Q/Й, E/У, Backspace) and in «Як грати»; focus follows the moved part / next step, only after keyboard input, `preventScroll`; live region announces locks, connections and notes (clear-then-set); state by shape/text/pattern/letter; reduced motion → instant; field and rotate controls visible together without scrolling at all five viewports (budgets derived from the real 000 chrome + safe areas); one frame layout rule (000); no orientation lock; rotation/resize/reload keep the board. |
| V. Determinism, test-first | ✅ | `generate('plata', level, seed, settings, 1)` pure; params depend only on level + `targetMinPx`; solution first; independent validator replays the solution through the reducer; ≤ 24 attempts + fallback valid for every reachable parameter set incl. eased and stepped-up ones (exhaustive test); ≥ 1000 seeds × representative levels × boundary settings; idempotent actions (`eventId` + state guards); progress derived; completion exactly once via 000 `COMPLETE`; shared `assertEaseBoardContract`; tests per AC first. Emulation never reported as a device. |
| VI. Simplicity | ✅ | No new dependency; grid + BFS instead of geometry engines or DnD libraries; no schema change; contract changes additive only; the v1 `Panel`/`layout` hooks are dropped (Плата renders its strip inside its own field). |
| VII. Platforms and performance | ✅ | Five viewports in e2e (Chromium + WebKit) with injected iPhone/iPad insets; iOS physical items MANUAL; generation bounded with fallback; no invented FPS targets. |

## Architecture
```
 PointerEvents / keyboard (PlataField incl. its control strip)       __rehabTest.plata (test mode only)
        │ gesture map per pointerId (view-local), point → target resolution (ADR 0011)   │ SimInputSource.emit / synthetic DOM events
        ▼ on drop / tap / key: one action {name:'plata/*', payload:{…, eventId}}
 000 frame onInput ──► appReducer ──► lifecycle (active?) ──► plata.reduce(board, state, action)   [pure]
        │                                   │ isComplete → COMPLETE(taskId) once → history + game in one tx (000)
        │                                   │ NEXT_LEVEL (step-up if eased) / RESET / SKIP / EASE / REPLACE_INCOMPATIBLE (+16 seed candidates)
        │                                   ▼   → generate | easeBoard.apply | easeBoard.next → acceptEased (frame) → distinctFrom → new ActiveTask
        ▼
 render: frame (000 layout) ─ field slot box {w,h} (measured by the frame) ─► PlataField(board, state, box)
           computeFieldLayout(board, box) → 'portrait' (board / tray / strip row) | 'landscape' (board | tray | strip column)
 storage: 000 repository queue → GameRecord{settings, activeTask{challenge: PlataBoard, taskState}}
```
Modules (`src/games/plata/`):
- `domain/params.ts` — raw step table, `bandFor`, `mechanicsFor`, `paramsFor` (fit-reduce → suffix minimum → forward smoothing, memoised
  per `targetMinPx`), `feasible`, size/tolerance rungs.
- `domain/geometry.ts` — `fits` (both budgets), `smallestGrid`, `computeFieldLayout(board, box)`, tray flow, `resolvePoint` (target under a
  point, 4 px snap into the gap).
- `domain/shapes.ts` — 12 shapes (6 families × plain/notched), symmetry, similarity selection.
- `domain/route.ts` — BFS, route length, waypoint rules; `domain/wire-draw.ts` — lane offsets and crossing hops (pure, unit-tested).
- `domain/generate.ts`, `fallback.ts`, `validate.ts`, `ease.ts` (ladder, `easeOnce`, `easeAt`, `floorParams`, step-up), `distinct.ts`.
- `domain/reduce.ts` — actions, near-slot parking, notes, event-id ring; `progress`, `isComplete`, `nextStep`; `domain/focus.ts` —
  `focusTargetAfter(action, before, after)` (pure).
- `domain/guards.ts` — `isChallenge`, `isTaskState`, `isSettings`, `isCompatible`; `domain/profile.ts` — `DifficultyProfile` of a board.
- `module.ts` — assembles `GameModuleV11` (generate, validate, reduce, `movementsOf` → `[]`, `disabledMovements` → ∅, easeBoard
  {profile, lowerBoundPx, apply, floor, next, reroll}, skip, distinctFrom, isCompatible, `minFieldBox`, taskText, taskDetails
  (the mechanics line only), `levelBand` (band name shown on the frame title row next to the level), Field,
  SettingsSection).
- `view/PlataField.tsx` (board, tray, strip, «Як грати» block, live region), `view/pointer.ts` (gesture map, cancel triggers, rotate
  gesture), `view/ControlStrip.tsx` (↺ ↻ ↶ with key caps + visible note), `view/HowTo.tsx` (`<details>`: static picture, mechanic
  explanations, key legend), `view/MethodPicture.tsx` (static SVG), `view/PartGlyph.tsx`, `view/WireLayer.tsx`, `view/announce.ts`
  (clear-then-set live region), `view/modality.ts` (last input modality **and the key map**: Q/Й, E/У, Backspace, Escape, Enter/Space), `view/PlataSettingsSection.tsx`, CSS modules.
- `test-hooks.ts` — `PlataTestApi` (imported only by `src/test-mode/install.ts`).
- 000 changes (additive, contracts/game-module-ext.md): lifecycle events + seed candidates, `acceptEased` + floor fallback, step-up on
  `NEXT_LEVEL`, ease/skip buttons, incompatibility offer, field-slot box measurement (`FieldProps.box`), one-row title (mode name + level),
  safe-area custom properties, settings section host, registry entry, `__rehabTest` v2.

## Game parameters (game parameters, not medical values — spec A-5, A-8)
| Parameter | Value |
|---|---|
| Lower bound of game-target size (`targetMinPx`) | range **40…56 CSS px**, step 4 (40, 44, 48, 52, 56), default **48** (≥ 44, AC-17). 56 is the largest bound at which every mechanic still fits the smallest viewports (research.md); level 1 and the easing floor are 72 px at every bound. |
| Size rungs / tolerance rungs | visual **72, 64, 56, 48, 40**; tolerance **16, 12, 10, 8, 6** CSS px |
| Minimum gap between game-target hit areas | **8 CSS px** (board cells, tray spots); tray ↔ board **16** |
| Hit area | board targets: `cellPx = visualPx + 2·tolPx` (= tolerance area = tap area); tray parts: `visualPx`; a point in a gap resolves to the nearest target box within **4 px** (half the gap); equidistant → row-major order |
| Field budgets (board + tray) the generator must fit | **portrait 360×304** (non-binding: max over all boards = 304), **landscape 432×236** CSS px; plus portrait strip row 52 + note block 48, landscape strip column 60 + note line 30 |
| `minFieldBox` the frame must provide | **portrait 360×404** (390×844), **landscape 492×266** (844×390) — derivation in "Field budgets" |
| Grid | 3…6 columns × 2…5 rows (smallest feasible by area, then wider) |
| Free cells | ≥ `max(2, ⌈parts/2⌉)`; every slot has ≥ 1 free 8-neighbour |
| Rotation step | **90°** (4 orientations); rotate gesture: ±45° cumulative two-pointer twist = one step |
| Drag start threshold | 8 CSS px of movement (below → tap) |
| Per-board caps | parts ≤ **6**, wires ≤ **2**, obstacles ≤ **1**, ordered steps ≤ **8**, rotating parts ≤ min(4, parts) |
| Route length bound | **16 cells per wire** (≤ 32 per board) |
| Waypoint cap / taps per wire | **3** waypoints → ≤ 5 taps per wire; always completable with **2** |
| Generator | ≤ **24** attempts, then fallback template; measured ≤ 50 ms per call |
| Easing | ≤ **4** presses to the floor; max depth **4**; floor = level-1 make-up: 3 parts, similarity 0, visual 72, tol 16, no mechanics, hints on |

### Raw step table (one harder step per level; before fit; `visual = max(targetMinPx, size)`)
Level 1 = level-1 make-up (3 parts, similarity 0, size 72, tol 16, no mechanics). Each later level changes exactly **one** parameter:
L2 tol 12 · L3 size 64 · L4 parts 4 · L5 similarity 1 · **L6 rotation** (1 rotating) · L7 size 56 · L8 tol 10 · L9 rotating 2 · L10 size 48 ·
L11 parts 5 · **L12 wires** (1) · L13 tol 8 · L14 similarity 2 · **L15 obstacles** (1) · L16 rotating 3 · **L17 order** · L18 tol 6 ·
L19 rotating 4 · L20 parts 6 · L21 size 40 · L22 wires 2. Levels ≥ 22 = L22 (ceiling; variety from seed only).
Bands (level only): **начальний 1–5, помірний 6–11, складний 12–20, експертний ≥ 21**.

`paramsFor(level, settings)` (pure, memoised per bound; levels > 40 = level 40):
1. **Fit-reduce** each raw row at `visual`: obstacles −1 (min 1 when present) → wires −1 (min 1 when present) → parts −1 (min 3) until a
   feasible grid exists (`feasible` = the fallback template can be built **and** `fits` both budgets). Sizes are never reduced (AC-9).
2. **Suffix minimum:** parts, wires, obstacles of level L = minimum over all levels ≥ L (so no count ever decreases with level; mechanic
   presence is unchanged because a present mechanic keeps ≥ 1).
3. **Forward smoothing:** walking up from level 1, at most one parameter gets harder per level; on a level whose own step changes size,
   tolerance, similarity or order, counts stay at the previous level; a count held back by step 2 is caught up by +1 on the next level
   whose own step has no effect (the table's own dimension first, then parts, rotating, wires, obstacles); `rotating ≤ parts`.
   The walk continues past L22 until nothing changes (the bound's ceiling).

### `paramsFor` at the default lower bound 48 (effective values)
**Computed by hand-checked arithmetic** with a throwaway script in the session scratchpad (not product code) using exactly the rules above,
the budgets in this plan and the fallback-template feasibility of contracts/plata-module.md. `params.table.test.ts` must reproduce this
table exactly; a mismatch is a plan defect (back to the architect), not a reason to silently change the table.

| Level | Band | parts | similarity | visual px | tol px | cell px | rotating | wires | obstacles | order | grid | steps | change vs previous |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | начальний | 3 | 0 | 72 | 16 | 104 | 0 | 0 | 0 | – | 3×2 | 3 | — |
| 2 | начальний | 3 | 0 | 72 | 12 | 96 | 0 | 0 | 0 | – | 3×2 | 3 | tolerance |
| 3 | начальний | 3 | 0 | 64 | 12 | 88 | 0 | 0 | 0 | – | 3×2 | 3 | size |
| 4 | начальний | 4 | 0 | 64 | 12 | 88 | 0 | 0 | 0 | – | 3×2 | 4 | parts |
| 5 | начальний | 4 | 1 | 64 | 12 | 88 | 0 | 0 | 0 | – | 3×2 | 4 | similarity |
| 6 | помірний | 4 | 1 | 64 | 12 | 88 | 1 | 0 | 0 | – | 3×2 | 4 | **rotation** |
| 7 | помірний | 4 | 1 | 56 | 12 | 80 | 1 | 0 | 0 | – | 3×2 | 4 | size |
| 8 | помірний | 4 | 1 | 56 | 10 | 76 | 1 | 0 | 0 | – | 3×2 | 4 | tolerance |
| 9 | помірний | 4 | 1 | 56 | 10 | 76 | 2 | 0 | 0 | – | 3×2 | 4 | rotating |
| 10 | помірний | 4 | 1 | 48 | 10 | 68 | 2 | 0 | 0 | – | 3×2 | 4 | size |
| 11 | помірний | 5 | 1 | 48 | 10 | 68 | 2 | 0 | 0 | – | 4×2 | 5 | parts |
| 12 | складний | 5 | 1 | 48 | 10 | 68 | 2 | 1 | 0 | – | 4×3 | 6 | **wires** |
| 13 | складний | 5 | 1 | 48 | 8 | 64 | 2 | 1 | 0 | – | 4×3 | 6 | tolerance |
| 14 | складний | 5 | 2 | 48 | 8 | 64 | 2 | 1 | 0 | – | 4×3 | 6 | similarity |
| 15 | складний | 5 | 2 | 48 | 8 | 64 | 2 | 1 | 1 | – | 4×3 | 6 | **obstacles** |
| 16 | складний | 5 | 2 | 48 | 8 | 64 | 3 | 1 | 1 | – | 4×3 | 6 | rotating |
| 17 | складний | 5 | 2 | 48 | 8 | 64 | 3 | 1 | 1 | yes | 4×3 | 6 | **order** |
| 18 | складний | 5 | 2 | 48 | 6 | 60 | 3 | 1 | 1 | yes | 4×3 | 6 | tolerance |
| 19 | складний | 5 | 2 | 48 | 6 | 60 | 4 | 1 | 1 | yes | 4×3 | 6 | rotating |
| ≥ 20 | складний / експертний (≥ 21) | 5 | 2 | 48 | 6 | 60 | 4 | 1 | 1 | yes | 4×3 | 6 | none (ceiling at 48) |

Honest consequences at the default bound: L20 "parts 6", L21 "size 40" and L22 "wires 2" have no effect (6 parts with a wire and an
obstacle, 40-px targets and a second wire do not fit 844×390 at 48 px), so the expert band at 48 equals the складний ceiling; the bound
itself is the reason (A-8). Other bounds (same script): **40** → L21 size 40 (cell 52), L22 wires 2 (grid 4×4), L23 parts 6 (5×4, 8 steps,
ceiling); **44** → L21 size 44, L22 parts 6 (5×3, ceiling); **52** → parts stay 4 until L20 (5), sizes ≥ 52; **56** → parts 3 until L19,
4 at L20, 5 at L21, rotating 4 at L22 (ceiling), every mechanic still present from its level. Rules held at every bound: every column
non-decreasing in difficulty; at most one parameter harder per level; mechanics first appear at L6/L12/L15/L17 with every other parameter
equal to the previous level (A-10); hints and gesture never influence generation (A-4).

### Easing ladder (AC-15, A-11; N1/N2)
One «Полегшити» press = `easeOnce(params)`, applied to the **current board's** params, every component one rung toward the floor:
1. mechanics: remove the most recently introduced present mechanic (order → obstacles → wires → rotation; removing wires removes obstacles);
2. parts −1 (min 3); rotating −1 (min 1 while rotation stays), then `rotating ≤ parts`; wires −1 (min 1 while wires stay);
3. similarity −1 (min 0);
4. visual: next larger size rung (40→48→56→64→72), then `max(targetMinPx, ·)`; tolerance: next wider rung (6→8→10→12→16; 14 is not a rung);
5. hints forced on;
6. **fit-reduce on the eased params** (obstacles → wires → parts as above; on eased boards only, if the minimums still do not fit, the most
   recent mechanic is dropped next) — every reduction is easier, so the result stays "never harder".
Every component reaches its floor in ≤ 4 rungs (4 mechanics, 4 size rungs, 4 tolerance rungs, 3 parts, 2 similarity), so **any board
reaches the floor in ≤ 4 presses**; `depth = min(previous depth + 1, 4)`. A press at the floor builds a **new floor board from a new seed**
with note `easedFloor` (never a no-op). `easeAt(params, k)` = `easeOnce` applied k times (k ≤ 4).

### Step back up after an eased board (spec A-1 v3; clinical review Q1)
After a board with `eased.depth = d ≥ 1` is **completed**, «Наступний рівень» builds level L+1 at depth `d − 1`:
`params = easeAt(paramsFor(L+1, settings), d − 1)` (`d − 1 = 0` → normal `generate`). Each further completed board removes one more depth,
so the normal make-up returns over ≤ 4 boards, never in one jump. «Пропустити» and «Замінити плату» keep the current depth; «Повторити»
replays the stored snapshot; «Почати з першого рівня» clears it (level 1 is the floor make-up anyway). The frame checks the result
(contracts/game-module-ext.md "Step-up acceptance").

## Field budgets (v3: derived from the 000 pinned frame metrics)
Chrome numbers come **only** from specs/000-project-setup/contracts/game-module.md "Pinned frame metrics" (100 % text, 16 px root):
header 60; stacked footer max 2 rows = 112 (row 1 «Полегшити» · «Пропустити» · «Повторити», row 2 reset group · «До станції»); two
columns: control column 240 + 12 gap, full height (marker 24 · «Назад»/pause · «Полегшити» · «Пропустити» · «Повторити» · 16 · reset ·
«До станції» = 344 ≤ 357 at 844×390); test-mode marker 24 (stacked: first shell row; two columns: in the control column); title row 28;
task and mechanics lines 22 each, no gaps; 8 before the field slot. **Progress** is in the header (stacked) / at the end of the sticky title
row (two columns), so it costs no field height. Budgets are computed in **sim mode** (marker present), which is what e2e runs; player mode
has 24 px more in stacked layout. Safe-area insets (device values, MANUAL on the phone): iPhone portrait 47/0/34/0, iPhone landscape
0/47/21/47, iPad 24/0/20/0, desktop 0. Плата inside the field: portrait = board + tray (≤ 304) + strip row 52 (8 + 44) + note block 48
(4 + two 22 px lines, its own lines, full width); landscape = note line 30 (22 + 8, above the board) + board/tray (≤ 236 high, ≤ 432 wide)
+ strip column 60 (16 + 44).

| Viewport | Frame layout (000 rule) | Shell inner (w×h) | Marker / header / footer | Text above field | Field slot box | Плата arrangement | Needed (`minFieldBox`) | Margin w / h |
|---|---|---|---|---|---|---|---|---|
| 390×844 | stacked (366 < 620) | 366×763 | 24 / 60 / 112 | 124 (title 28, task 2 lines, mechanics 2 lines, 8) | **366×443** | portrait: board / tray / strip row / note block | 360×(304+52+48) = **360×404** | 6 / 39 px |
| 844×390 | two columns (750 ≥ 620) | 750×357 | in control column (344 of 357) | 80 (title + progress 28, task, mechanics, 8) | **498×277** | landscape: note line / board · tray · strip column | (432+60)×(236+30) = **492×266** | 6 / 11 px |
| 768×1024 | two columns (744 ≥ 620) | 744×980 | in control column | 80 | **492×900** | portrait (w < h) | 360×404 | ample |
| 1024×768 | two columns | 1000×744 | in control column | 80 | **748×664** | landscape | 492×266 | ample |
| 1440×900 | two columns | 1416×876 | in control column | 80 | **1164×796** | landscape | 492×266 | ample |

Width margins stay 6 px at the two smallest viewports (366 − 360; 498 − 492): width is fixed by the 240 px control column and the 360 px
portrait board budget, which v3 does not change. Width-related text risks: footer row 1 ≈ 340 of 366 px and the control column first row
«Назад» · pause ≈ 150 of 240 px (estimated at ~9 px per Cyrillic glyph); the e2e measures footer height ≤ 112 and control column fit.

**Portrait budget 304 (was 348) is not binding** — derivation: `fits` also requires landscape `bh ≤ 236`, and the tray is one row for every
reachable board (per row ⌊368/(v+8)⌋ = 4/5/5/6/7 for v = 72/64/56/48/40 against ≤ 3 parts at 72, ≤ 5 at 56–64, ≤ 6 at 40–48). Max portrait
height `bh + 16 + v`: v 72 → 2 rows at cell ≤ 104 → 216 + 88 = **304** (level 1, floor); v 64 → 2 rows ≤ 200 → 280; v 56 → 3 rows at
cell ≤ 72 → 232 + 72 = **304**; v 48 → 3 rows ≤ 232 → 296; v 40 → 4 rows at cell 52 → 232 + 56 = 288. So no board that fits landscape
exceeds 304: the `paramsFor` table above is unchanged, and `fits.test.ts` asserts "portrait height ≤ 304 for every board the generator
produces at every bound" so a later change cannot silently make it binding.

Worked checks (cell step = cellPx + 8): level 1 (72/16, cell 104, 3×2): board 328×216; portrait 216+16+72 = 304 ≤ 304; landscape tray
column 72 → 328+16+72 = 416 ≤ 432, tray height 3×72+16 = 232 ≤ 236. Default ceiling (48/6, cell 60, 4×3): board 264×196; portrait
196+16+48 = 260; landscape tray 2 columns (104) → 384 ≤ 432. Bound 40 ceiling (40/6, cell 52, 5×4): board 292×232 ≤ 236; landscape
292+16+88 = 396; portrait 288. The e2e measures the real field slot box in sim mode with injected insets and fails below `minFieldBox`;
the fix is compacting frame chrome within the 000 metrics (a 000 contract change), never shrinking targets (risk table).

**Notes fit their lines.** Every note with its longest substitution is ≤ 56 characters (dictionary unit test; longest today `noRoute`
50, `wireActive` «Провід Б: торкнись гнізда Б або вільної клітинки» 48, `rotate` + `rotateHow` 44): one line at 492 px (landscape note
line), at most two at 360 px (portrait note block). E2E renders each note (via `__rehabTest.plata` actions that trigger it, longest
substitutions) and asserts note height ≤ 22 px at 844×390 and ≤ 44 px at 390×844, inside the viewport with the field.

**200 % text.** The 000 metrics do not hold; header/footer wrap, the middle shrinks and the field slot becomes smaller than `minFieldBox`,
so the field scrolls inside the middle (`computeFieldLayout` fallback). Плата keeps the strip **adjacent to the tray** (one tray block:
strip directly below the tray in portrait, directly right of it in landscape), so the board may scroll out of view but the rotate/undo
buttons always come into view with the tray; progress stays in view (fixed header / sticky title row). E2E at 200 %: scroll the tray into
view → both rotate buttons inside the viewport; strip-to-tray distance ≤ 16 px; progress text inside the viewport.

**Layout rule (one rule per layer):** the frame decides columns by its 000 container rule only; Плата never reads viewport orientation.
`computeFieldLayout(board, box)`: `box.w ≥ box.h` → landscape arrangement (board left, tray columns right of it, strip column at the far
right next to the tray), else portrait (board, tray rows below, strip row below the tray). If the chosen arrangement does not fit the box,
the other is tried; if neither fits (only outside the five viewports), the field scrolls inside the middle. At the five viewports this
yields exactly the AC-18 split: 844×390, 1024×768, 1440×900 side by side; 390×844 and 768×1024 stacked.

**Not in the always-visible area:** the static picture, the mechanic explanations and the full key legend live in a `<details>` block
«Як грати і клавіші» below the field (summary ≥ 44 px), **open by default on boards without mechanics** (level-1 make-up, eased floor),
closed otherwise; the player's toggle is kept for the session. The always-visible text is the task line, one short mechanics line
(«На платі: поворот · провід · перешкода · порядок» — only the present ones, AC-9) and the note.

### Strings (dictionary keys, `src/i18n/uk.ts`)
Task: `plata.task.base` «Перетягни деталь або торкнись її, потім гнізда»; mechanics line `plata.task.mechanics` «На платі: {list}» with
items «поворот», «провід» / «2 проводи», «перешкода», «порядок». HowTo: summary «Як грати і клавіші»; picture label «Два способи:
перетягни деталь у гніздо або торкнись деталі, потім гнізда»; explanations rotation «Деякі деталі треба повернути: кнопки ↺ ↻ або клавіші
Q (Й) і E (У)», wires «З'єднай контакт із гніздом з тією самою літерою: торкнись контакту, потім гнізда», obstacles «Провід обходить
перешкоду», order «Збирай за номерами: 1, 2, 3…»; legend «Клавіші: Tab — між лотком і полем; стрілки — рух; Enter або пробіл — вибрати,
поставити, додати точку проводу; Q (Й) / E (У) — повернути; Backspace — скасувати відрізок; Esc — зняти вибір». Strip: «Повернути
ліворуч (клавіша Q)», «Повернути праворуч (клавіша E)», «Скасувати відрізок (клавіша Backspace)» (accessible names; visible glyph + key cap).
Notes: `wrongSlot` «Це інше гніздо», `rotate` «Поверни деталь» + `rotateHow` «Кнопки ↺ ↻ або клавіші Q / E», `order` «Спочатку крок {n}:
{target}», `noRoute` «Звідси немає вільного шляху — обери іншу клітинку», `waypointCap` «Більше точок не можна — торкнись гнізда {letter}»,
`tooLong` «Провід задовгий — обери ближчу клітинку», `locked` «Деталь уже на місці», `wireActive` «Провід {letter}: торкнись гнізда {letter}
або вільної клітинки», `eased` «Нова, простіша плата», `easedFloor` «Це найпростіша плата. Ось нова», `skipped` «Нова плата цього рівня».
Announcements (live region only): `announce.locked` «{part} встановлено. {done} з {total}», `announce.connected` «Провід {letter}
з'єднано. {done} з {total}», `announce.selected` «Вибрано: {part}». Names: parts «Деталь {n}: {shape}», slots «Гніздо для {shape}», contacts
«Контакт {letter}», sockets «Гніздо {letter}», wire letters «А», «Б». Settings: «Найменший розмір цілі», «Поворот двома пальцями», note
«Кнопки повороту залишаються доступними, жест — необов'язковий» (A-9), «Підказки». Offer «Цілі на цій платі менші за новий найменший
розмір. Замінити плату?» / «Замінити плату» / «Залишити цю». Bands начальний / помірний / складний / експертний (shown next to the level).
Final wording reviewed by UX and clinical reviewers.

### Interaction details (UX items)
- **Near misses:** a drop or tap whose point is in the 8 px gap goes to the nearest target box within 4 px (`resolvePoint`); a part dropped
  there onto a slot is judged as a drop on that slot (lock or AC-4 parking), never sent back to the tray. Only points farther than 4 px
  from every board target, or outside the board, return the part to its tray spot (AC-4). Tap area = drop area (AC-3).
- **Parking (AC-4):** first free 8-neighbour of the slot (N, NE, E, SE, S, SW, W, NW); else the nearest free cell by BFS; else (all free
  cells taken by parked parts — needs ≥ ⌈parts/2⌉ parked parts) the part's tray spot, still selected, same note.
- **Wires:** each wire is drawn through cell centres with a lane offset (wire А −4 px, wire Б +4 px) wherever both use a cell; where Б
  crosses А, Б is drawn with a 6 px bridge hop; stroke 4 px (≥ 3), А solid, Б dashed; the letter «А»/«Б» is printed on the contact and on
  its socket and is part of their names; the active route shows its waypoints as numbered dots.
- **Focus (AC-18):** programmatic focus moves only when the triggering action came from the keyboard (`modality.ts`: last `keydown` vs
  `pointerdown`), always with `focus({ preventScroll: true })`, followed by `scrollIntoView({ block: 'nearest' })` only if the target is not
  fully visible. After a near-slot parking → the moved part (still selected) at its new cell; after a lock or a tray return → the next step:
  on ordered boards the next expected step (its part, or its wire's contact), otherwise the next unplaced part in tray order (wrapping),
  otherwise the first unconnected wire's contact; after a wire connects → the same next-step rule; after a waypoint → stays on that cell;
  nothing left → the frame's completion focus (000).
- **Live region:** one visually hidden `aria-live="polite"` region per field; announcements: selection, lock success (`announce.locked`),
  connection, every note (incl. `rotate` + `rotateHow`, which names the buttons and keys), eased/skipped notes. Clear-then-set: the text is
  emptied, then set in the next animation frame, so a repeated identical note is announced again.
- **Keys:** `event.code` `KeyQ`/`KeyE` (layout-independent: the Й/У keys on a Ukrainian layout) plus `event.key` ∈ {q, Q, й, Й} / {e, E, у, У}
  for virtual keyboards without `code`. The rotate buttons show «Q» / «E» key caps, undo shows «⌫».

## Source layout
```
src/games/plata/
  module.ts, test-hooks.ts
  domain/ params.ts geometry.ts shapes.ts route.ts wire-draw.ts generate.ts fallback.ts validate.ts ease.ts distinct.ts reduce.ts
          focus.ts guards.ts profile.ts types.ts
          *.test.ts  params.table.test.ts  generator.property{,.heavy}.test.ts  reducer.property{,.heavy}.test.ts
          fallback.exhaustive{,.heavy}.test.ts  testing/board-checks.ts (shared checkers; smoke twin + .heavy)
          ease.ladder.test.ts
  view/   PlataField.tsx pointer.ts ControlStrip.tsx HowTo.tsx MethodPicture.tsx PartGlyph.tsx WireLayer.tsx announce.ts modality.ts
          PlataSettingsSection.tsx *.module.css
src/domain/game-module.ts, lifecycle.ts, app-state.ts, ease-board.ts (acceptEased, step-up acceptance)          (v1.1 additions)
src/domain/testing/ease-board-contract.ts (+ .test.ts with violating doubles)
src/view/frame/GameFrame.tsx, FrameControls.tsx, PauseScreen.tsx, IncompatibleOffer.tsx (new), field-box.ts (ResizeObserver);
src/view/styles/shell.css (--sai-* custom properties); src/view/screens/SettingsScreen.tsx
src/games/registry.ts; src/platform/seed.ts (seedCandidates); src/i18n/uk.ts; src/test-mode/install.ts, rehab-test-api.ts (v2)
e2e/plata/ level1.spec.ts drag.spec.ts tap-keyboard.spec.ts errors.spec.ts cancel.spec.ts completion.spec.ts persistence.spec.ts
           progression.spec.ts rotation.spec.ts wires.spec.ts order.spec.ts ease-skip-reset.spec.ts settings.spec.ts layout.spec.ts
           focus-announce.spec.ts a11y.spec.ts honesty.spec.ts test-mode.spec.ts  helpers.ts (CDP touch, measurement, inset injection)
```

## Test strategy
- **Unit (Vitest, node):** `params.table.test.ts` — the default-48 table above exactly; for every bound in {40, 44, 48, 52, 56} and levels
  1…500: band mapping, every column monotone, ≤ 1 harder parameter per level, ≤ 1 first-appearing mechanic per level, first-appearance
  levels have all other parameters equal to the previous level, `rotating ≤ parts`, caps, `feasible` true. `fits`/`computeFieldLayout`
  for the five boxes of the budget table; `resolvePoint` (inside, in the gap ≤ 4 px, > 4 px, equidistant); `wire-draw` offsets and hops;
  BFS determinism; shapes/similarity; reducer per action (table-driven, incl. priorities wrongSlot > rotate > order, parking order and
  tray fallback, stray taps, undo, event-id ring); `focusTargetAfter` table; guards (restore of every stored shape, rejection of corrupted
  ones); distinct-seed loop with a stubbed generator.
- **Easing (`ease.ladder.test.ts`):** for every bound × every level 1…25 × depth 0…4: each press is never harder in any component and
  strictly easier in at least one (unless at floor); floor reached in ≤ 4 presses from every start (N1); eased params within data-model
  bounds (`rotating ≤ parts`, caps) and feasible after fit-reduce (N2); press at floor → floor params, new seed, `easedFloor`; step-up:
  `easeAt(paramsFor(L+1), d−1)` is never harder than `paramsFor(L+1)` and never easier than `easeAt(paramsFor(L+1), d)`; depth decreases by
  exactly one per completed board; skip/replace keep depth; reset clears it.
- **Shared contract (`assertEaseBoardContract`, B1):** run on `plataModule` with `settingsSamples` = every bound × hints/gesture, seeds 200,
  levels {1, 3, 6, 12, 15, 17, 21, 22, 50}, up to 6 presses each and step-up from every depth; plus its own test against violating doubles
  (raises level, more steps, smaller targets, below bound, narrower tolerance, extra mechanic, invalid board, a movement outside `movementsOf`
  of the previous board, not strictly easier, step-up skipping depths) — each must make the helper fail; `ease-board.test.ts` proves the
  frame installs the floor board (not the rejected one, not a no-op) and writes no history for each violation.
- **Property (≥ 1000 seeds, AC-13):** seeds = `hash32(i)`, i < 1000, for levels {1, 2, 5, 6, 11, 12, 14, 15, 16, 17, 20, 21, 22, 23, 50,
  1000, 1 000 000} × `targetMinPx` {40, 48, 56}, plus {hints, gesture} ∈ {on,off}² at 48 (asserting the board is identical across them),
  plus eased boards at depths 1…4 and stepped-up boards: `validateBoard` OK (all invariants incl. solution replay with buttons and taps only),
  determinism (generate twice → deep-equal), generation ≤ 50 ms each, fallback rate reported and < 10 % per case (variety),
  mechanics(level) \ mechanics(level−1) ≤ 1, consecutive-seed arrangement differs (10 000 pairs). Random action sequences (1000 seeds ×
  200 random actions incl. duplicates) never break invariants: progress = locked + connected, no complete with an empty/wrong slot.
- **Quick check vs Judge (test split).** Heavy suites live in files named `*.heavy.test.ts`: `generator.property.heavy.test.ts`,
  `reducer.property.heavy.test.ts`, `fallback.exhaustive.heavy.test.ts` and `module.ease-contract.heavy.test.ts` (the full
  `assertEaseBoardContract` run on `plataModule` above). Each has a **smoke twin** in the normal unit set that calls the **same** checker
  functions (`src/games/plata/domain/testing/board-checks.ts`) with a reduced input: seeds `hash32(i)`, i < 20, same levels and bounds;
  random sequences 20 seeds × 200 actions; exhaustive enumeration at bound 48 only; ease contract seeds 10. Vitest config defines two
  inline projects (Vitest 5 `test.projects`, docs: vitest.dev/guide/projects): `unit` (all `src/**/*.test.{ts,tsx}` except
  `*.heavy.test.ts`) and `heavy` (only `*.heavy.test.ts`). `npm run test` = `vitest run` runs **both** projects, so the Judge's
  unit command (`npm run test`, unchanged) still proves ≥ 1000 seeds, the exhaustive enumeration and the full ease contract;
  `npm run check` (verify.command, run by the Stop hook) runs only `unit`. Nothing the Judge proves is reduced; the heavy suites assert
  their own case counts (≥ 1000 seeds per case, enumerated set size > 0 per bound) so a mistaken filter fails instead of passing empty.
  **Additive 001 Setup requirement (000 files are not edited by this plan; the Builder changes them in a 001 Setup task):**
  `package.json` scripts — add `"test:quick": "vitest run --project unit"` and change `"check"` to
  `"npm run typecheck && npm run lint && npm run test:quick"`; `"test"` stays `"vitest run"`; `vitest.config.ts` (or the test block in
  `vite.config.ts`, whichever 000 uses) gets the two projects with `extends: true`. `.claude/harness.json` is unchanged
  (`verify.command` stays `npm run check`, `judge.commands` stay as 000 set them); the `CLAUDE.md` "Project commands" section gets a
  `test:quick` line (under `ask`, the Lead confirms). Cross-platform: no environment variables in scripts (Windows `cmd`).
- **Exhaustive:** `fallbackTemplate` valid for every reachable `BoardParams`: all bounds × levels up to each ceiling × ease depths 0…4 ×
  step-up depths (finite set, enumerated by the test).
- **E2E (Playwright):** Chromium + WebKit desktop (mouse drag, keyboard), WebKit-touch iPhone 13 (taps only), Chromium with CDP touch
  (drag, `touchCancel`, two-pointer rotate). Insets injected through the `--sai-top/right/bottom/left` custom properties (frame requirement)
  with the device values of the budget table. Geometry via `__rehabTest.plata.getBoard().rendered`. Screenshots per viewport.
- **Camera/sensor substitution:** not applicable (touch game); input substitution = `SimInputSource` actions and synthetic/CDP pointers.

## AC traceability
Legend: **U** unit/property (Vitest); **E** Playwright e2e (Chromium + WebKit; **Et** also WebKit-touch; **Ec** Chromium CDP touch);
**C** live Chrome (Claude in Chrome, `?input=sim`); **M** MANUAL by the owner on her phone/computer.

| AC | Component(s) | How verified |
|---|---|---|
| AC-1 | registry entry, `module.ts` taskText, `HowTo` + `MethodPicture`, `params` level 1 | U: level-1 params (3 parts, similarity 0, visual 72 ≥ 44, tol 16, no mechanics, hints on) at every bound. E/Et: station shows Плата without «Ремонтується»; frame (not repair screen); task text exact; «Як грати і клавіші» open on level 1; picture `role=img` with label, `getAnimations().length===0`, visible after `scrollIntoView` (in the initial view at 768×1024 and larger); 3 parts + 3 slots; every target rect ≥ 44×44; hints visible. C. |
| AC-2 | `reduce` place/lock, `PlataField` lock feedback, `announce`, reduced-motion CSS | U: lock only on match+orientation+order, progress +1. E: mouse drag onto slot → locked, ✓ glyph + name «встановлено» (not colour only), progress text +1, live region «… встановлено. 1 з 3»; with `reducedMotion:'reduce'` → no running animations during lock/return/parking/wire (`document.getAnimations()`), state instant. Ec: touch drag. C. M: touch drag on iPhone. |
| AC-3 | `reduce` select/place/clear, `resolvePoint`, roving grid | U: tap path ≡ drop path (same resulting state for every slot), select toggling, clear moves nothing; `resolvePoint` gives the same target for tap and drop at every sampled point. E/Et: tap part → selected (outline + «вибрано» in name), tap slot → same outcome as drag; tap selected again / other part / empty area → selection change only; slot tap area ⊇ tolerance area (rendered `hit` rect + 4 px snap measured by tapping 3 px into the gap); no listener needs long-press/double-tap (only click/pointerup). Keyboard Enter/Space path. C. |
| AC-4 | `reduce` notes + parking, tray return, `resolvePoint` | U: wrong slot / wrong orientation / out-of-order → parked next to slot, selected, exact note, other parts unchanged, no progress; parking order and tray fallback when no free cell; drop 3 px into a gap next to a slot → judged on that slot; drop > 4 px from every target or outside the board → tray spot; dictionary scan: no failure/penalty/loss words; property: never complete with an empty or wrong slot. E: each case by drag and by tap. C. |
| AC-5 | event-id ring, state guards, derived progress | U: re-delivered `eventId`, actions on locked part/filled slot/connected socket → same state object; property over random sequences: progress = locked + connected. E: `place(...)` with the same eventId ×3 and clicks on a locked part → progress unchanged. C. |
| AC-6 | `view/pointer.ts` cancel triggers, frame `disabled` | U: none (view) — covered by E. Ec: touch drag + `touchCancel` → part at pre-drag position, unlocked, progress same; wire drag cancel → last confirmed point. E: mouse drag leaving the viewport; `visibilitychange` hidden mid-drag (emulated); pause mid-drag (`__rehabTest.plata.drag(..., {cancel:'pause'})`). C: `drag(..., {cancel})` all four causes. M: system gesture (home swipe) mid-drag on iPhone. |
| AC-7 | 000 lifecycle `COMPLETE`, distinct seed on `NEXT_LEVEL` | U: final action delivered 5× → one `COMPLETE`, one history entry; NEXT_LEVEL picks a new seed ≠ previous with different arrangement. E: `solve()` then final `place` re-delivered; `historyCount` +1 exactly; «Наступний рівень» ×5 rapid → level +1, new seed. C. |
| AC-8 | persistence of `taskState`, `computeFieldLayout`, guards | U: save → load → deep-equal board and state; restore of a mid-route wire; `computeFieldLayout` never changes cells, only arrangement. E: on level 17 (rotation, wire, obstacle, order): lock one part, park one, rotate one, start a wire with 1 waypoint → resize 390×844 ↔ 844×390, other viewports, reload → `getBoard()` board/state deep-equal, seed, level and eased depth same, no new board; reload mid-drag → part at pre-drag position. C. M: real device rotation and app reopen. |
| AC-9 | `params.ts`, `geometry.ts`, `generate.ts`, `taskDetails` mechanics line, `levelBand` on the frame title row | U: `params.table.test.ts` (default-48 table exactly; all bounds: monotone, ≤ 1 harder step and ≤ 1 first-appearing mechanic per level, bands); visual & hit ≥ bound; gap 8; caps; fit-reduce lowers counts not sizes; levels ≥ 21 and 10⁶ keep generating valid boards; every mechanic on a board appears in the mechanics line. E: `openLevel` per band → band text shown on the title row next to the level, mechanics line names exactly the board's mechanics. C. |
| AC-10 | shapes (notched), `reduce` rotate, `ControlStrip`, gesture in `pointer.ts`, key aliases | U: rotate cw/ccw steps; lock only in required orientation; replay solves with buttons only; key map accepts `KeyQ`/`KeyE` and `key` q/й/e/у. E: rotation board (level 6): hint shows orientation marker (hints on), buttons ≥ 44×44 with key caps, Q/E keys and Й/У (`key` only, `code` empty); rotate after drag release and after parking; gesture off by default (two-pointer twist via CDP does nothing), on → rotates. C (buttons). M: two-finger gesture on iPhone. |
| AC-11 | `route.ts`, `reduce` wire-*, `WireLayer` + `wire-draw`, undo | U: BFS avoids obstacles; ≤ 16 cells; waypoint cap 3; unreachable/too-long waypoint → unchanged + note; stray taps unchanged, no note; wrong socket → «Це інше гніздо», unchanged; undo semantics; two-tap completion for every wire of every generated board (property); lane offsets and hop positions for crossing routes. E: wire by two taps, by drag, with waypoints + undo (button and Backspace), pause/resume mid-route keeps points; targets ≥ bound (rendered); stroke width ≥ 3 px and letters «А»/«Б» on contact + socket (rendered text and names); level 22 at bound 40 with crossing wires → hop element present. C. |
| AC-12 | `order`, `nextStep`, badges | U: out-of-order part → parked + note naming next step; out-of-order wire → unchanged + note; progress only in order. E: order badges as numbers in names and visible text, next step marked with «далі» text + ring. C. |
| AC-13 | generator, validator, fallback, ease, step-up | U/property suites above (≥ 1000 seeds × levels × boundary settings incl. eased/stepped-up boards; determinism; time; fallback; exhaustive template). Judge runs `npm run test` (both Vitest projects: `unit` + `heavy`); the quick check runs the smoke twins only. |
| AC-14 | `distinct.ts`, lifecycle NEXT_LEVEL, REPEAT snapshot | U: 10 000 consecutive pairs differ; REPEAT reuses the snapshot. E: complete → next → `arrangementKey` differs and board valid; «Повторити» after completion → identical board, fresh state. C. |
| AC-15 | `ease.ts`, `easeBoard` hooks, frame `acceptEased` + floor fallback, step-up, frame buttons | U: ladder suite (each press strictly easier, ≤ 4 presses to floor, floor press → new seed floor board with `easedFloor`, never same state/error); `assertEaseBoardContract`; `ease-board.test.ts` (violating doubles → floor board, no history); no history; level unchanged; repair unchanged; skip → same level, same depth, new board, no history; step-up one depth per completed board. E: at level 22 bound 40 press «Полегшити» until floor + once more (notes, depth 1…4, floor make-up, new seed); then «Пропустити»; complete the floor board → next level at depth 3 (`getBoard().board.eased.depth`), complete → depth 2; check `historyCount`, level, station repair text. C. |
| AC-16 | 000 RESET with seed candidates + `distinctFrom` | U: reset at level 1 → different arrangement; depth cleared; other games, history, repair unchanged. E: reset dialog confirm → Плата level 1, new seed, others unchanged. C. |
| AC-17 | `PlataSettingsSection`, `GAME_SETTINGS_CHANGED`, `isCompatible`, `IncompatibleOffer` | U: settings guard (range 40…56, step 4, defaults 48/off/on); compatibility; replace keeps history and depth. E: settings show three controls with values; stepper stops at 40/56; gesture note only when on; **open a board with `visualPx` 48
(level ≥ 10 at bound 48, e.g. `openLevel(10)`; lower levels have 56–72 px and stay compatible with 56)**, raise bound above current board → offer in Плата (not silent), «Залишити цю» keeps board, «Замінити плату» → new compatible board, history same; new boards respect bound. C. |
| AC-18 | frame field-box measurement, `computeFieldLayout`, `ControlStrip`, `HowTo`, roving grid, `focus.ts`, `announce`, names | U: `computeFieldLayout` for the five boxes; `focusTargetAfter` table. E (each of the five viewports, insets injected): on level 1, level 6 (rotation), level 17 (rotation + wire + order) at 48 and level 23 at 40, with `window.scrollY === 0` and middle `scrollTop === 0`: field, every part, slot, contact, socket, **both rotate buttons, the progress text («Готово: d з t») and the note block fully inside the viewport minus insets at the same time** (sim mode, marker present), field box ≥ `minFieldBox` at 390×844 and 844×390, 000 pinned metrics measured (header 60, footer ≤ 112, control column 240), each note within its lines (≤ 22 px / ≤ 44 px); at 200 % text: tray scrolled into view → rotate buttons in view, strip ≤ 16 px from the tray, progress in view; no overlap with frame service controls (pairwise rects); 844×390, 1024×768, 1440×900 → strip right of the tray; 390×844, 768×1024 → field, tray, strip stacked; keyboard-only completion of a level-1 board and of a rotation+wire board; focus indicator visible on each target type; focus after parking / lock / tray return / wire connect per the focus rules, not moved after pointer input, no scroll jump (`scrollY` unchanged); key caps on strip buttons and legend in «Як грати»; live region texts incl. a repeated identical note announced twice; axe 0 violations; every target has an accessible name. M: safe-area insets on iPhone landscape; VoiceOver spot check (optional). |
| AC-19 | dictionary, frame/Плата views | U: dictionary scan of `plata.*` for timer/score/streak/loss/treatment/measurement words. E: during and after a board, rendered text has no time pattern (`\d+:\d\d`, «сек», «хв»), no «очк», «%», «рекорд», «серія», «програв»; no countdown elements. Clinical reviewer reads strings. C. |
| AC-20 | `test-hooks.ts`, `__rehabTest` v2, prod gating | E (dev sim): every `PlataTestApi` method works and `getBoard()` exposes level, band, seed, version, eased depth, layout, sizes, solution. E (prod preview, and dev without `?input=sim`): `window.__rehabTest === undefined`. C. |

Every AC-1…AC-20 has a component and a verification method. SC-1 → AC-13; SC-2 → AC-4/5/6/11; SC-3 → AC-7; SC-4 → AC-8; SC-5 → AC-1–3/18;
SC-6 → AC-11/13.

## Browser verification (Claude in Chrome)
Dev server `npm run dev` → `http://localhost:5173/?input=sim`. Every AC starts with `await __rehabTest.reset()`; open Плата by clicking the
station room (or `await __rehabTest.plata.openLevel(n)`), click «Почати», close the reminder. Read `__rehabTest.getState().plata` and
`__rehabTest.plata.getBoard()`. Chrome cannot inject real safe-area insets; inset clearance is e2e (injected) + MANUAL.

| AC | URL / params | Steps (`__rehabTest`, clicks) | What to check | Human only? |
|---|---|---|---|---|
| AC-1 | `/?input=sim` | station → Плата | no «Ремонтується»; task text; «Як грати» open with picture; 3 parts/3 slots; `rendered.targets` ≥ 44 | no |
| AC-2 | same | drag part to its slot (extension drag action, else `plata.drag`) | locked ✓ glyph, progress +1, announcement text; repeat with reduced motion on in settings | touch drag: M |
| AC-3 | same | click part, click slot; click part twice; click empty field; click 3 px into the gap next to a slot | same outcome as drag; selection by outline + name; gap click → that slot | no |
| AC-4 | same | `place(p, wrongSlot)`; `drag` to empty area far from slots; read note | part parked & selected, «Це інше гніздо»; tray return | no |
| AC-5 | same | `place(p, s, 'e1')` ×3; click locked part | `progress.done` unchanged after first | no |
| AC-6 | same | `plata.drag({partId},{slotId},{cancel:c})` for 4 causes; wire drag cancel | not locked, position unchanged, progress same | system gesture: M |
| AC-7 | same | `plata.solve()`, re-deliver last `place` with same eventId, «Наступний рівень» | `games.plata.historyCount` +1; level +1; seed changed | no |
| AC-8 | `openLevel(17)` | partial play + wire waypoint; `resize_window` 390×844 → 844×390 → 1440×900; reload | `getBoard()` board/state equal snapshot | real rotation: M |
| AC-9 | `openLevel(1,5,6,12,15,17,21,1000)` | read board and mechanics line | band, mechanics, caps, sizes ≥ bound match the plan table | no |
| AC-10 | `openLevel(6)` | select rotatable part, rotate buttons / Q,E, place | lock only in required orientation; «Поверни деталь» + button/key hint otherwise | gesture: M |
| AC-11 | `openLevel(15)` | `wireStart`, `wirePoint`, `wireUndo`, pause/resume, stray `tapCell`, wrong `wireEnd`, right `wireEnd` | route avoids obstacle, length ≤ 16, notes, letters, progress | no |
| AC-12 | `openLevel(17)` | place a non-next step | parked, note names next step; badges visible | no |
| AC-13 | — | not a browser check (unit/property); spot `plata.generate(l, s)` twice deep-equal | determinism | n/a |
| AC-14 | `/?input=sim` | complete → next; compare `arrangementKey`; «Повторити» | different then identical | no |
| AC-15 | `setSettings({targetMinPx:40})`, `openLevel(22)` | «Полегшити» ×5, «Пропустити», `solve()`, «Наступний рівень», `solve()`, «Наступний рівень» | notes, `eased.depth` 1→4, floor, level unchanged, then depth 3 → 2 on next levels; historyCount, repair text | no |
| AC-16 | level 1 | «Почати з першого рівня» confirm | new seed, arrangement differs, depth cleared, other games same | no |
| AC-17 | settings | change bound/gesture/hints; `openLevel(10)` (48-px board at bound 48), then `setSettings({targetMinPx:56})` | values, range 40…56, note, offer, replace keeps history | no |
| AC-18 | 5 viewports | `resize_window`; `openLevel(6)`; screenshot; keyboard-only play via `key` | field + both rotate buttons in view together without scrolling; arrangement per viewport; focus moves only after keys; no overlaps (screenshot + rects) | safe-area: M |
| AC-19 | same | read_page during and after a board | no timer/score/streak/loss text | no |
| AC-20 | `/?input=sim` then `/` | call every `plata` method; open `/` | works / `typeof __rehabTest === 'undefined'` | no |

New `__rehabTest` methods: the `plata` namespace (contracts/rehab-test-api-plata.md), `version: 2`, `getState().plata`.

**Owner MANUAL checklist (D-09):** on the iPhone (dev server `--host`, plain http fine — no camera): touch drag of a part and of a wire;
system gesture/notification mid-drag → part released, no progress; two-finger rotate with the setting on (and no effect with it off);
real rotation portrait ↔ landscape mid-board incl. a wire in progress; landscape safe-area (notch/home indicator) clearance with field and
rotate buttons visible together; close and reopen Safari mid-board; level-1 play by touch only. Emulation results are never reported as these.

## Spec interpretation (for the spec-writer and the owner at the design gate)
- **Q1 / A-1 step-back-up — APPLIED in spec v3** (A-1 now contains the text below; kept here for traceability, no action needed).
  Former proposal (clinical review Q1, "no sudden jumps"):
  > «…easing applies to the current board only; after an eased board is completed, the following boards return to the level's normal
  > make-up one easing step per completed board (no sudden jump back); «Пропустити» and board replacement keep the current easing step,
  > «Почати з першого рівня» clears it.»
- **AC-18 "control panel".** Read as Плата's control strip (rotate, undo) next to the tray. The frame's service controls follow the 000
  container rule, so at 768×1024 they sit in the frame's side column while Плата's field, tray and strip are stacked, as AC-18 requires
  for portrait. No AC text change needed.
- **AC-18 "keys … named on screen".** Rotation and undo keys are printed on their buttons; the full legend (incl. Enter for waypoints) is in
  the always-reachable «Як грати і клавіші» block.
- **AC-18 "focus moving to the next unplaced part".** Applied as "the next step": on ordered boards the next expected step, and when only
  wires remain, the next wire's contact; moved only after keyboard input (no focus jumps under touch or mouse).
- **AC-1 "together with a static picture".** The picture is on the same screen in «Як грати», open by default on level 1; at 390×844 and
  844×390 it may sit below the field inside the scrolling middle so that the field and its controls stay in view.
- **AC-4 "available position next to that slot".** Nearest free cell when the slot's neighbours are taken; the tray spot only when every
  free cell is occupied by parked parts.

## Data model
See `data-model.md`.

## Contracts
See `contracts/` — `plata-module.md` (generator, params, easing, actions, view), `game-module-ext.md` (v1.1 additive hooks, eased-board
acceptance, step-up, lifecycle events, frame layout requirements), `rehab-test-api-plata.md` (`__rehabTest` v2).

## Risks and mitigations
| Risk | Likelihood / impact | Mitigation |
|---|---|---|
| Real 000 chrome differs from the pinned metrics; width margin is only 6 px at the two smallest viewports (height margins 39 / 11 px) | medium / high | metrics are pinned in the 000 contract and measured by 000 and 001 e2e in sim mode with injected insets; fix order: compact frame chrome within the metrics (labels, padding), never shrink targets; if impossible, budgets drop → new `paramsFor` table through a plan revision (not silently) |
| Real iOS Safari landscape viewport is shorter than 390 px (toolbars) | medium / medium | spec viewports are layout viewports; MANUAL check on the phone; if the field scrolls there, the plan is revised with the measured height |
| Default bound 48 makes the expert band equal the складний ceiling | certain / low | documented above; smaller targets/second wire come with bounds 40/44 (player setting, A-8) |
| Upper bound 56 (was 72) may be too low for some players at higher levels | low / medium | level 1 and the easing floor stay 72 px; «Полегшити» reaches 72 in ≤ 4 presses; owner may ask for a larger range at the gate (then wires/obstacles cannot appear at those bounds — trade-off stated in research.md) |
| Target px don't grow with 200 % text size | medium / low | glyph-based targets with short labels; names carried by aria; field may scroll at 200 %, the strip stays adjacent to the tray and progress stays in view (e2e at 200 %) |
| Synthetic pointer events differ from real touch on iOS | high / medium | CDP trusted touch in Chromium; MANUAL iPhone drag/cancel; view tolerates capture failure |
| Fallback used too often → low variety | low / medium | fallback rate measured per case (< 10 %); attempts tuned in tasks |
| Incompatibility offer above the field pushes it down | low / low | offer is transient; field visibility e2e runs outside the offer state; offer is dismissible in one action |
| Property/exhaustive suites slow `verify.command` (Stop hook after every turn) | certain / medium | split into Vitest projects `unit` (smoke twins, quick check) and `heavy` (full suites, Judge via `npm run test`); additive 001 Setup script change (Test strategy) |

## Complexity Tracking
None.

## Changelog
- 2026-12-26 — v1: initial plan for spec v2.
- 2026-12-26 — v2: plan reviews (clinical B1, N1–N6, Q1; UX all items). Frame-side acceptance of every eased board with floor fallback and
  `assertEaseBoardContract` (B1); explicit easing ladder with ≤ 4 presses, clamps and fit-reduce on eased params (N1, N2); `movementsOf` =
  `[]` (N6); step back up one easing depth per completed board + proposed A-1 text (Q1); field budgets re-derived from the 000 chrome and
  safe areas at all five viewports, `minFieldBox` 360×400 / 492×236; Плата strip inside the field, arrangement by field box, frame keeps
  the 000 ≥ 620 px rule, v1.1 `Panel`/`layout` hooks dropped; picture and key legend moved to «Як грати і клавіші»; level table rebuilt as
  one harder step per level with suffix-minimum and smoothing, real default-48 table printed; lower-bound range 32…72 → 40…56; obstacles
  cap 3 → 1; free-cell rule `max(2, ⌈parts/2⌉)` with tray fallback; 4 px snap into the gap; wire lanes, hops, 4 px stroke, letters А/Б;
  focus rules and live-region announcements; Й/У aliases; e2e "field and rotate buttons visible together without scrolling".
- 2026-12-26 — v3: UX re-review notes. Budgets rest on the 000 pinned frame metrics (header 60, footer max 2 rows 112, control column 240 +
  12, marker 24 counted in sim mode, title row 28, 22 px lines); progress in the header / sticky title row, not below the field; portrait
  note block on its own two lines, landscape note line in the field, note length ≤ 56 characters with e2e height checks; portrait budget
  348 → 304 (proved non-binding, table unchanged); `minFieldBox` 360×404 / 492×266, margins 6/39 px and 6/11 px; 200 % text behaviour
  (strip adjacent to the tray, progress in view); AC-18 e2e asserts progress and note visibility.
- 2026-12-26 — v4 (task-planner consistency pass, not yet approved, edited in place): spec_version 3; Q1/A-1 marked applied; `reroll` in
  the easeBoard list; band via a new optional `levelBand` hook on the frame title row (taskDetails = mechanics line only, budgets
  unchanged); key map in `modality.ts`; AC-17 e2e needs a 48-px board (level ≥ 10); distinct-seed fallback = candidate 0; heavy suites
  split into Vitest projects `unit`/`heavy` with an additive 001 Setup script change (`test:quick`, `check`).
