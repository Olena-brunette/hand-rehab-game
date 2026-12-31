---
feature: 001-circuit-board
spec_version: 3
version: 3
created: 2026-12-26
---

# Data model: 001-circuit-board (G1 «Плата»)

Builds on specs/000-project-setup/data-model.md (schema v1). **No IndexedDB schema or store change**: Плата settings live in
`GameRecord.settings` (gameId `plata`), the board in `ActiveTask.challenge`, in-task state in `ActiveTask.taskState`, completions in `history`
(outcome `'completed'`, unchanged). Nothing here is medical data: no names, diagnosis, photos, strength or movement measurements
(spec "Data and privacy"; constitution III). Every numeric limit below is a **game parameter, not a medical value** (spec A-5, A-8).

## Identifiers and primitives
| Type | Format | Rule |
|---|---|---|
| `Cell` | `{ r: int, c: int }` | `0 ≤ r < rows`, `0 ≤ c < cols` |
| `PartId` | `'p0' … 'p5'` | unique per board; same index as its matching slot `'s0' … 's5'` is **not** implied (mapping in `solution`) |
| `SlotId` | `'s0' … 's5'` | unique per board |
| `WireId` | `'w0' \| 'w1'` | contact `'k0'/'k1'`, socket `'g0'/'g1'` |
| `ShapeId` | `'<family>-<variant>'`, family ∈ `square, circle, triangle, hexagon, diamond, capacitor`, variant ∈ `plain, notched` | 12 shapes; `notched` = no rotational symmetry (pin-1 notch) |
| `Orientation` | `0 \| 90 \| 180 \| 270` | rotation step 90° (game parameter) |
| `Mechanic` | `'rotation' \| 'wires' \| 'obstacles' \| 'order'` | presence depends only on level + settings (never on seed) |
| `Band` | `'nachalnyi' \| 'pomirnyi' \| 'skladnyi' \| 'ekspertnyi'` | shown as начальний / помірний / складний / експертний (A-7) |
| `StepRef` | `{ kind: 'part', id: PartId } \| { kind: 'wire', id: WireId }` | |
| `EventId` | string 1–64 chars | from the view (`crypto.getRandomValues`) or the sim API |

## `PlataSettings` (stored in `GameRecord.settings` for `plata`)
| Field | Type | Default | Validation |
|---|---|---|---|
| `v` | `1` | 1 | |
| `targetMinPx` | integer CSS px | **48** | `40 ≤ x ≤ 56`, multiple of 4 (A-8: default ≥ 44; range may go below 44; 56 = largest bound at which every mechanic fits the smallest viewports, plan.md) |
| `rotateGesture` | boolean | `false` | (AC-10, AC-17) |
| `hints` | boolean | `true` | (A-4, AC-17) |

Invalid or missing → defaults + the 000 `read-failed` path (quarantine the raw record). Generation reads only `targetMinPx`;
`rotateGesture` and `hints` are view/input preferences applied live (they never change the board composition, A-4).

## `BoardParams` (derived from level + settings, or from easing; stored inside the board)
| Field | Type | Bounds |
|---|---|---|
| `parts` | int | 3 … 6 (`PARTS_MAX` 6) |
| `similarity` | `0 \| 1 \| 2` | 0 = all families distinct; 1 = exactly one same-family pair; 2 = at least ⌊parts/2⌋ same-family pairs |
| `visualPx` | int | a size rung (40, 48, 56, 64, 72) or `targetMinPx` when larger: `max(targetMinPx, rung)`; ≥ `targetMinPx` always |
| `tolPx` | int | a tolerance rung: 6, 8, 10, 12, 16 |
| `rotating` | int | 0 … min(4, parts); > 0 ⇔ mechanic `rotation` (clamped after every parts change, incl. easing) |
| `wires` | int | 0 … 2 (`WIRES_MAX`); > 0 ⇔ `wires` |
| `obstacles` | int | 0 … 1 (`OBSTACLES_MAX`); > 0 ⇔ `obstacles` (only with wires; on wire 0) |
| `ordered` | boolean | ⇔ `order`; steps = parts + wires ≤ 8 |
| `hintsForced` | boolean | true on eased boards (AC-15 "hints on") |

## `PlataBoard` (the challenge; `ActiveTask.challenge`)
| Field | Type | Validation |
|---|---|---|
| `v` | `1` | |
| `kind` | `'plata-board'` | |
| `level`, `seed`, `generatorVersion` | int, Seed, `1` | inputs that produced it (eased boards keep the level) |
| `band` | `Band` | from level (table in plan.md) |
| `params` | `BoardParams` | within bounds above |
| `mechanics` | `Mechanic[]` | consistent with params |
| `eased` | `null \| { depth: 1…4; atFloor: boolean }` | set by easing (`apply`, depth +1, max 4), kept by skip/replace (`reroll`), decreased by one on the next level after completion (`next`, Q1); null = normal make-up; cleared by reset |
| `gen` | `{ attempt: int 0…23 \| null; fallback: boolean }` | `fallback: true` ⇒ `attempt null` (statistics, AC-13) |
| `grid` | `{ cols: 3…6, rows: 2…5 }` | = `smallestGrid(params)` |
| `sizes` | `{ visualPx, tolPx, cellPx, gapPx: 8, trayGapPx: 16 }` | `cellPx = visualPx + 2·tolPx` |
| `slots` | `{ id, cell, shape }[]` | `length = parts`; distinct cells; shapes unique |
| `parts` | `{ id, shape, rotatable, requiredOrientation: Orientation \| null, initialOrientation, traySpot: int }[]` | `rotatable ⇒ shape notched ∧ initial ≠ required`; `¬rotatable ⇒ required null ∧ initial 0`; tray spots `0…parts-1` distinct |
| `contacts`, `sockets` | `{ id, wireId, cell }[]` | one each per wire, on distinct cells |
| `obstacles` | `Cell[]` | distinct, not on slot/contact/socket cells |
| `order` | `StepRef[] \| null` | permutation of all parts + wires when `ordered` |
| `solution` | `{ placements: { partId, slotId, orientation }[]; routes: { wireId, cells: Cell[] }[]; sequence: StepRef[] }` | complete, consistent with `order` |

