---
feature: 001-circuit-board
spec_version: 3
plan_version: 4
---

# Tasks: Mini-game G1 «Плата» — circuit board assembly (slice S1)

Format: `- [ ] T-NNN [P?] [USn?] <action> — files: … — AC: … — check: …`
`[P]` = could run in parallel (different files, no dependency on unfinished tasks). This is for information only: the run has one
writer and tasks are executed in order.

Execution rules for this feature (same conventions as specs/000-project-setup/tasks.md):
- **A unit-test task and its implementation task form a pair and are one commit, done in one implementer session.** The Stop hook runs
  `npm run check` and will not end a turn while it is red. The test task's check is "FAIL for the right reason" (missing export or an
  assertion naming the AC, not a syntax/config error); the implementation task's check is green, and so is `npm run check`.
- Quick check = `npm run check` (typecheck + lint + unit). Green after every pair and every standalone task. From T-005 on, `check`
  runs `test:quick` = `vitest run --project unit` (smoke twins only); the heavy suites (`*.heavy.test.ts`, Vitest project `heavy`) run in
  `npm run test` (both projects), which is the Judge's unit command. A heavy suite's own check names `--project heavy` explicitly.
- e2e checks need a production build (Playwright `webServer` starts `vite preview`): every e2e check is
  `npm run build && npx playwright test <spec>`. e2e tasks in this file come **after** the implementation they verify and are expected to
  PASS; a failure is fixed inside the task, only in the files the task names as "fix in".
- Test names start with the AC id (`AC-4: …`). All user-visible text comes from `src/i18n/uk.ts` via `t()`.
- Game parameters come only from plan.md "Game parameters" and contracts/plata-module.md. If `params.table.test.ts` disagrees with the
  plan's default-48 table, **do not edit the table or the test to match**: stop and report it (plan defect → architect).
- File paths of 000 code follow plan.md "Source layout". If T-001 finds that 000 used a different name for the same module
  (e.g. `global.css` instead of `shell.css`), later tasks use the 000 name.
- Layer rule (ADR 0004): `src/games/**` never imports `src/test-mode/**`; `test-hooks.ts` is imported only by `src/test-mode/install.ts`.

## Phase 1: Setup
- [ ] T-001 Baseline: on `feat/001-circuit-board` (branched from `main` with 000 merged) run `npm ci && npm run check && npm run build &&
  npm run e2e`; list the actual paths of the 000 modules this plan extends (game-module, lifecycle, app-state, seed, rng, GameFrame,
  FrameControls, PauseScreen, SettingsScreen, registry, rehab-test-api, install, shell/global CSS, e2e fixtures, the Vitest config file
  — `vitest.config.ts` or the test block in `vite.config.ts`) in the task report —
  files: none — AC: — (infrastructure) — check: all four commands exit 0
- [ ] T-002 Плата domain types and constants per data-model.md (Cell, ids, ShapeId, Orientation, Mechanic, Band, StepRef, PlataSettings
  with defaults, BoardParams, PlataBoard, PlataTaskState, caps `PARTS_MAX`/`WIRES_MAX`/`OBSTACLES_MAX`, rungs, gap 8, tray gap 16, route bound
  16, waypoint cap 3, `PLATA_GENERATOR_VERSION = 1`) — files: src/games/plata/domain/types.ts — AC: AC-9, AC-13 (types) — check:
  `npm run check` green
- [ ] T-003 Test: Плата dictionary — every key in plan.md "Strings" exists with the exact text (task text «Перетягни деталь або торкнись
  її, потім гнізда», «Як грати і клавіші», notes «Це інше гніздо», «Поверни деталь», «Нова, простіша плата», «Це найпростіша плата. Ось
  нова», gesture note, offer texts, band names, frame title key `frame.title.levelBand`
  «Рівень {level} · {band}», strip names with keys); every note with its longest substitution ≤ 56 characters; no
  word of failure, penalty, loss, timer, score, streak, record, treatment or movement measurement in `plata.*` and the new frame keys —
  files: src/i18n/plata-strings.test.ts — AC: AC-1, AC-4, AC-9, AC-15, AC-17, AC-18, AC-19 — check: `npx vitest run src/i18n` (expected
  FAIL: keys missing)
- [ ] T-004 Implementation: add all Плата and v1.1 frame keys (ease/skip buttons, notes, offer, settings section, announcements, names,
  `frame.title.levelBand`) — files: src/i18n/uk.ts — AC: AC-1, AC-4, AC-9, AC-15, AC-17, AC-19 — check: `npx vitest run src/i18n` PASS;
  `npm run check` green
- [ ] T-005 Test split (plan.md "Test strategy → Quick check vs Judge"): the Vitest config gets two inline projects with `extends: true` —
  `unit` (all `src/**/*.test.{ts,tsx}` except `*.heavy.test.ts`) and `heavy` (only `*.heavy.test.ts`); `package.json` scripts add
  `"test:quick": "vitest run --project unit"`, change `"check"` to `"npm run typecheck && npm run lint && npm run test:quick"`, keep
  `"test": "vitest run"`; no environment variables in scripts (Windows `cmd`); `CLAUDE.md` "Project commands" gets a `test:quick` line
  (file under `ask`: the Lead confirms); `.claude/harness.json` unchanged — files: package.json, vitest.config.ts (or vite.config.ts, the
  file T-001 found), CLAUDE.md — AC: — (infrastructure for AC-13, AC-15 heavy suites) — check: `npm run check` green and its output shows
  only project `unit`; `npm run test` exits 0 and runs every existing test file (count equal to the pre-change `npx vitest run` count);
  `npx vitest list --project heavy` runs without a config error

## Phase 2: Foundational A — additive 000 contract extension (GameModule v1.1, ADR 0012; blocks everything below)
Slice check: `npx vitest run src/domain src/platform` green; the 000 e2e suite stays green (`npm run build && npm run e2e`); the check
module (v1) behaves exactly as before; `__rehabTest.version === 2` in `/?input=sim`.

- [ ] T-010 Test: `assertEaseBoardContract` (contracts/game-module-ext.md "Shared contract test") passes on a compliant double and fails on
  each violating double: raises level; more steps; smaller targets; below bound; narrower tolerance; more similar; hints off; extra
  mechanic; invalid result; movement outside the previous board or disabled; not strictly easier; same board at floor; step-up skips a
  depth or exceeds the normal board — files: src/domain/testing/ease-board-contract.test.ts, src/domain/testing/ease-board-doubles.ts —
  AC: AC-15, AC-13 — check: `npx vitest run src/domain/testing` (expected FAIL: helper missing)
- [ ] T-011 Implementation: `DifficultyProfile`, `GameModuleV11` (incl. the optional `levelBand(challenge): MessageRef` hook of
  contracts/game-module-ext.md v4), `FieldPropsV11` (all members optional, v1 meaning unchanged) and `assertEaseBoardContract` — files:
  src/domain/game-module.ts, src/domain/testing/ease-board-contract.ts — AC: AC-15, AC-9 — check: `npx
  vitest run src/domain/testing` PASS (000 helper tests still green); `npm run check` green
- [ ] T-012 Test: frame eased-board acceptance rules 1–8 and step-up acceptance: each violating double → `floor(level, settings, seed)`
  installed (not the rejected board, not a no-op), log `[rehab] warn ease-rejected <gameId> rule=<n>`, no history, level kept; floor
  itself invalid → current board kept + `[rehab] error ease-floor-invalid`; step-up: depth exactly `d − 1`, comparisons against
  `generate(L+1, seed)`, `d − 1 = 0` equals `generate` — files: src/domain/ease-board.test.ts — AC: AC-15 — check: `npx vitest run
  src/domain/ease-board` (expected FAIL)
