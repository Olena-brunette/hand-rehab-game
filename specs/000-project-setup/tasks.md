---
feature: 000-project-setup
plan_version: 3
---

# Tasks: Project skeleton — station shell, common game frame, local saving, test mode, quality checks

Format: `- [ ] T-NNN [P?] [USn?] <action> — files: … — AC: … — check: …`
`[P]` = could run in parallel (different files, no dependency on unfinished tasks). This is for information only: the run has one
writer and tasks are executed in order.

Execution rules for this feature:
- **A test task and its implementation task form a pair (T-0x0 → T-0x1) and are one commit.** The test task's check is "FAIL for the
  right reason" (missing export or a failing assertion that names the AC, not a syntax or config error). The implementation task's check
  is green, and so is `npm run check`. A unit-test pair must be done in **one implementer session**: the Stop hook runs `npm run check`
  and will not end a turn while it is red. A red e2e test task does not affect `npm run check`, but it is still committed together with
  its implementation.
- Quick check = `npm run check` (typecheck + lint + unit). After every pair and every standalone task it must be green.
- e2e checks need a production build because Playwright `webServer` also starts `vite preview`. Every e2e check is therefore written as
  `npm run build && npx playwright test <spec>`.
- Test names start with the AC id (`AC-4: …`), per `.claude/rules/stack.md`.
- All user-visible text comes from `src/i18n/uk.ts` via `t()` (AC-1). New keys are added in the task that needs them.

## Phase 1: Setup
- [x] T-001 Scaffold the project per ADR 0002–0005 and research.md, then wire the harness. (1) `package.json` with the exact pinned
  versions and the exact scripts from plan "Harness commands", plus `package-lock.json` from `npm install`. (2) `.nvmrc` (Node 24).
  (3) `tsconfig.json`, `tsconfig.app.json` (src, strict) and `tsconfig.node.json`, which must include `e2e/**` and `*.config.ts`.
  (4) `vite.config.ts` (port 5173, strictPort, React plugin), the Vitest config (node env, fake-indexeddb setup, temporary
  `passWithNoTests: true`, removed in T-120) and `playwright.config.ts` (projects chromium, webkit, webkit-touch = iPhone 13 390×844;
  webServer dev on 5180 and preview on 4180, `reuseExistingServer: false`). (5) `eslint.config.js` (ADR 0004: layer
  `no-restricted-imports`, no JSX literal text, ban `crypto.randomUUID`, `alert/confirm/prompt`, `screen.orientation.lock`,
  `requestFullscreen`) and `.prettierrc.json`. (6) `.prettierignore` excluding `specs/`, `docs/`, `.claude/`, `*.md`. (7) `index.html`
  (`lang="uk"`, `viewport-fit=cover`, zoom not disabled). (8) Minimal `src/main.tsx` that mounts an empty root. (9) `.gitignore`
  additions (`dist/`, `test-results/`, `playwright-report/`). (10) `.claude/harness.json`: set `verify.command`, `judge.setup`,
  `judge.commands`, `devServer.command` and `devServer.url` exactly as in plan "Harness commands". (11) "Project commands" section in
  `CLAUDE.md` (dev, build, preview, typecheck, lint, format, test, e2e, check; dev URL and `?input=sim`). (12)
  `.claude/rules/stack.md` with `paths:` `src/**`, `e2e/**`, `*.config.*`, covering layer import rules, no JSX literals (use `t()`),
  `[rehab]` logging, no `alert/confirm/prompt`, CSS in rem + tokens, service controls ≥ 44×44, `crypto.getRandomValues` for ids, unit
  tests next to code, e2e in `e2e/`, AC-N test naming. The orchestrator confirms the edits to harness.json and CLAUDE.md, which are
  under `ask`. — files: package.json, package-lock.json, .nvmrc, tsconfig*.json, vite.config.ts, vitest.config.ts,
  playwright.config.ts, eslint.config.js, .prettierrc.json, .prettierignore, index.html, src/main.tsx, .gitignore,
  .claude/harness.json, CLAUDE.md, .claude/rules/stack.md — AC: AC-15, AC-1 (lint rule) — check: `npm ci && npm run check && npm run
  build` all exit 0 on the empty skeleton; `npx playwright test --list` exits 0 (no tests yet is acceptable)

## Phase 2: Foundational (blocks all scenarios)
Slice check: `npm run dev`. Opening `http://localhost:5173/?input=sim` shows the station heading «Космічна майстерня»;
`__rehabTest.getState().screen.name === 'station'`; `npm run check` is green.

- [x] T-010 Test: dictionary values are non-empty and contain no `TODO`, `lorem`, `{{`, `undefined` or Latin-only words; `t()` resolves
  params; an unknown key is a type error — files: src/i18n/uk.test.ts — AC: AC-1 — check: `npx vitest run src/i18n` (expected FAIL:
  module missing)
- [x] T-011 Implementation: Ukrainian dictionary with all keys for 000 (station, rooms, room-repair, frame, pause, reminder, dialogs,
  notices, history, settings, test mode, repair text per A-6; the short frame progress label used in the fixed header / title row, e.g.
  «Крок {done} з {total}», with a param-resolution test case in T-010) and the typed `t()` helper — files: src/i18n/uk.ts, src/i18n/t.ts — AC:
  AC-1 — check: `npx vitest run src/i18n` PASS; `npm run check` green
- [x] T-012 [P] Test: the shared contract helpers `assertGeneratorContract` and `assertEaseContract` pass on a compliant test double (two
  movements + ease) and fail on each violating double (disabled movement generated, fallback uses a disabled movement, ease raises the
  level, harder settings, re-enabled movement, larger `total`) — files: src/domain/testing/generator-contract.test.ts,
  src/domain/testing/doubles.ts — AC: AC-4 (FR-11) — check: `npx vitest run src/domain/testing` (expected FAIL: helpers missing)
- [x] T-013 Implementation: domain ids, `GameModule` contract types, and the shared contract helpers per contracts/game-module.md —
  files: src/domain/ids.ts, src/domain/game-module.ts, src/domain/testing/generator-contract.ts — AC: AC-4 (FR-11) — check: `npx vitest
  run src/domain/testing` PASS; `npm run check` green
- [x] T-014 Test: the ease acceptance rule (rules 1–4) rejects a raised level, harder settings, a re-enabled movement and a larger task
  (state object unchanged, no PersistOps) and accepts a compliant result — files: src/domain/ease.test.ts — AC: AC-4 (FR-11) — check:
  `npx vitest run src/domain/ease` (expected FAIL)
- [x] T-015 Implementation: frame ease acceptance, logging `[rehab] ease rejected <gameId>` on rejection — files: src/domain/ease.ts — AC:
  AC-4 — check: `npx vitest run src/domain/ease` PASS; `npm run check` green
- [x] T-016 [P] Test: platform ids (TaskId is 22-char base64url from 16 random bytes, unique over 10k samples) and seed (integer in
  `0…2^32-1`) — files: src/platform/ids.test.ts — AC: AC-6, AC-8 (unique taskId and seed underpin idempotency and the new variant) —
  check: `npx vitest run src/platform/ids` (expected FAIL)
- [x] T-017 Implementation: `crypto.getRandomValues`-based ids and seed, plus the `[rehab]` logger — files: src/platform/ids.ts,
  src/platform/seed.ts, src/platform/log.ts — AC: AC-6, AC-8 — check: `npx vitest run src/platform` PASS; `npm run check` green
- [x] T-018 Test: the full lifecycle table of contracts/game-module.md: OPEN, START, INPUT → COMPLETE once, PAUSE (player, hidden,
  input-lost), RESUME keeps taskState, REPEAT_REQUEST/REPEAT_CONFIRMED, REPEAT after completion (same level and seed, new taskId),
  NEXT_LEVEL ×5 → +1 and one history op, LEAVE from every state (`active`/`paused` → interrupted with no history and progress kept;
  `ready`/`interrupted`/`completed` unchanged with no write), NAV_BACK ≡ LEAVE, RESET_CONFIRMED twice with the same token → one effect with
  other games untouched and a new seed, DIALOG_CANCEL from every cancel path, RESTORE active → paused, stale events → same object and no
  PersistOps — files: src/domain/lifecycle.test.ts — AC: AC-4, AC-5, AC-6, AC-7, AC-8, AC-9, AC-16 — check: `npx vitest run
  src/domain/lifecycle` (expected FAIL)
