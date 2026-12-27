---
feature: 001-circuit-board
created: 2026-12-26
version: 3
---

# Research: 001-circuit-board (G1 «Плата»)

Selection criteria (in order): constitution fit (I safety, IV accessibility, V determinism, VI simplicity); exact checkability of every
AC (especially AC-9, AC-13 over ≥ 1000 seeds); robustness of pointer handling on iOS Safari (main entry); no new runtime dependency;
smallest design that passes (SW#8).

## Dependencies
No new runtime or dev dependency. Uses the 000 stack (React 19.3.1, TypeScript 6.0.3, Vitest 5.1.2, Playwright 1.66.1, axe-core 4.14.1;
specs/000-project-setup/research.md). Rejected: a drag-and-drop library (dnd-kit, react-dnd) — the board is a grid with one drop rule;
Pointer Events cover mouse, touch and pen; libraries add keyboard models we would replace anyway. Rejected: a pathfinding library — BFS on
≤ 30 cells is ~20 lines.

## Board model (ADR 0010)
| Option | AC-8 rotation/reload | AC-9/13 bounds provable | Routing | Verdict |
|---|---|---|---|---|
| Continuous coordinates | re-projection + overlap fixes | geometric | nav-mesh | rejected |
| **Discrete grid, exact px** | cell index, trivial | arithmetic | BFS | **chosen** |
| Grid scaled to fill | trivial | depends on layout | BFS | rejected (targets "shrink" invisibly) |

Wires crossing vs disjoint: disjoint routes make two-tap solvability depend on completion order and waypoints, and a connection cannot be
undone → possible dead end (contradicts AC-11 "any wire completable with at most two taps"). Crossing chosen; wires are distinguished by
line pattern and label, not colour.

## Field budgets (derivation v3, game parameters)
v1 derived budgets without the 000 fixed footer and without safe areas (UX plan review, high). v2 derived them from assumed 000 chrome; the
UX re-review found the chrome numbers were not pinned in 000, progress sat below the field with 5 px spare, the portrait note shared the
strip row, and the sim-mode marker row (e2e runs in sim mode) was not counted. v3 pins the chrome in the 000 frame contract
(specs/000-project-setup/contracts/game-module.md "Pinned frame metrics") and derives from it. Full table: plan.md "Field budgets".
- Options for progress: (a) title row — rejected for stacked layout: «Плата · Рівень 21 · експертний» + «Готово: 6 з 6» ≈ 374 px > 366;
  (b) a 22 px row below the field — costs field height at both small viewports; (c) **fixed header between «Назад» and pause (≈ 266 of
  366 px)** for stacked, end of the sticky title row (field column ≥ 492 px) for two columns — chosen: zero field cost, visible at 200 %.
- Options for the extra height: shrink the footer from 3 rows (164) to **2 rows (112)** by fixed packing (row 1 service + primary, row 2
  reset group · «До станції»), and move the marker into the control column in two columns (else the landscape field slot drops to 231 <
  236). Rejected: smaller targets (AC-9), dropping the mechanics line (AC-9).
- 390×844 (stacked, sim): 366×763 − marker 24 − header 60 − footer 112 − text 124 → field slot **366×443**; needed 360×404 (board + tray
  304, strip 52, note block 48) → margin 6 / 39.
- 844×390 (two columns, sim): field column 498×357 − text 80 → **498×277**; needed 492×266 (board/tray 432×236, strip column 60, note
  line 30) → margin 6 / 11; control column 344 of 357 (margin 13).
- 768×1024, 1024×768, 1440×900: field slots 492×900, 748×664, 1164×796 — never binding.
- Portrait board+tray budget 348 → 304 is non-binding (max over all reachable boards is exactly 304: level-1/floor 72 px boards and 56 px
  3-row boards; proof in plan.md), so the `paramsFor` table and capacity below are unchanged.
These rely on assumed font metrics (16 px root, ~9 px per Cyrillic glyph, 22 px lines); e2e measures the real slot, header, footer and
control column with injected insets in sim mode.
`minFieldBox` = portrait 360×404, landscape 492×266.

## Capacity at the budgets (why the table and the range changed)
Computed with a throwaway arithmetic script (session scratchpad, not product code) using `fits`, the fallback-template feasibility and
the free-cell rule of contracts/plata-module.md. Landscape height 236 is the binding constraint: rows ≤ 3 at cell ≥ 60 (48/6), rows ≤ 2 at
cell ≥ 84.
| visual / tol | largest feasible make-ups (parts / wires / obstacles @ grid) |
|---|---|
| 72 / 16 | 3/0/0 @3×2 (level-1 make-up, floor) |
| 64 / 12 | 4/0/0 @3×2 |
| 56 / 10 | 4/0/0 @3×2, 3/1/0 @4×2 |
| 56 / 8 | 5/0/0 @3×3, 4/1/0 @3×3, 3/1/1 @3×3 |
| 48 / 8…10 | 6/0/0 @3×3, 6/1/0 @4×3, 5/1/1 @4×3 |
| 40 / 6 | 6/1/1 @3×4, 6/2/1 @5×4, 5/2/2 @6×4 |
| 64 / 6…8 | 4/0/0, 3/1/0 (no obstacle fits) |
| 72 / any narrower | 3/0/0 only (no wire fits) |
Consequences:
- **Lower-bound range 40…56** (was 32…72). Above 56 the wire/obstacle mechanics can never fit 844×390, so a bound of 60–72 would silently
  remove mechanics (AC-9 asks for them in later bands). 32 and 36 had no effect (smallest size rung 40; clinical review N3). 40 < 44 is kept
  (A-8: the range may go below 44). Level 1 and the easing floor are 72 px at every bound.
- **Obstacles ≤ 1** (was 3): a second obstacle fits only at 40/6 with two wires and ≤ 5 parts (6×4), i.e. only at the lowest bound and
  only instead of the sixth part; one obstacle per board keeps the progression the same in shape at every bound (simplicity, VI).
- **Free cells ≥ max(2, ⌈parts/2⌉)** (was ≥ parts): ≥ parts made 5 parts + 1 wire infeasible at 48; parking falls back to the tray only
  when every free cell already holds a parked part.
- **Fit-reduce order obstacles → wires → parts** (was obstacles → parts → wires) plus suffix minimum and smoothing: the v1 order cut parts
  to 3 at high levels and made parts non-monotone (12: 5 parts, 14: 3 parts) — found by running the v1 rules at default 48 (v1 table was
  "before fit-reduce" and fit-reduce triggered at levels 5 and 10 already; UX review).
- Alternatives rejected: abutting hit areas without the 8 px gap (only marginal gain because height, not width, binds; reviewers value the
  gap); parts starting on board cells without a tray (contradicts the spec's tray spot and AC-18 "rotate controls next to the tray"); task
  text below the field in landscape (breaks reading order).

## Pointer handling (ADR 0011) — facts checked
- `setPointerCapture` throws `NotFoundError` if `pointerId` is not an active pointer
  (https://developer.mozilla.org/en-US/docs/Web/API/Element/setPointerCapture) → wrap in try/catch (synthetic test events).
- `pointercancel` causes: hardware events (app switch, home button), orientation change while active, accidental input, `touch-action`
  takeover, too many pointers; followed by `pointerout` and `pointerleave`
  (https://developer.mozilla.org/en-US/docs/Web/API/Element/pointercancel_event) → field `touch-action: none`; cancel discards the gesture.
- Playwright `Touchscreen` only taps; other gestures need dispatched TouchEvents, which are not `isTrusted`
  (https://playwright.dev/docs/api/class-touchscreen, https://playwright.dev/docs/touch-events) and do not drive Pointer Events → touch
  drag e2e uses Chromium CDP `Input.dispatchTouchEvent` with types `touchStart | touchMove | touchEnd | touchCancel` (Chromium
  Input.pdl, https://chromium.googlesource.com/devtools/devtools-frontend/+/main/node_modules/devtools-protocol/pdl/domains/Input.pdl);
  Playwright notes its touch dispatch is Chromium-only (https://github.com/microsoft/playwright/pull/30587). WebKit: mouse drag + touch
  taps in e2e; touch drag and two-finger gesture on the owner's iPhone = MANUAL.
- Mouse drag via `page.mouse.down/move/up` produces trusted pointer events in Chromium and WebKit.

## Generator approach
| Option | Determinism | Solvable by construction | Bounded | Verdict |
|---|---|---|---|---|
| Hand-authored level list | yes | yes | yes | forbidden (SW#4 "no hundreds of hand-made levels") |
| Random layout, then search for a solution | yes | no (search may fail) | needs a solver | rejected |
| **Solution first, validate by replay, ≤ 24 attempts, constructive fallback** | yes | yes | yes | **chosen** (SW#3 G1 "generate the correct solution first") |

Distinct consecutive boards (AC-14, AC-16): the generator signature is fixed (constitution V), so distinctness is achieved outside it:
the pure lifecycle receives 16 seed candidates and takes the first whose `arrangementKey` differs from the current board. Level-1
arrangements: 20 slot placements on 3×2 × shape choices (6 families, 2 variants, 3! assignments) ≫ 1000, so 16 consecutive collisions are
practically impossible; a property test over 10 000 consecutive pairs requires 0 collisions and a stub test proves the loop picks the next
candidate.

## Settings representation
Lower bound as a stepper (− / +, step 4 px) with a live sample square rather than a range slider: sliders need a precise drag, contrary to
the accessibility rule "control without dragging"; the stepper is keyboard- and tap-operable.

## Open points for the owner (not blockers)
- Wires may cross (game-design simplification, see above); crossings drawn with lane offsets, a bridge hop and letters А/Б.
- After an eased board the next boards step back up one easing depth per completed board (plan decision Q1, replaces spec A-1's
  "next level generated normally"; proposed A-1 text in plan.md "Spec interpretation").
- Lower-bound range 40…56 px with default 48: a larger upper bound is possible only if wires/obstacles may be absent at those bounds.
- At the default bound the expert band adds nothing over the складний ceiling (5 parts, 1 wire, 1 obstacle, order, 48 px); smaller targets
  and a second wire come with bounds 40/44.

## Layout rule and inset emulation
- One rule per layer: the frame keeps the 000 container rule (≥ 620 px → two columns); Плата arranges board, tray and its strip by the
  shape of the field box it is given (`w ≥ h` → side by side). At the five viewports this reproduces AC-18's split (only 768×1024 differs
  from the v1 "viewport orientation" rule in mechanism, not in result: frame two columns, Плата stacked). v1's `layout: 'orientation'` hook
  made the frame disagree with 000 at 768×1024 (UX review, high) and is dropped.
- Playwright cannot set `env(safe-area-inset-*)`; the shell therefore reads insets through `--sai-*` custom properties defined from
  `env()`, which an e2e style tag overrides with device values. Real insets remain a MANUAL check.

## Changelog
- 2026-12-26 — v2: budgets re-derived from the 000 chrome and safe areas; capacity table; range 40…56; obstacles ≤ 1; free-cell rule;
  fit-reduce order; layout rule; inset emulation; open points updated (Q1 step-up).
- 2026-12-26 — v3: budgets re-derived from the 000 pinned frame metrics (UX re-review): progress placement options, footer 2 rows, marker
  counted (sim) and placed in the control column in two columns, note on its own lines, portrait budget 304 (non-binding),
  `minFieldBox` 360×404 / 492×266.