- [ ] T-013 Implementation: `acceptEased` and step-up acceptance — files: src/domain/ease-board.ts — AC: AC-15 — check: `npx vitest run
  src/domain/ease-board` PASS; `npm run check` green
- [ ] T-014 Test: lifecycle additions (contracts/game-module-ext.md table): `seedCandidates()` = 16 integers in `0…2^32-1`;
  `NEXT_LEVEL(taskId, seedCandidates)` → step-up via `easeBoard.next` when the completed board was eased, else `generate`, distinct-seed
  rule with a stubbed generator (first distinct candidate; none of the 16 distinct → candidate 0 + `[rehab] warn distinct-seed-exhausted`);
  `RESET_CONFIRMED` with candidates clears the easing depth, keeps history and other games; `SKIP` → same level and depth (`reroll` when
  eased, accepted per contract, else floor), new taskId, no history; `EASE` → `acceptEased`, no history, level same; `REPLACE_INCOMPATIBLE`
  → `ready`, same level and depth, no history; `GAME_SETTINGS_CHANGED` validated by `isSettings`, task untouched; `REPEAT` after completion
  reuses the stored snapshot with a fresh `initialTaskState`; stale taskId/token → same object, no PersistOps; the v1 check module is
  unaffected — files: src/domain/lifecycle.test.ts, src/platform/ids.test.ts — AC: AC-7, AC-14, AC-15, AC-16, AC-17 — check: `npx vitest
  run src/domain/lifecycle src/platform` (expected FAIL)
- [ ] T-015 Implementation: lifecycle events, app-state wiring (`GAME_SETTINGS_CHANGED`, session-only declined-offer set, frame notes
  `eased` / `easedFloor` / `skipped` exposed to the field) and `seedCandidates` — files: src/domain/lifecycle.ts, src/domain/app-state.ts,
  src/platform/seed.ts — AC: AC-7, AC-14, AC-15, AC-16, AC-17 — check: `npx vitest run src/domain src/platform` PASS; `npm run check` green
- [ ] T-016 Implementation: field-slot box measurement (`ResizeObserver` on the field column and the middle scroller → `box` in
  `FieldPropsV11`); one title row (28 px): mode name + level, rendered as `frame.title.levelBand` «Рівень {n} · {band}» when the module
  has `levelBand`, else the level only (v1, check module unchanged); `taskDetails` lines (22 px, no gaps; for Плата the mechanics line
  only) then 8 px then the field slot; progress stays where 000 puts it (header when stacked, end of the sticky title row in two columns)
  — files: src/view/frame/field-box.ts, src/view/frame/GameFrame.tsx, src/view/frame/GameFrame.module.css — AC: AC-18, AC-9 — check:
  `npm run check` green; `npm run build && npx
  playwright test e2e/frame.spec.ts e2e/layout.spec.ts` green (000 regression)
- [ ] T-017 Implementation: «Полегшити» and «Пропустити» (service controls ≥ 44×44) in the active controls group (stacked: footer row 1
  before «Повторити»; two columns: one row each after «Назад» · pause) and on the pause screen, shown only when the module has
  `easeBoard` / `skip`; they dispatch `EASE` / `SKIP` with `seedCandidates` — files: src/view/frame/FrameControls.tsx,
  src/view/frame/PauseScreen.tsx — AC: AC-15 — check: `npm run check` green; `npm run build && npx playwright test e2e/frame.spec.ts
  e2e/layout.spec.ts` green (check module shows neither button)
- [ ] T-018 Implementation: `IncompatibleOffer` (inline region above the field, not modal, never covering «Назад»/pause; «Замінити плату»
  → `REPLACE_INCOMPATIBLE`, «Залишити цю» → session decline) wired into the frame; the settings screen hosts each module's
  `SettingsSection` under the module's name — files: src/view/frame/IncompatibleOffer.tsx, src/view/frame/GameFrame.tsx,
  src/view/screens/SettingsScreen.tsx — AC: AC-17 — check: `npm run check` green; `npm run build && npx playwright test
  e2e/history-settings.spec.ts e2e/frame.spec.ts` green
- [ ] T-019 Implementation: safe-area custom properties `--sai-top/right/bottom/left: env(safe-area-inset-*, 0px)` on `:root`, shell padding
  `max(0.75rem, var(--sai-*))`; e2e helpers: `injectInsets(page, 'iphone-portrait' | 'iphone-landscape' | 'ipad' | 'none')` with the plan's
  device values, `insideViewport(rect, insets)`, pairwise overlap, `scrollState()` (`scrollY`, middle `scrollTop`), CDP touch drag /
  `touchCancel` / two-pointer twist (Chromium) — files: src/view/styles/shell.css, e2e/plata/helpers.ts — AC: AC-18, AC-6, AC-10 (infrastructure)
  — check: `npm run typecheck`; `npm run build && npx playwright test e2e/layout.spec.ts` green (000 regression)
- [ ] T-020 Implementation: `__rehabTest` v2 — `version: 2`, `getState().plata` (null while the Плата frame is not shown), `install.ts`
  imports `src/games/plata/test-hooks.ts`, which exposes the `plata` namespace with every `PlataTestApi` method of
  contracts/rehab-test-api-plata.md reporting `[rehab] test: plata not open` (filled in T-057, T-087, T-114); update the 000 test-mode e2e
  if it asserts `version === 1` — files: src/test-mode/rehab-test-api.ts, src/test-mode/install.ts, src/games/plata/test-hooks.ts — AC:
  AC-20 — check: `npm run check` green; `npm run build && npx playwright test e2e/test-mode.spec.ts e2e/prod-build.spec.ts` green

## Phase 3: Foundational B — Плата pure domain (blocks all scenario phases)
Slice check: `npx vitest run src/games/plata` green; `npm run check` green.

- [ ] T-030 Test: `len`/`fits` for both budgets (portrait 360×304, landscape 432×236), tray flow per row `⌊368/(v+8)⌋` and per column
  `⌊244/(v+8)⌋`, the worked checks of plan.md "Field budgets" (level 1 3×2 cell 104 → board 328×216, portrait 304, landscape 416 / tray
  232; 48/6 4×3 → 264×196, 260, 384; 40/6 5×4 → 292×232, 396, 288); `smallestGrid` by area then wider with the fallback-template
  cell-count rule (contracts/plata-module.md "Fallback template"); portrait height ≤ 304 for every params set with `bh ≤ 236` within the
  caps — files: src/games/plata/domain/geometry.test.ts — AC: AC-9, AC-13, AC-18 — check: `npx vitest run src/games/plata/domain/geometry`
  (expected FAIL)
- [ ] T-031 Implementation: `fits`, `smallestGrid`, tray flow — files: src/games/plata/domain/geometry.ts — AC: AC-9, AC-13 — check: `npx
  vitest run src/games/plata/domain/geometry` PASS; `npm run check` green
- [ ] T-032 [P] Test: 12 shapes (6 families × plain/notched), notched shapes have no rotational symmetry, similarity selection 0 / 1 / 2
  exactly per data-model.md, shapes unique per board, deterministic for a seeded rng — files: src/games/plata/domain/shapes.test.ts —
  AC: AC-9, AC-10 — check: `npx vitest run src/games/plata/domain/shapes` (expected FAIL)
- [ ] T-033 [P] Implementation: shapes and similarity selection — files: src/games/plata/domain/shapes.ts — AC: AC-9, AC-10 — check:
  `npx vitest run src/games/plata/domain/shapes` PASS; `npm run check` green