- [x] T-019 Implementation: the pure lifecycle machine, the PersistOps derivation and the seeded deterministic PRNG — files:
  src/domain/lifecycle.ts, src/domain/persist-ops.ts, src/domain/rng.ts — AC: AC-4, AC-5, AC-6, AC-7, AC-8, AC-16 — check: `npx vitest
  run src/domain` PASS; `npm run check` green
- [x] T-020 Test: the check module passes `assertGeneratorContract(module, { seeds: 1000, levels: [1,2,10,100], settingsSamples: [{}] })`;
  3 `step` inputs → complete; progress `done/3`; no ease, no skip — files: src/games/check/check.test.ts — AC: AC-4, AC-14 — check: `npx
  vitest run src/games/check` (expected FAIL)
- [x] T-021 Implementation: the test-only check module and its field (a «Зробити крок» button ≥ 44×44, text via `t()`) — files:
  src/games/check/index.ts, src/games/check/CheckField.tsx — AC: AC-4, AC-14 — check: `npx vitest run src/games/check` PASS; `npm run
  check` green
- [x] T-022 Test: `appReducer`: screen navigation events; START and PAUSE open the reminder; INPUT is ignored while the reminder is open;
  HYDRATE restores `active` as `paused`; dialog state and tokens; a notice is dismissed once per session — files:
  src/domain/app-state.test.ts — AC: AC-5, AC-9, AC-10, AC-17 — check: `npx vitest run src/domain/app-state` (expected FAIL)
- [x] T-023 Implementation: app state shape and `appReducer` delegating to the lifecycle — files: src/domain/app-state.ts — AC: AC-5,
  AC-9, AC-10 — check: `npx vitest run src/domain` PASS; `npm run check` green
- [x] T-024 Test: the repository applies PersistOps through a serial queue to a store interface; the memory store round-trips;
  `whenIdle` resolves after pending writes — files: src/platform/storage/repository.test.ts,
  src/platform/storage/memory-store.test.ts — AC: AC-6, AC-9 — check: `npx vitest run src/platform/storage` (expected FAIL)
- [x] T-025 Implementation: the store interface, the memory store and the repository queue (IndexedDB is added in T-071) — files:
  src/platform/storage/memory-store.ts, src/platform/storage/repository.ts — AC: AC-6, AC-9 — check: `npx vitest run
  src/platform/storage` PASS; `npm run check` green
- [x] T-026 [P] Test: `pickRestoreTarget` picks the opener if it is connected, visible and enabled, else the first field control or
  «Продовжити», else the `h1` — files: src/view/focus-target.test.ts — AC: AC-17 — check: `npx vitest run src/view` (expected FAIL)
- [x] T-027 Implementation: pure `pickRestoreTarget` and the focus manager (focus the screen `h1` on screen change unless the screen
  declares an initial target) — files: src/view/focus-target.ts, src/view/focus.ts — AC: AC-17 — check: `npx vitest run src/view` PASS;
  `npm run check` green
- [x] T-028 [P] Test: mode parsing (sim only when DEV and `input=sim`; nothing is written to localStorage, sessionStorage or cookies) and
  SimInputSource emitting events in order — files: src/test-mode/mode.test.ts — AC: AC-14 — check: `npx vitest run src/test-mode`
  (expected FAIL)
- [x] T-029 Implementation: mode detection, the `InputSource` interface and `SimInputSource` per contracts/input-source.md — files:
  src/test-mode/mode.ts, src/platform/input/input-source.ts, src/platform/input/sim-source.ts — AC: AC-14 — check: `npx vitest run
  src/test-mode` PASS; `npm run check` green
- [x] T-030 [P] Implementation: design tokens from the Appendix A palette and global styles (rem only, safe-area shell padding, `100dvh`
  header/middle/footer grid, solid focus outline with offset, `touch-action: manipulation` on buttons, links and control labels,
  `-apple-system-body` under `@supports`, reduced-motion rules) — files: src/view/styles/tokens.css, src/view/styles/global.css — AC:
  AC-12, AC-13 (verified in US5) — check: `npm run check && npm run build` green
- [x] T-031 Implementation: `Button` (≥ 44×44, text or accessible name required) and `ScreenHeading` (`h1 tabindex="-1"`) — files:
  src/view/components/Button.tsx, src/view/components/Button.module.css, src/view/components/ScreenHeading.tsx — AC: AC-13, AC-17 — check:
  `npm run check` green
- [x] T-032 Implementation: the app shell. `AppProvider` (`useReducer` + repository on the memory store), `App` + screen map, and
  `main.tsx` boot (mode → store → HYDRATE → render). Add a minimal `StationScreen` with only its heading, completed in T-044 — files:
  src/app/AppProvider.tsx, src/app/App.tsx, src/app/screens.tsx, src/main.tsx, src/view/screens/StationScreen.tsx — AC: AC-1 — check: `npm
  run check && npm run build` green
- [x] T-033 Implementation: test-mode install via dynamic import (DEV + sim only) and `window.__rehabTest` v1 with `getState`, `whenIdle`,
  `reset`, `openCheckTask`, `input`, `completeTask`, `loseTracking`, `restoreTracking` (the storage methods come in T-077) — files:
  src/test-mode/install.ts, src/test-mode/rehab-test-api.ts — AC: AC-14 — check: `npm run check` green; dev server `/?input=sim` →
  `typeof __rehabTest.getState === 'function'`
- [x] T-034 Implementation: base e2e fixtures: a network guard that fails on any non-localhost request, sim helpers (`openSim`,
  `state()`, `whenIdle`), the viewport list, and an axe helper with tags wcag2a/2aa/21a/21aa/22aa — files: e2e/fixtures.ts — AC: AC-12,
  AC-13, AC-14 (infrastructure) — check: `npm run typecheck && npx playwright test --list` exit 0

## Phase 3: US1 — Station: see all rooms and enter any of them (P1) — MVP
Slice check: `npm run build && npx playwright test e2e/station.spec.ts e2e/room.spec.ts` is green. In `/?input=sim` every room opens
its "under repair" screen and returns.

- [x] T-040 [US1] Test: repair derivation (fresh = words, never "0%", never decreasing after reset or easing, no max or percent);
  CTA label; continue target (only `interrupted`/`paused`, `lastActiveGameId` preferred, otherwise first in station order, otherwise
  Плата) — files: src/domain/progress.test.ts — AC: AC-2 — check: `npx vitest run src/domain/progress` (expected FAIL)
- [x] T-041 [US1] Implementation: `progress.ts` (repair points and text key, continue target, CTA label) and its use in `app-state.ts` —
  files: src/domain/progress.ts, src/domain/app-state.ts — AC: AC-2 — check: `npx vitest run src/domain` PASS; `npm run check` green
- [x] T-042 [P] [US1] Implementation: room registry (5 rooms in station order, no modules in 000) and original inline SVG room icons
  (`aria-hidden`) — files: src/games/registry.ts, src/view/components/RoomIcon.tsx — AC: AC-2 — check: `npm run check` green
- [x] T-043 [US1] Test e2e: station `h1` is «Космічна майстерня»; the rendered text has no Latin words, placeholders, `undefined` or
  `NaN`; 5 rooms each show name + icon + «Рівень 1» + «Ремонтується»; repair is stated in words (no "0%"); «Почати ремонт» opens the
  Плата room; history and settings entries are present; no room is locked — files: e2e/station.spec.ts — AC: AC-1, AC-2 — check: `npm
  run build && npx playwright test e2e/station.spec.ts` (expected FAIL)
- [x] T-044 [US1] Implementation: the full `StationScreen`. History and settings entries lead to minimal screens (heading + working
  «Назад»), completed in T-093, so no button is dead — files: src/view/screens/StationScreen.tsx,
  src/view/screens/StationScreen.module.css, src/app/screens.tsx — AC: AC-1, AC-2 — check: `npm run build && npx playwright test
  e2e/station.spec.ts` PASS; `npm run check` green
- [x] T-045 [US1] Test e2e: for each of the 5 rooms: name, encouraging message, focus on «Назад», «Назад» and «До станції» → station, no
  other buttons — files: e2e/room.spec.ts — AC: AC-3, AC-17 — check: `npm run build && npx playwright test e2e/room.spec.ts` (expected
  FAIL)
