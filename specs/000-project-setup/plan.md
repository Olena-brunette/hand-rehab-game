---
feature: 000-project-setup
spec_version: 3
version: 3
created: 2026-12-26
---

# Plan: Project skeleton — station shell, common game frame, local saving, test mode, quality checks

## Summary
Build a React 19 + TypeScript 6 (strict) + Vite 8 SPA with two runtime dependencies. A pure domain layer (app reducer, lifecycle state
machine, repair-progress derivation, game-module contract) drives thin React views (station, under-repair room, common game frame with
pause screen, reminder, confirm dialogs, history, settings). A platform layer owns IndexedDB (own wrapper, schema v1, quarantine
recovery), visibility, reduced motion, seeds, browser-history mirroring of the screen (ADR 0009) and the `InputSource`. Test mode (`?input=sim`, dev build only) adds a separate database, a
sim input source, a test-only check module and `window.__rehabTest`. Quality gates: `tsc`, ESLint + Prettier, Vitest, `vite build`,
Playwright (Chromium, WebKit, WebKit touch) with axe-core. **The feature has UI**: all three reviewers apply
(`code-reviewer`, `clinical-safety-reviewer`, `ux-accessibility-reviewer`).

## Technical context
- **Language, framework, libraries:** TypeScript ~6.0.3 strict; React/React DOM 19.3.1; Vite 8.4.6 + @vitejs/plugin-react 6.4.0; Node 24 LTS,
  npm + `package-lock.json` (ADR 0002). Exact versions and licences: research.md.
- **Input method and abstraction:** `InputSource` (contracts/input-source.md). In 000: buttons (touch/mouse/keyboard) inside the field and
  `SimInputSource` in test mode; camera arrives in S3 behind the same interface.
- **Data storage:** IndexedDB, own thin wrapper, schema v1, separate sim DB, non-destructive quarantine (ADR 0005, data-model.md).
- **Testing:** Vitest 5 (node env, fake-indexeddb) for domain and storage; Playwright 1.66 for e2e in Chromium, WebKit and WebKit with
  touch (iPhone 13 profile 390×844); axe-core in e2e; Claude in Chrome live checks with `?input=sim` (ADR 0003). Input substitution:
  `SimInputSource` + `__rehabTest` (contracts/rehab-test-api.md). No camera needed anywhere in 000.