- [ ] T-034 [P] Test: BFS `route` (neighbour order up, right, down, left; deterministic; only free cells between endpoints; never through
  an obstacle; null when blocked), route length counting, waypoint rules (cap 3; length so far + segment + rest to socket ≤ 16) — files:
  src/games/plata/domain/route.test.ts — AC: AC-11 — check: `npx vitest run src/games/plata/domain/route` (expected FAIL)
- [ ] T-035 [P] Implementation: route and waypoint helpers — files: src/games/plata/domain/route.ts — AC: AC-11 — check: `npx vitest run
  src/games/plata/domain/route` PASS; `npm run check` green
- [ ] T-036 Test: `params.table.test.ts` reproduces the plan's default-48 table exactly (band, parts, similarity, visual, tol, cell,
  rotating, wires, obstacles, order, grid, steps for levels 1…19 and the ceiling ≥ 20); for every bound {40, 44, 48, 52, 56} × levels
  1…500: band mapping 1–5 / 6–11 / 12–20 / ≥ 21, every column monotone, ≤ 1 harder parameter per level, ≤ 1 first-appearing mechanic per
  level, first-appearance levels (6/12/15/17 at 48) equal the previous level in every other parameter, `rotating ≤ parts`, caps,
  `feasible`, sizes never reduced by fit, `visual ≥ bound`; the per-bound facts of plan.md (40: L21 size 40, L22 wires 2 on 4×4, L23
  parts 6 on 5×4; 44; 52; 56); levels > 40 = level 40; level 1 = level-1 make-up (3 parts, similarity 0, 72/16, no mechanics) at every
  bound; hints and gesture never change params (A-4) — files: src/games/plata/domain/params.table.test.ts,
  src/games/plata/domain/params.test.ts — AC: AC-1, AC-9 — check: `npx vitest run src/games/plata/domain/params` (expected FAIL)
- [ ] T-037 Implementation: raw step table, `bandFor`, `mechanicsFor`, `paramsFor` (fit-reduce → suffix minimum → forward smoothing,
  memoised per bound), `feasible` — files: src/games/plata/domain/params.ts — AC: AC-1, AC-9 — check: `npx vitest run
  src/games/plata/domain/params` PASS (table exact; a mismatch stops the task, see rules); `npm run check` green
- [ ] T-038 Test: part actions, table-driven — `plata/select` (select, toggle off, locked part → note `locked`, no change), `plata/place`
  (match + orientation + order → `locked`, `done +1`, selection cleared; wrongSlot > rotate > order priority; non-matching or filled slot
  → parked, still selected, note `wrongSlot`; wrong orientation → note `rotate` + `rotateHow`; out of order → note `order` naming the next
  step; parking N, NE, E, SE, S, SW, W, NW → nearest free cell by BFS → tray spot; other parts unchanged; `slotId null` → tray spot or
  nearest free tray spot, selection cleared), `plata/clear`, `plata/rotate` (only a selected unlocked rotatable part, ±90°); event-id ring
  (repeated `eventId` → the same state object; FIFO 32); ignored action → returns `s` itself; `progress`, `isComplete`, `nextStep` — files:
  src/games/plata/domain/reduce.test.ts — AC: AC-2, AC-3, AC-4, AC-5, AC-10, AC-12 — check: `npx vitest run
  src/games/plata/domain/reduce.test.ts` (expected FAIL)
- [ ] T-039 Implementation: `initialTaskState`, part actions, `parkingCell`, notes, event-id ring, derived `progress`/`isComplete`/
  `nextStep` — files: src/games/plata/domain/reduce.ts — AC: AC-2, AC-3, AC-4, AC-5, AC-10, AC-12 — check: `npx vitest run
  src/games/plata/domain/reduce.test.ts` PASS; `npm run check` green
- [ ] T-040 Test: wire actions — `wire-start` (idle → routing with `[contact]`, note `wireActive`; routing → active again, points kept;
  connected → note `locked`), `wire-point` (append only for a free cell with an existing route within cap and length; else unchanged with
  `noRoute` / `waypointCap` / `tooLong`; non-free cell or no active wire → unchanged, no note), `wire-end` (matching socket in order →
  connected, route = concatenated BFS segments, `done +1`; wrong socket → unchanged + `wrongSlot`; out of order → unchanged + `order`),
  `wire-undo` (drop last waypoint; only contact left → idle, `activeWire null`), `clear` deactivates the active wire keeping its points,
  repeated `eventId` and actions on a connected socket change nothing — files: src/games/plata/domain/reduce.wires.test.ts — AC: AC-5,
  AC-11, AC-12 — check: `npx vitest run src/games/plata/domain/reduce.wires` (expected FAIL)
- [ ] T-041 Implementation: wire actions in the reducer — files: src/games/plata/domain/reduce.ts — AC: AC-5, AC-11, AC-12 — check: `npx
  vitest run src/games/plata/domain` PASS; `npm run check` green
- [ ] T-042 Test: `ease.ladder.test.ts` — for every bound × levels 1…25 × depth 0…4: each `easeOnce` is never harder in any component and
  strictly easier in at least one unless at floor (A-11); mechanic removal order order → obstacles → wires → rotation (wires remove
  obstacles); parts/rotating/wires/similarity/size/tolerance rungs and clamps; hints forced; fit-reduce on eased params; floor (3 parts,
  similarity 0, 72/16, no mechanics, hints forced) reached in ≤ 4 presses from every start; eased params within data-model bounds and
  `feasible`; step-up `easeAt(paramsFor(L+1), d−1)` never harder than `paramsFor(L+1)` and never easier than `easeAt(paramsFor(L+1), d)` —
  files: src/games/plata/domain/ease.ladder.test.ts — AC: AC-15, AC-13 — check: `npx vitest run src/games/plata/domain/ease` (expected
  FAIL)
- [ ] T-043 Implementation: `easeOnce`, `easeAt`, `floorParams` — files: src/games/plata/domain/ease.ts — AC: AC-15 — check: `npx vitest
  run src/games/plata/domain/ease` PASS; `npm run check` green
- [ ] T-044 Test: `validateBoard` accepts a hand-built valid board (one with wires, obstacle, rotation, order) and rejects a mutated copy
  for each invariant 1–10 of data-model.md with a result naming the invariant; `replaySolution` uses only select/place, rotate and
  wire-start/wire-end; a board with a part starting in its slot or a route through an obstacle is rejected — files:
  src/games/plata/domain/validate.test.ts — AC: AC-13, AC-4, AC-11 — check: `npx vitest run src/games/plata/domain/validate` (expected
  FAIL)
- [ ] T-045 Implementation: `validateBoard` and `replaySolution` (independent of the generator) — files: src/games/plata/domain/validate.ts
  — AC: AC-13 — check: `npx vitest run src/games/plata/domain/validate` PASS; `npm run check` green
- [ ] T-046 Test: `generate('plata', level, seed, settings, 1)` deterministic (deep-equal twice), solution first then shuffle (no part
  in a slot, rotatable parts in a wrong orientation), `gen.attempt` recorded, attempt k uses `rng(seed, k)`, no `Math.random`/`Date`;
  forced fallback (attempt budget exhausted) → `fallbackTemplate` board valid with `gen.fallback: true`; `buildFromParams` with eased meta
  keeps the level; 50 seeds at levels 1, 6, 12, 15, 17, 22 and bound 40 level 23 pass `validateBoard` — files:
  src/games/plata/domain/generate.test.ts — AC: AC-13 — check: `npx vitest run src/games/plata/domain/generate` (expected FAIL)