- [x] T-046 [US1] Implementation: `RoomRepairScreen`, declaring «Назад» as its initial focus target — files:
  src/view/screens/RoomRepairScreen.tsx, src/view/screens/RoomRepairScreen.module.css, src/view/focus.ts — AC: AC-3, AC-17 — check: `npm
  run build && npx playwright test e2e/room.spec.ts` PASS; `npm run check` green

## Phase 4: US2 — Common game frame and its lifecycle (P1)
Slice check: `npm run build && npx playwright test e2e/frame.spec.ts e2e/reminder.spec.ts e2e/reset.spec.ts e2e/back.spec.ts` is green.

- [x] T-050 [US2] Test e2e (sim check task): frame elements per state (header «Назад» · progress · pause, footer state controls +
  «До станції», mode name, level, task text, field, progress as text); every visible button changes state; reset group visually separated
  (own outlined container, ≥ 16 px from «До станції»); completion feedback text is visible with `reducedMotion:'reduce'`; 5 rapid
  «Наступний рівень» clicks → level +1 and historyCount 1; «Повторити» after completion → `ready` at the same level. **Pinned frame
  metrics** (contracts/game-module.md, 100% text, ±1 px) in `ready`, `active`, `completed`: at 390×844 (stacked) header height 60, footer
  `clientHeight` ≤ 112 with row 1 = module service controls then state primary controls and row 2 = reset group (start) + «До станції»
  (end), service buttons 44 px high, title row 28 px, task text line 22 px, 8 px between the last text line and the field slot, progress
  text inside the header box and visible after scrolling the middle; at 844×390 (two columns) no header/footer rows, control column 240 px
  wide with a 12 px gap to the field column, items in contract order («Назад» · pause first row, «До станції» last, 8 px item gap, 16 px
  before the reset group), column `scrollHeight === clientHeight`, progress at the end of the title row and still visible (sticky) after
  scrolling the field column — files: e2e/frame.spec.ts — AC: AC-4, AC-6 — check: `npm run build && npx playwright test e2e/frame.spec.ts`
  (expected FAIL)
- [x] T-051 [US2] Implementation: `GameFrame` (field slot; stacked: fixed 60 px header with «Назад» · progress · pause and a 2-row
  footer ≤ 112 px with the contract row composition; ≥ 620 px container: 240 px control column + 12 px gap and a sticky title row carrying
  progress; title row 28 px, 22 px text lines, 8 px before the field; metrics as rem tokens) and `FrameControls` by state, emitting the
  controls in contract order for both layouts — files: src/view/frame/GameFrame.tsx, src/view/frame/FrameControls.tsx,
  src/view/frame/GameFrame.module.css — AC: AC-4, AC-6 — check: `npm run build && npx playwright test e2e/frame.spec.ts` PASS; `npm run
  check` green
- [x] T-052 [US2] Test e2e: one click on pause from `active` → pause screen; «Продовжити», «Назад» and «Почати з першого рівня» each act
  in one activation, by click and by keyboard; pause-screen frame metrics at 390×844 (header 60 px with «Назад», footer ≤ 112 px with row 1
  «Продовжити» and row 2 reset group + «До станції») and at 844×390 (same controls in the 240 px control column, in contract order) —
  files: e2e/frame.spec.ts — AC: AC-16, AC-4 (pinned metrics) — check: `npm run build && npx playwright test e2e/frame.spec.ts` (expected FAIL on the new cases)
- [x] T-053 [US2] Implementation: `PauseScreen` (heading «Пауза»; stacked: «Назад» in the 60 px header, footer row 1 «Продовжити», row 2
  «Почати з першого рівня» in its outlined container + «До станції»; two columns: the same controls in the control column per the pinned
  metrics) — files: src/view/frame/PauseScreen.tsx, src/view/frame/GameFrame.module.css — AC: AC-16, AC-4 — check: `npm run build && npx
  playwright test e2e/frame.spec.ts` PASS; `npm run check` green
- [x] T-054 [US2] Test e2e: the reminder appears on start and on pause; it is a named `role=region`, not a dialog; its text has no digits;
  one close button; focus moves to «Зрозуміло» on open; no Tab trap (Shift+Tab reaches «Назад», Enter → station with the task
  interrupted); its box does not intersect «Назад» or the pause controls; on close focus goes to «Зробити крок» after START and to
  «Продовжити» after PAUSE; resume keeps progress — files: e2e/reminder.spec.ts — AC: AC-5, AC-17 — check: `npm run build && npx
  playwright test e2e/reminder.spec.ts` (expected FAIL)
- [x] T-055 [US2] Implementation: `ReminderCard` (non-modal region in the scrolling middle, or in the field column when wide; Escape
  closes; field gets `disabled` while it is open) wired into GameFrame and PauseScreen with focus restore — files:
  src/view/frame/ReminderCard.tsx, src/view/frame/GameFrame.tsx, src/view/frame/PauseScreen.tsx — AC: AC-5, AC-17 — check: `npm run
  build && npx playwright test e2e/reminder.spec.ts e2e/frame.spec.ts` PASS; `npm run check` green
- [x] T-056 [US2] Test e2e: the reset dialog names the game and says the level becomes 1 and history is kept, with verb labels and focus
  on cancel; Escape, backdrop click and `dialog.close()` without a value each cancel with `getState()` unchanged; confirm (also
  double-clicked) → that game only at level 1 with a new seed; mid-task «Повторити» → dialog, cancel keeps progress, confirm resets
  progress to 0; Tab ×10 stays inside the dialog; on close focus returns to the opener — files: e2e/reset.spec.ts, e2e/frame.spec.ts —
  AC: AC-4, AC-8, AC-17 — check: `npm run build && npx playwright test e2e/reset.spec.ts e2e/frame.spec.ts` (expected FAIL)
- [x] T-057 [US2] Implementation: `ConfirmDialog` (native `<dialog>` + `showModal`, cancel/backdrop/close → `DIALOG_CANCEL`, top-layer
  safe-area margins and `max-height`, initial focus on cancel) used for reset and repeat — files:
  src/view/components/ConfirmDialog.tsx, src/view/components/ConfirmDialog.module.css, src/view/frame/FrameControls.tsx — AC: AC-4, AC-8,
  AC-17 — check: `npm run build && npx playwright test e2e/reset.spec.ts e2e/frame.spec.ts` PASS; `npm run check` green
- [x] T-058 [US2] Test unit: the `navOps(prev, next)` table (push, replace, back, none; no URL argument) and the visibility handler
  (`hidden`/`pagehide` → PAUSE('hidden') only when active, plus a flush request) — files: src/platform/nav-history.test.ts,
  src/platform/visibility.test.ts — AC: AC-7, AC-8 — check: `npx vitest run src/platform` (expected FAIL)
- [x] T-059 [US2] Implementation: browser-history mirroring per ADR 0009 (popstate → NAV_BACK, dialog open → cancel + re-push) and the
  visibility module — files: src/platform/nav-history.ts, src/platform/visibility.ts — AC: AC-7, AC-8 — check: `npx vitest run
  src/platform` PASS; `npm run check` green
- [x] T-060 [US2] Test e2e: Back from room, history, settings and the game frame → station; Back on the station leaves the app
  (`about:blank`); URL incl. `?input=sim` unchanged; `nav.depth` 0 after reload; Back with a dialog open = cancel, and a second Back acts
  as «Назад»; focus goes to the new heading after Back. Mid-task leave via «Назад», «До станції» and `page.goBack()` → same
  taskId/level/progress, no failure text; leaving a `completed` task and returning → completed view, historyCount 1, «Наступний рівень»
  +1 once; emulated `visibilitychange` hidden → paused, pause screen, historyCount unchanged — files: e2e/back.spec.ts,
  e2e/frame.spec.ts — AC: AC-7, AC-8, AC-17 — check: `npm run build && npx playwright test e2e/back.spec.ts e2e/frame.spec.ts` (expected
  FAIL)
- [x] T-061 [US2] Integration: wire nav-history and visibility into the provider and boot (apply navOps after each accepted transition;
  register listeners) — files: src/app/AppProvider.tsx, src/main.tsx — AC: AC-7, AC-8, AC-17 — check: `npm run build && npx playwright
  test e2e/back.spec.ts e2e/frame.spec.ts` PASS; `npm run check` green
- [x] T-062 [US2] e2e: station after frame use: after completing the sim task in `pult`, the CTA reads «Продовжити ремонт» and repair
  text changes (never "0%"); an interrupted check task in `pult` → CTA resumes it; reset keeps the repair text — files:
  e2e/station.spec.ts — AC: AC-2, AC-8 — check: `npm run build && npx playwright test e2e/station.spec.ts` PASS (if it fails, fix only
  StationScreen/progress inside this task)