- **Target browsers and devices:** iOS Safari (main, MANUAL on the owner's phone), Android Chrome, desktop Chrome/Firefox/Safari where
  available; viewports 390×844, 844×390, 768×1024, 1024×768, 1440×900 (constitution VII). FPS/latency: no numeric target is set (constitution VII:
  only when a spec defines one); no animation loop exists in 000; generation is bounded by contract.
- **Constraints:** no network beyond the own origin; no `alert/confirm/prompt`; no router (ADR 0006); browser/system Back via one history
  entry per screen, URL untouched (ADR 0009, partially supersedes 0006); dictionary strings (ADR 0007);
  PWA deferred to S5 (spec "Out of scope").

## Constitution Check
| Principle | Met? | Comment |
|---|---|---|
| I. Player safety | ✅ | «Назад»/«До станції»/pause one action away on every game screen, also by keyboard while the reminder is open (no focus trap); browser/system Back = «Назад», Back with a dialog open = cancel (ADR 0009); pause controls in fixed header/footer, never scrolled away; pause screen with resume, «Назад», reset; no timers, streaks, losing states; leave = interrupted, no penalty; hide → pause; reminder at start and pause, never an overlay over «Назад»/pause; reset per game keeps history; contract offers skip/easing (eased result accepted only if not harder: level, settings, re-enabled movements, task size); disabled movements never generated (contract rule + shared contract test); no load prescribed; LEAVE from any lifecycle state never credits or penalises. Input loss → pause. |
| II. Honest grounding | ✅ | No medical numbers; repair progress derived only from history (no max/percent/target); rooms without a game say «Ремонтується»; check task exists only in test mode and is labelled. |
| III. Privacy | ✅ | IndexedDB only, no server/analytics/CDN; e2e fixture fails on any non-localhost request; production CSP `default-src 'self'` injected at build; sim data in a separate DB; mode flag never stored; no personal data in fixtures. |
| IV. Accessibility | ✅ | Service controls ≥ 44×44 and non-overlapping (e2e measured, native checkbox labels included); keyboard/touch/mouse; `touch-action: manipulation`; visible focus with directly measured 3:1 contrast; WCAG 2.2 AA via axe (`wcag22aa`) in every state; text + icon (not colour only); reduced motion with device default; rem-only CSS for 200% text; Ukrainian dictionary; no drag/long-press/double-tap. |
| V. Determinism, test-first | ✅ | `generate(gameId, level, seed, settings, generatorVersion)` contract + reusable 1000-seed contract test (run on the check module); idempotent transitions by `taskId`/token; red tests first per AC; sim source only in dev + `?input=sim`; emulation reported as emulation; iOS/phone items MANUAL. |
| VI. Simplicity | ✅ | 2 runtime deps; dev deps listed with licences; no router (Back handled by a ~60-line own module, ADR 0009), no state library, no i18n framework, no IDB library; only what the spec asks for (Back handling is the system path to the spec's «Назад», see "Spec interpretation"). |
| VII. Platforms and performance | ✅ | Five viewports in e2e at Chromium + WebKit; iOS Safari physical = MANUAL (D-09); generation bounded; no invented FPS targets. PWA is constitution scope but delivered in S5 (constitution VI: slices) — not a violation for 000. |

## Architecture

Layers (constitution "Constraints and stack"; enforced by ESLint `no-restricted-imports`, ADR 0004):

```
            URL (?input=sim, DEV)          popstate        visibilitychange / pagehide / matchMedia
                    │                          │                      │
   main.tsx ──► mode ──► platform: storage(db name) · input source · nav-history · visibility · reduced-motion · seed · log
                    │                                                 │
                    ▼                                                 ▼
   domain (pure):  appReducer(state, event) ── lifecycle machine ── game-module contract ── progress (repair) ── validators
                    │   accepted transition → list of PersistOps
                    ▼
   platform/storage/repository: serial write queue → IndexedDB tx (atomic) | memory store; failures → Notice events back to reducer
                    │
   view (React):   App ─ screens(Station, RoomRepair, GameFrame{Field slot, PauseScreen, ReminderCard}, History, Settings)
                   ─ ConfirmDialog(<dialog>) ─ NoticeBanner ─ TestModeMarker   (all text via t(); focus manager)
                    ▲
   games/:         registry (5 rooms, no modules in 000) · check/ (test-only module, imported only by test-mode)
   test-mode/:     install(): SimInputSource, check module, window.__rehabTest (dynamic import, DEV only)
```

Data flow "input → logic → render → storage": field button or `__rehabTest.input` → `InputSource` event → frame dispatches
`INPUT` → `appReducer` calls `module.reduce` and the lifecycle machine → new state renders → derived `PersistOps` go to the repository
queue → IndexedDB. Storage never drives the UI except through `NOTICE` events.

Key mechanisms
- **App state** (`src/domain/app-state.ts`): `{ screen, games: Record<GameId, GameRecord>, history: HistoryEntry[] (summary per game),
  app: AppRecord, dialog, reminderOpen, notices, consumedTokens }`. Held in `useReducer` in `AppProvider`; components get state + `dispatch`.
- **Boot:** read mode → open DB (or memory) → load + validate records (quarantine invalid) → `HYDRATE` → render station. Restored `active`
  tasks become `paused` (AC-9).
- **Idempotency:** events carry `taskId`/dialog token; reducer rejects stale ones and returns the same state (no write). Buttons are not
  disabled as the mechanism (state-based), but they disappear on state change anyway (AC-6, AC-8, SC-3).
- **Hide/minimise:** `visibilitychange`→`hidden` and `pagehide` dispatch `PAUSE('hidden')` if active and flush the queue (AC-7).
- **Browser/system Back** (`src/platform/nav-history.ts`, ADR 0009): pure `navOps(prevScreen, nextScreen)` → `push | replace | back | none`
  applied after each accepted transition (no URL argument, so `?input=sim` and the path never change); unexpected `popstate` dispatches
  `NAV_BACK`, which the reducer maps exactly like that screen's «Назад» (game frame → `LEAVE`); with a dialog open `NAV_BACK` = cancel
  and the module re-pushes the entry; Back on the station leaves the page. The reducer stays the single source of truth.
- **Focus manager** (`src/view/focus.ts`): on `screen` change, focus the screen `<h1 tabindex="-1">` unless the screen declares an initial
  focus target (room screen → «Назад», AC-3). Dialogs and the reminder store the opener; on close a pure `pickRestoreTarget()` returns
  (1) the opener if still connected, visible and enabled, else (2) the first focusable control of the field slot (pause screen:
  «Продовжити»), else (3) the screen `h1` (contracts/game-module.md "Focus restore"; AC-17).
- **Reminder** (`ReminderCard`): non-modal `role="region"` + `aria-labelledby`, in the scrolling middle; initial focus «Зрозуміло»; no Tab
  trap; Escape closes; never an overlay (contracts/game-module.md "Reminder"; AC-5, AC-17, see "Spec interpretation").
- **Dialogs:** native `<dialog>` + `showModal()`; `cancel` event (Escape, Android back close request), backdrop click
  (`event.target === dialog`), browser Back (`NAV_BACK`) and any `close` without `returnValue === 'confirm'` → `DIALOG_CANCEL`; focus is
  contained (modal); initial focus on cancel button; top-layer styles: `margin: max(1rem, env(safe-area-inset-*))` per side,
  `max-height: calc(100dvh - 2rem - env(safe-area-inset-top) - env(safe-area-inset-bottom))`, matching `max-width`, `overflow-y: auto`
  (the top layer is outside the shell, so the shell padding does not apply; research.md); in test mode the dialog repeats the marker line; verb labels «Скинути рівень» / «Залишити» and «Почати знову» / «Продовжити завдання» (texts finalised in the dictionary).
- **Layout:** CSS custom properties from Appendix A palette (`src/view/styles/tokens.css`), CSS Modules per component, rem units, `100dvh`,
  `env(safe-area-inset-*)` padding on the app shell, container query ≥ 620px puts field and control panel side by side (Appendix A);
  every screen is a grid `header / middle / footer` where **header and footer are fixed and only the middle scrolls** (game frame:
  «Назад» + task progress + pause in the header, state controls + «До станції» in the footer; pause screen: «Назад» in the header, «Продовжити»,
  «Почати з першого рівня», «До станції» in the footer, reminder in the middle); in the side-by-side layout the reminder goes in the field
  column, controls stay in the control column (contracts/game-module.md "Frame layout"); at 200% text header/footer buttons wrap into
  rows, never move into the scrolling area; test-mode marker = in-flow first shell row (contracts/rehab-test-api.md; on the game frame in
  two columns: first item of the control column); **pinned frame metrics at 100% text** (contracts/game-module.md "Pinned frame metrics":
  header 60 px, footer max 2 rows = 112 px, control column 240 px + 12 px gap, marker 24 px, title row 28 px, text lines 22 px, 8 px before
  the field slot; in two columns progress ends the sticky title row) — game field budgets are derived from these, so a change is a
  contract change;
  `touch-action: manipulation` on `button`, `[role=button]`, `a`, and `label` of form controls (never on the root, pinch zoom kept);
  `font: -apple-system-body` root under `@supports`; viewport meta `viewport-fit=cover`, zoom never disabled; no orientation lock or
  fullscreen API. Reduced motion: `data-reduced-motion` on `<html>` + `@media (prefers-reduced-motion)` disable transitions/animations.
- **Game-module rules** (contracts/game-module.md): disabled movements are never generated (`generate`/`validate`, settings with no
  permitted movement are invalid); `ease.apply` results are accepted by `src/domain/ease.ts` only if never harder (level, settings via
  `notHarder`, no re-enabled movement, task size not larger); shared `assertGeneratorContract`/`assertEaseContract` run with
  movement-disabling settings samples and are themselves proven against compliant and violating test-double modules.
- **Icons:** original inline SVG per room (`aria-hidden`), always next to the visible room name (AC-2: not by colour alone).
- **Privacy CSP:** a 10-line Vite plugin (`transformIndexHtml`, `apply: 'build'`) adds
  `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:">` to production.

## Source layout
```
index.html                       viewport-fit=cover, lang="uk"
package.json, package-lock.json, .nvmrc, tsconfig.json, tsconfig.app.json, tsconfig.node.json
vite.config.ts, vitest.config.ts (or test block in vite.config), playwright.config.ts
eslint.config.js, .prettierrc.json, .prettierignore
src/
  main.tsx                       boot: mode, storage, input source, optional test-mode install, render
  app/App.tsx, AppProvider.tsx, screens.tsx
  domain/                        pure TS, no React/DOM
    ids.ts, app-state.ts, lifecycle.ts, game-module.ts, ease.ts, progress.ts, validation.ts, rng.ts, persist-ops.ts
    testing/generator-contract.ts, testing/generator-contract.test.ts, testing/doubles.ts   (compliant + violating test-double modules)
    *.test.ts
  platform/
    storage/idb.ts, schema.ts, repository.ts, memory-store.ts, *.test.ts
    input/input-source.ts, sim-source.ts
    nav-history.ts, nav-history.test.ts (pure navOps), visibility.ts, reduced-motion.ts, seed.ts, ids.ts, log.ts
  i18n/uk.ts, t.ts, uk.test.ts
  view/
    screens/StationScreen.tsx, RoomRepairScreen.tsx, HistoryScreen.tsx, SettingsScreen.tsx
    frame/GameFrame.tsx, PauseScreen.tsx, ReminderCard.tsx, FrameControls.tsx
    components/Button.tsx, ConfirmDialog.tsx, NoticeBanner.tsx, TestModeMarker.tsx, RoomIcon.tsx, ScreenHeading.tsx
    focus.ts, focus-target.ts (pure pickRestoreTarget)
    styles/tokens.css, global.css, *.module.css
  games/registry.ts
  games/check/index.ts, CheckField.tsx, check.test.ts      (imported only from test-mode/)
  test-mode/mode.ts, install.ts, rehab-test-api.ts
e2e/
  fixtures.ts                    network guard, sim helpers, axe helper (wcag2a/2aa/21a/21aa/22aa), viewport list, state walker,
                                 target-size query, focus-contrast measurement (WCAG relative luminance)
  station.spec.ts, room.spec.ts, frame.spec.ts, reminder.spec.ts, reset.spec.ts, persistence.spec.ts,
  storage-failure.spec.ts, history-settings.spec.ts, layout.spec.ts, a11y.spec.ts, focus.spec.ts, back.spec.ts, test-mode.spec.ts,
  prod-build.spec.ts
README.md                        commands, local URL, phone over LAN (no camera needed in 000), where data is stored, reset
.claude/rules/stack.md           stack rules (task T-001)
```

## AC traceability
Legend: **U** = Vitest unit/integration; **E** = Playwright e2e (Chromium + WebKit; **Et** = also WebKit touch project);
**C** = live Chrome via Claude in Chrome (qa-evaluator, `?input=sim`); **M** = MANUAL by the owner (phone + computer).
**State set S** (walked by `e2e/fixtures.ts` in test mode): station, room ×5, history, settings, game `ready`, `active`,
`active`+reminder, pause screen + reminder, pause screen, `completed`, repeat dialog, reset dialog, each notice kind (4).

| AC | Component(s) | How verified |
|---|---|---|
| AC-1 | `i18n/uk.ts`, `t.ts`, ESLint no-literal rule, `StationScreen` | U: dictionary values non-empty, no `TODO/lorem/{{`/Latin-only words; lint fails on JSX text. E: station `h1` = «Космічна майстерня», rendered text on all screens contains no Latin words/placeholders/`undefined`/`NaN`. C: read_page. |
| AC-2 | `StationScreen`, `games/registry`, `domain/progress`, `app-state` (continue target) | U: repair derivation (fresh = words, never decreases after reset/easing), continue target selection (only `interrupted`/`paused`; left `ready`/`completed` are not targets; `lastActiveGameId` preferred). E: five rooms with name + icon + «Рівень 1» + «Ремонтується»; «Почати ремонт» opens Плата room; after sim completion in `pult` → «Продовжити ремонт»; interrupted check task in `pult` → CTA resumes it; repair text changes, never "0%"; reset keeps it. C. |
| AC-3 | `RoomRepairScreen`, focus manager | E: each of 5 rooms: name, message, focus on «Назад», «Назад» and «До станції» → station; no other buttons. C. |
| AC-4 | `GameFrame`, `FrameControls`, `lifecycle`, `ConfirmDialog` (repeat), `game-module` contract, `ease.ts`, `testing/generator-contract.ts` | U: lifecycle table incl. repeat confirm/cancel, repeat after completion same level/seed, `DIALOG_CANCEL` from every cancel path; FR-11 contract: `assertGeneratorContract` on the check module and on test doubles with movement-disabling settings samples (disabled movement never generated, `validate` rejects it, fallback respects it); `assertEaseContract` + `ease.ts` reject raised level, harder settings, re-enabled movement, larger task (state unchanged, no write); violating doubles make the helpers fail. E (sim check task): all elements present per state; header/footer controls per contract layout; progress text «Готово: {done} з {total}» in the header (stacked) / at the end of the sticky title row (two columns); pinned metrics measured at 390×844 and 844×390, 100% text, sim mode (header 60, footer ≤ 112, control column 240, marker 24, title row 28); every visible button changes state; mid-task «Повторити» → dialog, cancel → progress unchanged, confirm → progress 0; reset group visually separated (distinct container + gap, screenshot). C. |
| AC-5 | `ReminderCard`, `PauseScreen`, frame layout | U: START/PAUSE open reminder, RESUME keeps taskState; `INPUT` ignored while reminder open. E: reminder on start and on pause; `role=region` with a name, not `dialog`; text has no digits; one close button; bounding box of reminder does not intersect «Назад» or pause controls at 5 viewports and 200% text (landscape: reminder inside the field column); with reminder open «Назад» works by click **and** by keyboard (Shift+Tab from «Зрозуміло» reaches «Назад», Enter → station, task `interrupted`); resume → same progress. C. |
| AC-6 | `lifecycle` (COMPLETE/NEXT_LEVEL), `repository` atomic tx, completion feedback | U: double COMPLETE / 5× NEXT_LEVEL → 1 history entry, level +1 (SC-3); atomic tx with fake-indexeddb. E: completion text visible with `reducedMotion:'reduce'`; 5 rapid clicks on «Наступний рівень» → level +1, historyCount 1. C. |
| AC-7 | `lifecycle` (LEAVE, NAV_BACK, PAUSE hidden), `platform/visibility`, `platform/nav-history` | U: LEAVE from `active`/`paused` → interrupted, no history, progress kept; LEAVE from `ready` → stays `ready` same task; from `interrupted`/`completed` → unchanged, no write, no new history; `NAV_BACK` ≡ LEAVE; `navOps` table; HIDDEN → paused. E: leave via «Назад», «До станції» and `page.goBack()` mid-task → re-open shows same taskId/level/progress, no failure text; leave a `completed` task and return → completed view, historyCount still 1, «Наступний рівень» → level +1 once; Back from room/history/settings → station, Back on station leaves the app (previous page `about:blank`); URL incl. `?input=sim` unchanged after every in-app navigation; reload on a screen entry → station is the base entry (`nav.depth` 0); emulate hidden (`document.visibilityState` override + dispatch `visibilitychange`) → paused, pause screen, historyCount unchanged. C (tab switch, browser Back). M: real minimise and Android back / iOS edge swipe on phone. |
| AC-8 | `ConfirmDialog` (reset), `lifecycle` RESET, `nav-history` | U: RESET_CONFIRMED twice with same token → one effect; other games, history, repair unchanged; new seed; `NAV_BACK` with dialog open → cancel. E: dialog names game, says level becomes 1 and history kept, focus on cancel; Escape, backdrop click, `page.goBack()` and `dialog.close()` without return value each cancel with the screen kept and `getState()` unchanged (a second Back then acts as «Назад»); confirm → level 1, new seed, others unchanged. C. |
| AC-9 | `repository` load/validate, boot `HYDRATE` | U: save → reopen DB → same records; restored active → paused. E: two games at different levels + partial progress → reload → same levels, taskId, seed, progress, history counts, station text (SC-4). C. M: close/reopen on phone. |
| AC-10 | `repository` quarantine + safe recovery order, `memory-store`, `NoticeBanner` | U (fake-indexeddb): write abort → notice, state kept; invalid record → raw original unchanged until the quarantine tx has committed and the notice is in state, then defaults may be saved; failing quarantine tx → original still present after further gameplay, key suspended, notices shown; record `v:2` and DB version 2 → unsupported, nothing deleted/overwritten; open failure → memory store. E: `simulateStorageFailure('write')`, `corruptSavedData(...)` + reload → notice with icon + text, dismiss, not shown again in session, app usable, sim DB raw contents still present (quarantine copy present). C. |
| AC-11 | `HistoryScreen`, `SettingsScreen`, `reduced-motion` | U: effective reduced motion = override ?? media. E: fresh history empty-state without digits; settings statement present; toggle default follows `reducedMotion` emulation (`reduce` → on, `no-preference` → off); «Назад» → station. C. |
| AC-12 | layout CSS (fixed header/footer, scrolling middle), app shell, `<dialog>` top-layer styles, `TestModeMarker` | E: every state in S at 5 viewports and at 200% root font size: service controls (incl. marker) inside viewport, `scrollWidth <= clientWidth`, no pairwise overlap; **pause controls in view without scrolling**: at 844×390 and 390×844, 100% and 200% text, in `active` (pause, «Назад») and on the pause screen with the reminder open («Продовжити», «Назад», «Почати з першого рівня») each bounding box is fully inside the viewport with `window.scrollY === 0` and the middle region's `scrollTop === 0`, header/footer computed `position`/grid placement not inside the scroller; dialogs/reminder buttons reachable at 844×390 (scroll inside middle or dialog); dialog box inside viewport minus a 1rem margin, `max-height` set from `env(safe-area-inset-*)` (computed style); resize 390×844 → 844×390 with dialog open → dialog open, `getState()` unchanged; no `screen.orientation.lock`/`requestFullscreen` in bundle (grep). Safe-area: static check that shell, dialog and marker CSS use `env(safe-area-inset-*)` and viewport meta has `viewport-fit=cover`. M: notch/home indicator and real rotation on the owner's iPhone. |
| AC-13 | `Button`, tokens, focus styles (solid outline + offset), reduced-motion CSS, `touch-action` rule | E: target query `button, a[href], [role=button], [role=switch], input, select, summary` where for `input[type=checkbox]`/`radio` the measured target is the union box of the input and its `<label>`; all ≥ 44×44 and non-overlapping in every state of S at 5 viewports and at 200% root font size; keyboard-only walk (Tab/Enter/Space/Escape) completes station→room→back, check task start→pause→resume→complete→next, reset dialog; **focus indicator measured directly**: for every focusable control in every state of S at 390×844, focus by keyboard, read computed `outline-style/width/color` (non-`none`, width ≥ 2px) and compute WCAG contrast of the outline colour against the resolved background behind it (nearest opaque ancestor, offset area) ≥ 3:1 (axe does not check this); axe with tags `wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa` in every state of S at 390×844 → 0 violations (incl. `color-contrast`, `target-size`); computed `touch-action: manipulation` on every target; state labels present as text; `reducedMotion:'reduce'` → `document.getAnimations().length === 0` and computed transition-duration 0; touch project taps only. M: iOS text-size setting and browser zoom 200% on phone/computer. |
| AC-14 | `test-mode/*`, `main.tsx` gating, sim DB, `TestModeMarker` | E (dev): marker visible in every state of S (in a dialog: the dialog's own marker line), `__rehabTest` present, check entry present; check-task completion in sim → open player mode → player DB has no history, repair text unchanged; open without `input=sim` after sim → normal (no marker). E (prod preview): `?input=sim` → no marker, no check entry, `__rehabTest` undefined. U: mode parsing, nothing persisted. C. |
| AC-15 | `package.json` scripts, lockfile, `CLAUDE.md` "Project commands", README | Judge: `npm ci` + typecheck, lint, unit, build, e2e on clean checkout of the candidate SHA, output in `evidence/judge-*.json`. QA records outputs in verification.md. |
| AC-16 | `PauseScreen`, `FrameControls`, frame layout | U: PAUSE from active only; pause screen actions map to RESUME/LEAVE/RESET_REQUEST. E: from active, one click on pause → pause screen with «Продовжити», «Назад», «Почати з першого рівня» each working in one activation, by click and by keyboard with the reminder open; pause and pause-screen controls in view without scrolling (AC-12 check) at every viewport and 200% text. C. |
| AC-17 | `focus.ts`, `focus-target.ts`, `ScreenHeading`, `ConfirmDialog`, `ReminderCard`, icon buttons | U: `pickRestoreTarget` order opener → field/pause primary control → `h1`. E: after each navigation (in-app and `page.goBack()`) `getState().focus` = heading of new screen (room: «Назад»); dialogs: focus on cancel on open, Tab ×10 stays inside, on close returns to opener; reminder: focus on «Зрозуміло» on open, not moved out programmatically while open, Tab not trapped (see "Spec interpretation"), on close focus = first field control (START) / «Продовжити» (PAUSE) because the opener is gone; opener-removed fallback to `h1` exercised; axe `button-name`/`link-name` 0 violations; every icon-only control has an accessible name (role query by name). C. M: VoiceOver spot check on iPhone (optional, owner). |

Every AC-1…AC-17 has a component and a verification method (AC-1 … AC-17 rows above, none omitted). SC-1…SC-5 are covered by AC-2/3, AC-12/13, AC-6, AC-9 and AC-15 rows.

## Browser verification (Claude in Chrome)
Dev server: `npm run dev` → `http://localhost:5173/`; test URL `http://localhost:5173/?input=sim`. Start every AC with `await __rehabTest.reset()`.

| AC | URL / params | Steps (`__rehabTest`, clicks) | What to check (`getState()`, `read_page`, screen) | Human only? |
|---|---|---|---|---|
| AC-1 | `/?input=sim` | read_page station, settings, history | Title «Космічна майстерня»; all text Ukrainian; no placeholders (marker «ТЕСТОВИЙ РЕЖИМ» is expected) | no |
| AC-2 | `/?input=sim` | read_page; click «Почати ремонт»; back; `openCheckTask('pult')`, start, `completeTask()`, `whenIdle()`, «До станції» | 5 rooms, name+icon, «Рівень 1», «Ремонтується»; first CTA opens Плата room; `repair.text` changes after completion; CTA reads «Продовжити ремонт» | no |
| AC-3 | `/?input=sim` | click each room | `screen.name==='room'`, `focus.name==='Назад'`; «Назад» and «До станції» → `screen.name==='station'` | no |
| AC-4 | `/?input=sim` | `openCheckTask()`; click «Почати», close reminder, «Зробити крок»; «Повторити» → cancel / confirm; `completeTask()`; «Повторити» | `task.progress`, `task.lifecycle`, `dialog`; controls per state on screenshot | no |
| AC-5 | `/?input=sim` | start → reminder; Shift+Tab to «Назад» (key actions) on one run, «Зрозуміло» on another; pause → reminder in pause screen; «Продовжити» | `reminderOpen`; `focus.name==='Зрозуміло'` on open; «Назад» reachable by keyboard while open; screenshot shows «Назад» and pause controls uncovered; `task.progress` unchanged | no |
| AC-6 | `/?input=sim` | `completeTask()`; click «Наступний рівень» rapidly ×5 (or `javascript_tool` loop of `.click()`) | `games.plata.level` +1, `historyCount` 1; feedback text visible | no |
| AC-7 | `/?input=sim` | mid-task «Назад»; reopen; mid-task browser Back; switch to another tab and back during active task | `lifecycle==='interrupted'` then same `taskId`/progress; after Back `screen.name==='station'`, `nav.depth===0`, URL still `?input=sim`; after tab switch `lifecycle==='paused'`, pause screen | real minimise, Android back, iOS edge swipe on phone: yes (M) |
| AC-8 | `/?input=sim` | two games at level 2; «Почати з першого рівня» → Escape; again → browser Back; again → confirm | dialog text, `focus.name` = cancel; Escape and Back each → `dialog===null`, screen unchanged; after confirm only that game level 1, seed changed, `historyCount` and `repair` unchanged | no |
| AC-9 | `/?input=sim` | levels in 2 games + partial progress; reload (navigate same URL) | `getState()` games/task equal pre-reload snapshot | no |
| AC-10 | `/?input=sim` | `simulateStorageFailure('write')`, make progress; `corruptSavedData('invalid-record')` + reload; `corruptSavedData('future-db-version')` + reload | notice visible (icon + text), dismiss, not repeated; `storage.backend`, `quarantined`; app still navigable | no |
| AC-11 | `/?input=sim` | open history, settings, «Назад» | empty-state text without digits; statement; switch state | no |
| AC-12 | `/?input=sim` | `resize_window` to 5 sizes on each screen, with reset dialog open, and on the pause screen with reminder; repeat at 200% zoom | screenshots; no horizontal scroll; at 844×390 pause controls visible without scrolling; dialog still open; `getState()` unchanged | safe-area/notch: yes (M) |
| AC-13 | `/?input=sim` | keyboard-only walk via `key` actions; zoom 200% (`Ctrl +`); `javascript_tool`: computed outline colour vs background ratio for the focused element | visible focus, ratio ≥ 3:1; controls usable at 200% | iOS text size: yes (M) |
| AC-14 | `/?input=sim` then `/` | complete check task in sim; open `/` | marker present then absent; `typeof window.__rehabTest` `'object'` then `'undefined'`; player history empty | no |
| AC-15 | — | not a browser check | Judge evidence | n/a |
| AC-16 | `/?input=sim` | start, click pause | pause screen buttons, each one activation | no |
| AC-17 | `/?input=sim` | navigate (in-app and browser Back); open/close dialogs and the reminder; Tab cycling | `getState().focus` after each step; dialog keeps Tab inside; reminder does not trap Tab; after reminder close focus on the first field control / «Продовжити» | screen reader on device: optional (M) |

New `__rehabTest` methods this feature needs: the whole v1 API (contracts/rehab-test-api.md): `getState`, `whenIdle`, `reset`,
`openCheckTask`, `input`, `completeTask`, `loseTracking`, `restoreTracking`, `simulateStorageFailure`, `corruptSavedData`; `getState().nav.depth` (ADR 0009). Browser Back is driven by the browser itself, not the API.

**Owner MANUAL checklist (phone + computer, D-09):** open `npm run dev -- --host` URL on the phone over LAN (no camera needed, so plain http is
fine) or the preview build; station and five rooms at portrait/landscape; safe-area clearance; rotate with reset dialog open; minimise during
an active check task is not available in normal mode — so the minimise check uses `?input=sim` on the dev server; iOS Text Size large and
Safari page zoom 200%; reload keeps state. Emulation results are never reported as these.

## Data model
See `data-model.md`.

## Contracts
See `contracts/` — `input-source.md`, `game-module.md` (FR-11, lifecycle, frame controls, reminder), `rehab-test-api.md` (test mode).

## Harness commands
`package.json` scripts (exact):
```json
{
  "dev": "vite",
  "build": "vite build",
  "preview": "vite preview",
  "typecheck": "tsc -p tsconfig.app.json --noEmit && tsc -p tsconfig.node.json --noEmit",
  "lint": "eslint . --max-warnings=0 && prettier --check .",
  "format": "prettier --write .",
  "test": "vitest run",
  "e2e": "playwright test",
  "check": "npm run typecheck && npm run lint && npm run test"
}
```
Vite dev server: `server.port 5173, strictPort: true`. Playwright `webServer`: `npm run dev -- --port 5180 --strictPort` (url
`http://localhost:5180`) and `npm run preview -- --port 4180 --strictPort` (url `http://localhost:4180`), `reuseExistingServer: false`,
so the Judge never collides with a dev server on 5173. e2e requires a prior `npm run build` (preview serves `dist/`).

Proposed `.claude/harness.json` values (to be applied in task T-001, not now):
```json
{
  "verify":    { "command": "npm run check", "onlyWhenCodeChanged": true },
  "judge":     { "setup": "npm ci && npx playwright install chromium webkit",
                 "commands": ["npm run typecheck", "npm run lint", "npm run test", "npm run build", "npm run e2e"],
                 "timeoutSeconds": 900 },
  "devServer": { "command": "npm run dev", "url": "http://localhost:5173/", "testQuery": "?input=sim" }
}
```
Notes: setup downloads Playwright browsers (network allowed in setup only; cached per user afterwards). Commands use only localhost.

**First Setup task requirement (T-001):** scaffold `package.json` with the exact pinned versions (research.md), lockfile, configs,
scripts above; then update `.claude/harness.json` (values above), add the "Project commands" section to `CLAUDE.md` (dev, build, preview,
typecheck, lint, format, test, e2e, check; dev URL and `?input=sim`), and create `.claude/rules/stack.md` with `paths:` `src/**`, `e2e/**`,
`*.config.*` covering: layer import rules, no JSX literals (use `t()`), `[rehab]` logging, no `alert/confirm/prompt`, CSS in rem + tokens,
service controls ≥ 44×44, `crypto.getRandomValues` for ids, test files next to code (`*.test.ts`) and e2e in `e2e/`, the AC-N test naming.
The orchestrator confirms the harness/CLAUDE.md edits (they are under `ask`).

## Risks and mitigations
| Risk | Likelihood / impact | Mitigation |
|---|---|---|
| Playwright WebKit on Windows differs from iOS Safari | high / medium | Report as emulation; iOS items MANUAL (D-09); keep CSS to well-supported features. |
| Safe-area and iOS text size cannot be emulated | certain / medium | Static checks + owner checklist; AC-12/13 partially MANUAL in verification.md. |
| Reminder focus vs "never disable «Назад»" | resolved / medium | Reminder is a non-modal region, initial focus on «Зрозуміло», no Tab trap, so «Назад» is one action away by keyboard too (AC-5 wins; "Spec interpretation"); e2e asserts it. |
| Pause controls scrolled away at 844×390 / 200% text | medium / high | Fixed header/footer, only the middle scrolls; landscape puts the reminder in the field column; e2e "pause controls in view without scrolling". If 200% text at 390 px height cannot fit, the footer wraps (never scrolls) and the middle shrinks to `min-height: 0` — flagged in verification, not hidden. |
| Back-button handling across engines (close requests vs popstate, reload on a pushed entry) | medium / medium | Both paths map to cancel/«Назад» (ADR 0009); boot normalises depth; e2e in Chromium + WebKit; Android/iOS gesture MANUAL. |
| Native `<dialog>` quirks (Escape twice in Chrome, iOS backdrop clicks) | medium / low | Handle `cancel` + backdrop click explicitly; e2e in both engines. |
| Back on the station leaves the page | certain / low | Expected browser behaviour, all state saved on every transition (ADR 0009). |
| IndexedDB blocked/evicted (private mode, storage pressure) | low / medium | Memory fallback + notice; never claim storage can't be cleared (SW#5). |
| `crypto.randomUUID` missing over LAN http | high if used / high | Use `getRandomValues` (ADR 0005); lint rule bans `randomUUID`. |
| Toolchain majors (Vite 8/Rolldown, ESLint 10, Vitest 5) new | low / medium | Exact pins + lockfile; rollback paths in ADRs 0002–0004. |
| Prettier reformatting process docs | medium / low | `.prettierignore` excludes specs/docs/.claude/*.md. |
| Visibility emulation in e2e is synthetic | medium / low | Unit tests on the handler + live tab switch in Chrome + phone minimise MANUAL. |

## Spec interpretation (for the Lead / spec-writer to record; spec not edited by the architect)
- **AC-17 vs AC-5 — the reminder is not a "dialog" in the sense of AC-17.** AC-17 says focus moves into "a dialog or the reminder" and is
  kept there until it closes; AC-5 says the reminder never disables «Назад» (and AC-16 makes «Назад» one action away). A Tab trap would make
  «Назад» unreachable by keyboard in one action while the reminder is open. Reading applied in this plan: for the reminder, "move focus into
  it" = initial focus on «Зрозуміло»; "keep it there" = the app never moves focus away programmatically while it is open; there is **no Tab
  trap** (non-modal region). Focus containment applies only to the confirm dialogs (reset, repeat). Proposed spec wording (spec v3):
  "…when a dialog opens, … keep it there until it closes …; when the reminder opens, the system shall move focus to its close button without
  trapping it, so «Назад» stays reachable in one action…".
- **Browser/system Back** is treated as the system form of the screen's «Назад» (AC-3, AC-7, AC-11) and, with a dialog open, as its cancel
  (AC-8 "Escape or a tap outside"); no behaviour beyond the spec's «Назад»/cancel is introduced (ADR 0009). Proposed for spec v3 as an
  edge case line.

## Complexity Tracking
None.

## Changelog
- 2026-12-26 — v1: initial plan for spec v2.
- 2026-12-26 — v2: resolves plan reviews (clinical N1–N5, UX all items): ADR 0009 Back via history entries (0006 partially superseded);
  reminder as non-modal region without focus trap + "Spec interpretation"; fixed header/footer with scrolling middle, landscape reminder
  placement, e2e "pause controls in view without scrolling"; focus-restore fallback; contract rules "disabled movements never generated"
  and "easing never harder" with shared contract tests on movement-disabling settings and test doubles; safe recovery order (data-model v2);
  LEAVE semantics for `ready`/`interrupted`/`completed`; direct focus-indicator 3:1 measurement, axe `wcag22aa` in every state at 390 px,
  44 px query incl. checkbox labels; `touch-action: manipulation`; dialog top-layer and test-mode marker safe-area handling.
- 2026-12-26 — v3: (UX re-review of 001) pinned frame metrics in contracts/game-module.md (header 60, footer max 2 rows 112 with fixed
  button packing, control column 240 + 12, marker 24, title row 28, 22 px lines); progress moved into the fixed header (stacked) / sticky
  title row (two columns); test-mode marker in the control column on the two-column game frame; AC-4 e2e measures the metrics.