- [ ] T-047 Implementation: generator (≤ 24 attempts) and constructive fallback template — files: src/games/plata/domain/generate.ts,
  src/games/plata/domain/fallback.ts — AC: AC-13 — check: `npx vitest run src/games/plata/domain` PASS; `npm run check` green
- [ ] T-048 Test: guards `isChallenge`, `isTaskState` (every rule of data-model.md against the board), `isSettings` (40…56 step 4;
  defaults 48 / off / on; invalid → rejected) accept every shape produced by `generate` + random reductions and reject corrupted ones;
  `isCompatible` = `visualPx ≥ targetMinPx`; `profile` fields per data-model.md; `arrangementKey` equal for the same board and different for
  different arrangements — files: src/games/plata/domain/guards.test.ts, src/games/plata/domain/distinct.test.ts — AC: AC-8, AC-14,
  AC-17 — check: `npx vitest run src/games/plata/domain/guards src/games/plata/domain/distinct` (expected FAIL)
- [ ] T-049 Implementation: guards, `profile`, `arrangementKey` — files: src/games/plata/domain/guards.ts,
  src/games/plata/domain/profile.ts, src/games/plata/domain/distinct.ts — AC: AC-8, AC-14, AC-17 — check: `npx vitest run src/games/plata`
  PASS; `npm run check` green

## Phase 4: US1 — Assemble a level-1 board by dragging or by tapping (P1) — MVP
Slice check: `npm run build && npx playwright test e2e/plata/level1.spec.ts e2e/plata/drag.spec.ts e2e/plata/tap-keyboard.spec.ts
e2e/plata/errors.spec.ts e2e/plata/cancel.spec.ts e2e/plata/completion.spec.ts` green; in `/?input=sim` the station shows Плата as a
game and a level-1 board can be finished by drag and by taps.

- [ ] T-050 [US1] Test: `computeFieldLayout` for the five field boxes of plan.md (366×443 and 492×900 → portrait; 498×277, 748×664, 1164×796
  → landscape), the other arrangement tried when the first does not fit, scroll fallback outside the five, cells never changed (only
  arrangement); strip adjacent to the tray in both arrangements; `resolvePoint` inside a box, in the gap ≤ 4 px → nearest, > 4 px → null,
  equidistant → row-major, board before tray; tap and drop resolve to the same target at every sampled point — files:
  src/games/plata/domain/geometry.layout.test.ts — AC: AC-3, AC-4, AC-8, AC-18 — check: `npx vitest run
  src/games/plata/domain/geometry.layout` (expected FAIL)
- [ ] T-051 [US1] Implementation: `computeFieldLayout` and `resolvePoint` — files: src/games/plata/domain/geometry.ts — AC: AC-3, AC-4,
  AC-8, AC-18 — check: `npx vitest run src/games/plata/domain/geometry` PASS; `npm run check` green
- [ ] T-052 [P] [US1] Implementation: `PartGlyph` (12 shapes with symbol/letter, notch marker, orientation; not colour alone),
  `MethodPicture` (static inline SVG of drag and tap-then-slot, `role="img"` with the label, no animation), `HowTo` (`<details>` «Як грати
  і клавіші», summary ≥ 44 px, open by default on boards without mechanics, toggle kept for the session, mechanic explanations and key
  legend) — files: src/games/plata/view/PartGlyph.tsx, src/games/plata/view/MethodPicture.tsx, src/games/plata/view/HowTo.tsx — AC:
  AC-1, AC-18 — check: `npm run check` green
- [ ] T-053 [US1] Implementation: `PlataField` with its CSS and `announce.ts` — arrangement from `computeFieldLayout(board, box)`, board
  grid (inline cell px), tray spots, note block (portrait, own two lines, min-height 44 px) / note line (landscape), roving-tabindex grid
  (`role="grid"`/`gridcell` with named `<button>`s), click/Enter/Space → `plata/select` / `plata/place` / `plata/clear` with fresh
  `eventId`s, arrows, Esc; selected part by outline + «вибрано» in its name; lock by ✓ glyph + name; hints as matching outlines when hints
  are on; transitions ≤ 250 ms and none under `data-reduced-motion`; polite live region with clear-then-set — files:
  src/games/plata/view/PlataField.tsx, src/games/plata/view/PlataField.module.css, src/games/plata/view/announce.ts — AC: AC-1, AC-2,
  AC-3, AC-4, AC-18 — check: `npm run check` green
- [ ] T-054 [US1] Implementation: pointer layer per ADR 0011 — gesture map per `pointerId`, 8 px drag threshold (below = tap), drag by CSS
  transform through a ref, capture failure tolerated, exactly one `plata/place` on drop via `resolvePoint`; cancel triggers
  (`pointercancel`, leaving the window, `visibilitychange` hidden, field `disabled` / pause) release the part to its pre-drag position with
  no action; `modality.ts` records the last input modality — files: src/games/plata/view/pointer.ts, src/games/plata/view/modality.ts —
  AC: AC-2, AC-3, AC-6 — check: `npm run check` green
- [ ] T-055 [US1] Test: `plataModule` passes the 000 `assertGeneratorContract` (seeds 200, levels [1, 6, 12, 17, 22], settings samples at
  every bound); `taskText` exact; `levelBand(board)` = `plata.band.<bandFor(level)>` (levels 1, 6, 12, 21 → the four bands);
  `taskDetails` = the mechanics line only (no band in it), naming exactly the board's mechanics (none on level 1); `movementsOf` = `[]`,
  `disabledMovements` = ∅; level-1 board: 3 parts, 3 slots, visual 72 ≥ 44, tol 16, hints on; `minFieldBox` = 360×404 / 492×266 — files:
  src/games/plata/module.test.ts — AC: AC-1, AC-9 — check: `npx vitest run src/games/plata/module` (expected FAIL)
- [ ] T-056 [US1] Implementation: `module.ts` assembling `GameModuleV11` (generate, validate, reduce, guards, progress, isComplete,
  taskText, taskDetails = mechanics line only, levelBand (band for the frame title row), movementsOf, minFieldBox, distinctFrom, Field = `PlataField`); registry entry
  `plata` gets `module: plataModule` — files: src/games/plata/module.ts, src/games/registry.ts — AC: AC-1, AC-9 — check: `npx vitest run
  src/games/plata/module` PASS; `npm run check` green
- [ ] T-057 [US1] Implementation: `PlataTestApi` part 1 — `getBoard()` (board, state, `rendered` geometry from `getBoundingClientRect`),
  `getSolution`, `generate`, `openLevel` (sim DB only), `setSettings` (dispatches `GAME_SETTINGS_CHANGED`), `select`, `place`, `clear`,
  `tapCell`, `drag` (synthetic pointer events, `cancel` causes), `solveStep`, `solve`; `getState().plata` fields — files:
  src/games/plata/test-hooks.ts, src/test-mode/rehab-test-api.ts — AC: AC-20 — check: `npm run check` green; dev `/?input=sim`, open
  Плата → `__rehabTest.plata.getBoard() !== null`
- [ ] T-058 [US1] e2e `level1.spec.ts`: station shows Плата without «Ремонтується»; entering opens the frame (not the repair screen); task
  text exact; «Як грати і клавіші» open on level 1; picture `role=img` with label, `getAnimations().length === 0`, visible after
  `scrollIntoView` (in the initial view at 768×1024 and larger); 3 parts + 3 slots; every rendered target ≥ 44×44; hints visible — files:
  e2e/plata/level1.spec.ts — AC: AC-1 — check: `npm run build && npx playwright test e2e/plata/level1.spec.ts` PASS (fix in T-052/T-053/T-056
  files)