Board-cell kinds are derived: `slot | contact | socket | obstacle | free`. **Free cells** = all others.

Invariants checked by `validateBoard(board, settings)` (independent of the generator; AC-13):
1. Every shape unique; every part matches exactly one slot (by shape); `solution.placements` is that bijection.
2. All cells inside the grid, no two elements on one cell.
3. `visualPx ≥ targetMinPx`; `cellPx ≥ visualPx` (hit area ≥ target ≥ lower bound); gaps = 8 ≥ minimum gap.
4. `fits(board)` in both field budgets (board + tray: portrait 360×304, landscape 432×236 CSS px; plan.md "Field budgets").
5. Each route: starts at its contact, ends at its socket, 4-connected, only free cells in between, length ≤ 16 cells, equals the
   deterministic BFS route (so two taps produce it).
6. Every slot has ≥ 1 free 8-neighbour; free cells ≥ `max(2, ⌈parts/2⌉)` (parking next to a slot; tray fallback only when every free
   cell holds a parked part, AC-4).
7. No part starts in a slot (all start at tray spots); rotatable parts start in a wrong orientation.
8. `replaySolution(board)` — applying `solution.sequence` through `reduce` using only `plata/select` + `plata/place`, `plata/rotate`
   (buttons) and `plata/wire-start` + `plata/wire-end` (two taps) reaches `isComplete` with progress = total.
9. Mechanic set = `mechanicsFor(level, settings)` for normal boards; for eased boards = the mechanics of `easeAt(paramsFor(level), depth)`
   (a subset); params within bounds; similarity satisfied.
10. Params equal their derivation: normal boards `params = paramsFor(level, settings)`; eased/stepped-up/rerolled boards
   `params = easeAt(paramsFor(level, settings), depth)` or, for boards made by «Полегшити», `easeOnce(previous params)` with
   `visualPx ≥ targetMinPx`; `atFloor ⇔ params = floorParams(settings)`.

## `PlataTaskState` (`ActiveTask.taskState`)
| Field | Type | Rule |
|---|---|---|
| `v` | `1` | |
| `parts` | `Record<PartId, { pos: { at: 'tray' } \| { at: 'cell'; cell: Cell } \| { at: 'locked'; slotId: SlotId }; orientation: Orientation }>` | `cell` only on free cells; two parts never share a cell; `locked` only on the matching slot in the required orientation |
| `selected` | `PartId \| null` | never a locked part |
| `wires` | `Record<WireId, { status: 'idle' \| 'routing' \| 'connected'; points: Cell[]; route: Cell[] \| null }>` | `points[0]` = contact cell when routing; waypoints ≤ 3; `route` only when connected |
| `activeWire` | `WireId \| null` | a wire in `routing` |
| `done` | `StepRef[]` | in completion order; no duplicates |
| `note` | `null \| { key: MessageKey; params?: Record<string, string \| number> }` | last neutral message |
| `recentEventIds` | `EventId[]` | ≤ 32, FIFO |

Derived (not stored): `progress = { done: done.length, total: parts + wires }` (AC-5); `nextStep = order?.find(s ∉ done)`;
`isComplete = done.length === total` — only reachable through locks and connections, so a wrong part can never complete a board (AC-4).
Restore guard `isTaskState(x, board)` checks every rule above against the board; failure → 000 safe recovery (quarantine, new board at the
same level).

## Settings change and incompatibility (AC-17)
`isCompatible(board, settings) = board.sizes.visualPx ≥ settings.targetMinPx`. Only the lower bound can make a board incompatible.
Replacement keeps the easing depth (`reroll`).
Declining the replacement offer is remembered **for the session** per `taskId` (memory, not stored); after reload the offer is shown again.

## History (unchanged from 000)
Completed Плата boards → one `HistoryEntry` (`id = taskId`, `gameId 'plata'`, `moduleId 'plata'`, `level`, `seed`, `generatorVersion`,
`completedAt`, `outcome 'completed'`). Easing and skipping write **no** history (A-1: optional for G1, not chosen). Repair progress is
unaffected by easing/skip (derived from history, 000 A-6).

## Session-only (never persisted)
Active pointer gestures (`Map<pointerId, Gesture>`), drag transform, focus target, last input modality (keyboard / pointer),
«Як грати» open/closed toggle, declined-offer task ids, live-region text.

## Derived: `DifficultyProfile` (not stored; contracts/game-module-ext.md)
`profile(board)` = `{ level, total: parts + wires, minTargetPx: visualPx, tolerancePx: tolPx, similarity, hintsOn: params.hintsForced,
mechanics, easedDepth: eased?.depth ?? 0, atFloor: eased?.atFloor ?? false }`. Used only by the frame's eased-board and step-up acceptance.

## Changelog
- 2026-12-26 — v2 (plan v2): lower-bound range 40…56; size/tolerance rungs; obstacles ≤ 1; rotating ≤ min(4, parts); easing depth 1…4
  with step-up/reroll semantics; budgets 360×304 / 432×236; free-cell rule `max(2, ⌈parts/2⌉)`; invariant 10 (params derivation);
  `DifficultyProfile`.
- 2026-12-26 — v3 (plan v4): front matter spec_version 3 (spec v3 A-1 contains the step-back-up rule); no field changes.