## Phase 5: US3 — Progress survives reload; saving failures are visible and harmless (P1)
Slice check: `npm run build && npx playwright test e2e/persistence.spec.ts e2e/storage-failure.spec.ts` is green;
`npx vitest run src/platform/storage` is green.

- [x] T-070 [US3] Test unit (fake-indexeddb): schema v1 creates 4 stores + the `byGame` index; save → reopen → same records; COMPLETE
  writes history + game in one atomic tx and is idempotent by id; a write abort → `write-failed` notice with in-memory state kept; an
  open failure → memory store + `storage-unavailable`; a DB pre-created at version 2 → `VersionError` → memory + `unsupported-version`,
  DB untouched — files: src/platform/storage/idb.test.ts, src/platform/storage/repository.test.ts — AC: AC-6, AC-9, AC-10 — check: `npx
  vitest run src/platform/storage` (expected FAIL)
- [x] T-071 [US3] Implementation: own IndexedDB wrapper, schema v1 with `upgrades` and `migrateRecord`, repository on IDB with fallback to
  the memory store — files: src/platform/storage/schema.ts, src/platform/storage/idb.ts, src/platform/storage/repository.ts — AC: AC-6,
  AC-9, AC-10 — check: `npx vitest run src/platform/storage` PASS; `npm run check` green
- [x] T-072 [US3] Test unit: record validation (GameRecord, ActiveTask restore rule via the module guards, HistoryEntry, AppRecord, `v > 1`
  → unsupported); safe recovery order: raw original unchanged until the quarantine tx has committed and the notice is in state; a
  failing quarantine tx → original still present after more gameplay, key suspended; recovery never lowers the level — files:
  src/domain/validation.test.ts, src/platform/storage/repository.test.ts — AC: AC-9, AC-10 — check: `npx vitest run src/domain/validation
  src/platform/storage` (expected FAIL)
- [x] T-073 [US3] Implementation: validators and quarantine/suspend logic in the repository — files: src/domain/validation.ts,
  src/platform/storage/repository.ts — AC: AC-9, AC-10 — check: `npx vitest run` PASS; `npm run check` green
- [x] T-074 [US3] Test e2e: two games at different levels + partial progress → reload → same levels, taskId, seed, progress, history
  counts and station text — files: e2e/persistence.spec.ts — AC: AC-9 — check: `npm run build && npx playwright test
  e2e/persistence.spec.ts` (expected FAIL)
- [x] T-075 [US3] Integration: boot opens the IDB for the mode (`kosmichna-maisternia` / `-sim`), loads, validates, HYDRATEs; pagehide
  flushes the queue — files: src/main.tsx, src/app/AppProvider.tsx — AC: AC-9 — check: `npm run build && npx playwright test
  e2e/persistence.spec.ts` PASS; `npm run check` green
- [x] T-076 [US3] Test e2e: `simulateStorageFailure('write')` → notice with icon + text, dismiss, not shown again in the session, app
  usable; `corruptSavedData('invalid-record' | 'future-record-version' | 'future-db-version')` + reload → the matching notice, raw sim DB
  contents still present (quarantine copy present); the player DB is untouched by `reset()` and `corruptSavedData()` — files:
  e2e/storage-failure.spec.ts — AC: AC-10 — check: `npm run build && npx playwright test e2e/storage-failure.spec.ts` (expected FAIL)
- [x] T-077 [US3] Implementation: `NoticeBanner` (icon + plain Ukrainian text + dismiss) and the `simulateStorageFailure` and
  `corruptSavedData` test-API methods (sim DB only) — files: src/view/components/NoticeBanner.tsx, src/test-mode/rehab-test-api.ts,
  src/app/App.tsx — AC: AC-10 — check: `npm run build && npx playwright test e2e/storage-failure.spec.ts` PASS; `npm run check` green

## Phase 6: US6 — Test mode for automated checking (P1)
Placed before US4/US5 because the AC-12/AC-13 state walker includes the test-mode marker (see "Dependencies").
Slice check: `npm run build && npx playwright test e2e/test-mode.spec.ts e2e/prod-build.spec.ts` is green.

- [x] T-080 [US6] Test e2e: (dev) marker «ТЕСТОВИЙ РЕЖИМ» `role=status` visible on every screen and inside open dialogs; placement per
  contracts/rehab-test-api.md: first in-flow shell row on non-frame screens and on the stacked game frame (390×844), first item of the
  control column on the two-column game frame (844×390), above «Назад» · pause; marker height 24 px at 100% text; `__rehabTest`
  and the check entry are present; check-task completion in sim → open `/` → player DB has no history, repair text unchanged, no marker,
  `__rehabTest` undefined. (prod preview) `?input=sim` → no marker, no check entry, `__rehabTest` undefined; CSP meta `default-src 'self'`
  present — files: e2e/test-mode.spec.ts, e2e/prod-build.spec.ts — AC: AC-14 — check: `npm run build && npx playwright test
  e2e/test-mode.spec.ts e2e/prod-build.spec.ts` (expected FAIL)
- [x] T-081 [US6] Implementation: `TestModeMarker` (one 24 px line, in-flow first shell row; on the two-column game frame rendered as the
  first item of the control column instead), the station check entry «Перевірочне завдання (тестовий режим)» (sim only), and the marker
  line inside `ConfirmDialog` — files: src/view/components/TestModeMarker.tsx, src/view/frame/GameFrame.tsx,
  src/view/screens/StationScreen.tsx, src/view/components/ConfirmDialog.tsx — AC: AC-14 — check: `npm run build && npx playwright test
  e2e/test-mode.spec.ts e2e/frame.spec.ts` PASS (frame metrics still hold with the marker: control column at 844×390 ≤ 357 px content,
  no scrolling); `npm run check` green
- [x] T-082 [US6] Implementation: build-only CSP plugin (`transformIndexHtml`, `apply: 'build'`) and confirm the dynamic test-mode import is
  tree-shaken from production — files: vite.config.ts, src/main.tsx — AC: AC-14 (privacy, constitution III) — check: `npm run build && npx
  playwright test e2e/prod-build.spec.ts` PASS; `grep -r "__rehabTest" dist/` finds nothing; `npm run check` green

## Phase 7: US4 — Settings and history screens (P2)
Placed before US5 because the AC-12/AC-13 state walker includes history and settings (see "Dependencies").
Slice check: `npm run build && npx playwright test e2e/history-settings.spec.ts` is green.

- [x] T-090 [US4] Test unit: effective reduced motion = override ?? media query; override persisted in AppRecord — files:
  src/platform/reduced-motion.test.ts — AC: AC-11, AC-13 — check: `npx vitest run src/platform/reduced-motion` (expected FAIL)
- [x] T-091 [US4] Implementation: reduced-motion module and the `data-reduced-motion` attribute on `<html>` — files:
  src/platform/reduced-motion.ts, src/app/AppProvider.tsx — AC: AC-11, AC-13 — check: `npx vitest run src/platform` PASS; `npm run check`
  green
- [x] T-092 [US4] Test e2e: fresh history → calm empty-state text with no digits; settings shows the "complements, does not replace the
  specialist's programme" statement; the reduced-motion switch default follows emulation (`reduce` → on, `no-preference` → off) and the
  switch has a text label; «Назад» → station from both — files: e2e/history-settings.spec.ts — AC: AC-11 — check: `npm run build && npx
  playwright test e2e/history-settings.spec.ts` (expected FAIL)
- [x] T-093 [US4] Implementation: full `HistoryScreen` and `SettingsScreen` (replacing the minimal T-044 versions) — files:
  src/view/screens/HistoryScreen.tsx, src/view/screens/SettingsScreen.tsx, src/view/screens/Screens.module.css — AC: AC-11 — check: `npm
  run build && npx playwright test e2e/history-settings.spec.ts` PASS; `npm run check` green

## Phase 8: US5 — Works on phone, tablet and desktop, for keyboard and touch (P1)
Slice check: `npm run build && npx playwright test e2e/layout.spec.ts e2e/a11y.spec.ts e2e/focus.spec.ts` is green in all 3 projects.