- [ ] T-059 [US1] e2e `drag.spec.ts`: mouse drag onto the matching slot → locked, ✓ glyph + «встановлено» in the name, progress text +1,
  live region «… встановлено. 1 з 3»; CDP touch drag (Chromium); with `reducedMotion: 'reduce'` no running animations during lock, tray
  return and parking (`document.getAnimations()`), state instant — files: e2e/plata/drag.spec.ts — AC: AC-2 — check: `npm run build &&
  npx playwright test e2e/plata/drag.spec.ts` PASS (fix in PlataField/pointer)
- [ ] T-060 [US1] e2e `tap-keyboard.spec.ts`: tap part → selected (outline + «вибрано»), tap slot → same outcome as drag; tap the
  selected part again / another part / an empty field area → selection change only; tap 3 px into the gap next to a slot → that slot;
  slot tap area ⊇ tolerance area (rendered `hit` rect); only click/pointerup listeners (no long-press/double-tap); Enter/Space keyboard
  path; WebKit-touch project taps only — files: e2e/plata/tap-keyboard.spec.ts — AC: AC-3 — check: `npm run build && npx playwright test
  e2e/plata/tap-keyboard.spec.ts` PASS (fix in PlataField/pointer)
- [ ] T-061 [US1] e2e `errors.spec.ts`: by drag and by tap — wrong slot → parked next to it, selected, «Це інше гніздо», other parts and
  progress unchanged; drop far from every slot or outside the board → tray spot, no progress; no failure/penalty/loss text — files:
  e2e/plata/errors.spec.ts — AC: AC-4 — check: `npm run build && npx playwright test e2e/plata/errors.spec.ts` PASS
- [ ] T-062 [US1] e2e `cancel.spec.ts` (parts): CDP touch drag + `touchCancel` → part at its pre-drag position, unlocked, progress same;
  mouse drag leaving the viewport; emulated `visibilitychange` hidden mid-drag; pause mid-drag (`drag(..., { cancel: 'pause' })`) —
  files: e2e/plata/cancel.spec.ts — AC: AC-6 — check: `npm run build && npx playwright test e2e/plata/cancel.spec.ts` PASS (fix in pointer.ts)
- [ ] T-063 [US1] e2e `completion.spec.ts` (part 1): `place(p, s, 'e1')` ×3 and clicks on a locked part → progress unchanged after the
  first; `solve()` then the final `place` re-delivered with the same eventId → `historyCount` +1 exactly; «Наступний рівень» ×5 rapid →
  level +1, new seed — files: e2e/plata/completion.spec.ts — AC: AC-5, AC-7 — check: `npm run build && npx playwright test
  e2e/plata/completion.spec.ts` PASS

## Phase 5: US4 — Fresh, valid, reproducible boards (P1)
Slice check: `npx vitest run src/games/plata` (both projects) green including the heavy property and exhaustive suites; `npm run check`
green (smoke twins); `npm run build && npx playwright test
e2e/plata/completion.spec.ts` green.

- [ ] T-070 [US4] Test (property, AC-13): shared generator checkers in `testing/board-checks.ts` (validate, determinism, ≤ 50 ms per
  call, fallback rate < 10 % per case, mechanics(level) \ mechanics(level−1) ≤ 1, every wire connectable with two taps (SC-6),
  consecutive-seed `arrangementKey` differs); heavy suite: seeds `hash32(i)`, i < 1000, × levels {1, 2, 5, 6, 11, 12, 14, 15, 16, 17, 20,
  21, 22, 23, 50, 1000, 1 000 000} × bounds {40, 48, 56}, plus {hints, gesture} ∈ {on, off}² at 48 (board identical across them),
  fallback rate reported, 10 000 consecutive-seed pairs, asserting its own case count (≥ 1000 seeds per case); smoke twin: the same
  checkers, levels and bounds with seeds i < 20 — files: src/games/plata/domain/testing/board-checks.ts,
  src/games/plata/domain/generator.property.heavy.test.ts, src/games/plata/domain/generator.property.test.ts — AC: AC-13, AC-9, AC-11,
  AC-14 — check: `npx vitest run --project heavy src/games/plata/domain/generator.property` PASS and `npx vitest run --project unit
  src/games/plata/domain/generator.property` PASS (on failure fix in generate.ts/fallback.ts within this task; a params mismatch stops it)
- [ ] T-071 [US4] Test (property): checker in `board-checks.ts` for random action sequences incl. duplicate eventIds on boards of every
  band → progress = locked + connected, never complete with an empty or wrong slot, state passes `isTaskState` after every step; heavy
  suite 1000 seeds × 200 actions (asserts its case count), smoke twin 20 seeds × 200 actions — files:
  src/games/plata/domain/testing/board-checks.ts, src/games/plata/domain/reducer.property.heavy.test.ts,
  src/games/plata/domain/reducer.property.test.ts — AC: AC-4, AC-5, AC-13 — check: `npx vitest run --project heavy
  src/games/plata/domain/reducer.property` PASS and `npx vitest run --project unit src/games/plata/domain/reducer.property` PASS (fix in
  reduce.ts within this task)
- [ ] T-072 [US4] Test (exhaustive): `fallbackTemplate` valid for every reachable `BoardParams` — heavy suite: all bounds × levels up to
  each bound's ceiling × ease depths 0…4 × step-up depths (finite set enumerated by the test; asserts the enumerated set size > 0 per
  bound); smoke twin: the same enumeration at bound 48 only — files: src/games/plata/domain/fallback.exhaustive.heavy.test.ts,
  src/games/plata/domain/fallback.exhaustive.test.ts — AC: AC-13, AC-15 — check: `npx vitest run --project heavy
  src/games/plata/domain/fallback.exhaustive` PASS and `npx vitest run --project unit src/games/plata/domain/fallback.exhaustive` PASS
  (fix in fallback.ts within this task)
- [ ] T-073 [US4] e2e `completion.spec.ts` (part 2): complete → «Наступний рівень» → `arrangementKey` differs and the new board passes
  validation (via `__rehabTest.plata.generate` deep-equal to `getBoard().board` for its level/seed); «Повторити» after completion →
  identical board, fresh state — files: e2e/plata/completion.spec.ts — AC: AC-14, AC-13 — check: `npm run build && npx playwright test
  e2e/plata/completion.spec.ts` PASS

## Phase 6: US3 — Harder boards without physical load (P2)
Placed before the remaining P1 scenarios because the US2 (level 17), US5 (level 22) and US7 (levels 6, 17, 23) e2e checks need boards with
mechanics rendered and playable.
Slice check: `npm run build && npx playwright test e2e/plata/progression.spec.ts e2e/plata/rotation.spec.ts e2e/plata/wires.spec.ts
e2e/plata/order.spec.ts e2e/plata/cancel.spec.ts` green.

- [ ] T-080 [P] [US3] Test: `wireDrawing` — lane offsets −4 px (А) / +4 px (Б) where both wires use a cell, a 6 px hop where Б crosses А,
  stroke 4 px, А solid / Б dashed — files: src/games/plata/domain/wire-draw.test.ts — AC: AC-11 — check: `npx vitest run
  src/games/plata/domain/wire-draw` (expected FAIL)
- [ ] T-081 [P] [US3] Implementation: `wireDrawing` — files: src/games/plata/domain/wire-draw.ts — AC: AC-11 — check: `npx vitest run
  src/games/plata/domain/wire-draw` PASS; `npm run check` green
- [ ] T-082 [US3] Test: key map — rotate ccw = `code KeyQ` or `key` ∈ {q, Q, й, Й}; cw = `code KeyE` or `key` ∈ {e, E, у, У} (also with
  empty `code`); Backspace = undo; Escape = clear; Enter/Space = activate; last modality keyboard vs pointer — files:
  src/games/plata/view/modality.test.ts — AC: AC-10, AC-11, AC-18 — check: `npx vitest run src/games/plata/view/modality` (expected FAIL)
- [ ] T-083 [US3] Implementation: key map in `modality.ts`, used by `PlataField` — files: src/games/plata/view/modality.ts,
  src/games/plata/view/PlataField.tsx — AC: AC-10, AC-11, AC-18 — check: `npx vitest run src/games/plata/view` PASS; `npm run check` green
- [ ] T-084 [US3] Implementation: `ControlStrip` — ↺ ↻ when the board has rotation, ↶ when it has wires; each ≥ 44×44 with glyph + key cap
  («Q», «E», «⌫») and the accessible names of plan.md "Strings"; `aria-disabled` + reason when the selection is not rotatable; dispatches
  `plata/rotate` / `plata/wire-undo`; placed as a sibling of the tray (below in portrait, right in landscape) — files:
  src/games/plata/view/ControlStrip.tsx, src/games/plata/view/PlataField.tsx, src/games/plata/view/PlataField.module.css — AC: AC-10,
  AC-11, AC-18 — check: `npm run check` green
- [ ] T-085 [US3] Implementation: contacts, sockets, obstacles and free cells as named cell buttons; letters «А»/«Б» on contact and
  socket; contact tap → `wire-start`, free cell → `wire-point`, socket → `wire-end`; `WireLayer` from `wireDrawing` with numbered waypoint
  dots; order badges as numbers in visible text and names, next step marked with «далі» + ring; required-orientation marker in the hint
  when hints are on — files: src/games/plata/view/WireLayer.tsx, src/games/plata/view/PlataField.tsx, src/games/plata/view/PartGlyph.tsx —
  AC: AC-10, AC-11, AC-12 — check: `npm run check` green
- [ ] T-086 [US3] Implementation: wire drag from a contact (drop on a socket → `wire-end`; cancel → wire stays at its last confirmed
  point); two-pointer rotate gesture (±45° cumulative twist = one step) only when `settings.rotateGesture` is on — files:
  src/games/plata/view/pointer.ts — AC: AC-6, AC-10, AC-11 — check: `npm run check` green
- [ ] T-087 [US3] Implementation: `PlataTestApi` part 2 — `rotate`, `wireStart`, `wirePoint`, `wireEnd`, `wireUndo`, `drag` of a wire,
  `solveStep`/`solve` covering rotation and wires; `rendered` strip, rotate buttons, wires (`strokePx`, `dashed`, `hops`) — files:
  src/games/plata/test-hooks.ts — AC: AC-20 — check: `npm run check` green
- [ ] T-088 [US3] e2e `progression.spec.ts`: `openLevel` 1, 5, 6, 12, 15, 17, 21, 1000 → title row «Рівень {n} · {band}» with the band of that level, mechanics line names exactly
  the board's mechanics, every rendered target and hit area ≥ bound, caps held; levels 5→6, 11→12, 14→15, 16→17 → exactly one new
  mechanic, named in the mechanics line — files: e2e/plata/progression.spec.ts — AC: AC-9 — check: `npm run build && npx playwright test
  e2e/plata/progression.spec.ts` PASS
- [ ] T-089 [US3] e2e `rotation.spec.ts` (level 6): hint shows the orientation marker; rotate buttons ≥ 44×44 with key caps; Q/E keys and
  Й/У (`key` only, empty `code`); rotate after a drag release and after parking; placing in a wrong orientation → «Поверни деталь» + button
  and key hint; gesture off by default (CDP two-pointer twist does nothing), on via `setSettings` → rotates — files:
  e2e/plata/rotation.spec.ts — AC: AC-10 — check: `npm run build && npx playwright test e2e/plata/rotation.spec.ts` PASS
- [ ] T-090 [US3] e2e `wires.spec.ts`: level 15 — wire by two taps, by drag, with waypoints + undo (button and Backspace), pause/resume
  mid-route keeps points, stray taps (empty area, obstacle, unreachable cell) leave the route unchanged, wrong socket → «Це інше гніздо»,
  route avoids the obstacle and ≤ 16 cells, targets ≥ bound, stroke ≥ 3 px, letters on contact and socket; level 22 at bound 40 with
  crossing wires → hop present — files: e2e/plata/wires.spec.ts — AC: AC-11 — check: `npm run build && npx playwright test
  e2e/plata/wires.spec.ts` PASS
- [ ] T-091 [US3] e2e `order.spec.ts` (level 17): order badges as numbers in names and visible text; next step marked with «далі»; a
  non-next part → parked with a note naming the next step; a non-next wire → unchanged with the note; progress only in order — files:
  e2e/plata/order.spec.ts — AC: AC-12 — check: `npm run build && npx playwright test e2e/plata/order.spec.ts` PASS
- [ ] T-092 [US3] e2e `cancel.spec.ts` (wires): wire drag cancelled by `touchCancel` (Chromium CDP) and by pause → route at its last
  confirmed point (contact or waypoint), no progress — files: e2e/plata/cancel.spec.ts — AC: AC-6 — check: `npm run build && npx
  playwright test e2e/plata/cancel.spec.ts` PASS

## Phase 7: US2 — The board survives rotation, resizing and reload (P1)
Slice check: `npm run build && npx playwright test e2e/plata/persistence.spec.ts` green.

- [ ] T-100 [US2] Test: persistence round-trip through the 000 repository on the memory store — an `ActiveTask` with a level-17 board and
  a state with one locked part, one parked part, one rotated part and a wire routing with one waypoint → save → load → guards accept →
  deep-equal; reducing after restore continues the route — files: src/games/plata/domain/guards.test.ts — AC: AC-8 — check: `npx vitest
  run src/games/plata/domain/guards` PASS (fix in guards.ts within this task)
- [ ] T-101 [US2] e2e `persistence.spec.ts`: level 17 — lock one part, park one, rotate one, start a wire with 1 waypoint → resize 390×844
  ↔ 844×390, then 768×1024, 1024×768, 1440×900, then reload → `getBoard()` board and state deep-equal, same seed, level and eased depth,
  no new board; reload mid-drag → part at its pre-drag position, not locked — files: e2e/plata/persistence.spec.ts — AC: AC-8 — check:
  `npm run build && npx playwright test e2e/plata/persistence.spec.ts` PASS (fix in PlataField/pointer)

## Phase 8: US5 — Return to comfort: ease, skip, restart (P1)
Slice check: `npm run build && npx playwright test e2e/plata/ease-skip-reset.spec.ts` green; `npx vitest run src/games/plata` green.

- [ ] T-110 [US5] Test: heavy suite `assertEaseBoardContract(plataModule, { settingsSamples: every bound × hints/gesture, seeds: 200,
  levels: [1, 3, 6, 12, 15, 17, 21, 22, 50], presses: 6 })` incl. step-up from every depth (asserts its case count); smoke twin in
  `module.ease.test.ts`: the same call with seeds 10, plus `skip`/`reroll` keep level and depth; floor press → new seed floor board,
  `easedFloor`; lifecycle with `plataModule`: reset at level 1 → different arrangement, depth cleared, other games and history unchanged
  — files: src/games/plata/module.ease-contract.heavy.test.ts, src/games/plata/module.ease.test.ts — AC: AC-15, AC-16 — check: `npx
  vitest run --project unit src/games/plata/module.ease` and `npx vitest run --project heavy src/games/plata/module.ease-contract`
  (expected FAIL: `easeBoard` missing)