- [x] T-100 [US5] Implementation (test infrastructure): extend the fixtures with a walker over state set S (plan "AC traceability"), a
  target-size query (checkbox/radio = union with its label), a pairwise overlap check, a 200% root-font helper, and a focus-indicator
  contrast measurement (WCAG relative luminance against the nearest opaque background) — files: e2e/fixtures.ts — AC: AC-12, AC-13 —
  check: `npm run typecheck && npx playwright test --list` exit 0
- [x] T-101 [US5] Test e2e: every state in S at 5 viewports and at 200% text: service controls (incl. marker) inside the viewport,
  `scrollWidth <= clientWidth`, no overlap; pause controls in view without scrolling at 844×390 and 390×844 (`scrollY === 0`, middle
  `scrollTop === 0`); dialog/reminder buttons reachable at 844×390; dialog box inside the viewport minus 1rem, `max-height` uses
  `env(safe-area-inset-*)`; resize 390×844 → 844×390 with a dialog open → still open, `getState()` unchanged; task progress visible
  without scrolling in every game-frame state at every viewport (in the fixed header when stacked, at the end of the sticky title row in
  two columns; also after scrolling the middle/field column); the two-column control column never scrolls (sim active state with marker:
  content ≤ 357 px at 844×390); at 200% text the header and footer wrap into rows (never scroll, never move into the middle) and
  the middle shrinks; static checks: no
  `orientation.lock`/`requestFullscreen` in `dist/`, `viewport-fit=cover`, safe-area env in shell/dialog/marker CSS — files:
  e2e/layout.spec.ts — AC: AC-12 — check: `npm run build && npx playwright test e2e/layout.spec.ts` (expected FAIL listing offending
  controls; if already green, record the output and T-102 is a confirmation-only task)
- [x] T-102 [US5] Implementation: layout fixes until T-101 is green (fixed header/footer, only the middle scrolls, wrapping at 200%,
  two-column ≥ 620 px container query with the non-scrolling 240 px control column, sticky title row with progress, dialog top-layer
  sizing) without changing the pinned frame metrics at 100% text (they are a contract: e2e/frame.spec.ts must stay green) — files:
  src/view/styles/global.css, src/view/frame/GameFrame.module.css, src/view/components/ConfirmDialog.module.css — AC: AC-12 — check: `npm
  run build && npx playwright test e2e/layout.spec.ts e2e/frame.spec.ts` PASS; `npm run check` green
- [x] T-103 [US5] Test e2e: all targets ≥ 44×44 and non-overlapping in every state of S at 5 viewports and 200%; computed `touch-action:
  manipulation`; keyboard-only walk (station → room → back; check task start → pause → resume → complete → next; reset dialog); focus
  outline non-`none`, ≥ 2px, contrast ≥ 3:1 for every focusable control in S at 390×844; axe 0 violations in every state at 390×844;
  state labels as text; `reducedMotion:'reduce'` → `document.getAnimations().length === 0` and transition-duration 0; touch project uses
  taps only — files: e2e/a11y.spec.ts — AC: AC-13 — check: `npm run build && npx playwright test e2e/a11y.spec.ts` (expected FAIL or a
  recorded PASS as in T-101)
- [x] T-104 [US5] Implementation: contrast, focus and target fixes until T-103 is green — files: src/view/styles/tokens.css,
  src/view/components/Button.module.css, src/view/styles/global.css — AC: AC-13 — check: `npm run build && npx playwright test
  e2e/a11y.spec.ts` PASS; `npm run check` green
- [x] T-105 [US5] Test e2e: after every navigation (in-app and `page.goBack()`) `getState().focus` is the new heading (room: «Назад»);
  the opener-removed fallback to `h1` is exercised; every icon-only control is found by role + name; axe `button-name`/`link-name` 0 —
  files: e2e/focus.spec.ts — AC: AC-17 — check: `npm run build && npx playwright test e2e/focus.spec.ts` (expected FAIL or a recorded
  PASS)
- [x] T-106 [US5] Implementation: focus and accessible-name fixes until T-105 is green — files: src/view/focus.ts, — no code change needed: T-105 green at be6b178 (focus fixes landed in T-104, 7b1b9cd)
  src/view/components/ScreenHeading.tsx, src/view/frame/FrameControls.tsx — AC: AC-17 — check: `npm run build && npx playwright test
  e2e/focus.spec.ts` PASS; `npm run check` green

## Phase 9: US7 — Project quality checks (P1)
Slice check: T-111 output recorded.

- [x] T-110 [US7] Document: README with the commands, local URL, `?input=sim`, phone over LAN (`npm run dev -- --host`), where data is
  stored and how to reset; check that the CLAUDE.md "Project commands" section matches `package.json` scripts — files: README.md,
  CLAUDE.md — AC: AC-15 — check: every script in `package.json` appears in README and CLAUDE.md (`npm run` output compared by hand); `npm
  run lint` green
- [x] T-111 [US7] Test (clean checkout): `git clone` the committed HEAD into the scratchpad, then `npm ci && npm run typecheck && npm run
  lint && npm run test && npm run build`. Each must exit 0; paste the outputs in the task report — files: none (no repo changes) — AC:
  AC-15 — check: all five commands exit 0 in the clean clone

## Phase 10: Polish
- [x] T-120 Harden: remove `passWithNoTests` from the Vitest config; confirm no `alert(`, `confirm(`, `prompt(`, `randomUUID`,
  `orientation.lock` or `requestFullscreen` in `src/` (grep) and no external URLs in `src/`/`index.html` — files: vitest.config.ts — AC:
  AC-15, AC-12, AC-14 — check: `npm run check` green; grep commands return no matches