- [ ] T-111 [US5] Implementation: `easeBoard` members (`profile`, `lowerBoundPx`, `apply`, `floor`, `next`, `reroll`) and `skip` in the
  module — files: src/games/plata/module.ts — AC: AC-15, AC-16 — check: `npx vitest run src/games/plata` (both projects) PASS; `npm run
  check` green
- [ ] T-112 [US5] Test (property): extend the generator checkers and both suites with eased boards at depths 1…4 and stepped-up boards
  for the same levels/bounds (validate, determinism, time, invariant 10 derivation); heavy at ≥ 1000 seeds, smoke twin at 20 — files:
  src/games/plata/domain/testing/board-checks.ts, src/games/plata/domain/generator.property.heavy.test.ts,
  src/games/plata/domain/generator.property.test.ts — AC: AC-13, AC-15 — check: `npx vitest run --project heavy
  src/games/plata/domain/generator.property` PASS and `npx vitest run --project unit src/games/plata/domain/generator.property` PASS (fix
  in ease.ts/generate.ts within this task)
- [ ] T-113 [US5] Implementation: frame notes `eased` / `easedFloor` / `skipped` shown in the Плата note area and announced; «Як грати»
  open by default on floor boards — files: src/games/plata/view/PlataField.tsx, src/games/plata/view/HowTo.tsx — AC: AC-15 — check: `npm
  run check` green
- [ ] T-114 [US5] Implementation: `PlataTestApi` part 3 — `ease`, `skip` (click the frame buttons), `lastEaseCheck`; `getState().plata.eased`
  and `fallback` — files: src/games/plata/test-hooks.ts, src/test-mode/rehab-test-api.ts — AC: AC-20, AC-15 — check: `npm run check` green
- [ ] T-115 [US5] e2e `ease-skip-reset.spec.ts`: bound 40, level 22 → «Полегшити» until the floor and once more (notes «Нова, простіша
  плата» / floor note, depth 1…4, floor make-up, new seed, `lastEaseCheck().accepted`), then «Пропустити» (same level, same depth, new
  board, no history); complete the floor board → next level at depth 3, complete → depth 2; `historyCount`, level and station repair text
  never lowered by easing/skip; «Почати з першого рівня» confirm → Плата level 1, new seed, different arrangement, depth cleared, other
  games and history unchanged — files: e2e/plata/ease-skip-reset.spec.ts — AC: AC-15, AC-16 — check: `npm run build && npx playwright
  test e2e/plata/ease-skip-reset.spec.ts` PASS

## Phase 9: US7 — Accessible, honest, checkable board (P1)
Slice check: `npm run build && npx playwright test e2e/plata/layout.spec.ts e2e/plata/focus-announce.spec.ts e2e/plata/a11y.spec.ts
e2e/plata/honesty.spec.ts e2e/plata/test-mode.spec.ts` green in all projects.

- [ ] T-120 [US7] Test: `focusTargetAfter` table — parking → the moved part; lock / tray return / wire connected → next step (ordered:
  next expected step's part or contact; else next unplaced part in tray order, wrapping; else first unconnected wire's contact); waypoint
  → same cell; nothing left → null (frame completion focus) — files: src/games/plata/domain/focus.test.ts — AC: AC-18 — check: `npx
  vitest run src/games/plata/domain/focus` (expected FAIL)
- [ ] T-121 [US7] Implementation: `focusTargetAfter` and its use in `PlataField` (only after keyboard input, `focus({ preventScroll: true
  })`, then `scrollIntoView({ block: 'nearest' })` only if not fully visible) — files: src/games/plata/domain/focus.ts,
  src/games/plata/view/PlataField.tsx — AC: AC-18 — check: `npx vitest run src/games/plata` PASS; `npm run check` green
- [ ] T-122 [US7] Test e2e `layout.spec.ts`: at each of the five viewports with insets injected, sim mode: level 1, 6, 17 at 48 and level
  23 at 40, `scrollY === 0` and middle `scrollTop === 0`: field, every part, slot, contact, socket, both rotate buttons, the progress text
  and the note block fully inside the viewport minus insets at the same time; field box ≥ `minFieldBox` at 390×844 and 844×390; 000
  pinned metrics (header 60, footer ≤ 112, control column 240); each note (longest substitution, triggered via the test API) ≤ 22 px at
  844×390 and ≤ 44 px at 390×844; no overlap with frame service controls (pairwise rects); strip right of the tray at 844×390, 1024×768,
  1440×900, stacked at 390×844 and 768×1024 (`getState().plata.arrangement`); at 200 % text: tray scrolled into view → both rotate buttons
  in view, strip ≤ 16 px from the tray, progress in view; screenshots per viewport — files: e2e/plata/layout.spec.ts — AC: AC-18 — check:
  `npm run build && npx playwright test e2e/plata/layout.spec.ts` (expected FAIL listing offending elements; if green, record the output
  and T-123 is confirmation-only)
- [ ] T-123 [US7] Implementation: layout fixes until T-122 is green — compact chrome only within the 000 pinned metrics, never shrink
  targets; if the field box cannot reach `minFieldBox`, stop and report (plan revision, risk table) — files:
  src/games/plata/view/PlataField.module.css, src/view/frame/GameFrame.module.css, src/view/styles/shell.css — AC: AC-18 — check: `npm run
  build && npx playwright test e2e/plata/layout.spec.ts` PASS; `npm run check` green
- [ ] T-124 [US7] e2e `focus-announce.spec.ts`: focus after parking / lock / tray return / wire connect per the focus rules after keyboard
  input; not moved after pointer input; `scrollY` unchanged; live region texts for selection, lock, connection and notes; a repeated
  identical note announced twice (`lastAnnouncement` sequence) — files: e2e/plata/focus-announce.spec.ts — AC: AC-18, AC-2 — check: `npm
  run build && npx playwright test e2e/plata/focus-announce.spec.ts` PASS (fix in PlataField/announce)
- [ ] T-125 [US7] e2e `a11y.spec.ts`: keyboard-only completion of a level-1 board and of a rotation + wire board (level 12); visible
  focus indicator on each target type (part, slot, contact, socket, free cell); key caps on strip buttons and the full key legend in «Як
  грати і клавіші»; every game target has an accessible name; parts and slots distinguishable by shape and symbol (not colour alone);
  axe 0 violations on level 1, 6, 17 at 390×844 and 1440×900 — files: e2e/plata/a11y.spec.ts — AC: AC-18, AC-2, AC-3 — check: `npm run
  build && npx playwright test e2e/plata/a11y.spec.ts` PASS (fix in PlataField/ControlStrip/PlataField.module.css)
- [ ] T-126 [P] [US7] e2e `honesty.spec.ts`: during and after a board (level 1 and 17) the rendered text has no time pattern (`\d+:\d\d`,
  «сек», «хв»), no «очк», «%», «рекорд», «серія», «програв», no countdown elements, no treatment/measurement claim — files:
  e2e/plata/honesty.spec.ts — AC: AC-19 — check: `npm run build && npx playwright test e2e/plata/honesty.spec.ts` PASS
- [ ] T-127 [P] [US7] e2e `test-mode.spec.ts`: in dev sim every `PlataTestApi` method works and `getBoard()` exposes level, band, seed,
  generator version, eased depth, layout, orientations, contacts, sockets, obstacles, order, target and hit sizes, solution; prod preview
  with `?input=sim` and dev without it → `window.__rehabTest === undefined` — files: e2e/plata/test-mode.spec.ts — AC: AC-20 — check: `npm
  run build && npx playwright test e2e/plata/test-mode.spec.ts` PASS