- [x] T-121 Final: run the full Judge suite locally exactly as `.claude/harness.json` defines it: `npm ci && npx playwright install
  chromium webkit`, then `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, `npm run e2e` (all 3 projects) — files: none
  — AC: AC-1 … AC-17 — check: every command exits 0; outputs pasted in the task report

## AC coverage
Test tasks are listed first; implementation tasks follow the `/`.

| AC | Tasks |
|---|---|
| AC-1 | T-010, T-043 / T-001 (lint rule), T-011, T-032, T-044 |
| AC-2 | T-040, T-043, T-062 / T-041, T-042, T-044 |
| AC-3 | T-045 / T-046 |
| AC-4 | T-012, T-014, T-018, T-020, T-050, T-052, T-056 / T-013, T-015, T-019, T-021, T-051, T-053, T-057 |
| AC-5 | T-018, T-022, T-054 / T-019, T-023, T-055 |
| AC-6 | T-016, T-018, T-024, T-050, T-070 / T-017, T-019, T-025, T-051, T-071 |
| AC-7 | T-018, T-058, T-060 / T-019, T-059, T-061 |
| AC-8 | T-016, T-018, T-056, T-058, T-060, T-062 / T-017, T-019, T-057, T-059, T-061 |
| AC-9 | T-018, T-022, T-024, T-070, T-072, T-074 / T-023, T-025, T-071, T-073, T-075 |
| AC-10 | T-022, T-070, T-072, T-076 / T-023, T-071, T-073, T-077 |
| AC-11 | T-090, T-092 / T-091, T-093 |
| AC-12 | T-101 / T-030, T-034, T-100, T-102, T-120 |
| AC-13 | T-090, T-103 / T-030, T-031, T-034, T-100, T-104 |
| AC-14 | T-020, T-028, T-080 / T-021, T-029, T-033, T-081, T-082 |
| AC-15 | T-111, T-121 / T-001, T-110, T-120 |
| AC-16 | T-018, T-052 / T-019, T-053 |
| AC-17 | T-022, T-026, T-045, T-054, T-056, T-060, T-105 / T-027, T-031, T-046, T-055, T-057, T-061, T-106 |

Uncovered ACs: none. e2e coverage exists for every browser-verified AC (AC-1…AC-14, AC-16, AC-17). AC-15 is covered by the clean-checkout
run and the Judge suite.

## Dependencies
- T-001 blocks everything. Phase 2 blocks all scenario phases. Inside Phase 2: T-011 → T-013 → T-019 → T-021 → T-023 → T-025 → T-032 →
  T-033 → T-034 (each consumes the previous types). T-012/T-013, T-016/T-017, T-026/T-027, T-028/T-029 and T-030 are mutually independent
  (`[P]` group A).
- US1 (Phase 3) → US2 (Phase 4): the frame is opened from the station and room screens. T-042 `[P]` with T-040/T-041.
- US2 → US3: persistence e2e needs the frame. T-061 needs T-055 and T-057 (Back with a dialog open, focus after Back).
- US3 → US6: T-080 checks that the player DB has no history, which needs IndexedDB (T-071/T-075).
- US6 and US4 → US5: the state set S walked in T-100–T-106 contains the test-mode marker (T-081) and the history and settings screens
  (T-093). This is why the phase order deviates from strict P1-before-P2.
- US7 and Polish go last: T-111 and T-121 need everything committed.

## Fixes, attempt 2
- [x] T-901 Fix (verification a1, AC-1): the browser tab title is hard-coded in `index.html:6` instead of coming from the shared
  dictionary (`src/i18n/uk.ts` key `app.title`). Set `document.title = t('app.title')` at boot and add a test that fails if the title
  does not come from the dictionary (e.g. e2e: `page.title()` equals the dictionary value; unit or lint guard so a hard-coded title can't
  return). Also check for any other user-visible string outside JSX (aria/title attributes, `index.html`, manifest) that bypasses `t()`
  — files: src/main.tsx (or src/app/App.tsx), index.html, a test file — AC: AC-1 — check: the new test FAILS before the fix and PASSES
  after; `npm run check` green; `npm run build && npx playwright test` green

## Fixes, attempt 3
- [x] T-902 Fix (verification a2, AC-10, D-2): `src/platform/storage/repository.ts` `apply()` swallows a failed write, so a completion
  made while saving fails loses its history entry permanently, contrary to `data-model.md` ("in-memory state kept; next write retried;
  nothing deleted") and the `write-failed` notice text. Keep the failed puts and replay them, in their original order and before the
  next write, once a write succeeds again (or on the next write attempt); never let a replayed older put overwrite a newer value of the
  same key; nothing deleted; `storageHealth.pendingWrites` reflects queued retries. Tests first: unit test in the repository suite (fail
  one write → later write succeeds → the failed history entry is persisted; ordering and no-stale-overwrite cases) and promote the
  Verifier's repro `specs/000-project-setup/evidence/qa/negative-d2.spec.ts` into `e2e/storage-failure.spec.ts` — files:
  src/platform/storage/repository.ts, its test, e2e/storage-failure.spec.ts — AC: AC-10 — check: new tests FAIL before and PASS after;
  `npm run check` green; `npm run build && npx playwright test` green
- [x] T-903 Fix (verification a2, UX note, AC-6/AC-8 idempotency): during a fast multi-click on «Наступний рівень» the extra clicks land
  on the controls that replace it (one started the task, one opened the repeat dialog). A click must only activate a control if its
  pointer press began on that control after it was rendered (e.g. ignore a `click` whose `pointerdown` preceded the control's mount);
  keyboard activation unaffected; no timing constants. Test first: e2e that triple-clicks «Наступний рівень» and asserts the level rose
  by one, no task started and no dialog opened — files: src/view/components/Button.tsx (or the frame controls), an e2e spec — AC: AC-6,
  AC-8 — check: the new test FAILS before and PASSES after; full e2e green
- [x] T-904 Fix (follow-up of T-902, Verifier case L4): after T-902 kept puts are replayed only when the next write comes, so storage
  recovering with no later write and then a reload still loses the entry. Also attempt the replay when the page becomes hidden
  (`visibilitychange` → hidden / `pagehide`, using the existing visibility module) and on app start nothing is assumed; no timers or
  timing constants — files: src/platform/storage/repository.ts, src/platform/visibility.ts (or AppProvider wiring), tests — AC: AC-10 —
  check: a test that fails a write, restores storage, hides the page, reloads, and finds the entry FAILS before and PASSES after;
  `npm run check` green; full e2e green

## Fixes, attempt 4 (owner granted one more attempt, 2026-12-27; owner chose the localStorage journal)
- [x] T-905 Fix (verification a3, AC-10, D-3): kept failed writes are lost on a real reload, because the replay on hide is an async
  IndexedDB write that the page doesn't live long enough to commit. Owner decision: keep a synchronous journal of kept puts in
  `localStorage`. Requirements: (a) whenever puts are kept after a failed write, the journal is written synchronously in the same task;
  (b) whenever kept puts are written successfully or dropped because a newer put of the same key superseded them, the journal is updated
  to match, so it only ever holds puts not yet committed; (c) at boot, before the first state read, journal puts are validated with the
  same validation as stored records and written to IndexedDB in their original order, then the journal is cleared only after that write
  commits; invalid journal entries are ignored and logged, never applied and never cause stored data to be deleted; suspended
  (quarantined) keys are never written; (d) the player and test-mode (`?input=sim`) databases use separate journal keys; (e) if
  `localStorage` itself is unavailable or throws (private mode, quota), behaviour falls back to T-902/T-904 with no new crash and no new
  notice kind; (f) `storageHealth.pendingWrites` counts journal entries; (g) no timers. Update `data-model.md` (write-failed row and a
  short "Write journal" note) — files: src/platform/storage/repository.ts, a new src/platform/storage/journal.ts, boot wiring
  (src/main.tsx or src/app/AppProvider.tsx), unit tests, e2e/storage-failure.spec.ts, specs/000-project-setup/data-model.md — AC: AC-10 —
  check: an e2e that fails a save, completes the task, restores storage and does a REAL reload immediately (no waiting for any write)
  finds the completion in history — FAILS before and PASSES after, in chromium, webkit and webkit-touch; also promote the Verifier's R1
  repro from specs/000-project-setup/evidence/qa/negative-a3.spec.ts; `npm run check` green; `npm run build && npx playwright test` green

## Fixes, attempt 5 (owner, 2026-12-27: fix only the two blocking defects plus the three accepted text changes; Q1 — no reminder after a reload-restored pause, keep as is; other review notes go to later features)
- [x] T-906 Fix (final code review, AC-10/AC-6): the write journal keeps a superseded put while the newer write of the same key is in
  flight, so a page that dies after the IndexedDB commit but before the continuation leaves a stale journal that the boot replay writes
  over the newer record. Make the journal write-ahead: synchronously, before each `store.write` in `apply` and the replay path, set the
  journal to exactly the puts being written plus kept puts not in that write (so it never holds an older value for a key than a write
  that may have committed); shrink/clear it only after the commit; keep it on failure. Test first: unit test that holds the store write
  pending (deferred promise), asserts the journal no longer holds the old value (holds the new one), then simulates a boot from that
  journal and asserts the newer record survives — files: src/platform/storage/repository.ts, src/platform/storage/journal.ts, their
  tests, specs/000-project-setup/data-model.md ("Write journal" note) — AC: AC-10, AC-6 — check: the new test FAILS before and PASSES
  after; `npm run check` green; full e2e green
- [x] T-907 Fix (final UX review, WCAG 2.2 AA 4.1.3, AC-6/AC-13): the frame's progress («Готово: N з M») and the completed /
  interrupted texts are not announced by assistive technology. Put the frame's status line in an always-mounted `role="status"`
  container and update the text inside it (don't mount/unmount the live region). Test first: e2e asserting a `role=status` region
  exists from frame open and contains the progress text, then «Чудова робота! Завдання виконано.» on completion and the interrupted text
  on interruption; axe still clean — files: src/view/frame/GameFrame.tsx (+ its CSS if needed), an e2e spec — AC: AC-6, AC-13 — check:
  the new test FAILS before and PASSES after; full e2e green
- [x] T-908 Text (owner-accepted wording from the final UX review): `dialog.reset.cancel` «Залишити» → «Не скидати»; `notice.writeFailed`
  «останній поступ» → «останні зміни»; add a calm line «Відпочинь скільки потрібно.» under the «Пауза» heading on the pause screen (new
  dictionary key). Update every test that pins these strings — files: src/i18n/uk.ts, src/view/frame/PauseScreen.tsx, e2e specs that pin
  the texts (a11y, reset, storage-failure, frame) — AC: AC-1, AC-8, AC-10, AC-16 — check: `npm run check` green; full e2e green
- [x] T-909 Fix (final code review of 0f7cfdb, issue 1; AC-10, AC-9): when the boot read fails (`load()` in `restore` rejects), `hydrate` in
  main.tsx starts with empty state but keeps writing to the same database and journal, so default records overwrite saved data that was
  never read, and the unread journal is replaced. For the rest of that session write nothing to that database or its journal: run the
  session on a memory store without a journal (as the `VersionError` path does) and show `storage-unavailable` (its text is true here;
  `read-failed` says the data was set aside, which is not). Move the boot/hydrate decision out of main.tsx into a testable module if
  needed. Test first, both review scenarios: (A) a closed connection makes `getAll` throw; (B) one store's `getAll` rejects while writes
  work and the journal holds an unsaved completion. In both, after further play the stored records and the journal are unchanged, and the
  next healthy boot restores level 5 and (B) the journaled completion. Player mode and test mode, including `reset()` after such a boot —
  files: src/main.tsx (+ a new module under src/app/ or src/platform/storage/), src/platform/storage/repository.ts if needed, their tests,
  specs/000-project-setup/data-model.md ("Notices", "Write journal") — AC: AC-10, AC-9 — check: the new tests FAIL before and PASS after;
  `npm run check` green; full e2e green
- [x] T-910 Fix (final code review of 0f7cfdb, issue 2 = O-8; AC-10): a failed boot replay of the write journal only logs. Pass `notify`
  into `replayJournal` and send `write-failed` from its catch, without awaiting it (`restore` ends before the provider mounts, so awaiting
  would deadlock the boot). Correct the comment that says the failure was already reported. Test first: unit test — journal with one put,
  the replay write fails → exactly one `write-failed` notice, `restore` resolves, the put stays kept and journaled; e2e — after a reload
  with saving still failing the notice is visible and dismissible, and is not shown again for the same problem in that session — files:
  src/platform/storage/repository.ts, its test, e2e/storage-failure.spec.ts, data-model.md ("Notices") — AC: AC-10 — check: the new tests
  FAIL before and PASS after; `npm run check` green; full e2e green
- [x] T-911 Fix (final UX review of 0f7cfdb, blocking; AC-13, AC-12, WCAG 2.2 AA 1.4.4 and 2.4.7): with a storage notice showing at 200%
  text on a phone the game frame's middle shrinks to 0 px (390×844) or 10 px (844×390, where «До станції» is also off-screen), hiding the
  task, the pain/fatigue reminder and the focused button. Keep the frame usable with any notice kind showing: the middle keeps room for at
  least one control plus a line of text, the focused control is fully visible, every service control is inside the viewport, and the
  notice's text and dismiss button are reachable. No change to notice wording, to the pinned frame metrics or to the look at 100% text.
  Test first: e2e states notice × (active, pause + reminder, completed) at 390×844 and 844×390, 100% and 200% text, asserting the above
  plus no overlap and no horizontal scroll; include the longest notice text — files: src/view/components/NoticeBanner.module.css (and
  .tsx if needed), src/view/styles/global.css, src/view/frame/GameFrame.module.css, e2e/fixtures.ts, e2e/layout.spec.ts — AC: AC-13,
  AC-12, AC-10, AC-5 — check: the new tests FAIL before and PASS after; full e2e green
- [x] T-912 Fix (Verifier on a59fa62, D-4; AC-13, AC-12, AC-5; WCAG 2.2 AA 1.4.4): at 200% text on the area iPhone Safari leaves with its
  toolbars showing, the game frame loses controls or content. (a) 390×664 with a notice: «До станції», «Повторити» and «Почати з першого
  рівня» are outside the view, because the T-911 rule for a short frame (`height < 15rem` and `width < 38.75rem`) has no minimum width and
  gives a narrow portrait frame the landscape layout. (b) 750×342 without a notice: the middle is 6 px high, so the task, the pain/fatigue
  reminder and its button are not visible. Required at 390×664 and 750×342, 100% and 200% text, with 0, 1 and 2 notices, in active,
  pause + reminder and completed: every service control inside the viewport with its label inside the button, no overlap, no horizontal
  scroll; the middle has room for one control plus a line of text; the focused control is fully visible; all text can be scrolled into
  view. If a size cannot meet the middle-height rule, controls in view and the focused control fully visible come first, and the measured
  limit is reported. Also sweep smaller phones (360×640, 375×553, 667×331, 667×375) at 200%: no control may be unreachable; report
  any that cannot be met. No change at 100% text at the five AC-12 sizes, or to wording. Test first: add both sizes to the e2e layout
  matrix (with and without notices) — files: src/view/frame/GameFrame.module.css, src/view/styles/global.css,
  src/view/components/NoticeBanner.module.css, e2e/fixtures.ts, e2e/layout.spec.ts — AC: AC-13, AC-12, AC-5, AC-10 — check: the new tests
  FAIL before and PASS after; `npm run check` green; full e2e green
- [x] T-913 Fix (advisory code review of a59fa62, finding 1; AC-10, AC-9): at boot, write-journal data that cannot be used is dropped with only
  a log line, although the journal can hold the only copy of the player's progress. Cases: an entry that fails validation or has a newer
  version; an entry on a suspended key; a journal that is not readable as a whole (truncated JSON, `v: 2`), which the next save then
  overwrites. AC-10 ("shall show a visible notice … shall not delete or silently overwrite previously saved data") outranks the "ignored
  and logged" rule in data-model.md. Required: such data is never applied to the state (as now), its raw value is kept unchanged on the
  device (single entries through the existing quarantine path, an unreadable journal as its raw text), and it leaves the journal only
  after that copy has committed; the player sees `read-failed` at most once (also for a newer
  version: saving goes on, so the `unsupported-version` text "the game runs without saving" would be untrue); if the
  copy cannot be made, nothing is lost: it stays and `write-failed` is shown. Valid entries are still replayed as now, stored records are
  not changed by unusable entries, and a later boot does not copy or report the same data again. The existing tests that pin "ignored and
  logged" / "journal entries are never quarantined" are updated only where they contradict this, each named in the commit message; their
  other assertions stay. Test first: unit tests per case and one e2e (real reload with an invalid journaled entry → notice, stored level
  unchanged, raw entry kept) — files: src/platform/storage/repository.ts, journal.ts, schema.ts if needed, their tests,
  e2e/storage-failure.spec.ts, specs/000-project-setup/data-model.md ("Write journal", "Notices", "Safe recovery order") — AC: AC-10,
  AC-9 — check: the new tests FAIL before and PASS after; `npm run check` green; full e2e green
- [x] T-914 Fix (advisory UX review of a78498d, finding 1; AC-13, AC-12, WCAG 2.2 AA 1.4.4): on the screens outside the game frame a storage
  notice at large text leaves the scrolling middle less than one line high, so the room screen's only message («Цей відсік ще
  ремонтують…») cannot be read even by scrolling. Measured middle: 14 px at 750×342 / 200%, 1 px at 375×553 / 200%, 3 px at 667×331 / 200%,
  30 px at 844×390 / 150% for «Вантажний відсік» (one line: 44 px at 200%, 33 px at 150%). Required for room (all five names), history,
  settings and station with 0, 1 and 2 notices at 100%, 150% and 200% text, at the five AC-12 sizes, 390×664 and 750×342: the middle has
  room for one control plus a line of text (4.125rem), or the whole screen content below «Назад» scrolls; «Назад» stays in view without
  scrolling; every control and all text can be brought fully into view; labels inside their buttons, including «Закрити повідомлення»; no
  overlap, no horizontal scroll. Sweep 375×553, 360×640, 667×331 and 667×375 at 200% too and report limits. No visual change at 100%
  text at the five AC-12 sizes. Test first: e2e states screen × notices, including the longest room name — files:
  src/view/styles/global.css, src/view/components/NoticeBanner.module.css, screen CSS/TSX only if needed, e2e/fixtures.ts,
  e2e/layout.spec.ts — AC: AC-13, AC-12, AC-10 — check: the new tests FAIL before and PASS after; `npm run check` green; full e2e green
- [x] T-915 Fix (advisory code review of 5a5b59d, notes 1 and 3; AC-10, AC-9): a journal entry already judged unusable but not yet copied to
  quarantine is written back like an ordinary put, so a later app version whose guards accept it would replay it over newer saves without
  a notice. Mark held entries in the journal as unusable, so every later boot sets them aside with their original raw value and never
  replays them; an unreadable journal text of a newer format needs a rule in data-model.md for whoever adds that format. Test first:
  (a) failed copy → held entry, a newer save commits, next boot with guards that accept the entry → the newer save stays, the entry is in
  quarantine unchanged, `read-failed`; (b) `setItem` refuses the full journal but accepts a shorter one → exactly the held entries remain,
  no stale ordinary put (guard for the existing fallback) — files: src/platform/storage/journal-recovery.ts, journal.ts, their tests,
  data-model.md ("Write journal") — AC: AC-10, AC-9 — check: test (a) FAILS before and PASSES after; `npm run check` green; full e2e green
- [x] T-916 Test speed (Lead; AC-15): `npm run e2e` takes 954 s, the Judge allows 900 s per command. Bring the full suite to 780 s or less on
  the owner's laptop on AC power without losing coverage: every test title × project still exists, or its assertions demonstrably moved
  into another test; same screens, sizes, text sizes and notice sets; no longer timeouts, no retries, no skips, no more workers than now, no
  change to .claude/harness.json. Look first at repeated page loads and resizes in layout.spec.ts and a11y.spec.ts, fixed waits, repeated
  in-page measuring, and the cost of `trace: 'retain-on-failure'` with screenshots (a failure must still leave an error, a DOM snapshot
  and a screenshot) — files: e2e/**, playwright.config.ts — AC: AC-15 — check: full e2e green in ≤ 780 s; the before/after list of tests
  and checked combinations matches; a deliberately broken layout rule still makes the layout tests fail

## Fixes after the owner's phone test (2026-12-30; the owner: "fix everything"; new run on the same branch, review base stays 44c9446)
- [x] T-917 Fix (owner on a real iPhone, D2; AC-4 "every shown control shall perform its action"): before «Почати» the check task shows
  «Зробити крок» disabled, with 60% opacity as the only cue, right under «зроби 3 кроки»; a tap does nothing and nothing explains why.
  In `ready` and `interrupted` the frame shows, in every game, a short calm line at the field that names the button to press («Почати» or
  «Продовжити»), from the dictionary. The check module shows no step button while it cannot act (`ready`, `interrupted`, reminder open,
  `completed`). Contract rule in contracts/game-module.md: a field may show its content while `disabled`, but no control that looks
  pressable. Focus still goes to the step button when the reminder closes. Existing tests that expect the disabled button may change to
  the new rule, each named in the commit body — files: src/view/frame/GameFrame.tsx, src/games/check/CheckField.tsx, src/i18n/uk.ts,
  contracts/game-module.md, unit/e2e tests — AC: AC-4, AC-13, AC-17 — check: e2e in all projects: in each non-active state no disabled
  control is shown and the line names the visible button; FAILS before, PASSES after
- [x] T-918 Fix (device retest D1, D3; AC-13, AC-4): the T-903 guard drops real taps: a second tap within ~300 ms on a button that took
  the pressed one's place («Зрозуміло» → «Зробити крок», «Назад» → «Історія», «Наступний рівень» → «Почати»), and any click without a
  `pointerdown` on that button (iOS may move a near-miss tap's click to a nearby button). A tap whose own press began after the button was
  shown must act; a click left over from a press that began before it must not. T-903's guarantee stays: a triple click on «Наступний
  рівень» raises the level by one, starts no task and opens no dialog. If these two conflict for a mouse multi-click, keep T-903 for the
  mouse and accept separate touch taps; state the rule in Button.tsx and the contract. No timing constants — files:
  src/view/components/Button.tsx, contracts/, e2e — AC: AC-13, AC-4, AC-6, AC-8 — check: real touch taps 100, 200, 300 and 500 ms apart on
  the three pairs all act, 100% and 200% text; a click without pointerdown acts; the red ones FAIL before and all PASS after; the T-903
  tests stay green unchanged
  Clarified 2026-12-30 (Lead, after the red tests; replaces "no timing constants" for one case): the destructive confirm buttons
  («Скинути рівень», «Почати знову») ignore a pointer press that belongs to a fast series: the previous pointer press anywhere on the
  page began less than one named interval earlier (start with 500 ms, by event time). Every ignored press extends the series, so any
  number of fast taps is safe; after a pause the button always works, on its whole area. Keyboard activation is never delayed. Nothing
  shows a countdown and no timer runs. Everywhere else the rule stays state-based. Near misses act, except a press inside the box of the
  button that was just activated and has gone (keeps the T-903 touch test)
- [x] T-919 Fix (UX and clinical reviews; AC-5, AC-6, AC-12): at 150-200% text on phones the reminder opens scrolled past its text (2-36%
  visible) and the completion praise is off-screen. When the reminder opens, its title and the start of its text are in view, focus stays
  on «Зрозуміло» and the button is described by the text (`aria-describedby`); where card and button do not fit together, the text comes
  first and the button is reachable by scrolling. On completion the praise is in view. No smooth scrolling under reduced motion — files:
  src/view/frame/ReminderCard.tsx, GameFrame.tsx, CSS, e2e — AC: AC-5, AC-6, AC-12, AC-13, AC-17 — check: e2e at 390×844, 390×664,
  750×342 × 100/150/200% text × 0 and 1 notice; FAILS before, PASSES after; the focused control is never covered
  Clarified 2026-12-30 (Lead, after the red tests): «Зрозуміло» stays visible as a sticky button of the card, so the start of the text
  and the whole button are seen together. Two layout.spec.ts rules change for this only: the reminder's own sticky button is the
  control of the "control plus a line" rule and is not subtracted from the middle; on arrival in `completed` the praise, not the
  heading (a script focus target, not a control), must be in view. `ready` and `interrupted` keep their arrival position: the button
  the start line names is in view, and scrolling to the line would hide the task title
- [x] T-920 Fix (code and clinical reviews; AC-11, AC-6, constitution I): (a) history restored after a reload is in random id order: sort by
  `completedAt`, newest shown first, also after the journal merge; (b) an `action` input while a confirm dialog is open is credited, and
  completing behind the repeat dialog leaves it stuck: ignore actions while a dialog is open, still handle lost tracking; add it to
  contracts/input-source.md — files: src/platform/storage/repository.ts, src/domain/app-state.ts, contracts/input-source.md, unit tests —
  AC: AC-6, AC-9, AC-11 — check: both unit tests FAIL before and PASS after

## Fixes, attempt 3 (verification of 96e9454)
- [x] T-921 Fix (verification V-1, V-2; AC-4, AC-13): two ways in which src/view/components/presses.ts loses calm, deliberate taps.
  V-1: a near miss inside the box of the last activated button is ignored for as long as that button is gone, so taps 2-11 px beside
  «Почати» never start the task, however often repeated. The exception may hold only for a leftover of a fast series: once
  FAST_SERIES_MS have passed since the previous press, a near miss always acts. V-2: a press that never got its click (palm and finger
  together, long press, scroll) stays in the list, and a later click inherits its "fast series" mark, so «Скинути рівень» and «Почати
  знову» need several calm taps. A click is judged by the press that really caused it; presses without a click never affect a later
  one. General rule to state in contracts/game-module.md and the module header: after a pause of FAST_SERIES_MS, one tap that the
  browser delivers to a button always acts, whatever happened before. T-903 and T-918 guarantees and their tests stay unchanged —
  files: src/view/components/presses.ts, its unit test, e2e/quick-taps.spec.ts, contracts/game-module.md — AC: AC-4, AC-13, AC-6, AC-8 —
  check: V-1 (webkit-touch) and V-2 (chromium multi-touch) as e2e and unit tests FAIL before, PASS after; a randomised unit test of the
  general rule over mixed press histories; quick-taps, frame, reset green; full e2e green

## Fixes, attempt 4 (UX review of be96c74; needs the owner's resume)
- [x] T-922 Fix (UX review of be96c74, clinical note N8; WCAG 2.2 SC 2.3.1, .claude/rules/accessibility.md, AC-5, AC-16): one held Enter
  key activates several controls in a row, because key repeat sends more clicks and focus moves on: a pause is undone within about 0.6 s,
  the reminder closes unread, steps are credited, the reset and repeat dialogs flash 11-14 times a second, and a room opens and closes
  again (normal mode). One key press activates one control once, however long it is held: ignore repeated Enter keydowns on every button,
  the station's room cards included; the next press after a release works at once; Space, touch, mouse and Tab repeat unchanged. State the
  rule in contracts/game-module.md "Which presses count" — files: src/view/components/Button.tsx (or presses.ts),
  src/view/screens/StationScreen.tsx, contracts/game-module.md, unit/e2e tests — AC: AC-5, AC-13, AC-16, AC-17, AC-3 — check: e2e with
  trusted key repeat for 1.5 s on «Почати», «Пауза», «Почати з першого рівня», «Повторити», «Наступний рівень», a room card and «Почати
  ремонт» in chromium and webkit: exactly one activation; FAILS before, PASSES after; full e2e green