## Phase 10: US6 — Плата settings (P2)
Slice check: `npm run build && npx playwright test e2e/plata/settings.spec.ts` green.

- [ ] T-130 [US6] Test: with `plataModule`: new boards after `GAME_SETTINGS_CHANGED` respect the bound (`visualPx ≥ targetMinPx`),
  hints/gesture do not change the board; `isCompatible` false for a 48-px board at bound 56; `REPLACE_INCOMPATIBLE` → compatible board,
  same level and depth, history unchanged — files: src/games/plata/module.settings.test.ts — AC: AC-17 — check: `npx vitest run
  src/games/plata/module.settings` (expected FAIL)
- [ ] T-131 [US6] Implementation: `PlataSettingsSection` (lower-bound stepper «−»/«+» ≥ 44×44 with value text and a live sample square,
  stops at 40 and 56; gesture switch off by default with the neutral note only when on; hints switch on by default) and module
  `SettingsSection` / `isCompatible` / `isSettings` — files: src/games/plata/view/PlataSettingsSection.tsx, src/games/plata/module.ts —
  AC: AC-17 — check: `npx vitest run src/games/plata` PASS; `npm run check` green
- [ ] T-132 [US6] e2e `settings.spec.ts`: settings show the three Плата controls with values; stepper stops at 40/56; gesture note only
  when on; `openLevel(10)` at bound 48 (a board with `visualPx` 48; lower levels have 56–72 px and stay compatible), assert
  `visualPx === 48`, raise the bound to 56 via `setSettings({ targetMinPx: 56 })` → offer in Плата (not a silent
  change), «Залишити цю» keeps the board, «Замінити плату» → new compatible board, `historyCount` same; new boards respect the bound —
  files: e2e/plata/settings.spec.ts — AC: AC-17 — check: `npm run build && npx playwright test e2e/plata/settings.spec.ts` PASS

## Phase 11: Polish
- [ ] T-140 Harden: grep finds no `Math.random`, `Date`, `performance.now` in `src/games/plata/domain/` (outside tests), no `alert(`,
  `confirm(`, `prompt(` in `src/`, no import of `src/test-mode` from `src/games/` other than via `install.ts`; `git diff main --
  package.json package-lock.json` shows no new dependency; no IndexedDB schema version change — files: none — AC: AC-13, AC-20 — check: grep
  commands return no matches; `npm run check` green
- [ ] T-141 Final: run the full Judge suite exactly as `.claude/harness.json` defines it (`judge.setup`, then every `judge.commands` entry:
  typecheck, lint, `npm run test` = both Vitest projects `unit` + `heavy` incl. the property, exhaustive and ease-contract heavy suites,
  build, e2e in all projects); paste outputs and the per-case fallback rates
  and the slowest generation time in the task report — files: none — AC: AC-1 … AC-20 — check: every command exits 0

## AC coverage
Test tasks first; implementation tasks after the `/`.

| AC | Tasks |
|---|---|
| AC-1 | T-003, T-036, T-055, T-058 / T-004, T-037, T-052, T-053, T-056 |
| AC-2 | T-038, T-059, T-124, T-125 / T-039, T-053, T-054 |
| AC-3 | T-038, T-050, T-060, T-125 / T-039, T-051, T-053, T-054 |
| AC-4 | T-003, T-038, T-044, T-050, T-061, T-071 / T-004, T-039, T-045, T-051, T-053 |
| AC-5 | T-038, T-040, T-063, T-071 / T-039, T-041 |
| AC-6 | T-062, T-092 / T-054, T-086 |
| AC-7 | T-014, T-063 / T-015 |
| AC-8 | T-048, T-050, T-100, T-101 / T-049, T-051 |
| AC-9 | T-003, T-030, T-032, T-036, T-055, T-070, T-088 / T-004, T-011, T-016, T-031, T-033, T-037, T-056 |
| AC-10 | T-032, T-038, T-082, T-089 / T-033, T-039, T-083, T-084, T-085, T-086 |
| AC-11 | T-034, T-040, T-044, T-070, T-080, T-082, T-090 / T-035, T-041, T-081, T-083, T-084, T-085, T-086 |
| AC-12 | T-038, T-040, T-091 / T-039, T-041, T-085 |
| AC-13 | T-010, T-030, T-042, T-044, T-046, T-070, T-071, T-072, T-073, T-112, T-140 / T-031, T-045, T-047 |
| AC-14 | T-014, T-048, T-070, T-073 / T-015, T-049, T-056 |
| AC-15 | T-003, T-010, T-012, T-014, T-042, T-072, T-110, T-112, T-115 / T-011, T-013, T-015, T-017, T-043, T-111, T-113, T-114 |
| AC-16 | T-014, T-110, T-115 / T-015, T-111 |
| AC-17 | T-003, T-014, T-048, T-130, T-132 / T-004, T-015, T-018, T-049, T-131 |
| AC-18 | T-003, T-030, T-050, T-082, T-120, T-122, T-124, T-125 / T-016, T-019, T-051, T-052, T-053, T-083, T-084, T-121, T-123 |
| AC-19 | T-003, T-126 / T-004 |
| AC-20 | T-127 / T-020, T-057, T-087, T-114 |

Uncovered ACs: none. Every AC has at least one test task; T-141 runs the whole suite (both Vitest projects) on the final commit. T-005
(test split) is infrastructure with no AC of its own; it carries the heavy suites of T-070, T-071, T-072, T-110 and T-112 (AC-13, AC-15). MANUAL items (plan.md "Owner
MANUAL checklist": iPhone touch drag, system gesture mid-drag, two-finger gesture, real rotation, safe-area clearance, Safari reopen)
are for the owner at the result gate, not tasks.

## Dependencies
- T-001 blocks everything. T-005 (test split) needs the Vitest config path from T-001 and blocks every `*.heavy.test.ts` task
  (T-070, T-071, T-072, T-110, T-112). Phase 2 (000 contract extension) blocks Phase 3 onwards; inside it T-011 → T-013 → T-015 (types, then
  acceptance, then lifecycle) and T-015 → T-016 … T-020 (frame consumes the new events and fields).
- Phase 3 (pure domain) blocks all scenario phases. Order inside: T-031 → T-037 (params need `fits`/`smallestGrid`) → T-039/T-041
  (reducer) → T-043 (ease, needed by validator invariant 10) → T-045 (validator replays through the reducer) → T-047 (generator calls the
  validator) → T-049. `[P]` group A: T-032/T-033 and T-034/T-035 are independent of each other and of T-030/T-031.
- Phase 4 (US1) → every later phase: the module, field, pointer layer and test API part 1 are used by all e2e. T-052 `[P]` with T-050/T-051.
- Phase 5 (US4) needs only Phases 3–4. Phase 6 (US3) comes before US2/US5/US7 (P1) because their e2e boards have mechanics (deviation
  from strict P1-before-P2, as in 000). T-080/T-081 `[P]` with T-082/T-083.
- Phase 7 (US2) needs Phase 6 (level-17 board with a wire). Phase 8 (US5) needs Phase 6 (level 22) and T-017. Phase 9 (US7) needs
  Phases 6–8 (layout at levels 6/17/23; ease buttons in the footer measured in the 000 metrics). T-126 and T-127 `[P]` with each other.
- Phase 10 (US6) needs T-018 (settings host, offer). Polish goes last; T-141 needs everything committed.
